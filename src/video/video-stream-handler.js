const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const logger = require('../utils/logger');
const config = require('../config');
const { DATA_TYPE, PACKET_TYPE } = require('../protocol/jt1078-constants');

/**
 * Video Stream Handler
 * Manages video streams from Jimi devices, reassembles fragments, and stores to disk
 */
class VideoStreamHandler extends EventEmitter {
  constructor(deviceId, phoneNumber) {
    super();
    this.deviceId = deviceId;
    this.phoneNumber = phoneNumber;
    this.streams = new Map(); // channelNumber -> StreamContext
    this.fragmentBuffer = new Map(); // channel:timestamp -> fragments array
  }

  /**
   * Process incoming video data packet
   */
  processVideoData(videoData) {
    const {
      channelNumber,
      dataType,
      dataTypeName,
      streamType,
      packetType,
      packetTypeName,
      timestamp,
      lastIFrameInterval,
      lastFrameInterval,
      dataLength,
      data,
    } = videoData;

    logger.video.debug('Processing video packet', {
      deviceId: this.deviceId,
      channel: channelNumber,
      dataType: dataTypeName,
      packetType: packetTypeName,
      size: dataLength,
    });

    // Get or create stream context for this channel
    const streamKey = `${this.deviceId}_ch${channelNumber}`;
    let stream = this.streams.get(streamKey);

    if (!stream) {
      stream = this.createStreamContext(channelNumber);
      this.streams.set(streamKey, stream);
    }

    // Handle fragmented packets
    if (packetType !== PACKET_TYPE.ATOMIC_PACKET) {
      const completeData = this.handleFragmentedPacket(
        channelNumber,
        timestamp,
        packetType,
        data
      );

      if (!completeData) {
        // Still waiting for more fragments
        return;
      }

      // Use the reassembled data
      return this.writeFrameData(stream, dataType, completeData, timestamp);
    }

    // Atomic packet - write directly
    this.writeFrameData(stream, dataType, data, timestamp);
  }

  /**
   * Handle fragmented packets and reassemble
   */
  handleFragmentedPacket(channelNumber, timestamp, packetType, data) {
    const fragmentKey = `${channelNumber}:${timestamp.getTime()}`;

    if (packetType === PACKET_TYPE.FIRST_PACKET) {
      // Start new fragment buffer
      this.fragmentBuffer.set(fragmentKey, [data]);
      return null;
    }

    const fragments = this.fragmentBuffer.get(fragmentKey);
    if (!fragments) {
      logger.video.warn('Received middle/last packet without first packet', {
        deviceId: this.deviceId,
        channel: channelNumber,
        packetType,
      });
      return null;
    }

    fragments.push(data);

    if (packetType === PACKET_TYPE.LAST_PACKET) {
      // Reassemble all fragments
      const completeData = Buffer.concat(fragments);
      this.fragmentBuffer.delete(fragmentKey);
      return completeData;
    }

    // Middle packet - continue waiting
    return null;
  }

  /**
   * Write frame data to stream file
   */
  writeFrameData(stream, dataType, data, timestamp) {
    try {
      // Check if this is a new recording session (I-frame or first frame)
      if (dataType === DATA_TYPE.VIDEO_I_FRAME && !stream.currentFile) {
        this.startNewRecording(stream);
      }

      // Ensure we have an active file
      if (!stream.currentFile) {
        this.startNewRecording(stream);
      }

      // Write frame data
      stream.fileStream.write(data);
      stream.frameCount++;
      stream.bytesWritten += data.length;
      stream.lastFrameTime = timestamp;

      // Update metadata
      if (dataType === DATA_TYPE.VIDEO_I_FRAME) {
        stream.iFrameCount++;
      }

      // Check if we should rotate the file (based on time or size)
      const duration = timestamp - stream.startTime;
      const maxDuration = 10 * 60 * 1000; // 10 minutes
      const maxSize = 100 * 1024 * 1024; // 100 MB

      if (duration > maxDuration || stream.bytesWritten > maxSize) {
        this.rotateRecording(stream);
      }

      this.emit('frameWritten', {
        deviceId: this.deviceId,
        channel: stream.channelNumber,
        dataType,
        frameCount: stream.frameCount,
        bytesWritten: stream.bytesWritten,
      });
    } catch (error) {
      logger.video.error('Error writing frame data', {
        deviceId: this.deviceId,
        channel: stream.channelNumber,
        error: error.message,
      });
    }
  }

  /**
   * Create stream context for a channel
   */
  createStreamContext(channelNumber) {
    return {
      channelNumber,
      currentFile: null,
      fileStream: null,
      startTime: null,
      lastFrameTime: null,
      frameCount: 0,
      iFrameCount: 0,
      bytesWritten: 0,
      recordings: [],
    };
  }

  /**
   * Start new recording file
   */
  startNewRecording(stream) {
    // Close existing stream if any
    if (stream.fileStream) {
      this.closeRecording(stream);
    }

    const now = new Date();
    const dateStr = now.toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const filename = `${this.deviceId}_ch${stream.channelNumber}_${dateStr}.h264`;

    // Create device directory
    const deviceDir = path.join(config.storage.videoPath, this.deviceId);
    if (!fs.existsSync(deviceDir)) {
      fs.mkdirSync(deviceDir, { recursive: true });
    }

    const filepath = path.join(deviceDir, filename);

    // Create write stream
    stream.fileStream = fs.createWriteStream(filepath, { flags: 'a' });
    stream.currentFile = filepath;
    stream.startTime = now;
    stream.frameCount = 0;
    stream.iFrameCount = 0;
    stream.bytesWritten = 0;

    logger.video.info('Started new recording', {
      deviceId: this.deviceId,
      channel: stream.channelNumber,
      file: filename,
    });

    this.emit('recordingStarted', {
      deviceId: this.deviceId,
      channel: stream.channelNumber,
      filepath,
    });
  }

  /**
   * Rotate recording to new file
   */
  rotateRecording(stream) {
    logger.video.info('Rotating recording', {
      deviceId: this.deviceId,
      channel: stream.channelNumber,
      frames: stream.frameCount,
      bytes: stream.bytesWritten,
    });

    this.closeRecording(stream);
    this.startNewRecording(stream);
  }

  /**
   * Close current recording
   */
  closeRecording(stream) {
    if (!stream.fileStream) {
      return;
    }

    stream.fileStream.end();

    const recordingInfo = {
      filepath: stream.currentFile,
      startTime: stream.startTime,
      endTime: stream.lastFrameTime || new Date(),
      frameCount: stream.frameCount,
      iFrameCount: stream.iFrameCount,
      bytesWritten: stream.bytesWritten,
      duration: (stream.lastFrameTime || new Date()) - stream.startTime,
    };

    stream.recordings.push(recordingInfo);

    logger.video.info('Closed recording', {
      deviceId: this.deviceId,
      channel: stream.channelNumber,
      ...recordingInfo,
    });

    this.emit('recordingClosed', {
      deviceId: this.deviceId,
      channel: stream.channelNumber,
      ...recordingInfo,
    });

    stream.fileStream = null;
    stream.currentFile = null;
  }

  /**
   * Close all active streams
   */
  closeAllStreams() {
    for (const stream of this.streams.values()) {
      if (stream.fileStream) {
        this.closeRecording(stream);
      }
    }

    this.streams.clear();
    this.fragmentBuffer.clear();

    logger.video.info('Closed all streams', { deviceId: this.deviceId });
  }

  /**
   * Get stream statistics
   */
  getStats() {
    const stats = {
      deviceId: this.deviceId,
      phoneNumber: this.phoneNumber,
      activeStreams: this.streams.size,
      channels: [],
    };

    for (const [key, stream] of this.streams.entries()) {
      stats.channels.push({
        channel: stream.channelNumber,
        active: stream.fileStream !== null,
        currentFile: stream.currentFile,
        frameCount: stream.frameCount,
        iFrameCount: stream.iFrameCount,
        bytesWritten: stream.bytesWritten,
        duration: stream.startTime ? Date.now() - stream.startTime : 0,
        totalRecordings: stream.recordings.length,
      });
    }

    return stats;
  }
}

module.exports = VideoStreamHandler;
