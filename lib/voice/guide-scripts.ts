/**
 * Short spoken explanations of what HORIZON can do ("voice informer").
 *
 * Each script is a few plain sentences (about 10 to 20 seconds when read aloud),
 * so a person who does not want to read long texts can listen instead.
 * The scripts are public product facts: no user data goes into them, so they can
 * be recorded once with a studio voice and served as static files.
 *
 * Recorded files live at `public/audio/guide/<locale>/<id>.mp3` and are served by
 * `app/api/voice/[locale]/[id]` (the proxy would redirect a bare static path). While a file is
 * missing, the player falls back to the browser's own speech voice, so the
 * feature works from day one and gets the better voice as soon as the file exists.
 *
 * Keep every claim true to what the linked service really does today.
 */

import type { Locale } from "@/lib/i18n/dictionaries"
import { isFrozenPath } from "@/lib/navigation/mvp-freeze"

export type VoiceScript = {
  /** Matches the id of the service in `lib/navigation/service-catalog.ts`; "overview" is the intro. */
  id: string
  /** Unlocalized path of the service, or null for the intro. */
  href: string | null
  title: Record<Locale, string>
  text: Record<Locale, string>
  /** A real recording: when it cannot be played, the device voice must not read a text instead. */
  recordingOnly?: true
}

export const voiceScripts: readonly VoiceScript[] = [
  {
    id: "overview",
    href: null,
    title: { bg: "Какво може HORIZON", de: "Was HORIZON kann" },
    text: {
      bg: "Здравей, аз съм Horizon. Качваш писмо, а аз ти обяснявам какво означава и какво да направиш. Помагам и с работа, помощи и данъци. Избери по-долу какво те интересува.",
      de: "Hallo, ich bin Horizon. Du lädst einen Brief hoch, und ich erkläre dir, was er bedeutet und was du tun kannst. Ich helfe auch bei Arbeit, Leistungen und Steuern. Wähle unten, was dich interessiert.",
    },
  },
  {
    id: "guide",
    href: "/guide",
    title: { bg: "Качи писмо или документ", de: "Brief oder Dokument hochladen" },
    text: {
      bg: "Получил си писмо и не го разбираш? Снимай го. Ще видиш кой го е пратил, какво иска и до кога. После аз подготвям отговор на немски, ти го четеш и го изпращаш с един клик.",
      de: "Du hast einen Brief bekommen und verstehst ihn nicht? Mach ein Foto. Du siehst, wer ihn geschickt hat, was er will und bis wann. Dann bereite ich die Antwort auf Deutsch vor, du liest sie und sendest sie mit einem Klick.",
    },
  },
  {
    id: "jobs",
    href: "/dashboard?view=jobs",
    title: { bg: "Работа и автобиография", de: "Arbeit und Lebenslauf" },
    text: {
      bg: "Търсиш работа в Германия? Отговаряш на няколко кратки въпроса, един по един. Аз правя от тях автобиография на немски. Ти я преглеждаш и я използваш, когато кандидатстваш.",
      de: "Du suchst Arbeit in Deutschland? Du beantwortest ein paar kurze Fragen, eine nach der anderen. Daraus mache ich einen Lebenslauf auf Deutsch. Du prüfst ihn und nutzt ihn für deine Bewerbung.",
    },
  },
  {
    id: "welcome-desk",
    href: "/welcome-desk",
    title: { bg: "За работодатели", de: "Für Arbeitgeber" },
    text: {
      bg: "Работодател ли си и наемаш хора от чужбина? В Welcome Desk водиш новите служители през първите стъпки и им пишеш на техния език, а те те разбират.",
      de: "Bist du Arbeitgeber und stellst Menschen aus dem Ausland ein? Im Welcome Desk begleitest du neue Mitarbeitende durch die ersten Schritte und schreibst ihnen in ihrer Sprache, damit sie dich verstehen.",
    },
  },
  {
    id: "benefits",
    href: "/dashboard?view=rights",
    title: { bg: "Какво ми се полага", de: "Was steht mir zu" },
    text: {
      bg: "Не знаеш на какви помощи имаш право? Отговаряш на няколко въпроса и виждаш какво можеш да поискаш. Решава институцията, но ти знаеш откъде да започнеш.",
      de: "Du weißt nicht, auf welche Leistungen du Anspruch hast? Du beantwortest ein paar Fragen und siehst, was du beantragen kannst. Entscheiden muss die Behörde, aber du weißt, wo du anfangen sollst.",
    },
  },
  {
    id: "kindergeld",
    href: "/kindergeld",
    title: { bg: "Kindergeld", de: "Kindergeld" },
    text: {
      bg: "Имаш дете в Германия? Снимай документа и аз подготвям заявлението за Kindergeld вместо теб. Ти само проверяваш и потвърждаваш.",
      de: "Hast du ein Kind in Deutschland? Fotografiere das Dokument, und ich bereite den Antrag auf Kindergeld für dich vor. Du prüfst nur und bestätigst.",
    },
  },
  {
    id: "steuer",
    href: "/steuer",
    title: { bg: "Данъци", de: "Steuern" },
    text: {
      bg: "Данъчната декларация не е лесна. Снимай документите си и аз подготвям каквото мога. Ти ми казваш само каквото липсва и проверяваш накрая.",
      de: "Die Steuererklärung ist nicht einfach. Fotografiere deine Unterlagen, und ich bereite vor, was ich kann. Du sagst mir nur, was fehlt, und prüfst am Ende.",
    },
  },
  {
    id: "forum",
    href: "/forum",
    title: { bg: "Форум", de: "Forum" },
    text: {
      bg: "В нашия форум питаш други българи, четеш новини и предлагаш какво да подобрим в Horizon.",
      de: "Im Forum fragst du andere Bulgaren, liest Neuigkeiten und schlägst vor, was wir bei Horizon verbessern können.",
    },
  },
]

/**
 * A test call of the phone agent with invented data, in German for both languages
 * (`public/audio/guide/agent.mp3`). It is not one of the spoken explanations above, so `/hoeren`
 * does not list it. The home page offers it only while `demoCallRecorded` is true.
 */
export const demoCall: VoiceScript = {
  id: "agent",
  href: null,
  title: { bg: "Пробен разговор на агента", de: "Testanruf des Agenten" },
  text: {
    bg: "Пробен разговор с измислени данни, на немски.",
    de: "Testanruf mit erfundenen Daten.",
  },
  recordingOnly: true,
}

/** Set to true together with adding `public/audio/guide/agent.mp3`; a test keeps the two in step. */
export const demoCallRecorded = false as boolean

/** The scripts whose function is live: a frozen function (see lib/navigation/mvp-freeze.ts) is not offered. */
export function liveVoiceScripts(): VoiceScript[] {
  return voiceScripts.filter((script) => !script.href || !isFrozenPath(script.href))
}

export function voiceAudioPath(locale: Locale, id: string) {
  return `/api/voice/${locale}/${id}`
}
