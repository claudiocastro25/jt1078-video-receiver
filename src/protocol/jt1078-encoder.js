const {
  MESSAGE_IDS,
  PROTOCOL,
  REGISTER_RESULT,
  RESPONSE_RESULT,
} = require('./jt1078-constants');
const JT1078Parser = require('./jt1078-parser');

/**
 * JT/T 1078 Protocol Encoder
 * Handles encoding of response messages to Jimi devices
 */
class JT1078Encoder {
  /**
   * Encode BCD phone number
   */
  static encodeBCD(phoneNumber, length = 6) {
    const buffer = Buffer.alloc(length);
    const padded = phoneNumber.padEnd(length * 2, '0');

    for (let i = 0; i < length; i++) {
      const high = parseInt(padded[i * 2] || '0', 10);
      const low = parseInt(padded[i * 2 + 1] || '0', 10);
      buffer[i] = (high << 4) | low;
    }

    return buffer;
  }

  /**
   * Build a complete message packet
   */
  static buildPacket(messageId, phoneNumber, sequenceNumber, body) {
    const phoneBuffer = this.encodeBCD(phoneNumber);

    // Calculate message properties
    const bodyLength = body.length;
    const properties = bodyLength & 0x03FF; // No encryption, no fragmentation

    // Build packet (without start/end flags and checksum)
    const headerLength = 2 + 2 + 6 + 2; // messageId + properties + phone + sequence
    const packet = Buffer.alloc(headerLength + bodyLength + 1); // +1 for checksum

    let offset = 0;

    // Message ID
    packet.writeUInt16BE(messageId, offset);
    offset += 2;

    // Properties
    packet.writeUInt16BE(properties, offset);
    offset += 2;

    // Phone number
    phoneBuffer.copy(packet, offset);
    offset += 6;

    // Sequence number
    packet.writeUInt16BE(sequenceNumber, offset);
    offset += 2;

    // Body
    body.copy(packet, offset);
    offset += bodyLength;

    // Calculate and add checksum
    const checksum = JT1078Parser.calculateChecksum(packet.slice(0, offset));
    packet[offset] = checksum;

    // Escape the packet
    const escapedPacket = JT1078Parser.escape(packet);

    // Add start and end flags
    const finalPacket = Buffer.concat([
      Buffer.from([PROTOCOL.HEADER_FLAG]),
      escapedPacket,
      Buffer.from([PROTOCOL.HEADER_FLAG]),
    ]);

    return finalPacket;
  }

  /**
   * Encode platform general response
   */
  static encodeGeneralResponse(phoneNumber, sequenceNumber, responseSequence, messageId, result) {
    const body = Buffer.alloc(5);
    body.writeUInt16BE(responseSequence, 0); // Sequence number being responded to
    body.writeUInt16BE(messageId, 2);        // Message ID being responded to
    body.writeUInt8(result, 4);              // Result code

    return this.buildPacket(
      MESSAGE_IDS.PLATFORM_GENERAL_RESPONSE,
      phoneNumber,
      sequenceNumber,
      body
    );
  }

  /**
   * Encode platform registration response
   */
  static encodeRegisterResponse(phoneNumber, sequenceNumber, responseSequence, result, authCode = '') {
    let body;

    if (result === REGISTER_RESULT.SUCCESS) {
      // Success: response sequence (2) + result (1) + auth code (variable)
      const authBuffer = Buffer.from(authCode, 'ascii');
      body = Buffer.alloc(3 + authBuffer.length);
      body.writeUInt16BE(responseSequence, 0);
      body.writeUInt8(result, 2);
      authBuffer.copy(body, 3);
    } else {
      // Failure: response sequence (2) + result (1)
      body = Buffer.alloc(3);
      body.writeUInt16BE(responseSequence, 0);
      body.writeUInt8(result, 2);
    }

    return this.buildPacket(
      MESSAGE_IDS.PLATFORM_REGISTER_RESPONSE,
      phoneNumber,
      sequenceNumber,
      body
    );
  }

  /**
   * Encode heartbeat response
   */
  static encodeHeartbeatResponse(phoneNumber, sequenceNumber, responseSequence) {
    return this.encodeGeneralResponse(
      phoneNumber,
      sequenceNumber,
      responseSequence,
      MESSAGE_IDS.TERMINAL_HEARTBEAT,
      RESPONSE_RESULT.SUCCESS
    );
  }

  /**
   * Encode platform requests live video
   */
  static encodeVideoLiveRequest(phoneNumber, sequenceNumber, options = {}) {
    const {
      serverIp = '0.0.0.0',
      tcpPort = 21122,
      udpPort = 0,
      channelNumber = 1,
      dataType = 0, // 0: all audio/video
      streamType = 0, // 0: main stream
      storageType = 0, // 0: all audio/video
      playbackCondition = 0,
      playbackSpeed = 0,
    } = options;

    // Parse server IP
    const ipParts = serverIp.split('.').map(part => parseInt(part, 10));
    if (ipParts.length !== 4) {
      throw new Error('Invalid server IP address');
    }

    const body = Buffer.alloc(16);
    let offset = 0;

    // Server IP (4 bytes)
    body[offset++] = ipParts[0];
    body[offset++] = ipParts[1];
    body[offset++] = ipParts[2];
    body[offset++] = ipParts[3];

    // TCP Port (2 bytes)
    body.writeUInt16BE(tcpPort, offset);
    offset += 2;

    // UDP Port (2 bytes)
    body.writeUInt16BE(udpPort, offset);
    offset += 2;

    // Logical channel number (1 byte)
    body[offset++] = channelNumber;

    // Data type (1 byte)
    body[offset++] = dataType;

    // Stream type (1 byte)
    body[offset++] = streamType;

    // Storage type (1 byte) - only for playback
    body[offset++] = storageType;

    // Playback condition (1 byte) - 0: normal, 1: fast, 2: slow, 3: frame
    body[offset++] = playbackCondition;

    // Playback speed (1 byte) - 0: normal, 1-4: fast, 5-8: slow
    body[offset++] = playbackSpeed;

    return this.buildPacket(
      MESSAGE_IDS.PLATFORM_VIDEO_LIVE_REQUEST,
      phoneNumber,
      sequenceNumber,
      body
    );
  }

  /**
   * Encode platform video playback request
   */
  static encodeVideoPlaybackRequest(phoneNumber, sequenceNumber, options = {}) {
    const {
      serverIp = '0.0.0.0',
      tcpPort = 21122,
      udpPort = 0,
      channelNumber = 1,
      dataType = 0,
      streamType = 0,
      storageType = 0,
      playbackMode = 0,
      playbackSpeed = 1,
      startTime,
      endTime,
    } = options;

    if (!startTime || !endTime) {
      throw new Error('Start time and end time are required for playback request');
    }

    // Parse server IP
    const ipParts = serverIp.split('.').map(part => parseInt(part, 10));
    if (ipParts.length !== 4) {
      throw new Error('Invalid server IP address');
    }

    const body = Buffer.alloc(28);
    let offset = 0;

    // Server IP (4 bytes)
    body[offset++] = ipParts[0];
    body[offset++] = ipParts[1];
    body[offset++] = ipParts[2];
    body[offset++] = ipParts[3];

    // TCP Port (2 bytes)
    body.writeUInt16BE(tcpPort, offset);
    offset += 2;

    // UDP Port (2 bytes)
    body.writeUInt16BE(udpPort, offset);
    offset += 2;

    // Logical channel number (1 byte)
    body[offset++] = channelNumber;

    // Data type (1 byte)
    body[offset++] = dataType;

    // Stream type (1 byte)
    body[offset++] = streamType;

    // Storage type (1 byte)
    body[offset++] = storageType;

    // Playback mode (1 byte)
    body[offset++] = playbackMode;

    // Playback speed (1 byte)
    body[offset++] = playbackSpeed;

    // Start time (6 bytes BCD: YY MM DD HH mm SS)
    this.encodeBCDTime(startTime).copy(body, offset);
    offset += 6;

    // End time (6 bytes BCD: YY MM DD HH mm SS)
    this.encodeBCDTime(endTime).copy(body, offset);
    offset += 6;

    return this.buildPacket(
      MESSAGE_IDS.PLATFORM_VIDEO_PLAYBACK_REQUEST,
      phoneNumber,
      sequenceNumber,
      body
    );
  }

  /**
   * Encode BCD time (YY MM DD HH mm SS)
   */
  static encodeBCDTime(date) {
    const buffer = Buffer.alloc(6);
    const year = date.getFullYear() % 100;
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hour = date.getHours();
    const minute = date.getMinutes();
    const second = date.getSeconds();

    buffer[0] = ((Math.floor(year / 10) << 4) | (year % 10));
    buffer[1] = ((Math.floor(month / 10) << 4) | (month % 10));
    buffer[2] = ((Math.floor(day / 10) << 4) | (day % 10));
    buffer[3] = ((Math.floor(hour / 10) << 4) | (hour % 10));
    buffer[4] = ((Math.floor(minute / 10) << 4) | (minute % 10));
    buffer[5] = ((Math.floor(second / 10) << 4) | (second % 10));

    return buffer;
  }
}

module.exports = JT1078Encoder;
