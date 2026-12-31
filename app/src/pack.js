/** Decode compact official point packs back into the record shape the map uses. */

export function decodePack(payload) {
  if (!payload || payload.enc !== "col-delta-1e6") return payload;
  const records = [];
  let x = 0;
  let y = 0;
  const keys = Object.keys(payload).filter((key) => !["v", "enc", "count", "x", "y"].includes(key));
  for (let i = 0; i < payload.count; i += 1) {
    const rec = {};
    for (const key of keys) {
      const value = payload[key][i];
      if (value !== "" && value != null) rec[key] = value;
    }
    if (payload.x[i] == null || payload.y[i] == null) {
      rec.x = null;
      rec.y = null;
    } else {
      x += payload.x[i];
      y += payload.y[i];
      rec.x = x / 1_000_000;
      rec.y = y / 1_000_000;
    }
    records.push(rec);
  }
  return { records, count: records.length, enc: payload.enc };
}

export async function gunzipBytes(buffer) {
  if (typeof DecompressionStream !== "function") {
    throw new Error("這個瀏覽器不能解開壓縮資料包");
  }
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

function isGzip(buffer) {
  const bytes = new Uint8Array(buffer);
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export async function decodePackBytes(path, buffer) {
  const packed = path.endsWith(".pgz") || path.endsWith(".gz") || isGzip(buffer);
  const raw = packed && isGzip(buffer) ? await gunzipBytes(buffer) : buffer;
  const payload = JSON.parse(new TextDecoder().decode(raw));
  return decodePack(payload);
}
