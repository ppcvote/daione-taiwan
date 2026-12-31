const PATHS = {
  map: "M4 6.5 9 4.5l6 2 5-2v13l-5 2-6-2-5 2z M9 4.5v13 M15 6.5v13",
  search: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z M16.2 16.2 20 20",
  guide: "M6 4.5h9.5A2.5 2.5 0 0 1 18 7v12.5H8A2 2 0 0 1 6 17.5z M6 17.5A2 2 0 0 1 8 15.5h10",
  kit: "M8 8V6.5A2.5 2.5 0 0 1 10.5 4h3A2.5 2.5 0 0 1 16 6.5V8 M5 8h14v11.5H5z M9.5 12.5h5",
  more: "M6 12h.01 M12 12h.01 M18 12h.01",
  home: "M4.5 11.5 12 5l7.5 6.5 V19a1 1 0 0 1-1 1h-4.2v-5.2H9.7V20H5.5a1 1 0 0 1-1-1z",
  locate: "M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z M12 11.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z",
  layers: "M12 4.5 20 9l-8 4.5L4 9z M4 12.2 12 16.7 20 12.2 M4 15.4 12 19.9 20 15.4",
  shelter: "M4 11.5 12 5l8 6.5 V19H4z M10 19v-5h4v5",
  airraid: "M12 3.5 19 7v5.2c0 4.2-2.8 7.2-7 8.3-4.2-1.1-7-4.1-7-8.3V7z",
  aed: "M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.8C19 15.6 12 20 12 20z",
  hospital: "M5 20V7.5h14V20 M9 7.5V5h6v2.5 M12 10.5v6 M9 13.5h6",
  fire: "M12 20c3.4 0 5.5-2.2 5.5-5.2 0-3.4-2.6-5-3.4-7.8-.8 1.8-1.2 2.8-2.6 4.2C10.4 9.4 9 8 8.4 6.2 6.6 8.4 6.5 10.4 6.5 12.6 6.5 16.6 8.8 20 12 20z",
  water: "M12 4.5c3.2 4.2 5.5 6.8 5.5 9.4A5.5 5.5 0 0 1 12 19.5 5.5 5.5 0 0 1 6.5 13.9C6.5 11.3 8.8 8.7 12 4.5z",
  supply: "M5 8.5 12 5l7 3.5v9L12 21 5 17.5z M5 8.5 12 12l7-3.5 M12 12v9",
  copy: "M8 8.5h9.5V19H8z M6.5 15.5H5.5V5H15v1",
  external: "M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14 M13 5h6v6 M19 5l-8 8",
  check: "M5 12.5 9.5 17 19 7.5",
  pin: "M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z",
  close: "M7 7l10 10 M17 7 7 17",
  family: "M8.5 11a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8z M15.6 11.2a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2z M4.5 19c.4-3 2.2-4.6 4-4.6s3.6 1.6 4 4.6 M13.2 19c.3-2.2 1.6-3.5 3-3.5 1.5 0 2.7 1.2 3.1 3.5",
};

export function Icon({ name, size = 22, title }) {
  const d = PATHS[name] || PATHS.pin;
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden={title ? undefined : "true"} role={title ? "img" : undefined}>
      {title ? <title>{title}</title> : null}
      <path d={d} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span class="wordmark">
      <IslandMark size={30} />
      <span class="wordmark-text">
        <span class="wordmark-name"><span class="dai">Dai</span><span class="one">One</span></span>
        <span class="wordmark-tag">厝邊平安</span>
      </span>
    </span>
  );
}

export function IslandMark({ size = 56 }) {
  return (
    <svg class="island-mark" width={size} height={Math.round(size * 1.25)} viewBox="0 0 64 80" aria-hidden="true">
      <path d="M42.2 6 47 8.8 50.6 11.8 49.8 15.2 48.2 20 45 26.4 43 32.4 41.4 38.4 40.2 44.4 37.8 50.4 34.6 56.4 31 61.6 28.6 66.4 26.2 72 25.4 74 22.2 71.6 19.8 66.4 17 61.2 15 55.6 13.8 49.6 13.4 43.6 15 37.6 17 31.6 20.2 26.4 25 21.6 29.4 16.4 33 11.6 37.4 7.6Z" fill="currentColor" />
    </svg>
  );
}

export function RidgeArt() {
  return (
    <svg class="ridge-art" viewBox="0 0 360 72" aria-hidden="true" preserveAspectRatio="none">
      <path d="M0 48c28-18 46-10 70-22 22-11 40-6 62 4 20 9 34-8 56-14 24-7 40 8 62 12 22 4 40-8 58-4 18 4 34 14 52 10v38H0z" fill="currentColor" opacity="0.16" />
      <path d="M0 58c40-10 70-4 104-12 30-7 48 6 78 2 36-5 58-16 92-10 28 5 52 12 86 6" fill="none" stroke="currentColor" stroke-width="1.6" opacity="0.55" />
    </svg>
  );
}

export function EmptyArt({ kind = "alley" }) {
  if (kind === "search") {
    return (
      <svg class="empty-art" viewBox="0 0 120 88" aria-hidden="true">
        <rect x="18" y="28" width="52" height="40" rx="4" fill="none" stroke="currentColor" stroke-width="2" />
        <path d="M28 40h32 M28 50h22" stroke="currentColor" stroke-width="2" />
        <circle cx="82" cy="40" r="14" fill="none" stroke="currentColor" stroke-width="2" />
        <path d="M92 50l12 12" stroke="currentColor" stroke-width="2" />
      </svg>
    );
  }
  return (
    <svg class="empty-art" viewBox="0 0 120 88" aria-hidden="true">
      <path d="M10 70h100" stroke="currentColor" stroke-width="2" />
      <path d="M22 70V38l18-12 18 12v32" fill="none" stroke="currentColor" stroke-width="2" />
      <rect x="34" y="48" width="12" height="10" fill="none" stroke="currentColor" stroke-width="1.6" />
      <path d="M70 70V46h28v24" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M76 54h6 M86 54h6 M76 62h6 M86 62h6" stroke="currentColor" stroke-width="1.6" />
      <circle cx="58" cy="62" r="5" fill="none" stroke="currentColor" stroke-width="1.6" />
      <path d="M58 67v3" stroke="currentColor" stroke-width="1.6" />
    </svg>
  );
}
