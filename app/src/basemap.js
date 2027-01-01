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

export function vectorBasemapSource(key, header) {
  return {
    type: "vector",
    url: `pmtiles://${key}`,
    minzoom: header.minZoom,
    maxzoom: header.maxZoom,
    attribution: "內政部國土測繪中心",
  };
}

export function lightBasemapLayers(sourceId) {
  return [
    {
      id: sourceId + "-county",
      type: "line",
      source: sourceId,
      "source-layer": "county",
      paint: { "line-color": "#6b5344", "line-width": 1.6 },
    },
    {
      id: sourceId + "-town",
      type: "line",
      source: sourceId,
      "source-layer": "town",
      minzoom: 9,
      paint: { "line-color": "#8a7362", "line-width": 1 },
    },
    {
      id: sourceId + "-village",
      type: "line",
      source: sourceId,
      "source-layer": "village",
      minzoom: 12,
      paint: { "line-color": "#b7a48c", "line-width": 0.7 },
    },
    {
      id: sourceId + "-roads",
      type: "line",
      source: sourceId,
      "source-layer": "roads",
      paint: {
        "line-color": "#7a3028",
        "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 10, 1.2, 14, 2.4],
      },
    },
  ];
}
