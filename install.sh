#!/bin/bash

# Jimi Video Receiver - Installation Script for Linux
# Compatible with Ubuntu, Debian, CentOS, and RHEL

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
APP_NAME="jimi-video-receiver"
APP_DIR="/opt/${APP_NAME}"
USER_NAME="jimi"
VIDEO_DIR="/var/lib/jimi-video/recordings"
LOG_DIR="/var/log/jimi-video-receiver"
CONFIG_DIR="/etc/jimi-video-receiver"

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Jimi Video Receiver Installation${NC}"
echo -e "${GREEN}========================================${NC}"

# Check if running as root
if [ "$EUID" -ne 0 ]; then
  echo -e "${RED}Please run as root (use sudo)${NC}"
  exit 1
fi

# Detect Linux distribution
if [ -f /etc/os-release ]; then
    . /etc/os-release
    OS=$ID
    VER=$VERSION_ID
else
    echo -e "${RED}Cannot detect Linux distribution${NC}"
    exit 1
fi

echo -e "${YELLOW}Detected OS: ${OS} ${VER}${NC}"

# Install Node.js if not present
echo -e "${YELLOW}Checking Node.js installation...${NC}"
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}Installing Node.js...${NC}"

    if [[ "$OS" == "ubuntu" ]] || [[ "$OS" == "debian" ]]; then
        curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
        apt-get install -y nodejs
    elif [[ "$OS" == "centos" ]] || [[ "$OS" == "rhel" ]]; then
        curl -fsSL https://rpm.nodesource.com/setup_18.x | bash -
        yum install -y nodejs
    else
        echo -e "${RED}Unsupported OS for automatic Node.js installation${NC}"
        echo -e "${YELLOW}Please install Node.js 16+ manually and run this script again${NC}"
        exit 1
    fi
else
    NODE_VERSION=$(node -v)
    echo -e "${GREEN}Node.js already installed: ${NODE_VERSION}${NC}"
fi

# Create system user
echo -e "${YELLOW}Creating system user ${USER_NAME}...${NC}"
if id "$USER_NAME" &>/dev/null; then
    echo -e "${GREEN}User ${USER_NAME} already exists${NC}"
else
    useradd -r -s /bin/false $USER_NAME
    echo -e "${GREEN}User ${USER_NAME} created${NC}"
fi

# Create directories
echo -e "${YELLOW}Creating directories...${NC}"
mkdir -p $APP_DIR
mkdir -p $VIDEO_DIR
mkdir -p $LOG_DIR
mkdir -p $CONFIG_DIR

# Copy application files
echo -e "${YELLOW}Copying application files...${NC}"
cp -r . $APP_DIR/
cd $APP_DIR

# Install dependencies
echo -e "${YELLOW}Installing dependencies...${NC}"
sudo -u $USER_NAME npm install --production

# Setup environment configuration
echo -e "${YELLOW}Setting up configuration...${NC}"
if [ ! -f "$CONFIG_DIR/config.env" ]; then
    cp .env.example $CONFIG_DIR/config.env
    echo -e "${GREEN}Configuration file created at $CONFIG_DIR/config.env${NC}"
    echo -e "${YELLOW}Please edit $CONFIG_DIR/config.env with your settings${NC}"
else
    echo -e "${GREEN}Configuration file already exists${NC}"
fi

# Set permissions
echo -e "${YELLOW}Setting permissions...${NC}"
chown -R $USER_NAME:$USER_NAME $APP_DIR
chown -R $USER_NAME:$USER_NAME $VIDEO_DIR
chown -R $USER_NAME:$USER_NAME $LOG_DIR
chown -R root:$USER_NAME $CONFIG_DIR
chmod 750 $CONFIG_DIR
chmod 640 $CONFIG_DIR/config.env

# Install systemd service
echo -e "${YELLOW}Installing systemd service...${NC}"
cp systemd/jimi-video-receiver.service /etc/systemd/system/
systemctl daemon-reload

# Configure firewall
echo -e "${YELLOW}Configuring firewall...${NC}"
if command -v ufw &> /dev/null; then
    # UFW (Ubuntu/Debian)
    ufw allow 21122/tcp
    echo -e "${GREEN}UFW rule added for port 21122${NC}"
elif command -v firewall-cmd &> /dev/null; then
    # Firewalld (CentOS/RHEL)
    firewall-cmd --permanent --add-port=21122/tcp
    firewall-cmd --reload
    echo -e "${GREEN}Firewalld rule added for port 21122${NC}"
else
    echo -e "${YELLOW}No firewall detected. Please manually open port 21122/tcp${NC}"
fi

# Enable and start service
echo -e "${YELLOW}Do you want to start the service now? (y/n)${NC}"
read -r START_NOW

if [[ $START_NOW == "y" || $START_NOW == "Y" ]]; then
    systemctl enable $APP_NAME
    systemctl start $APP_NAME

    sleep 2

    if systemctl is-active --quiet $APP_NAME; then
        echo -e "${GREEN}Service started successfully!${NC}"
    else
        echo -e "${RED}Service failed to start. Check logs with: journalctl -u $APP_NAME -n 50${NC}"
    fi
else
    echo -e "${YELLOW}Service not started. Enable and start with:${NC}"
    echo -e "  sudo systemctl enable $APP_NAME"
    echo -e "  sudo systemctl start $APP_NAME"
fi

# Print summary
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Installation Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${YELLOW}Important Information:${NC}"
echo -e "  Application directory: ${APP_DIR}"
echo -e "  Video storage: ${VIDEO_DIR}"
echo -e "  Log directory: ${LOG_DIR}"
echo -e "  Configuration: ${CONFIG_DIR}/config.env"
echo -e "  TCP Port: 21122"
echo ""
echo -e "${YELLOW}Next Steps:${NC}"
echo -e "  1. Edit configuration: sudo nano ${CONFIG_DIR}/config.env"
echo -e "  2. Start service: sudo systemctl start ${APP_NAME}"
echo -e "  3. Check status: sudo systemctl status ${APP_NAME}"
echo -e "  4. View logs: sudo journalctl -u ${APP_NAME} -f"
echo -e "  5. Configure your Jimi devices to connect to this server on port 21122"
echo ""
echo -e "${YELLOW}Useful Commands:${NC}"
echo -e "  Start:   sudo systemctl start ${APP_NAME}"
echo -e "  Stop:    sudo systemctl stop ${APP_NAME}"
echo -e "  Restart: sudo systemctl restart ${APP_NAME}"
echo -e "  Status:  sudo systemctl status ${APP_NAME}"
echo -e "  Logs:    sudo journalctl -u ${APP_NAME} -f"
echo ""
echo -e "${GREEN}Server is ready to receive video streams from Jimi devices!${NC}"
