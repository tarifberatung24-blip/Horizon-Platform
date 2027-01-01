/**
 * Typed chat messages that ask HORIZON to write an e-mail or a letter, and messages that
 * contain a letter the person received. Matched locally by words (no AI), so the chat can
 * show the finished e-mail with recipient, text and one send button, or read a pasted
 * letter like an uploaded one, instead of opening a task that waits for an approval.
 */
import type { ChatItem } from "./state"

const EMAIL = /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}/
/** "до ivan@…", "an info@…": the address the person names as the recipient. */
const ADDRESSED = new RegExp(`(?:^|[^\\p{L}])(?:до|към|на|адрес|an|to|do|kam|kym)\\s*:?\\s+<?(${EMAIL.source})`, "iu")

const WORD_START = "(?:^|[^\\p{L}])"
const WORD_END = "(?![\\p{L}])"
const VERB = [
  "напиши", "напишете", "напиша", "напишеш", "напишем", "пиши", "подготви", "подготвите", "подготвя", "подготвиш",
  "приготви", "приготвиш", "състави", "съставиш", "съставя", "създай", "създадеш", "направи", "направиш", "изпрати", "изпратете",
  "изпратя", "изпратиш", "изпратим", "изпращай", "прати", "пратя", "пратиш", "отговори", "отговориш", "отговоря",
  "napishi", "podgotvi", "izprati", "prati", "otgovori",
  "schreib", "schreibe", "schreiben", "verfasse", "verfassen", "formuliere", "formulieren", "bereite", "erstelle", "erstellen",
  "sende", "senden", "schick", "schicke", "schicken", "antworte", "antworten", "write", "send", "draft", "prepare",
].join("|")
const NOUN =
  "(?:имейл|имейла|имейли|и-мейл|мейл|мейла|мейлче|писмо|писмото|писъмце|отговор|отговора|молба|жалба|възражение|imeil|imeyl|meil|pismo|otgovor|e-?mail|mail|brief|schreiben|antwort|antwortschreiben|widerspruch|kündigung|letter|reply)"
const HAS_VERB = new RegExp(`${WORD_START}(?:${VERB})${WORD_END}`, "iu")
const VERB_THEN_NOUN = new RegExp(`${WORD_START}(?:${VERB})${WORD_END}(.{0,60}?)${WORD_START}${NOUN}${WORD_END}`, "isu")
/** "Напиши ми какво значи писмото" asks for an explanation, not for a letter. */
const ASKS_WHAT = /(?:^|[^\p{L}])(?:какв\p{L}*|какво|кога|колко|защо|дали|кой|къде|was|wann|warum|wieviel|what|when|why)(?![\p{L}])/iu
const WANTS_EXPLANATION =
  /(?:обясн|означава|значи|какво пише|какво иска|разбирам|разбера|трябва ли|длъж|преведи|erklär|bedeutet|verstehe|muss ich|übersetz|explain|obqsni|obiasni)/iu

const LETTER_MARK =
  /sehr geehrte|(?:mit )?freundlichen? (?:grüßen|grüssen|gruß)|hochachtungsvoll|aktenzeichen|kundennummer|rechnungsnummer|versicherungsnummer|bg-nummer|unser zeichen|ihr zeichen|betreff\s*:|(?:fordern|bitten|teilen|weisen) wir (?:sie|ihnen)/i
const LETTER_START = /sehr geehrte|betreff\s*:|aktenzeichen|unser zeichen|ihr zeichen/i
/** Shorter German text is a sentence or two, not a letter. */
const MIN_LETTER_LATIN = 100

/** True when the message carries the wording of a German letter, not only a mention of one. */
export function containsLetterText(message: string): boolean {
  if (!LETTER_MARK.test(message)) return false
  return (message.match(/\p{Script=Latin}/gu)?.length ?? 0) >= MIN_LETTER_LATIN
}

/** What the person says themselves around a pasted letter: the Bulgarian words, or the line before the letter starts. */
function ownWords(message: string): string {
  const cyrillic = message.match(/[\p{Script=Cyrillic}-]*\p{Script=Cyrillic}[\p{Script=Cyrillic}-]*/gu)
  if (cyrillic) return cyrillic.join(" ")
  return message.slice(0, Math.max(0, message.search(LETTER_START))).split("\n")[0] ?? ""
}

function asksToWrite(words: string): boolean {
  if (WANTS_EXPLANATION.test(words)) return false
  const match = VERB_THEN_NOUN.exec(words)
  return Boolean(match && !ASKS_WHAT.test(match[1] ?? ""))
}

/** "Искам отпуск от 4 до 8 януари" is already a request for the e-mail to the employer, without the word "write". */
const LEAVE_WISH = new RegExp(
  `${WORD_START}(?:искам|искаме|трябва ми|нужен ми е|нужна ми е|молба за|заявление за|заявка за|пусни|пуснете|да си взема|да взема|iskam|molba za)${WORD_END}` +
    `(?:(?!работ)[^!?\\n]){0,40}?${WORD_START}(?:отпуск\\p{L}*|otpusk\\p{L}*)` +
    `|urlaubsantrag|urlaub (?:beantragen|einreichen)|(?:möchte|will|brauche)${WORD_END}[^!?\\n]{0,40}?${WORD_START}urlaub${WORD_END}`,
  "iu",
)
/** "Колко отпуск ми се полага?" is a question about rights, not a request to the employer. */
const ASKS_ABOUT_LEAVE = /полага|имам ли|правото на|на колко|anspruch|steht mir/iu

function asksForLeave(words: string): boolean {
  return LEAVE_WISH.test(words) && !WANTS_EXPLANATION.test(words) && !ASKS_WHAT.test(words) && !ASKS_ABOUT_LEAVE.test(words)
}

/** The recipient the person typed: "до …" wins over any other address in the text. */
export function namedRecipient(message: string): string | null {
  return ADDRESSED.exec(message)?.[1] ?? null
}

/** Any address in the person's request, the one after "до …" first. */
export function requestRecipient(message: string): string | null {
  return namedRecipient(message) ?? EMAIL.exec(message)?.[0] ?? null
}

export type ChatLetterTurn =
  /** Write an e-mail. `complete` is false when the message says nothing about its content. */
  | { kind: "email"; to: string | null; complete: boolean }
  /** The wording of a received letter: read and explain it like an uploaded one. */
  | { kind: "letter"; to: string | null }

export function detectLetterTurn(message: string, options: { hasContext?: boolean } = {}): ChatLetterTurn | null {
  const text = message.trim()
  if (containsLetterText(text)) {
    const to = namedRecipient(text)
    return asksToWrite(ownWords(text)) ? { kind: "email", to: requestRecipient(text), complete: true } : { kind: "letter", to }
  }
  const to = EMAIL.exec(text)?.[0] ?? null
  const rest = text.replace(new RegExp(EMAIL, "g"), " ")
  const words = rest.match(/[\p{L}\d]+/gu)?.length ?? 0
  const addressed = namedRecipient(text)
  const wanted =
    asksToWrite(rest) ||
    asksForLeave(rest) ||
    Boolean(addressed && (HAS_VERB.test(rest) || !WANTS_EXPLANATION.test(rest))) ||
    Boolean(to && HAS_VERB.test(rest) && !WANTS_EXPLANATION.test(rest)) ||
    Boolean(to && words === 0 && options.hasContext)
  if (!wanted) return null
  return { kind: "email", to: addressed ?? to, complete: Boolean(options.hasContext) || words >= 6 }
}

const CONTEXT_MAX = 6_000
/** The chat's numbered list of the details it still needs. */
const ASKS_FOR_DETAILS = /^\s*1[.)]\s[\s\S]*^\s*2[.)]\s/m
const TURNS_BEFORE = 5

/** The talk around that answer, with everything the person said since: their details are the e-mail's content. */
function chatTranscript(items: readonly ChatItem[], answer: number): string {
  const lines = items
    .slice(Math.max(0, answer - TURNS_BEFORE))
    .flatMap((item) => (item.kind === "user" ? [`The user wrote: ${item.text}`] : item.kind === "assistant" ? [`HORIZON answered: ${item.text}`] : []))
  return `Earlier conversation in the chat:\n${lines.join("\n")}`.slice(-CONTEXT_MAX)
}

/** The letter or text the conversation is about, for "answer it" and "send it to …". Newest first. */
export function conversationContext(items: readonly ChatItem[]): string | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index]
    if (item.kind === "reply") return `E-mail answer the user received from: ${item.reply.name}\nSubject: ${item.reply.subject}\n${item.reply.text}`.slice(0, CONTEXT_MAX)
    if (item.kind === "email" && item.letter) return `Previous e-mail draft (German):\n${item.letter.german}`.slice(0, CONTEXT_MAX)
    const stored = item.kind === "letter" ? item.result : item.kind === "document" && item.result?.type === "letter" ? item.result.explanation : null
    if (stored) {
      const e = stored.explanation
      return [
        `Letter the user received from: ${e.senderName}`,
        `Subject: ${e.subject}`,
        `What it says: ${e.meaning}`,
        e.deadline ? `Deadline: ${e.deadline}` : "",
        e.replyDraftDe ? `Suggested reply (German):\n${e.replyDraftDe}` : "",
      ].filter(Boolean).join("\n").slice(0, CONTEXT_MAX)
    }
    if (item.kind === "assistant" && (item.text.length > 200 || ASKS_FOR_DETAILS.test(item.text))) return chatTranscript(items, index)
  }
  return null
}
