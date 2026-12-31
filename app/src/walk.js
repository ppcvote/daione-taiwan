const DETOUR = 1.3;
const ADULT_M_PER_MIN = 80;

export function walkMinutes(meters, pace = ADULT_M_PER_MIN) {
  if (!Number.isFinite(meters) || meters < 0) return null;
  return Math.max(1, Math.round((meters * DETOUR) / pace));
}

export function walkLine(place) {
  const minutes = walkMinutes(place?.meters);
  if (minutes == null) return "";
  const dir = place?.dirLabel ? ` · 向${place.dirLabel}` : "";
  return `走路約 ${minutes} 分鐘${dir}`;
}

const BIKE_M_PER_MIN = 200;
const DRIVE_M_PER_MIN = 400;

function rideMinutes(meters, pace) {
  if (!Number.isFinite(meters) || meters < 0) return null;
  return Math.max(1, Math.round((meters * DETOUR) / pace));
}

const RIDE_ESTIMATE_MAX_M = 50000;

/** Walking line, plus bike and car estimates when the walk is longer than 15 minutes. */
export function travelLine(place) {
  const walk = walkLine(place);
  if (!walk) return "";
  const minutes = walkMinutes(place?.meters);
  if (minutes <= 15) return walk;
  const dir = place?.dirLabel ? ` · 向${place.dirLabel}` : "";
  if (place.meters > RIDE_ESTIMATE_MAX_M) {
    const km = place.meters < 10000 ? (place.meters / 1000).toFixed(1) : String(Math.round(place.meters / 1000));
    return `直線約 ${km} 公里${dir}。最近的官方點仍列在這裡。實際路程要看道路或船班，這裡不估算開車時間。`;
  }
  const bike = rideMinutes(place.meters, BIKE_M_PER_MIN);
  const drive = rideMinutes(place.meters, DRIVE_M_PER_MIN);
  return `${walk}。步行超過 15 分鐘時，腳踏車約 ${bike} 分鐘，開車約 ${drive} 分鐘。這是直線乘 1.3 的估算，不是路網時間。最近的官方點仍列在這裡。`;
}
