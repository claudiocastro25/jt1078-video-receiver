const net = require('net');
const { EventEmitter } = require('events');
const crypto = require('crypto');
const logger = require('../utils/logger');
const config = require('../config');
const DeviceSession = require('./device-session');

/**
 * TCP Server for Jimi Video Devices
 * Handles incoming connections from Jimi devices using JT/T 1078 protocol
 */
class JimiTCPServer extends EventEmitter {
  constructor() {
    super();
    this.server = null;
    this.sessions = new Map(); // sessionId -> DeviceSession
    this.deviceSessions = new Map(); // phoneNumber -> DeviceSession
    this.running = false;
  }

  /**
   * Start the TCP server
   */
  start() {
    return new Promise((resolve, reject) => {
      this.server = net.createServer((socket) => {
        this.handleConnection(socket);
      });

      // Server event handlers
      this.server.on('error', (error) => {
        logger.tcp.error('Server error', { error: error.message });
        this.emit('error', error);
        reject(error);
      });

      this.server.on('listening', () => {
        const address = this.server.address();
        logger.tcp.info('Jimi TCP Server started', {
          host: address.address,
          port: address.port,
        });
        this.running = true;
        this.emit('started', address);
        resolve(address);
      });

      // Start listening
      this.server.listen(config.server.tcp.port, config.server.tcp.host);

      // Set max connections
      this.server.maxConnections = config.server.tcp.maxConnections;
    });
  }

  /**
   * Handle new connection
   */
  handleConnection(socket) {
    const sessionId = this.generateSessionId();
    const remoteAddress = `${socket.remoteAddress}:${socket.remotePort}`;

    logger.tcp.info('New connection', {
      sessionId,
      remoteAddress,
    });

    // Set socket options
    socket.setTimeout(config.server.tcp.socketTimeout);
    socket.setKeepAlive(true, 60000); // 60 seconds

    // Create device session
    const session = new DeviceSession(socket, sessionId);
    this.sessions.set(sessionId, session);

    // Session event handlers
    session.on('registered', (deviceInfo) => {
      logger.tcp.info('Device registered', {
        sessionId,
        phoneNumber: deviceInfo.phoneNumber,
        terminalId: deviceInfo.terminalId,
        model: deviceInfo.terminalModel,
      });

      // Map device to session
      this.deviceSessions.set(deviceInfo.phoneNumber, session);

      this.emit('deviceRegistered', {
        sessionId,
        deviceInfo,
        remoteAddress,
      });
    });

    session.on('authenticated', (deviceInfo) => {
      logger.tcp.info('Device authenticated', {
        sessionId,
        phoneNumber: deviceInfo.phoneNumber,
      });

      this.emit('deviceAuthenticated', {
        sessionId,
        deviceInfo,
      });
    });

    session.on('heartbeat', (data) => {
      this.emit('deviceHeartbeat', {
        sessionId,
        ...data,
      });
    });

    session.on('location', (data) => {
      this.emit('deviceLocation', {
        sessionId,
        ...data,
      });
    });

    session.on('recordingStarted', (data) => {
      this.emit('recordingStarted', {
        sessionId,
        ...data,
      });
    });

    session.on('recordingClosed', (data) => {
      this.emit('recordingClosed', {
        sessionId,
        ...data,
      });
    });

    session.on('frameWritten', (data) => {
      this.emit('frameWritten', {
        sessionId,
        ...data,
      });
    });

    session.on('disconnected', (data) => {
      logger.tcp.info('Session disconnected', {
        sessionId,
        phoneNumber: data.phoneNumber,
      });

      // Remove session
      this.sessions.delete(sessionId);
      if (data.phoneNumber) {
        this.deviceSessions.delete(data.phoneNumber);
      }

      this.emit('deviceDisconnected', {
        sessionId,
        ...data,
      });
    });

    session.on('error', (error) => {
      logger.tcp.error('Session error', {
        sessionId,
        error: error.message,
      });
    });

    this.emit('connection', {
      sessionId,
      remoteAddress,
    });
  }

  /**
   * Generate unique session ID
   */
  generateSessionId() {
    return crypto.randomBytes(16).toString('hex');
  }

  /**
   * Get session by ID
   */
  getSession(sessionId) {
    return this.sessions.get(sessionId);
  }

  /**
   * Get session by device phone number
   */
  getDeviceSession(phoneNumber) {
    return this.deviceSessions.get(phoneNumber);
  }

  /**
   * Get all active sessions
   */
  getAllSessions() {
    return Array.from(this.sessions.values());
  }

  /**
   * Get server statistics
   */
  getStats() {
    const sessions = this.getAllSessions();

    const stats = {
      running: this.running,
      activeSessions: this.sessions.size,
      activeDevices: this.deviceSessions.size,
      totalBytesReceived: 0,
      totalBytesSent: 0,
      totalMessagesReceived: 0,
      totalMessagesSent: 0,
      totalVideoFrames: 0,
      sessions: [],
    };

    for (const session of sessions) {
      const info = session.getInfo();
      stats.totalBytesReceived += info.stats.bytesReceived;
      stats.totalBytesSent += info.stats.bytesSent;
      stats.totalMessagesReceived += info.stats.messagesReceived;
      stats.totalMessagesSent += info.stats.messagesSent;
      stats.totalVideoFrames += info.stats.videoFrames;

      stats.sessions.push({
        sessionId: info.sessionId,
        phoneNumber: info.deviceInfo.phoneNumber,
        authenticated: info.deviceInfo.authenticated,
        connectedAt: info.connectedAt,
        lastActivityAt: info.lastActivityAt,
        stats: info.stats,
      });
    }

    return stats;
  }

  /**
   * Request live video from a device
   */
  requestLiveVideo(phoneNumber, options = {}) {
    const session = this.getDeviceSession(phoneNumber);
    if (!session) {
      logger.tcp.warn('Device session not found', { phoneNumber });
      return false;
    }

    return session.requestLiveVideo(options);
  }

  /**
   * Disconnect a device
   */
  disconnectDevice(phoneNumber) {
    const session = this.getDeviceSession(phoneNumber);
    if (!session) {
      logger.tcp.warn('Device session not found', { phoneNumber });
      return false;
    }

    session.disconnect();
    return true;
  }

  /**
   * Stop the TCP server
   */
  stop() {
    return new Promise((resolve) => {
      if (!this.server) {
        resolve();
        return;
      }

      logger.tcp.info('Stopping Jimi TCP Server');

      // Disconnect all sessions
      for (const session of this.sessions.values()) {
        session.disconnect();
      }

      this.server.close(() => {
        logger.tcp.info('Jimi TCP Server stopped');
        this.running = false;
        this.emit('stopped');
        resolve();
      });

      // Force close after timeout
      setTimeout(() => {
        this.server.unref();
        resolve();
      }, 5000);
    });
  }
}

module.exports = JimiTCPServer;
