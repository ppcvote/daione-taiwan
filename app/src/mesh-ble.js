/** Web Bluetooth client for a Meshtastic node.
 * UUIDs and the drain loop follow the published PhoneAPI BLE notes.
 */
import {
  decodeFromRadio,
  encodeHeartbeat,
  encodePositionPacket,
  encodeTextPacket,
  encodeWantConfig,
} from "./mesh-proto.js";

export const MESH_SERVICE = "6ba1b218-15a8-461f-9fa8-5dcae273eafd";
const FROMRADIO = "2c55e69e-4993-11ed-b878-0242ac120002";
const TORADIO = "f75c76d2-129e-4dad-a1dd-7866124401e7";
const FROMNUM = "ed9da18c-a800-4f66-a670-aa7547e34453";

export function bluetoothSupport() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
  if (ios) {
    return { ok: false, reason: "iPhone 和 iPad 的瀏覽器沒有網頁藍牙。這個實驗功能只在 Android 的 Chrome，或電腦上的 Chrome 可用。" };
  }
  if (!navigator.bluetooth) {
    return { ok: false, reason: "這個瀏覽器沒有網頁藍牙。請改用 Android 的 Chrome，或電腦上的 Chrome。" };
  }
  return { ok: true, reason: "" };
}

function bytesOf(view) {
  if (!view) return new Uint8Array();
  if (view instanceof Uint8Array) return view;
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

export async function connectMeshtastic(onEvent) {
  const support = bluetoothSupport();
  if (!support.ok) throw new Error(support.reason);
  const device = await navigator.bluetooth.requestDevice({
    filters: [{ services: [MESH_SERVICE] }],
  });
  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(MESH_SERVICE);
  const fromRadio = await service.getCharacteristic(FROMRADIO);
  const toRadio = await service.getCharacteristic(TORADIO);
  const fromNum = await service.getCharacteristic(FROMNUM);
  let draining = false;
  let again = false;
  let packetId = (Date.now() & 0x7fffffff) || 1;

  async function write(bytes) {
    await toRadio.writeValue(bytes);
  }

  async function drain() {
    if (draining) {
      again = true;
      return;
    }
    draining = true;
    try {
      do {
        again = false;
        for (let i = 0; i < 64; i += 1) {
          const value = bytesOf(await fromRadio.readValue());
          if (!value.length) break;
          onEvent?.(decodeFromRadio(value));
        }
      } while (again);
    } finally {
      draining = false;
    }
  }

  fromNum.addEventListener("characteristicvaluechanged", () => {
    drain().catch((err) => onEvent?.({ error: err.message || String(err) }));
  });
  await fromNum.startNotifications();

  async function waitForConfig(nonce) {
    const started = Date.now();
    let done = false;
    const previous = onEvent;
    const seen = [];
    const watch = (event) => {
      seen.push(event);
      previous?.(event);
      if (event?.configCompleteId === nonce) done = true;
    };
    // Drain uses the outer onEvent. Poll until the matching complete id arrives.
    while (!done && Date.now() - started < 20000) {
      const value = bytesOf(await fromRadio.readValue());
      if (!value.length) {
        await new Promise((resolve) => setTimeout(resolve, 120));
        continue;
      }
      const decoded = decodeFromRadio(value);
      watch(decoded);
    }
    if (!done) throw new Error("節點沒有完成設定交接。請靠近後再連一次。");
  }

  const stage1 = 69420;
  await write(encodeWantConfig(stage1));
  await waitForConfig(stage1);
  await write(encodeHeartbeat(1));
  const stage2 = 69421;
  await write(encodeWantConfig(stage2));
  await waitForConfig(stage2);
  await drain();

  return {
    name: device.name || "Meshtastic 節點",
    async sendText(text) {
      packetId = (packetId + 1) >>> 0 || 1;
      await write(encodeTextPacket(text, packetId));
    },
    async sendPosition(lat, lon) {
      packetId = (packetId + 1) >>> 0 || 1;
      await write(encodePositionPacket({ lat, lon, time: Math.floor(Date.now() / 1000), id: packetId }));
    },
    disconnect() {
      try { device.gatt.disconnect(); } catch { /* already closed */ }
    },
  };
}
