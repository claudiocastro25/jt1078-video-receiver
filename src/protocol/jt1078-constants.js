/**
 * JT/T 1078 Protocol Constants
 * Chinese Ministry of Transport - Video Communication Protocol for Vehicles
 */

// Message IDs for JT/T 1078
const MESSAGE_IDS = {
  // Terminal -> Platform
  TERMINAL_REGISTER: 0x0100,                    // Terminal registration
  TERMINAL_AUTH: 0x0102,                        // Terminal authentication
  TERMINAL_HEARTBEAT: 0x0002,                   // Terminal heartbeat
  TERMINAL_UNREGISTER: 0x0003,                  // Terminal unregister
  LOCATION_REPORT: 0x0200,                      // Location information report

  // Video specific messages
  VIDEO_LIVE_REQUEST_RESPONSE: 0x1205,          // Response to live video request
  VIDEO_PLAYBACK_REQUEST_RESPONSE: 0x1206,      // Response to playback request
  VIDEO_UPLOAD_START: 0x1210,                   // Video upload start notification
  VIDEO_UPLOAD_COMPLETE: 0x1211,                // Video upload complete notification
  VIDEO_STREAM_DATA: 0x30316364,                // Video stream data packet marker

  // Platform -> Terminal
  PLATFORM_REGISTER_RESPONSE: 0x8100,           // Platform registration response
  PLATFORM_HEARTBEAT_RESPONSE: 0x8001,          // Platform heartbeat response
  PLATFORM_GENERAL_RESPONSE: 0x8001,            // General platform response
  PLATFORM_VIDEO_LIVE_REQUEST: 0x9101,          // Platform requests live video
  PLATFORM_VIDEO_PLAYBACK_REQUEST: 0x9201,      // Platform requests playback
  PLATFORM_VIDEO_UPLOAD_CONTROL: 0x9205,        // Platform controls video upload
};

// Registration result codes
const REGISTER_RESULT = {
  SUCCESS: 0,
  VEHICLE_ALREADY_REGISTERED: 1,
  NO_VEHICLE_IN_DATABASE: 2,
  TERMINAL_ALREADY_REGISTERED: 3,
  NO_TERMINAL_IN_DATABASE: 4,
};

// Message response results
const RESPONSE_RESULT = {
  SUCCESS: 0,
  FAILURE: 1,
  MESSAGE_ERROR: 2,
  NOT_SUPPORTED: 3,
  ALARM_CONFIRMED: 4,
};

// Video encoding formats
const VIDEO_ENCODING = {
  AUDIO_G711A: 0,
  AUDIO_G711U: 1,
  AUDIO_G726: 2,
  AUDIO_G729: 3,
  AUDIO_AAC: 4,
  VIDEO_H264: 98,
  VIDEO_H265: 99,
};

// Video stream types
const STREAM_TYPE = {
  MAIN_STREAM: 0,        // Main stream (high quality)
  SUB_STREAM: 1,         // Sub stream (low quality)
};

// Video storage types
const STORAGE_TYPE = {
  ALL_AUDIO_VIDEO: 0,    // All audio and video
  AUDIO_ONLY: 1,         // Audio only
  VIDEO_ONLY: 2,         // Video only
  AV_OR: 3,              // Audio or video
};

// Data types in JT/T 1078 frames
const DATA_TYPE = {
  VIDEO_I_FRAME: 0x00,   // Video I-frame
  VIDEO_P_FRAME: 0x01,   // Video P-frame
  VIDEO_B_FRAME: 0x02,   // Video B-frame
  AUDIO_FRAME: 0x03,     // Audio frame
  TRANSPARENT_DATA: 0x04, // Transparent transmission
};

// Packet types
const PACKET_TYPE = {
  ATOMIC_PACKET: 0b00,   // Atomic packet (complete)
  FIRST_PACKET: 0b01,    // First packet of fragmented data
  LAST_PACKET: 0b10,     // Last packet of fragmented data
  MIDDLE_PACKET: 0b11,   // Middle packet of fragmented data
};

// Channel numbers
const CHANNEL = {
  CHANNEL_1: 1,  // Front camera
  CHANNEL_2: 2,  // Cabin camera
  CHANNEL_3: 3,  // Additional camera 1
  CHANNEL_4: 4,  // Additional camera 2
};

// Message encryption
const ENCRYPTION = {
  NONE: 0b000,
  RSA: 0b001,
};

// Protocol constants
const PROTOCOL = {
  HEADER_FLAG: 0x7E,              // Start/End flag byte
  ESCAPE_FLAG: 0x7D,              // Escape flag
  ESCAPE_7E: 0x02,                // 0x7E escaped to 0x7D 0x02
  ESCAPE_7D: 0x01,                // 0x7D escaped to 0x7D 0x01
  MIN_PACKET_LENGTH: 12,          // Minimum packet length (header + checksum + flags)
  MAX_PACKET_LENGTH: 1024 * 1024, // Maximum packet length (1MB)
};

// Device models supported
const DEVICE_MODELS = {
  JC450: 'JC450',
  JC181: 'JC181',
  JC371: 'JC371',
  JC120: 'JC120',
  JC400: 'JC400',
  JC261: 'JC261',
};

module.exports = {
  MESSAGE_IDS,
  REGISTER_RESULT,
  RESPONSE_RESULT,
  VIDEO_ENCODING,
  STREAM_TYPE,
  STORAGE_TYPE,
  DATA_TYPE,
  PACKET_TYPE,
  CHANNEL,
  ENCRYPTION,
  PROTOCOL,
  DEVICE_MODELS,
};
