const JT1078Parser = require('../src/protocol/jt1078-parser');
const JT1078Encoder = require('../src/protocol/jt1078-encoder');
const { MESSAGE_IDS } = require('../src/protocol/jt1078-constants');

const PHONE = '012345678901';

describe('escape / unescape', () => {
  test('round-trips 0x7E and 0x7D', () => {
    const raw = Buffer.from([0x01, 0x7e, 0x02, 0x7d, 0x03]);
    const escaped = JT1078Parser.escape(raw);
    expect(escaped.includes(0x7e)).toBe(false);
    expect(JT1078Parser.unescape(escaped)).toEqual(raw);
  });
});

describe('packet framing', () => {
  test('parses a heartbeat built by the encoder', () => {
    const pkt = JT1078Encoder.buildPacket(MESSAGE_IDS.TERMINAL_HEARTBEAT, PHONE, 7, Buffer.alloc(0));
    const [msg] = new JT1078Parser().addData(pkt);
    expect(msg.messageId).toBe(MESSAGE_IDS.TERMINAL_HEARTBEAT);
    expect(msg.sequenceNumber).toBe(7);
    expect(msg.body.type).toBe('heartbeat');
  });

  test('reassembles a packet split across TCP chunks', () => {
    const pkt = JT1078Encoder.buildPacket(MESSAGE_IDS.TERMINAL_HEARTBEAT, PHONE, 1, Buffer.alloc(0));
    const parser = new JT1078Parser();
    expect(parser.addData(pkt.slice(0, 5))).toHaveLength(0);
    expect(parser.addData(pkt.slice(5))).toHaveLength(1);
  });
});

describe('location report (0x0200)', () => {
  function locationBody({ status, lat, lon }) {
    const b = Buffer.alloc(28);
    b.writeUInt32BE(0, 0);            // alarm
    b.writeUInt32BE(status, 4);       // status
    b.writeUInt32BE(lat, 8);
    b.writeUInt32BE(lon, 12);
    b.writeUInt16BE(850, 16);         // altitude m
    b.writeUInt16BE(623, 18);         // 62.3 km/h
    b.writeUInt16BE(90, 20);          // heading
    Buffer.from([0x26, 0x12, 0x05, 0x14, 0x30, 0x00]).copy(b, 22); // 2026-12-05 14:30:00
    return b;
  }

  test('applies south/west sign from status bits', () => {
    const body = locationBody({ status: 0x02 | 0x04 | 0x08, lat: 19916681, lon: 43934493 });
    const pkt = JT1078Encoder.buildPacket(MESSAGE_IDS.LOCATION_REPORT, PHONE, 2, body);
    const [msg] = new JT1078Parser().addData(pkt);
    expect(msg.body.latitude).toBeCloseTo(-19.916681, 6);
    expect(msg.body.longitude).toBeCloseTo(-43.934493, 6);
    expect(msg.body.speed).toBeCloseTo(62.3);
    expect(msg.body.timestamp.getFullYear()).toBe(2026);
  });

  test('keeps north/east positive', () => {
    const body = locationBody({ status: 0x02, lat: 22543096, lon: 114057865 });
    const [msg] = new JT1078Parser().addData(
      JT1078Encoder.buildPacket(MESSAGE_IDS.LOCATION_REPORT, PHONE, 3, body));
    expect(msg.body.latitude).toBeCloseTo(22.543096, 6);
    expect(msg.body.longitude).toBeCloseTo(114.057865, 6);
  });
});
