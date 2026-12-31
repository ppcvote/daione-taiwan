import zhTW from "./i18n/zh-TW.json";

const catalogs = {
  "zh-TW": zhTW,
};

export const SOURCE_LOCALE = "zh-TW";
// Planned catalogs are listed for translators. Unreviewed translations are not shipped.
export const PLANNED_LOCALES = ["en", "vi", "id", "th", "tl", "nan", "hak", "formosan"];

export function t(key, locale = SOURCE_LOCALE) {
  const table = catalogs[locale] || catalogs[SOURCE_LOCALE];
  return table[key] || catalogs[SOURCE_LOCALE][key] || key;
}
