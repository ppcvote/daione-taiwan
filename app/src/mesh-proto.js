/** Minimal protobuf for the documented Meshtastic PhoneAPI.
 * Field numbers follow meshtastic/protobufs mesh.proto.
 * This file does not copy GPL client or firmware source.
 */

export const BROADCAST = 0xffffffff;
export const PORT_TEXT = 1;
export const PORT_POSITION = 3;

function concat(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function encodeVarint(value) {
  let n = Number(value) >>> 0;
  const out = [];
  while (n > 0x7f) {
    out.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  out.push(n);
  return Uint8Array.from(out);
}

function readVarint(bytes, start) {
  let shift = 0;
  let value = 0;
  let index = start;
  while (index < bytes.length) {
    const byte = bytes[index++];
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return [value >>> 0, index];
    shift += 7;
    if (shift > 35) throw new Error("varint 太長");
  }
  throw new Error("varint 不完整");
}

function tag(field, wire) {
  return encodeVarint((field << 3) | wire);
}

function varintField(field, value) {
  return concat([tag(field, 0), encodeVarint(value)]);
}

function bytesField(field, bytes) {
  return concat([tag(field, 2), encodeVarint(bytes.length), bytes]);
}

function fixed32Field(field, value) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
  return concat([tag(field, 5), bytes]);
}

function sfixed32Field(field, value) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value | 0, true);
  return concat([tag(field, 5), bytes]);
}

export function encodeWantConfig(id) {
  return varintField(3, id);
}

export function encodeHeartbeat(nonce) {
  return bytesField(7, varintField(1, nonce));
}

function encodeMeshPacket({ to = BROADCAST, port, payload, id, hopLimit = 3 }) {
  const data = concat([varintField(1, port), bytesField(2, payload)]);
  return concat([
    fixed32Field(2, to),
    bytesField(4, data),
    fixed32Field(6, id),
    varintField(9, hopLimit),
  ]);
}

export function encodeTextPacket(text, id) {
  const payload = new TextEncoder().encode(text);
  return bytesField(1, encodeMeshPacket({ port: PORT_TEXT, payload, id }));
}

export function encodePositionPacket({ lat, lon, time, id }) {
  const payload = concat([
    sfixed32Field(1, Math.round(lat * 1e7)),
    sfixed32Field(2, Math.round(lon * 1e7)),
    fixed32Field(4, time >>> 0),
    varintField(5, 1),
  ]);
  return bytesField(1, encodeMeshPacket({ port: PORT_POSITION, payload, id }));
}

export function decodeFields(bytes) {
  const fields = [];
  let index = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (index < bytes.length) {
    const [key, afterKey] = readVarint(bytes, index);
    index = afterKey;
    const field = key >>> 3;
    const wire = key & 7;
    if (wire === 0) {
      const [value, next] = readVarint(bytes, index);
      index = next;
      fields.push({ field, wire, value });
    } else if (wire === 2) {
      const [length, next] = readVarint(bytes, index);
      index = next;
      fields.push({ field, wire, bytes: bytes.slice(index, index + length) });
      index += length;
    } else if (wire === 5) {
      fields.push({
        field,
        wire,
        value: view.getUint32(index, true),
        signed: view.getInt32(index, true),
      });
      index += 4;
    } else if (wire === 1) {
      index += 8;
    } else {
      throw new Error("不支援的 protobuf 欄位");
    }
  }
  return fields;
}

function decodeData(bytes) {
  const out = { port: 0, payload: new Uint8Array() };
  for (const field of decodeFields(bytes)) {
    if (field.field === 1) out.port = field.value;
    if (field.field === 2 && field.bytes) out.payload = field.bytes;
  }
  return out;
}

function decodePosition(bytes) {
  const out = {};
  for (const field of decodeFields(bytes)) {
    if (field.field === 1) out.lat = field.signed * 1e-7;
    if (field.field === 2) out.lon = field.signed * 1e-7;
  }
  return out;
}

function decodeMeshPacket(bytes) {
  const out = { from: 0, to: 0, port: 0, text: "", position: null };
  for (const field of decodeFields(bytes)) {
    if (field.field === 1) out.from = field.value;
    if (field.field === 2) out.to = field.value;
    if (field.field === 4 && field.bytes) {
      const data = decodeData(field.bytes);
      out.port = data.port;
      if (data.port === PORT_TEXT) out.text = new TextDecoder().decode(data.payload);
      if (data.port === PORT_POSITION) out.position = decodePosition(data.payload);
    }
  }
  return out;
}

export function decodeFromRadio(bytes) {
  const out = { configCompleteId: 0, packet: null };
  if (!bytes?.length) return out;
  for (const field of decodeFields(bytes)) {
    if (field.field === 7) out.configCompleteId = field.value;
    if (field.field === 2 && field.bytes) out.packet = decodeMeshPacket(field.bytes);
  }
  return out;
}
