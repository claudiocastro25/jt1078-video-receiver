# Docker Deployment Guide

## ✅ Yes, It's Ready to Run in Docker!

The project is fully configured for Docker deployment with two options:

## Quick Start

### Option 1: Use the Start Script (Easiest)

```bash
chmod +x start-docker.sh
./start-docker.sh
```

The script will ask if you want:
1. **Full stack** (with PostgreSQL & Redis) - for production
2. **Standalone** (TCP server only) - for simple deployments

### Option 2: Manual Docker Compose

**Full Stack (Recommended):**
```bash
docker-compose up -d
```

**Standalone (No Database):**
```bash
docker-compose -f docker-compose.simple.yml up -d
```

## What Gets Installed

### Full Stack (`docker-compose.yml`)

Three containers:
- **jimi-video-receiver**: Main TCP server on port 21122
- **postgres**: PostgreSQL 15 (for device data storage)
- **redis**: Redis 7 (for caching)

### Standalone (`docker-compose.simple.yml`)

One container:
- **jimi-video-receiver**: TCP server only

## Configuration

All configuration is in the `docker-compose.yml` file. Key settings:

```yaml
environment:
  - TCP_PORT=21122                # Jimi device port
  - TCP_HOST=0.0.0.0             # Listen on all interfaces
  - MAX_CONNECTIONS=1000          # Max concurrent devices
  - VIDEO_STORAGE_PATH=/var/lib/jimi-video/recordings
  - LOG_LEVEL=info                # debug, info, warn, error
  - REQUIRE_DEVICE_AUTH=true      # Enable authentication
```

## Volumes (Persistent Storage)

Docker volumes are created automatically:

```bash
# Video recordings (persists across restarts)
jimi-video-recordings → /var/lib/jimi-video/recordings

# Logs (persists across restarts)
jimi-video-logs → /var/log/jimi-video-receiver

# Database (full stack only)
jimi-postgres-data → PostgreSQL data
jimi-redis-data → Redis data
```

## Port Mapping

| Container Port | Host Port | Purpose |
|---------------|-----------|---------|
| 21122 | 21122 | Jimi devices TCP connection |
| 1935 | 1935 | RTMP streaming (optional) |
| 5432 | 5432 | PostgreSQL (full stack) |
| 6379 | 6379 | Redis (full stack) |

## Common Commands

### Start/Stop

```bash
# Start (detached mode)
docker-compose up -d

# Stop
docker-compose down

# Restart
docker-compose restart

# Restart specific service
docker-compose restart jimi-video-receiver
```

### View Logs

```bash
# Follow all logs
docker-compose logs -f

# Follow specific service
docker-compose logs -f jimi-video-receiver

# Last 100 lines
docker-compose logs --tail=100 jimi-video-receiver

# Show timestamps
docker-compose logs -f -t jimi-video-receiver
```

### Check Status

```bash
# View running containers
docker-compose ps

# View container details
docker ps

# Check health
docker inspect jimi-video-receiver | grep -A 5 Health
```

### Access Container

```bash
# Execute bash in container
docker exec -it jimi-video-receiver sh

# View container logs
docker logs -f jimi-video-receiver

# Copy files from container
docker cp jimi-video-receiver:/var/lib/jimi-video/recordings ./local-recordings
```

### Manage Volumes

```bash
# List volumes
docker volume ls

# Inspect volume
docker volume inspect jimi-video-recordings

# View volume location
docker volume inspect jimi-video-recordings | grep Mountpoint

# Backup recordings
docker run --rm -v jimi-video-recordings:/data -v $(pwd):/backup alpine tar czf /backup/recordings-backup.tar.gz /data

# Remove volumes (⚠️ DELETES DATA)
docker-compose down -v
```

### Resource Usage

```bash
# View resource usage
docker stats jimi-video-receiver

# View all containers
docker stats

# Disk usage
docker system df
```

## Troubleshooting

### Container Won't Start

```bash
# Check logs for errors
docker-compose logs jimi-video-receiver

# Check if port is already in use
lsof -i :21122
# or
netstat -tlnp | grep 21122

# Rebuild container
docker-compose build --no-cache
docker-compose up -d
```

### No Video Files

```bash
# Check volume contents
docker exec jimi-video-receiver ls -la /var/lib/jimi-video/recordings

# Check permissions
docker exec jimi-video-receiver ls -la /var/lib/jimi-video/

# Check logs for errors
docker-compose logs -f jimi-video-receiver | grep -i error
```

### High Memory Usage

```bash
# Check memory usage
docker stats jimi-video-receiver

# Set memory limits in docker-compose.yml:
services:
  jimi-video-receiver:
    mem_limit: 2g
    mem_reservation: 1g
```

### Port Already in Use

```bash
# Find what's using port 21122
sudo lsof -i :21122

# Change port in docker-compose.yml:
ports:
  - "21123:21122"  # External:Internal
```

## Updating

### Update Application Code

```bash
# Pull latest changes (if from git)
git pull

# Rebuild and restart
docker-compose build
docker-compose up -d

# Or force recreate
docker-compose up -d --force-recreate --build
```

### Update Base Images

```bash
# Pull latest images
docker-compose pull

# Rebuild
docker-compose up -d --build
```

## Production Deployment

### Resource Limits

Edit `docker-compose.yml`:

```yaml
services:
  jimi-video-receiver:
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 2G
        reservations:
          cpus: '1'
          memory: 1G
```

### Restart Policy

Already configured:
```yaml
restart: unless-stopped  # Auto-restart on failure
```

### Logging Limits

Already configured:
```yaml
logging:
  driver: "json-file"
  options:
    max-size: "10m"   # Max 10MB per log file
    max-file: "3"     # Keep 3 log files
```

### Backup Strategy

```bash
# Backup recordings
docker run --rm \
  -v jimi-video-recordings:/data \
  -v $(pwd):/backup \
  alpine tar czf /backup/recordings-$(date +%Y%m%d).tar.gz /data

# Backup database (full stack)
docker exec jimi-postgres pg_dump -U postgres private_assistant > backup.sql
```

## Environment Variables

You can override any setting using environment variables:

```bash
# Create .env file
cat > .env << EOF
TCP_PORT=21122
LOG_LEVEL=debug
MAX_CONNECTIONS=2000
VIDEO_RETENTION_DAYS=60
EOF

# Start with custom settings
docker-compose up -d
```

## Health Checks

The container includes a health check:

```bash
# Check health status
docker inspect jimi-video-receiver --format='{{.State.Health.Status}}'

# View health check history
docker inspect jimi-video-receiver | grep -A 10 Health
```

## Network Configuration

### Expose to Internet

If you want devices to connect from the internet:

1. **Port forwarding**: Forward port 21122 on your router
2. **Firewall**: Allow incoming TCP on port 21122
3. **Dynamic DNS** (optional): Use a DDNS service for dynamic IPs

### Custom Network

```yaml
networks:
  jimi-network:
    driver: bridge
    ipam:
      config:
        - subnet: 172.20.0.0/16
```

## Security

### Change Default Passwords

For full stack deployment, change PostgreSQL password:

```yaml
environment:
  - POSTGRES_PASSWORD=your-secure-password-here
```

### Use Secrets (Docker Swarm)

```yaml
services:
  postgres:
    environment:
      - POSTGRES_PASSWORD_FILE=/run/secrets/db_password
    secrets:
      - db_password

secrets:
  db_password:
    file: ./secrets/db_password.txt
```

## Monitoring

### Prometheus Metrics (Optional)

You can add monitoring:

```yaml
services:
  prometheus:
    image: prom/prometheus
    ports:
      - "9090:9090"
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
```

### View Real-time Stats

```bash
# Install ctop (container top)
docker run --rm -ti \
  --name=ctop \
  --volume /var/run/docker.sock:/var/run/docker.sock:ro \
  quay.io/vektorlab/ctop:latest
```

## Complete Example

Here's a complete workflow:

```bash
# 1. Navigate to project
cd /path/to/jimi_video_receiver

# 2. Start services
docker-compose up -d

# 3. Check status
docker-compose ps

# 4. Follow logs
docker-compose logs -f jimi-video-receiver

# 5. Test connection
telnet localhost 21122

# 6. View recordings
docker exec jimi-video-receiver ls -lh /var/lib/jimi-video/recordings

# 7. Stop when done
docker-compose down
```

## Summary

✅ **Yes, the project is 100% ready to run in Docker!**

Just run:
```bash
docker-compose up -d
```

And you're ready to receive video streams from Jimi devices on port 21122!
