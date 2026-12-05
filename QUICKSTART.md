# Quick Start Guide - Jimi Video Receiver

This guide will help you get the Jimi Video Receiver running in 5 minutes.

## Prerequisites

- Linux server (Ubuntu, Debian, CentOS, or RHEL)
- Root/sudo access
- Public IP or port forwarding configured
- Node.js 16+ (will be installed if not present)

## Installation Methods

### Option 1: Automated Installation (Recommended for Linux)

```bash
# Clone or copy the project to your server
cd /path/to/jimi_video_receiver

# Run the installation script
sudo chmod +x install.sh
sudo ./install.sh

# Edit configuration
sudo nano /etc/jimi-video-receiver/config.env

# Start the service
sudo systemctl start jimi-video-receiver

# Check status
sudo systemctl status jimi-video-receiver

# View logs
sudo journalctl -u jimi-video-receiver -f
```

### Option 2: Docker (Cross-Platform)

```bash
# Copy environment file
cp .env.example .env

# Edit configuration
nano .env

# Start with Docker Compose
docker-compose up -d

# View logs
docker-compose logs -f jimi-video-receiver
```

### Option 3: Manual Installation

```bash
# Install Node.js 18 (if not installed)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install dependencies
npm install --production

# Copy and edit configuration
cp .env.example .env
nano .env

# Create directories
sudo mkdir -p /var/lib/jimi-video/recordings
sudo mkdir -p /var/log/jimi-video-receiver

# Start the server
npm start
```

## Minimal Configuration

Edit `.env` or `/etc/jimi-video-receiver/config.env`:

```bash
# Required settings
TCP_PORT=21122
TCP_HOST=0.0.0.0
VIDEO_STORAGE_PATH=/var/lib/jimi-video/recordings
LOG_DIR=/var/log/jimi-video-receiver

# Optional (can use defaults)
LOG_LEVEL=info
MAX_CONNECTIONS=1000
REQUIRE_DEVICE_AUTH=true
```

## Configure Firewall

Allow port 21122 for incoming connections:

```bash
# Ubuntu/Debian (UFW)
sudo ufw allow 21122/tcp

# CentOS/RHEL (Firewalld)
sudo firewall-cmd --permanent --add-port=21122/tcp
sudo firewall-cmd --reload
```

## Configure Your Jimi Devices

### Method 1: Using Wifikit.apk App

1. Download and install Wifikit.apk on Android device
2. Connect to Jimi device via WiFi
3. Open Wifikit app
4. Go to **Server Settings**:
   - **Server IP**: `your-server-ip`
   - **Server Port**: `21122`
   - **Protocol**: `JT/T 1078`
5. Save and restart device

### Method 2: Using SMS Commands

Send SMS to device SIM card:

```
SERVER,<your-server-ip>,21122#
```

Example:
```
SERVER,192.168.1.100,21122#
```

### Method 3: Using Device Web Interface

Some devices have a web interface accessible via their WiFi:

1. Connect to device WiFi (password usually on device label)
2. Open browser: `http://192.168.10.1` or `http://192.168.1.1`
3. Login (default: admin/admin or admin/12345)
4. Navigate to **Server Settings**
5. Set server IP and port 21122
6. Save and reboot

## Verify It's Working

### Check Server Status

```bash
# Systemd
sudo systemctl status jimi-video-receiver

# Docker
docker-compose ps

# Manual
ps aux | grep node
```

### Check Logs

```bash
# Systemd
sudo journalctl -u jimi-video-receiver -f

# Docker
docker-compose logs -f jimi-video-receiver

# Manual
tail -f /var/log/jimi-video-receiver/jimi-video-*.log
```

### Check for Device Connections

```bash
# Monitor incoming connections
sudo netstat -an | grep 21122

# Or with ss
sudo ss -tn | grep 21122
```

### Expected Log Output

When a device connects successfully, you should see:

```
[TCP-Server] New connection { sessionId: '...', remoteAddress: '...' }
[TCP-Server] Device registered { phoneNumber: '...', terminalId: '...', model: 'JC450' }
[TCP-Server] Device authenticated { phoneNumber: '...' }
[Video-Handler] Recording started { deviceId: '...', channel: 1, filepath: '...' }
```

## Test Video Recording

1. Connect a Jimi device
2. Wait for authentication
3. Check video files:

```bash
# List recordings
ls -lh /var/lib/jimi-video/recordings/

# Check a specific device
ls -lh /var/lib/jimi-video/recordings/860123456789012/
```

4. Play a recording:

```bash
# Using FFmpeg
ffplay /var/lib/jimi-video/recordings/860123456789012/*.h264

# Using VLC
vlc /var/lib/jimi-video/recordings/860123456789012/*.h264
```

## Common Issues

### Port Already in Use

```bash
# Check what's using port 21122
sudo lsof -i :21122

# Kill the process or change port in configuration
```

### Permission Denied

```bash
# Fix permissions
sudo chown -R jimi:jimi /var/lib/jimi-video
sudo chown -R jimi:jimi /var/log/jimi-video-receiver

# Or for manual installation (replace 'your-user')
sudo chown -R your-user:your-user /var/lib/jimi-video
sudo chown -R your-user:your-user /var/log/jimi-video-receiver
```

### Devices Not Connecting

1. **Check firewall**: `sudo ufw status` or `sudo firewall-cmd --list-all`
2. **Check server is listening**: `sudo netstat -tlnp | grep 21122`
3. **Verify device configuration**: Double-check server IP and port
4. **Check network**: Ensure device has internet connectivity
5. **Router/NAT**: Verify port forwarding if behind router

### No Video Files Created

1. **Check device is authenticated**: Look for "Device authenticated" in logs
2. **Check storage path exists**: `ls -la /var/lib/jimi-video/recordings`
3. **Check permissions**: Ensure write permission on storage directory
4. **Check disk space**: `df -h`

## Next Steps

- **Monitor storage**: Set up automatic cleanup for old recordings
- **Database integration**: Connect to PostgreSQL for device data storage
- **RTMP streaming**: Enable real-time streaming (set `RTMP_ENABLED=true`)
- **Cloud upload**: Configure cloud storage for video backups
- **Scaling**: Deploy multiple instances with load balancer

## Get Help

- **View README**: Comprehensive documentation in `README.md`
- **Check logs**: Most issues can be diagnosed from logs
- **GitHub Issues**: Report bugs or ask questions
- **Issues**: https://github.com/claudiocastro25/jt1078-video-receiver/issues

## Quick Command Reference

```bash
# Service management
sudo systemctl start jimi-video-receiver
sudo systemctl stop jimi-video-receiver
sudo systemctl restart jimi-video-receiver
sudo systemctl status jimi-video-receiver

# Logs
sudo journalctl -u jimi-video-receiver -f
sudo journalctl -u jimi-video-receiver -n 100

# Docker
docker-compose up -d
docker-compose down
docker-compose logs -f
docker-compose restart

# Storage
du -sh /var/lib/jimi-video/recordings/*
find /var/lib/jimi-video/recordings -type f -name "*.h264"

# Network
sudo netstat -an | grep 21122
sudo ss -tn | grep 21122
```

That's it! Your Jimi Video Receiver is now ready to receive video streams from your devices.
