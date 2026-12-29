// Decides from the sound alone when the other side starts and stops talking.
import { FRAME_MS, rms } from "./audio.mjs";

const PREROLL_FRAMES = 15;

export class SpeechDetector {
  constructor({ startMs = 100, interruptMs = 200, minLevel = 250 } = {}) {
    Object.assign(this, { startMs, interruptMs, minLevel });
    this.noise = 60;
    this.recent = [];
    this.preroll = [];
    this.speaking = false;
    this.silenceMs = 0;
    this.loudMs = 0;
    this.audio = [];
  }

  /** @returns {"start"|"speech"|"silence"|null} */
  push(frame, { agentTalking = false } = {}) {
    const level = rms(frame);
    // Our own voice can echo back on a real line, so interrupting takes a clearer sound.
    const threshold = Math.max(this.minLevel, this.noise * 3) * (agentTalking ? 1.5 : 1);
    const loud = level > threshold;
    if (!loud) this.noise = this.noise * 0.98 + level * 0.02;

    if (!this.speaking) {
      this.preroll.push(frame);
      if (this.preroll.length > PREROLL_FRAMES) this.preroll.shift();
      this.recent.push(loud);
      if (this.recent.length > PREROLL_FRAMES) this.recent.shift();
      const loudMs = this.recent.filter(Boolean).length * FRAME_MS;
      if (loudMs < (agentTalking ? this.interruptMs : this.startMs)) return null;
      this.speaking = true;
      this.silenceMs = 0;
      this.loudMs = loudMs;
      this.audio.push(...this.preroll);
      this.preroll = [];
      this.recent = [];
      return "start";
    }
    this.audio.push(frame);
    this.silenceMs = loud ? 0 : this.silenceMs + FRAME_MS;
    if (loud) this.loudMs += FRAME_MS;
    return loud ? "speech" : "silence";
  }

  take() {
    const pcm = Buffer.concat(this.audio);
    this.audio = [];
    this.speaking = false;
    return pcm;
  }

  peek() {
    return Buffer.concat(this.audio);
  }
}

const TRAILING = /(?:^|\s)(?:und|oder|aber|dass|weil|wenn|also|dann|am|um|im|in|der|die|das|den|dem|ein|eine|einen|ich|wir|sie|Ihre?|die Nummer ist|ä+hm?|hm+|и|или|но|че|ще|на|что|в|i|albo|ale|że|w|și|sau|dar|că|and|or|but|that|the|a)[\s,.…-]*$/iu;

/** How long to wait after the last sound before answering. A half sentence gets more time. */
export function patienceMs(text) {
  const t = text.trim();
  if (!t) return 700;
  if (/(…|\.\.\.|,|-)$/.test(t) || TRAILING.test(t)) return 2200;
  // Someone reading out digits pauses between groups.
  if (/\d[\d\s/.-]*$/.test(t) && !/Uhr/i.test(t)) return 1500;
  return /[.!?]$/.test(t) ? 600 : 1100;
}

const BACKCHANNEL = /^(?:(?:ja|ok(?:ay)?|m+[-\s]?hm+|hm+|aha|genau|gut|verstehe|alles klar|ach so|да|добре|ясно|разбирам|так|понятно|tak|dobrze|rozumiem|da|bine|înțeleg|yes|yeah|right|i see)[\s,.!…]*){1,2}$/iu;

/** "Mhm" also comes back as "Hm? Und tschüss." */
const MHM_MISHEARD = /^h?m+\P{L}+(?:und )?tschüss\P{L}*$/iu;

const SHORT_BUT_MEANT = /halt|stop|nein|moment|wie bitte|was\b|стоп|не\b|нет|чакай|nie\b|nu\b|no\b|wait/iu;

/**
 * "Mhm", "ja, okay": the other side is listening, not taking the floor.
 * Recognisers turn a bare "mhm" into random words, so very short sounds count too, unless they mean "stop".
 */
export function isBackchannel(text, loudMs = Infinity) {
  const t = text.trim();
  return BACKCHANNEL.test(t) || MHM_MISHEARD.test(t) || (loudMs < 450 && !SHORT_BUT_MEANT.test(t));
}

const HOLD = /\b(?:moment|augenblick|sekunde|minute|bleiben sie (?:bitte )?(?:dran|am apparat)|ich (?:schaue|gucke|sehe) (?:mal |kurz )?nach|warten sie)|момент|секунда|изчакайте|подождите|минут|chwil|moment|proszę czekać|clipă|așteptați|hold on|one second|just a second/iu;

/** The other side asked us to wait and said nothing else that needs an answer. */
export function isHoldRequest(text) {
  return HOLD.test(text) && !/\?/.test(text) && text.trim().split(/\s+/).length <= 14;
}

const GOODBYE = /auf wieder(?:hören|sehen|schauen)|tschüss|дочуване|довиждане|до свидания|до свиданья|всего доброго|do widzenia|do usłyszenia|la revedere|goodbye|bye[- ]bye/iu;

/** A farewell. Once the agent has said it, the call may end even if the model forgot the [ENDE] mark. */
export const isGoodbye = (text) => GOODBYE.test(text);

/** "Auf Wiederhören.", "Gut, tschüss!": a goodbye and nothing else. */
export const isBareGoodbye = (text) => /^(?:(?:gut|danke|ja|okay|dann|also|und),?\s+){0,2}(?:auf wiederhören|tschüss)[\s.!]*$/iu.test(text.trim());

/** "Auf Wiederhören" at the end of a sentence comes back from the recogniser as "auf jeder höheren" or "verfeder hören". */
const GOODBYE_MISHEARD = /eder\s?hö(?:ren|heren)\P{L}*$/iu;
export const saysGoodbye = (text) => isGoodbye(text) || GOODBYE_MISHEARD.test(text);

/** A farewell with nothing after it that still needs an answer. */
export function endsWithGoodbye(text) {
  if (!saysGoodbye(text) || text.includes("?")) return false;
  const after = isGoodbye(text) ? text.split(GOODBYE).at(-1) : "";
  return (after.match(/[\p{L}\d]+/gu) ?? []).length <= 3;
}

/** Speech recognisers write these for music, noise or silence. */
export function cleanTranscript(text) {
  const t = text.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪+/g, " ").replace(/\s+/g, " ").trim();
  if (!/[\p{L}\d]/u.test(t)) return "";
  if (/untertitel(?:ung)?|amara\.org|vielen dank für'?s zuschauen|copyright wdr|субтитры/iu.test(t)) return "";
  return t;
}

/** The part of a sentence that was really heard before we were interrupted. */
export function heardPart(text, fraction) {
  if (fraction >= 0.95) return text;
  const words = text.split(/\s+/);
  const n = Math.floor(words.length * fraction);
  return n ? `${words.slice(0, n).join(" ")} …` : "";
}

const word = (parts) => new RegExp(`(?<!\\p{L})(?:${parts})(?!\\p{L})`, "iu");
const FIRST_PERSON = word("ich|wir|mein\\p{L}*|unser\\p{L}*");
const PAYS = word("(?:be|ab|an|ein|zurück|zurückzu|zu)?zahl(?:e|en)|zahlt|beglichen|abzuzahlen|begleich\\p{L}*|überweis\\p{L}*|tilg\\p{L}*|schulden?|anbieten|biete[nt]?|anzubieten|leisten");
/** "Ivan Primerov möchte …", "er zahlt …" */
const CLIENT_WILL = /(?<!\p{L})(?:\p{Lu}\p{L}+|er|sie)\s+(?:möchte|will|wird|würde|zahlt|bezahlt|begleicht)(?!\p{L})/u;
const AGREES = word("einverstanden|stimme|stimmen|nehme|nehmen|akzeptiere|akzeptieren");
const INSTALMENT = word("Euro|Raten?|Ratenzahlung|Forderung");
/** "Ich möchte wissen, wann Sie zahlen": about somebody else's paying. */
const INDIRECT_QUESTION = /(?<!\p{L})(?:ob|wann|warum|weshalb|wieso|wie (?:viel|hoch|lange|oft)|wofür|was|welche\p{L}*)\s+(?!(?:ich|wir)(?!\p{L}))/iu;
const PROMISES_NOTHING = word("versprechen|zusagen|verspreche|zusage");
/** "Ich kann 60 Euro anbieten", "Er möchte die Forderung begleichen": the agent must not take on a debt for anyone. */
export function speaksAsDebtor(text) {
  if (INDIRECT_QUESTION.test(text) || PROMISES_NOTHING.test(text)) return false;
  return (PAYS.test(text) && (FIRST_PERSON.test(text) || CLIENT_WILL.test(text))) || (AGREES.test(text) && INSTALMENT.test(text));
}
