const { EventEmitter } = require('events');
const logger = require('../utils/logger');
const JT1078Parser = require('../protocol/jt1078-parser');
const JT1078Encoder = require('../protocol/jt1078-encoder');
const VideoStreamHandler = require('../video/video-stream-handler');
const { MESSAGE_IDS, REGISTER_RESULT, RESPONSE_RESULT } = require('../protocol/jt1078-constants');

/**
 * Device Session
 * Manages a single connection session with a Jimi device
 */
class DeviceSession extends EventEmitter {
  constructor(socket, sessionId) {
    super();
    this.socket = socket;
    this.sessionId = sessionId;
    this.parser = new JT1078Parser();
    this.videoHandler = null;

    // Device info
    this.deviceInfo = {
      phoneNumber: null,
      imei: null,
      terminalId: null,
      terminalModel: null,
      licensePlate: null,
      authenticated: false,
      authCode: null,
    };

    // Session state
    this.connected = true;
    this.connectedAt = new Date();
    this.lastActivityAt = new Date();
    this.sequenceNumber = 0;

    // Statistics
    this.stats = {
      messagesReceived: 0,
      messagesSent: 0,
      bytesReceived: 0,
      bytesSent: 0,
      videoFrames: 0,
      errors: 0,
    };

    this.setupSocketHandlers();
  }

  /**
   * Setup socket event handlers
   */
  setupSocketHandlers() {
    this.socket.on('data', (data) => {
      this.handleData(data);
    });

    this.socket.on('error', (error) => {
      logger.tcp.error('Socket error', {
        sessionId: this.sessionId,
        phoneNumber: this.deviceInfo.phoneNumber,
        error: error.message,
      });
      this.stats.errors++;
      this.emit('error', error);
    });

    this.socket.on('close', () => {
      logger.tcp.info('Device disconnected', {
        sessionId: this.sessionId,
        phoneNumber: this.deviceInfo.phoneNumber,
        duration: Date.now() - this.connectedAt.getTime(),
      });
      this.handleDisconnect();
    });

    this.socket.on('timeout', () => {
      logger.tcp.warn('Socket timeout', {
        sessionId: this.sessionId,
        phoneNumber: this.deviceInfo.phoneNumber,
      });
      this.disconnect();
    });
  }

  /**
   * Handle incoming data from device
   */
  handleData(data) {
    this.stats.bytesReceived += data.length;
    this.lastActivityAt = new Date();

    try {
      // Parse messages from data
      const messages = this.parser.addData(data);

      for (const message of messages) {
        this.handleMessage(message);
      }
    } catch (error) {
      logger.tcp.error('Error handling data', {
        sessionId: this.sessionId,
        phoneNumber: this.deviceInfo.phoneNumber,
        error: error.message,
      });
      this.stats.errors++;
    }
  }

  /**
   * Handle parsed message from device
   */
  handleMessage(message) {
    this.stats.messagesReceived++;

    logger.tcp.debug('Received message', {
      sessionId: this.sessionId,
      phoneNumber: message.phoneNumber,
      messageId: message.messageIdHex,
      sequence: message.sequenceNumber,
    });

    // Store phone number if not set
    if (!this.deviceInfo.phoneNumber && message.phoneNumber) {
      this.deviceInfo.phoneNumber = message.phoneNumber;
    }

    // Route message based on type
    switch (message.messageId) {
      case MESSAGE_IDS.TERMINAL_REGISTER:
        this.handleRegister(message);
        break;

      case MESSAGE_IDS.TERMINAL_AUTH:
        this.handleAuth(message);
        break;

      case MESSAGE_IDS.TERMINAL_HEARTBEAT:
        this.handleHeartbeat(message);
        break;

      case MESSAGE_IDS.LOCATION_REPORT:
        this.handleLocationReport(message);
        break;

      case MESSAGE_IDS.VIDEO_STREAM_DATA:
        this.handleVideoStream(message);
        break;

      default:
        logger.tcp.warn('Unknown message type', {
          sessionId: this.sessionId,
          messageId: message.messageIdHex,
        });
        break;
    }

    // Emit message event
    this.emit('message', message);
  }

  /**
   * Handle terminal registration
   */
  handleRegister(message) {
    const { body } = message;

    logger.tcp.info('Device registration', {
      sessionId: this.sessionId,
      phoneNumber: message.phoneNumber,
      terminalId: body.terminalId,
      terminalModel: body.terminalModel,
      licensePlate: body.licensePlate,
    });

    // Store device info
    this.deviceInfo.terminalId = body.terminalId;
    this.deviceInfo.terminalModel = body.terminalModel;
    this.deviceInfo.licensePlate = body.licensePlate;
    this.deviceInfo.imei = body.terminalId; // IMEI is typically the terminal ID

    // Generate auth code
    const authCode = this.generateAuthCode();
    this.deviceInfo.authCode = authCode;

    // Send registration response
    const response = JT1078Encoder.encodeRegisterResponse(
      message.phoneNumber,
      this.getNextSequenceNumber(),
      message.sequenceNumber,
      REGISTER_RESULT.SUCCESS,
      authCode
    );

    this.sendData(response);

    this.emit('registered', this.deviceInfo);
  }

  /**
   * Handle terminal authentication
   */
  handleAuth(message) {
    const { body } = message;

    logger.tcp.info('Device authentication', {
      sessionId: this.sessionId,
      phoneNumber: message.phoneNumber,
      authCode: body.authCode,
    });

    // Verify auth code
    const authenticated = body.authCode === this.deviceInfo.authCode;

    if (authenticated) {
      this.deviceInfo.authenticated = true;

      // Initialize video handler
      this.videoHandler = new VideoStreamHandler(
        this.deviceInfo.imei || this.deviceInfo.phoneNumber,
        this.deviceInfo.phoneNumber
      );

      // Forward video events
      this.videoHandler.on('recordingStarted', (data) => this.emit('recordingStarted', data));
      this.videoHandler.on('recordingClosed', (data) => this.emit('recordingClosed', data));
      this.videoHandler.on('frameWritten', (data) => this.emit('frameWritten', data));
    }

    // Send authentication response
    const response = JT1078Encoder.encodeGeneralResponse(
      message.phoneNumber,
      this.getNextSequenceNumber(),
      message.sequenceNumber,
      MESSAGE_IDS.TERMINAL_AUTH,
      authenticated ? RESPONSE_RESULT.SUCCESS : RESPONSE_RESULT.FAILURE
    );

    this.sendData(response);

    if (authenticated) {
      this.emit('authenticated', this.deviceInfo);
    }
  }

  /**
   * Handle heartbeat message
   */
  handleHeartbeat(message) {
    logger.tcp.debug('Device heartbeat', {
      sessionId: this.sessionId,
      phoneNumber: message.phoneNumber,
    });

    // Send heartbeat response
    const response = JT1078Encoder.encodeHeartbeatResponse(
      message.phoneNumber,
      this.getNextSequenceNumber(),
      message.sequenceNumber
    );

    this.sendData(response);

    this.emit('heartbeat', {
      phoneNumber: message.phoneNumber,
      timestamp: new Date(),
    });
  }

  /**
   * Handle location report
   */
  handleLocationReport(message) {
    const { body } = message;

    logger.tcp.debug('Location report', {
      sessionId: this.sessionId,
      phoneNumber: message.phoneNumber,
      latitude: body.latitude,
      longitude: body.longitude,
      speed: body.speed,
    });

    this.emit('location', {
      phoneNumber: message.phoneNumber,
      ...body,
    });
  }

  /**
   * Handle video stream data
   */
  handleVideoStream(message) {
    if (!this.videoHandler) {
      logger.tcp.warn('Received video data but no video handler initialized', {
        sessionId: this.sessionId,
        phoneNumber: message.phoneNumber,
      });
      return;
    }

    if (!this.deviceInfo.authenticated) {
      logger.tcp.warn('Received video data from unauthenticated device', {
        sessionId: this.sessionId,
        phoneNumber: message.phoneNumber,
      });
      return;
    }

    this.stats.videoFrames++;
    this.videoHandler.processVideoData(message.body);
  }

  /**
   * Send data to device
   */
  sendData(data) {
    if (!this.connected) {
      logger.tcp.warn('Attempted to send data to disconnected device', {
        sessionId: this.sessionId,
      });
      return false;
    }

    try {
      this.socket.write(data);
      this.stats.bytesSent += data.length;
      this.stats.messagesSent++;
      return true;
    } catch (error) {
      logger.tcp.error('Error sending data', {
        sessionId: this.sessionId,
        error: error.message,
      });
      this.stats.errors++;
      return false;
    }
  }

  /**
   * Request live video from device
   */
  requestLiveVideo(options = {}) {
    if (!this.deviceInfo.authenticated) {
      logger.tcp.warn('Cannot request video from unauthenticated device', {
        sessionId: this.sessionId,
      });
      return false;
    }

    const request = JT1078Encoder.encodeVideoLiveRequest(
      this.deviceInfo.phoneNumber,
      this.getNextSequenceNumber(),
      options
    );

    return this.sendData(request);
  }

  /**
   * Generate authentication code
   */
  generateAuthCode() {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 10);
    return `${timestamp}${random}`.substring(0, 20);
  }

  /**
   * Get next sequence number
   */
  getNextSequenceNumber() {
    this.sequenceNumber = (this.sequenceNumber + 1) % 0xFFFF;
    return this.sequenceNumber;
  }

  /**
   * Handle disconnect
   */
  handleDisconnect() {
    this.connected = false;

    if (this.videoHandler) {
      this.videoHandler.closeAllStreams();
      this.videoHandler = null;
    }

    this.emit('disconnected', {
      sessionId: this.sessionId,
      phoneNumber: this.deviceInfo.phoneNumber,
      stats: this.stats,
    });
  }

  /**
   * Disconnect device
   */
  disconnect() {
    if (this.connected) {
      this.socket.destroy();
      this.connected = false;
    }
  }

  /**
   * Get session info
   */
  getInfo() {
    return {
      sessionId: this.sessionId,
      deviceInfo: this.deviceInfo,
      connected: this.connected,
      connectedAt: this.connectedAt,
      lastActivityAt: this.lastActivityAt,
      stats: this.stats,
      videoStats: this.videoHandler ? this.videoHandler.getStats() : null,
    };
  }
}

module.exports = DeviceSession;
