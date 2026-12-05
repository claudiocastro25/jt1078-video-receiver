require('dotenv').config();

module.exports = {
  server: {
    tcp: {
      port: parseInt(process.env.TCP_PORT) || 21122,
      host: process.env.TCP_HOST || '0.0.0.0',
      maxConnections: parseInt(process.env.MAX_CONNECTIONS) || 1000,
      bufferSize: parseInt(process.env.BUFFER_SIZE) || 8192,
      socketTimeout: parseInt(process.env.SOCKET_TIMEOUT) || 300000, // 5 minutes
    },
    rtmp: {
      enabled: process.env.RTMP_ENABLED === 'true',
      port: parseInt(process.env.RTMP_PORT) || 1935,
      chunkSize: parseInt(process.env.RTMP_CHUNK_SIZE) || 4096,
    },
    workerThreads: parseInt(process.env.WORKER_THREADS) || 4,
  },

  storage: {
    videoPath: process.env.VIDEO_STORAGE_PATH || '/var/lib/jimi-video/recordings',
    retentionDays: parseInt(process.env.VIDEO_RETENTION_DAYS) || 30,
    maxStorageGB: parseInt(process.env.MAX_STORAGE_GB) || 500,
  },

  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'private_assistant',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  },

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB) || 0,
    retryStrategy: (times) => {
      return Math.min(times * 50, 2000);
    },
  },

  logging: {
    level: process.env.LOG_LEVEL || 'info',
    dir: process.env.LOG_DIR || './logs',
    maxFiles: '30d',
    maxSize: '20m',
  },

  auth: {
    requireAuth: process.env.REQUIRE_DEVICE_AUTH === 'true',
    allowedImeiPrefix: process.env.ALLOWED_IMEI_PREFIX || '',
  },

  video: {
    format: process.env.VIDEO_FORMAT || 'mp4',
    codec: process.env.VIDEO_CODEC || 'h264',
    enableTranscoding: process.env.ENABLE_TRANSCODING === 'true',
    targetBitrate: process.env.TARGET_BITRATE || '2000k',
    targetResolution: process.env.TARGET_RESOLUTION || '1280x720',
  },

  cloud: {
    uploadEnabled: process.env.CLOUD_UPLOAD_ENABLED === 'true',
    bucket: process.env.CLOUD_UPLOAD_BUCKET || '',
    region: process.env.CLOUD_UPLOAD_REGION || '',
  },

  alerts: {
    onConnection: process.env.ALERT_ON_CONNECTION === 'true',
    onDisconnection: process.env.ALERT_ON_DISCONNECTION === 'true',
    onError: process.env.ALERT_ON_ERROR === 'true',
  },
};
