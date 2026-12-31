import { GUIDES, KIT_ITEMS } from "../app/src/guides.js";
import { QUICK_CARDS, ALERT_CARDS } from "../app/src/cards.js";
import { mkdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs", "evaluation", "content-inventory.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ GUIDES, KIT_ITEMS, QUICK_CARDS, ALERT_CARDS }, null, 2));
