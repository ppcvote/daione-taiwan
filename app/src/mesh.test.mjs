import assert from "node:assert/strict";
import test from "node:test";
import { decodeFromRadio, encodePositionPacket, encodeTextPacket, encodeWantConfig } from "./mesh-proto.js";

test("want_config_id uses ToRadio field 3", () => {
  assert.deepEqual([...encodeWantConfig(69420)], [0x18, 0xac, 0x9e, 0x04]);
});

test("text packet round-trips through a FromRadio envelope", () => {
  const toradio = encodeTextPacket("平安", 42);
  // ToRadio.packet is field 1. Wrap the same MeshPacket bytes as FromRadio.packet field 2.
  const packet = toradio.slice(2);
  const fromRadio = Uint8Array.from([0x12, packet.length, ...packet]);
  const decoded = decodeFromRadio(fromRadio);
  assert.equal(decoded.packet.text, "平安");
  assert.equal(decoded.packet.port, 1);
});

test("position packet keeps latitude and longitude", () => {
  const toradio = encodePositionPacket({ lat: 25.033, lon: 121.5654, time: 1700000000, id: 7 });
  const packet = toradio.slice(2);
  const fromRadio = Uint8Array.from([0x12, packet.length, ...packet]);
  const decoded = decodeFromRadio(fromRadio);
  assert.equal(decoded.packet.port, 3);
  assert.ok(Math.abs(decoded.packet.position.lat - 25.033) < 1e-6);
  assert.ok(Math.abs(decoded.packet.position.lon - 121.5654) < 1e-6);
});
