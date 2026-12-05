#!/bin/bash

# Quick start script for Jimi Video Receiver with Docker

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Jimi Video Receiver - Docker Start${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo -e "${YELLOW}Docker is not running. Please start Docker first.${NC}"
    exit 1
fi

# Ask which version to start
echo -e "${YELLOW}Which version do you want to start?${NC}"
echo "1) Full stack (with PostgreSQL & Redis)"
echo "2) Standalone (TCP server only)"
echo ""
read -p "Enter choice (1 or 2): " choice

case $choice in
    1)
        echo -e "${GREEN}Starting full stack...${NC}"
        docker-compose up -d
        echo ""
        echo -e "${GREEN}Services started:${NC}"
        docker-compose ps
        echo ""
        echo -e "${GREEN}View logs:${NC} docker-compose logs -f jimi-video-receiver"
        ;;
    2)
        echo -e "${GREEN}Starting standalone...${NC}"
        docker-compose -f docker-compose.simple.yml up -d
        echo ""
        echo -e "${GREEN}Service started:${NC}"
        docker-compose -f docker-compose.simple.yml ps
        echo ""
        echo -e "${GREEN}View logs:${NC} docker-compose -f docker-compose.simple.yml logs -f"
        ;;
    *)
        echo -e "${YELLOW}Invalid choice${NC}"
        exit 1
        ;;
esac

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Server Information${NC}"
echo -e "${GREEN}========================================${NC}"
echo -e "TCP Port: ${YELLOW}21122${NC}"
echo -e "Status: ${GREEN}Running${NC}"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo "1. Configure your Jimi devices to connect to this server"
echo "2. Server IP: $(hostname -I | awk '{print $1}') or your public IP"
echo "3. Port: 21122"
echo ""
echo -e "${YELLOW}Useful commands:${NC}"
echo "  Stop:     docker-compose down"
echo "  Restart:  docker-compose restart"
echo "  Logs:     docker-compose logs -f jimi-video-receiver"
echo "  Status:   docker-compose ps"
echo ""
