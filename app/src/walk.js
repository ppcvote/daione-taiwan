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
