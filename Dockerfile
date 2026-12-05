FROM node:18-alpine

# Install FFmpeg for video processing (optional)
RUN apk add --no-cache ffmpeg

# Create app directory
WORKDIR /usr/src/app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --omit=dev

# Copy application code
COPY . .

# Create directories for logs and video storage
RUN mkdir -p /var/log/jimi-video-receiver /var/lib/jimi-video/recordings

# Expose TCP port for Jimi devices
EXPOSE 21122

# Expose RTMP port (optional)
EXPOSE 1935

# Set environment variables
ENV NODE_ENV=production \
    TCP_PORT=21122 \
    LOG_DIR=/var/log/jimi-video-receiver \
    VIDEO_STORAGE_PATH=/var/lib/jimi-video/recordings

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD node -e "require('net').connect(process.env.TCP_PORT, '127.0.0.1').on('connect', () => process.exit(0)).on('error', () => process.exit(1))"

# Run application
CMD ["node", "src/index.js"]
