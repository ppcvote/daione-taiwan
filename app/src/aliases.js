/** Official short names. A key maps to one record only when the official list has a single match. */

export function norm(value) {
  return String(value || "").toLowerCase().replaceAll("臺", "台").replace(/\s+/g, "");
}

/** Unique hospital short names. Branch campuses are excluded by the exact official title. */
export const HOSPITAL_ALIASES = [
  { keys: ["台大醫院", "台大"], title: "國立台灣大學醫學院附設醫院", label: "台大醫院" },
  { keys: ["成大醫院", "成大"], title: "國立成功大學醫學院附設醫院", label: "成大醫院" },
  { keys: ["北榮"], title: "臺北榮民總醫院", label: "北榮" },
  { keys: ["中榮"], title: "臺中榮民總醫院", label: "中榮" },
  { keys: ["高榮"], title: "高雄榮民總醫院", label: "高榮" },
];

/**
 * Group words that match more than one official hospital.
 * These expand search text and never pick a single hospital.
 */
export const HOSPITAL_GROUPS = [
  { keys: ["榮總"], needle: "榮民總醫院", label: "榮總" },
  { keys: ["長庚"], needle: "長庚", label: "長庚" },
  { keys: ["馬偕"], needle: "馬偕", label: "馬偕" },
];

export const LANDMARK_ALIASES = [
  { keys: ["中正紀念堂"], title: "國立中正紀念堂", label: "中正紀念堂" },
];

export function stationAliasTitle(stationName, kind) {
  const name = String(stationName || "");
  if (!name) return "";
  if (kind === "hsr") return name.endsWith("站") ? name : `高鐵${name}站`;
  return name.endsWith("車站") ? name : `${name}車站`;
}

export function aliasForTitle(title, layer) {
  const n = norm(title);
  const labels = [];
  if (layer === "hospitals") {
    for (const row of HOSPITAL_ALIASES) {
      if (norm(row.title) === n) labels.push(row.label, ...row.keys);
    }
    for (const row of HOSPITAL_GROUPS) {
      if (n.includes(norm(row.needle))) labels.push(row.label);
    }
  }
  if (layer === "landmarks") {
    for (const row of LANDMARK_ALIASES) {
      if (norm(row.title) === n) labels.push(row.label, ...row.keys);
    }
  }
  if (layer === "stations") {
    labels.push(stationAliasTitle(title, title.includes("高鐵") ? "hsr" : "tra"));
    labels.push("車站");
  }
  return [...new Set(labels.filter(Boolean))].join(" ");
}

export function resolveAlias(query) {
  const q = norm(query);
  const exact = [...HOSPITAL_ALIASES, ...LANDMARK_ALIASES].find((row) => row.keys.some((key) => norm(key) === q));
  if (exact) return { type: "exact", title: exact.title, label: exact.label, note: "" };
  const group = HOSPITAL_GROUPS.find((row) => row.keys.some((key) => norm(key) === q));
  if (group) {
    return {
      type: "group",
      needle: group.needle,
      label: group.label,
      note: `「${group.label}」對應多家官方醫院，以下列出名稱相符的急救責任醫院，不指定其中一家。`,
    };
  }
  if (q === "台北車站" || q === "台北站") {
    return {
      type: "station-ambiguous",
      note: "「台北車站」可能指臺鐵臺北站或高鐵台北站。兩站官方座標不同，以下並列，不指定其中一站。",
    };
  }
  return null;
}
