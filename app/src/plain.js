/** Short lines split from an official quote. No words are added. */

export function plainLines(text) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  if (!raw) return [];
  const sentences = raw.split(/(?<=[。！？；])/).map((part) => part.trim()).filter(Boolean);
  const lines = [];
  for (const sentence of sentences) {
    if (sentence.length <= 42) {
      lines.push(sentence);
      continue;
    }
    const bits = sentence.split(/(?<=[，、])/).map((part) => part.trim()).filter(Boolean);
    let buf = "";
    for (const bit of bits) {
      if (buf && (buf + bit).length > 42) {
        lines.push(buf);
        buf = bit;
      } else {
        buf += bit;
      }
    }
    if (buf) lines.push(buf);
  }
  return lines.length ? lines : [raw];
}

export function plainText(text) {
  return plainLines(text).join("");
}

export function speechAvailable() {
  return typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance === "function";
}

export function pickZhTwVoice(voices) {
  const list = voices || [];
  return list.find((voice) => /^zh-TW/i.test(voice.lang))
    || list.find((voice) => /^zh[-_](TW|Hant)/i.test(voice.lang))
    || null;
}

export function speakZhTw(text) {
  if (!speechAvailable()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utter = new SpeechSynthesisUtterance(String(text || ""));
  utter.lang = "zh-TW";
  const voice = pickZhTwVoice(synth.getVoices());
  if (voice) utter.voice = voice;
  synth.speak(utter);
  return true;
}
