#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const logger = require('./utils/logger');
const config = require('./config');
const JimiTCPServer = require('./server/tcp-server');

/**
 * Jimi Video Receiver - Main Entry Point
 * TCP Server for receiving video streaming from Jimi IoT devices
 */

// Ensure storage directory exists
function ensureStorageDirectory() {
  if (!fs.existsSync(config.storage.videoPath)) {
    fs.mkdirSync(config.storage.videoPath, { recursive: true });
    logger.info('Created video storage directory', { path: config.storage.videoPath });
  }
}

// Main application class
class JimiVideoReceiverApp {
  constructor() {
    this.server = null;
    this.startTime = null;
  }

  async start() {
    try {
      logger.info('Starting Jimi Video Receiver');
      logger.info('Configuration', {
        tcpPort: config.server.tcp.port,
        tcpHost: config.server.tcp.host,
        storagePath: config.storage.videoPath,
        rtmpEnabled: config.server.rtmp.enabled,
      });

      // Ensure storage directory exists
      ensureStorageDirectory();

      // Create and start TCP server
      this.server = new JimiTCPServer();

      // Setup event handlers
      this.setupEventHandlers();

      // Start server
      await this.server.start();

      this.startTime = new Date();

      logger.info('Jimi Video Receiver started successfully', {
        tcpPort: config.server.tcp.port,
        pid: process.pid,
      });

      // Log stats periodically
      this.startStatsLogger();
    } catch (error) {
      logger.error('Failed to start Jimi Video Receiver', {
        error: error.message,
        stack: error.stack,
      });
      process.exit(1);
    }
  }

  setupEventHandlers() {
    // Connection events
    this.server.on('connection', (data) => {
      logger.tcp.info('New device connection', data);
    });

    this.server.on('deviceRegistered', (data) => {
      logger.tcp.info('Device registered', {
        sessionId: data.sessionId,
        phoneNumber: data.deviceInfo.phoneNumber,
        terminalId: data.deviceInfo.terminalId,
        model: data.deviceInfo.terminalModel,
        licensePlate: data.deviceInfo.licensePlate,
      });
    });

    this.server.on('deviceAuthenticated', (data) => {
      logger.tcp.info('Device authenticated', {
        sessionId: data.sessionId,
        phoneNumber: data.deviceInfo.phoneNumber,
      });
    });

    this.server.on('deviceDisconnected', (data) => {
      logger.tcp.info('Device disconnected', {
        sessionId: data.sessionId,
        phoneNumber: data.phoneNumber,
        duration: data.stats.messagesReceived > 0 ? 'active' : 'inactive',
      });
    });

    // Recording events
    this.server.on('recordingStarted', (data) => {
      logger.video.info('Recording started', {
        deviceId: data.deviceId,
        channel: data.channel,
        filepath: data.filepath,
      });
    });

    this.server.on('recordingClosed', (data) => {
      logger.video.info('Recording closed', {
        deviceId: data.deviceId,
        channel: data.channel,
        filepath: data.filepath,
        frames: data.frameCount,
        duration: data.duration,
        size: data.bytesWritten,
      });
    });

    // Location updates
    this.server.on('deviceLocation', (data) => {
      logger.tcp.debug('Location update', {
        phoneNumber: data.phoneNumber,
        latitude: data.latitude,
        longitude: data.longitude,
        speed: data.speed,
      });
    });

    // Error handling
    this.server.on('error', (error) => {
      logger.error('Server error', {
        error: error.message,
        stack: error.stack,
      });
    });
  }

  startStatsLogger() {
    // Log statistics every 5 minutes
    setInterval(() => {
      const stats = this.server.getStats();
      const uptime = Date.now() - this.startTime.getTime();

      logger.info('Server statistics', {
        uptime: Math.floor(uptime / 1000) + 's',
        activeSessions: stats.activeSessions,
        activeDevices: stats.activeDevices,
        totalBytesReceived: stats.totalBytesReceived,
        totalBytesSent: stats.totalBytesSent,
        totalVideoFrames: stats.totalVideoFrames,
      });
    }, 5 * 60 * 1000); // 5 minutes
  }

  async stop() {
    logger.info('Stopping Jimi Video Receiver');

    if (this.server) {
      await this.server.stop();
    }

    logger.info('Jimi Video Receiver stopped');
  }
}

// Create application instance
const app = new JimiVideoReceiverApp();

// Handle process signals
process.on('SIGINT', async () => {
  logger.info('Received SIGINT signal');
  await app.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM signal');
  await app.stop();
  process.exit(0);
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', {
    error: error.message,
    stack: error.stack,
  });
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection', {
    reason,
    promise,
  });
  process.exit(1);
});

// Start application
app.start();

module.exports = app;
