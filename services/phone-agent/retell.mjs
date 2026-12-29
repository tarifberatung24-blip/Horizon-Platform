// The whole conversation in the user's language: translated line by line and spoken by two voices.
import { pcmToWav } from "./audio.mjs";
import { createTts } from "./backends.mjs";
import { inScriptOf, language } from "./languages.mjs";
import { TRANSLATION_SCHEMA, proofreadPrompt, translationPrompt } from "./prompts.mjs";

export const RETELL_RATE = 16_000;
const LINES_AT_ONCE = 12;

/** The model sometimes leaves out the last sign, and the voice needs it: a question must sound like one. */
function closed(text, original) {
  const sign = original.trim().match(/[?…]$/)?.[0];
  if (sign) return text.replace(/[\s.,;!?…]*$/u, sign);
  return text.replace(/[\p{L}\p{N}]$/u, "$&.");
}

export async function translate(job, transcript, llm, log = () => {}) {
  const out = [];
  for (let from = 0; from < transcript.length; from += LINES_AT_ONCE) {
    const part = transcript.slice(from, from + LINES_AT_ONCE);
    const wrong = ({ lines }) => {
      if (lines.length !== part.length) return `lines must have exactly ${part.length} entries, not ${lines.length}`;
      return inScriptOf(lines.join(" "), job.reportLanguage) ? null : `write every line in ${language(job.reportLanguage).name}`;
    };
    const { lines } = await llm.json(translationPrompt(job, part), TRANSLATION_SCHEMA, "translation", { problem: wrong, maxTokens: 6000 });
    if (wrong({ lines })) throw new Error(`translation: ${wrong({ lines })}`);
    // A failed second look leaves the first translation as it is.
    const better = await llm.json(proofreadPrompt(job, part, lines), TRANSLATION_SCHEMA, "translation", { problem: wrong, maxTokens: 16_000, think: true }).catch((error) => log("error", `the second look at the retelling failed: ${error.message}`));
    const said = better && !wrong(better) ? better.lines : lines;
    out.push(...part.map((line, i) => ({ who: line.who, text: closed(said[i].trim(), line.text) })));
  }
  return out;
}

/** One WAV with both sides. */
export async function speakConversation(lines, voices) {
  const say = { agent: createTts({ ...voices.agent, rate: RETELL_RATE }), them: createTts({ ...voices.them, rate: RETELL_RATE }) };
  const pause = Buffer.alloc(RETELL_RATE * 2 * 0.45);
  const parts = [];
  for (const { who, text } of lines) {
    if (/[\p{L}\d]/u.test(text)) parts.push(await say[who](text), pause);
  }
  return pcmToWav(Buffer.concat(parts), RETELL_RATE);
}
