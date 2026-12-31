import en from "./i18n/en.json";
import zhTW from "./i18n/zh-TW.json";

const catalogs = {
  "zh-TW": zhTW,
  en,
};

export const SOURCE_LOCALE = "zh-TW";
// English screen labels are unreviewed. Other planned catalogs are not shipped.
export const UI_REVIEW = { en: "未審閱" };
export const PLANNED_LOCALES = ["vi", "id", "th", "tl", "nan", "hak", "formosan"];

export function t(key, locale = SOURCE_LOCALE) {
  const table = catalogs[locale] || catalogs[SOURCE_LOCALE];
  return table[key] || catalogs[SOURCE_LOCALE][key] || key;
}
