import { PMTiles, Protocol } from "pmtiles";

let maplibregl = null;

async function loadMapLibre() {
  if (!maplibregl) {
    const mod = await import("maplibre-gl");
    maplibregl = mod.default;
  }
  return maplibregl;
}

class BufferSource {
  constructor(key, buffer) {
    this.key = key;
    this.buffer = buffer;
  }
  getKey() {
    return this.key;
  }
  async getBytes(offset, length) {
    return { data: this.buffer.slice(offset, offset + length) };
  }
}

const protocol = new Protocol();
let protocolReady = false;

async function ensureProtocol() {
  if (protocolReady) return;
  const libre = await loadMapLibre();
  libre.addProtocol("pmtiles", protocol.tile);
  protocolReady = true;
}

export async function loadPmtiles(key, buffer) {
  await ensureProtocol();
  const archive = new PMTiles(new BufferSource(key, buffer));
  protocol.add(archive);
  return archive.getHeader();
}

export function basemapSource(key, header) {
  return {
    type: "raster",
    url: `pmtiles://${key}`,
    tileSize: 256,
    minzoom: header.minZoom,
    maxzoom: header.maxZoom,
    attribution: "內政部國土測繪中心",
  };
}
