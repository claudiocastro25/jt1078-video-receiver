const logger = require('../utils/logger');
const {
  MESSAGE_IDS,
  PROTOCOL,
  DATA_TYPE,
  PACKET_TYPE,
} = require('./jt1078-constants');

/**
 * JT/T 1078 Protocol Parser
 * Handles parsing of JT/T 1078 protocol messages from Jimi devices
 */
class JT1078Parser {
  constructor() {
    this.buffer = Buffer.alloc(0);
  }

  /**
   * Escape/unescape protocol data
   * 0x7E -> 0x7D 0x02
   * 0x7D -> 0x7D 0x01
   */
  static escape(data) {
    const result = [];
    for (let i = 0; i < data.length; i++) {
      if (data[i] === PROTOCOL.HEADER_FLAG) {
        result.push(PROTOCOL.ESCAPE_FLAG, PROTOCOL.ESCAPE_7E);
      } else if (data[i] === PROTOCOL.ESCAPE_FLAG) {
        result.push(PROTOCOL.ESCAPE_FLAG, PROTOCOL.ESCAPE_7D);
      } else {
        result.push(data[i]);
      }
    }
    return Buffer.from(result);
  }

  static unescape(data) {
    const result = [];
    for (let i = 0; i < data.length; i++) {
      if (data[i] === PROTOCOL.ESCAPE_FLAG && i + 1 < data.length) {
        if (data[i + 1] === PROTOCOL.ESCAPE_7E) {
          result.push(PROTOCOL.HEADER_FLAG);
          i++;
        } else if (data[i + 1] === PROTOCOL.ESCAPE_7D) {
          result.push(PROTOCOL.ESCAPE_FLAG);
          i++;
        } else {
          result.push(data[i]);
        }
      } else {
        result.push(data[i]);
      }
    }
    return Buffer.from(result);
  }

  /**
   * Calculate checksum (XOR of all bytes)
   */
  static calculateChecksum(data) {
    let checksum = 0;
    for (let i = 0; i < data.length; i++) {
      checksum ^= data[i];
    }
    return checksum;
  }

  /**
   * Parse BCD encoded phone number
   */
  static parseBCD(buffer, offset, length) {
    let result = '';
    for (let i = 0; i < length; i++) {
      const byte = buffer[offset + i];
      const high = (byte >> 4) & 0x0F;
      const low = byte & 0x0F;
      if (high < 10) result += high.toString();
      if (low < 10) result += low.toString();
    }
    return result;
  }

  /**
   * Add data to buffer and try to parse messages
   */
  addData(data) {
    this.buffer = Buffer.concat([this.buffer, data]);
    return this.parseMessages();
  }

  /**
   * Parse all complete messages from buffer
   */
  parseMessages() {
    const messages = [];

    while (this.buffer.length > 0) {
      // Find start flag
      const startIndex = this.buffer.indexOf(PROTOCOL.HEADER_FLAG);
      if (startIndex === -1) {
        // No start flag found, clear buffer
        this.buffer = Buffer.alloc(0);
        break;
      }

      // Remove data before start flag
      if (startIndex > 0) {
        this.buffer = this.buffer.slice(startIndex);
      }

      // Need at least minimum packet length
      if (this.buffer.length < PROTOCOL.MIN_PACKET_LENGTH) {
        break;
      }

      // Find end flag (after start flag)
      const endIndex = this.buffer.indexOf(PROTOCOL.HEADER_FLAG, 1);
      if (endIndex === -1) {
        // No complete packet yet
        break;
      }

      // Extract packet (excluding flags)
      const rawPacket = this.buffer.slice(1, endIndex);

      // Remove this packet from buffer
      this.buffer = this.buffer.slice(endIndex + 1);

      // Unescape packet data
      const packet = JT1078Parser.unescape(rawPacket);

      // Validate minimum length
      if (packet.length < 11) {
        logger.protocol.warn('Packet too short, skipping', { length: packet.length });
        continue;
      }

      try {
        // Parse packet
        const message = this.parsePacket(packet);
        if (message) {
          messages.push(message);
        }
      } catch (error) {
        logger.protocol.error('Error parsing packet', { error: error.message });
      }
    }

    return messages;
  }

  /**
   * Parse a single packet
   */
  parsePacket(packet) {
    let offset = 0;

    // Message ID (2 bytes)
    const messageId = packet.readUInt16BE(offset);
    offset += 2;

    // Message properties (2 bytes)
    const properties = packet.readUInt16BE(offset);
    offset += 2;

    const messageLength = properties & 0x03FF;  // Bits 0-9
    const encryption = (properties >> 10) & 0x07; // Bits 10-12
    const fragmented = (properties >> 13) & 0x01; // Bit 13

    // Phone number (6 bytes BCD)
    const phoneNumber = JT1078Parser.parseBCD(packet, offset, 6);
    offset += 6;

    // Message sequence number (2 bytes)
    const sequenceNumber = packet.readUInt16BE(offset);
    offset += 2;

    // Fragmentation info (optional, 4 bytes)
    let fragmentInfo = null;
    if (fragmented) {
      fragmentInfo = {
        total: packet.readUInt16BE(offset),
        index: packet.readUInt16BE(offset + 2),
      };
      offset += 4;
    }

    // Message body
    const bodyLength = messageLength;
    const body = packet.slice(offset, offset + bodyLength);
    offset += bodyLength;

    // Checksum (1 byte)
    const checksum = packet[offset];

    // Verify checksum (checksum of everything except the checksum byte)
    const calculatedChecksum = JT1078Parser.calculateChecksum(packet.slice(0, offset));
    if (checksum !== calculatedChecksum) {
      logger.protocol.warn('Checksum mismatch', {
        expected: checksum,
        calculated: calculatedChecksum,
      });
      // Continue anyway, some devices may have incorrect checksums
    }

    // Parse message body based on message ID
    const parsedBody = this.parseMessageBody(messageId, body);

    return {
      messageId,
      messageIdHex: '0x' + messageId.toString(16).toUpperCase(),
      phoneNumber,
      sequenceNumber,
      encryption,
      fragmented: fragmented === 1,
      fragmentInfo,
      body: parsedBody,
      rawBody: body,
      timestamp: Date.now(),
    };
  }

  /**
   * Parse message body based on message ID
   */
  parseMessageBody(messageId, body) {
    switch (messageId) {
      case MESSAGE_IDS.TERMINAL_REGISTER:
        return this.parseRegisterMessage(body);

      case MESSAGE_IDS.TERMINAL_AUTH:
        return this.parseAuthMessage(body);

      case MESSAGE_IDS.TERMINAL_HEARTBEAT:
        return { type: 'heartbeat' };

      case MESSAGE_IDS.LOCATION_REPORT:
        return this.parseLocationReport(body);

      case MESSAGE_IDS.VIDEO_STREAM_DATA:
        return this.parseVideoStreamData(body);

      default:
        return { type: 'unknown', data: body };
    }
  }

  /**
   * Parse terminal registration message
   */
  parseRegisterMessage(body) {
    let offset = 0;

    const provinceId = body.readUInt16BE(offset);
    offset += 2;

    const cityId = body.readUInt16BE(offset);
    offset += 2;

    const manufacturerId = body.slice(offset, offset + 5).toString('ascii').trim();
    offset += 5;

    const terminalModel = body.slice(offset, offset + 20).toString('ascii').trim();
    offset += 20;

    const terminalId = body.slice(offset, offset + 7).toString('ascii').trim();
    offset += 7;

    const licensePlateColor = body[offset];
    offset += 1;

    const licensePlate = body.slice(offset).toString('utf8').trim();

    return {
      type: 'register',
      provinceId,
      cityId,
      manufacturerId,
      terminalModel,
      terminalId,
      licensePlateColor,
      licensePlate,
    };
  }

  /**
   * Parse authentication message
   */
  parseAuthMessage(body) {
    return {
      type: 'auth',
      authCode: body.toString('ascii').trim(),
    };
  }

  /**
   * Parse location report message
   */
  parseLocationReport(body) {
    let offset = 0;

    const alarmFlag = body.readUInt32BE(offset);
    offset += 4;

    const status = body.readUInt32BE(offset);
    offset += 4;

    // JT/T 808: status bit 2 = south latitude, bit 3 = west longitude
    const latSign = (status & 0x04) ? -1 : 1;
    const lonSign = (status & 0x08) ? -1 : 1;

    const latitude = latSign * body.readUInt32BE(offset) / 1000000;
    offset += 4;

    const longitude = lonSign * body.readUInt32BE(offset) / 1000000;
    offset += 4;

    const altitude = body.readUInt16BE(offset);
    offset += 2;

    const speed = body.readUInt16BE(offset) / 10; // km/h
    offset += 2;

    const direction = body.readUInt16BE(offset);
    offset += 2;

    const timestamp = body.slice(offset, offset + 6);
    offset += 6;

    // Parse BCD timestamp: YY MM DD HH mm SS
    const year = 2000 + parseInt(timestamp[0].toString(16));
    const month = parseInt(timestamp[1].toString(16));
    const day = parseInt(timestamp[2].toString(16));
    const hour = parseInt(timestamp[3].toString(16));
    const minute = parseInt(timestamp[4].toString(16));
    const second = parseInt(timestamp[5].toString(16));

    return {
      type: 'location',
      alarmFlag,
      status,
      latitude,
      longitude,
      altitude,
      speed,
      direction,
      timestamp: new Date(year, month - 1, day, hour, minute, second),
    };
  }

  /**
   * Parse video stream data packet
   */
  parseVideoStreamData(body) {
    if (body.length < 16) {
      return { type: 'video', error: 'Packet too short' };
    }

    let offset = 0;

    // SIM card number (6 bytes BCD)
    const simNumber = JT1078Parser.parseBCD(body, offset, 6);
    offset += 6;

    // Logical channel number
    const channelNumber = body[offset];
    offset += 1;

    // Data type (video/audio frame type)
    const dataType = body[offset];
    offset += 1;

    // Stream type and packet type
    const streamByte = body[offset];
    const streamType = (streamByte >> 4) & 0x0F;
    const packetType = streamByte & 0x0F;
    offset += 1;

    // Timestamp (8 bytes, milliseconds since 1970-01-01)
    const timestamp = Number(body.readBigUInt64BE(offset));
    offset += 8;

    // Last I-frame interval (2 bytes, only for I-frames)
    const lastIFrameInterval = body.readUInt16BE(offset);
    offset += 2;

    // Last frame interval (2 bytes, only for I-frames)
    const lastFrameInterval = body.readUInt16BE(offset);
    offset += 2;

    // Data body length (2 bytes)
    const dataLength = body.readUInt16BE(offset);
    offset += 2;

    // Actual video/audio data
    const data = body.slice(offset, offset + dataLength);

    return {
      type: 'video',
      simNumber,
      channelNumber,
      dataType,
      dataTypeName: this.getDataTypeName(dataType),
      streamType,
      packetType,
      packetTypeName: this.getPacketTypeName(packetType),
      timestamp: new Date(timestamp),
      lastIFrameInterval,
      lastFrameInterval,
      dataLength,
      data,
    };
  }

  /**
   * Get human-readable data type name
   */
  getDataTypeName(dataType) {
    const types = {
      [DATA_TYPE.VIDEO_I_FRAME]: 'Video I-Frame',
      [DATA_TYPE.VIDEO_P_FRAME]: 'Video P-Frame',
      [DATA_TYPE.VIDEO_B_FRAME]: 'Video B-Frame',
      [DATA_TYPE.AUDIO_FRAME]: 'Audio Frame',
      [DATA_TYPE.TRANSPARENT_DATA]: 'Transparent Data',
    };
    return types[dataType] || 'Unknown';
  }

  /**
   * Get human-readable packet type name
   */
  getPacketTypeName(packetType) {
    const types = {
      [PACKET_TYPE.ATOMIC_PACKET]: 'Atomic',
      [PACKET_TYPE.FIRST_PACKET]: 'First',
      [PACKET_TYPE.LAST_PACKET]: 'Last',
      [PACKET_TYPE.MIDDLE_PACKET]: 'Middle',
    };
    return types[packetType] || 'Unknown';
  }

  /**
   * Reset parser buffer
   */
  reset() {
    this.buffer = Buffer.alloc(0);
  }
}

module.exports = JT1078Parser;
