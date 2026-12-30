const R = 6371000;

export function haversine(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearing(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export function bearingLabel(deg) {
  const dirs = ["北", "東北", "東", "東南", "南", "西南", "西", "西北"];
  return dirs[Math.round(deg / 45) % 8];
}

export function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters)} 公尺`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} 公里`;
}

function recLat(record) {
  return record?.lat ?? record?.y;
}

function recLon(record) {
  return record?.lon ?? record?.x;
}

function recCounty(record) {
  return record?.county ?? record?.c ?? "";
}

export function nearest(records, lat, lon, limit = 20) {
  return records
    .filter((r) => Number.isFinite(recLat(r)) && Number.isFinite(recLon(r)))
    .map((r) => {
      const meters = haversine(lat, lon, recLat(r), recLon(r));
      const dir = bearing(lat, lon, recLat(r), recLon(r));
      return { ...r, lat: recLat(r), lon: recLon(r), meters, dir, dirLabel: bearingLabel(dir) };
    })
    .sort((a, b) => a.meters - b.meters)
    .slice(0, limit);
}

function ringContains(ring, lon, lat) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonContains(coords, lon, lat) {
  if (!coords?.length || !ringContains(coords[0], lon, lat)) return false;
  for (let i = 1; i < coords.length; i++) {
    if (ringContains(coords[i], lon, lat)) return false;
  }
  return true;
}

export function geometryContains(geometry, lon, lat) {
  if (!geometry) return false;
  if (geometry.type === "Polygon") return polygonContains(geometry.coordinates, lon, lat);
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates.some((poly) => polygonContains(poly, lon, lat));
  }
  return false;
}

export function countyAt(countyGeo, lon, lat) {
  for (const feat of countyGeo?.features || []) {
    if (geometryContains(feat.geometry, lon, lat)) {
      return feat.properties?.COUNTYNAME || feat.properties?.name || "";
    }
  }
  return "";
}

export function recordsNear(records, here, county, radiusM = 30000) {
  if (!here) return records;
  const norm = (text) => String(text || "").replaceAll("台", "臺");
  const want = norm(county);
  return records.filter((rec) => {
    if (!Number.isFinite(recLat(rec)) || !Number.isFinite(recLon(rec))) return false;
    if (want && norm(recCounty(rec)).includes(want)) return true;
    return haversine(here.lat, here.lon, recLat(rec), recLon(rec)) <= radiusM;
  });
}

export function recordsToGeoJSON(records) {
  return {
    type: "FeatureCollection",
    features: records
      .filter((r) => Number.isFinite(recLat(r)) && Number.isFinite(recLon(r)))
      .map((r) => ({
        type: "Feature",
        properties: { id: r.id, name: r.name || r.n || "", type: r.type || "" },
        geometry: { type: "Point", coordinates: [recLon(r), recLat(r)] },
      })),
  };
}
