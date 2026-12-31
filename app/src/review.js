/** Review status for guide cards. Official quotes stay unchanged.
 * A card stays 未審閱 until a named professional reviewer records a category.
 */
export const REVIEW_UNREVIEWED = "未審閱";

export const CARD_REVIEW = {
  "card-outage": { status: "unreviewed" },
  "card-comms": { status: "unreviewed" },
  "card-radio": { status: "unreviewed" },
  "card-airraid": { status: "unreviewed" },
  "card-quake": { status: "unreviewed" },
  "card-typhoon": { status: "unreviewed" },
  "card-supply": { status: "unreviewed" },
  "card-rumor": { status: "unreviewed" },
  "card-nuclear": { status: "unreviewed" },
  "alert-signals": { status: "unreviewed" },
  "alert-cbs": { status: "unreviewed" },
  disclaimer: { status: "unreviewed" },
  kit: { status: "unreviewed" },
  alerts: { status: "unreviewed" },
  airraid: { status: "unreviewed" },
  info: { status: "unreviewed" },
  outage: { status: "unreviewed" },
  comms: { status: "unreviewed" },
  radio: { status: "unreviewed" },
  firstaid: { status: "unreviewed" },
  phones: { status: "unreviewed" },
  family: { status: "unreviewed" },
  compound: { status: "unreviewed" },
  ration: { status: "unreviewed" },
};

export function reviewLabel(id) {
  const row = CARD_REVIEW[id];
  if (row?.status === "reviewed" && row.category) {
    return `已由專業人員審閱：${row.category}`;
  }
  return REVIEW_UNREVIEWED;
}
