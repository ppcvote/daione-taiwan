import { QUICK_CARDS } from "./cards.js";

export const SCENARIOS = [
  {
    id: "air",
    title: "空襲警報",
    hint: "先找能躲的地方",
    icon: "airraid",
    cardId: "card-airraid",
    guideId: "airraid",
    layers: ["airraid", "shelters"],
    need: "shelter",
    radio: true,
  },
  {
    id: "quake",
    title: "地震",
    hint: "先趴下、掩護、穩住",
    icon: "shelter",
    cardId: "card-quake",
    guideId: "card-quake",
    layers: ["shelters", "hospitals"],
    need: "shelter",
  },
  {
    id: "tsunami",
    title: "海嘯",
    hint: "往內陸、高處疏散",
    icon: "shelter",
    cardId: "card-tsunami",
    guideId: "alert-signals",
    layers: ["tsunami-shelters", "shelters"],
    need: "shelter",
  },
  {
    id: "outage",
    title: "停電或停水",
    hint: "先照明，再找水",
    icon: "water",
    cardId: "card-outage",
    guideId: "outage",
    layers: ["water", "shelters"],
    need: "supply",
    radio: true,
  },
  {
    id: "comms",
    title: "通訊中斷",
    hint: "先聽收音機",
    icon: "guide",
    cardId: "card-comms",
    guideId: "comms",
    layers: [],
    need: "",
    radio: true,
  },
  {
    id: "typhoon",
    title: "颱風或淹水",
    hint: "先到比較高的地方",
    icon: "shelter",
    cardId: "card-typhoon",
    guideId: "card-typhoon",
    layers: ["shelters"],
    need: "shelter",
  },
  {
    id: "supply",
    title: "東西不夠",
    hint: "先看家裡還有什麼",
    icon: "supply",
    cardId: "card-supply",
    guideId: "ration",
    layers: ["supply", "water"],
    need: "supply",
  },
  {
    id: "nuclear",
    title: "核子事故",
    hint: "先進室內，關上門窗",
    icon: "pin",
    cardId: "card-nuclear",
    guideId: "card-nuclear",
    layers: ["nuclear-assembly", "nuclear-shelter", "shelters"],
    need: "shelter",
  },
  {
    id: "rumor",
    title: "聽到奇怪消息",
    hint: "先不要轉傳",
    icon: "guide",
    cardId: "card-rumor",
    guideId: "info",
    layers: [],
    need: "",
  },
];

export const NEED_GROUPS = {
  shelter: {
    label: "躲避",
    layers: [
      ["airraid", "防空避難"],
      ["shelters", "避難收容"],
    ],
  },
  medical: {
    label: "醫療",
    layers: [
      ["hospitals", "醫院"],
      ["aed", "AED"],
    ],
  },
  supply: {
    label: "補給",
    layers: [
      ["water", "供水"],
      ["supply", "配售"],
      ["gas", "加油"],
    ],
  },
};

export const SECONDARY_PLACES = [
  ["fire", "消防"],
  ["police", "警察"],
  ["eoc", "應變中心"],
];

export function scenarioById(id) {
  return SCENARIOS.find((item) => item.id === id) || SCENARIOS[0];
}

export function scenarioCard(id) {
  const scenario = scenarioById(id);
  return QUICK_CARDS.find((card) => card.id === scenario.cardId) || QUICK_CARDS[0];
}

export function scenarioSteps(id, limit = 5) {
  return scenarioCard(id).steps.slice(0, limit);
}
