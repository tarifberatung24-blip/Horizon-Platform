/**
 * Short spoken explanations of what HORIZON can do ("voice informer").
 *
 * Each script is a few plain sentences (about 10 to 20 seconds when read aloud),
 * so a person who does not want to read long texts can listen instead.
 * The scripts are public product facts: no user data goes into them, so they can
 * be recorded once with a studio voice and served as static files.
 *
 * Recorded files live at `public/audio/guide/<locale>/<id>.mp3`. While a file is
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
}

export const voiceScripts: readonly VoiceScript[] = [
  {
    id: "overview",
    href: null,
    title: { bg: "Какво може HORIZON", de: "Was HORIZON kann" },
    text: {
      bg: "Здравей! HORIZON ти помага с писмата, договорите и сроковете в Германия. Качваш снимка или документ, а ние ти обясняваме на български какво означава и какво да направиш. Избери услуга по-долу и чуй за какво служи.",
      de: "Hallo! HORIZON hilft dir bei Briefen, Verträgen und Fristen in Deutschland. Du lädst ein Foto oder Dokument hoch, und wir erklären dir auf Bulgarisch, was es bedeutet und was du tun kannst. Wähle unten einen Dienst und hör, wofür er gut ist.",
    },
  },
  {
    id: "guide",
    href: "/guide",
    title: { bg: "Разбери писмо", de: "Brief verstehen" },
    text: {
      bg: "Получил си писмо и не го разбираш? Снимай го или качи файла. След няколко секунди виждаш кой го е пратил, какво иска, до кога и каква е следващата ти стъпка.",
      de: "Du hast einen Brief bekommen und verstehst ihn nicht? Mach ein Foto oder lade die Datei hoch. Nach wenigen Sekunden siehst du, wer ihn geschickt hat, was er will, bis wann und was dein nächster Schritt ist.",
    },
  },
  {
    id: "email-generator",
    href: "/email-generator",
    title: { bg: "Изпрати писмо", de: "Brief senden" },
    text: {
      bg: "Трябва да отговориш на институция? Кажи на български какво искаш. HORIZON подготвя писмото на немски и ти го показва. Ти го четеш, и само ако си съгласен, го изпращаш с един клик.",
      de: "Du musst einer Behörde antworten? Sag auf Bulgarisch, was du möchtest. HORIZON bereitet den Brief auf Deutsch vor und zeigt ihn dir. Du liest ihn, und nur wenn du einverstanden bist, sendest du ihn mit einem Klick.",
    },
  },
  {
    id: "inkasso",
    href: "/pruefung",
    title: { bg: "Инкасо проверка", de: "Inkasso-Check" },
    text: {
      bg: "Получил си писмо от инкасо фирма или съдебна покана? Не плащай веднага и не се паникьосвай. Качи писмото и виж дали искането е основателно и какво можеш да направиш.",
      de: "Du hast ein Schreiben von einer Inkassofirma oder einen Mahnbescheid bekommen? Zahle nicht sofort und bleib ruhig. Lade das Schreiben hoch und sieh, ob die Forderung berechtigt ist und was du tun kannst.",
    },
  },
  {
    id: "schufa",
    href: "/schufa",
    title: { bg: "Шуфа помощ", de: "SCHUFA-Hilfe" },
    text: {
      bg: "Шуфа решава дали ще получиш наем, кредит или телефонен договор. Тук разбираш как да поискаш безплатната си справка и получаваш план как да подобриш резултата си.",
      de: "Die SCHUFA entscheidet mit, ob du eine Wohnung, einen Kredit oder einen Handyvertrag bekommst. Hier erfährst du, wie du deine kostenlose Auskunft anforderst, und bekommst einen Plan, um dein Ergebnis zu verbessern.",
    },
  },
  {
    id: "vollmacht",
    href: "/konto/vollmacht",
    title: { bg: "Пълномощно", de: "Vollmacht" },
    text: {
      bg: "Искаш някой да действа от твое име пред институция? Попълни няколко полета и получи готово пълномощно, подготвено за теб.",
      de: "Du möchtest, dass jemand in deinem Namen gegenüber einer Stelle handelt? Fülle ein paar Felder aus und erhalte eine fertig vorbereitete Vollmacht.",
    },
  },
  {
    id: "contracts",
    href: "/vertraege",
    title: { bg: "Договори и срокове", de: "Verträge und Fristen" },
    text: {
      bg: "На едно място виждаш договорите си и сроковете за прекратяване. Така няма да пропуснеш датата и няма да плащаш за нещо, което не ти трябва. Напомняне по имейл получаваш само ако сам го включиш.",
      de: "An einem Ort siehst du deine Verträge und die Kündigungsfristen. So verpasst du kein Datum und zahlst nicht für etwas, das du nicht brauchst. Eine Erinnerung per E-Mail bekommst du nur, wenn du sie selbst einschaltest.",
    },
  },
  {
    id: "kosten-senken",
    href: "/kosten-senken",
    title: { bg: "Намали разходите", de: "Kosten senken" },
    text: {
      bg: "Плащаш ли твърде много за ток, газ или отопление? Качи последната си сметка и подай заявка. Проверяваме дали има по-изгодна тарифа за теб.",
      de: "Zahlst du zu viel für Strom, Gas oder Heizung? Lade deine letzte Rechnung hoch und stelle eine Anfrage. Wir prüfen, ob es für dich einen günstigeren Tarif gibt.",
    },
  },
  {
    id: "steuer",
    href: "/steuer",
    title: { bg: "Данъци", de: "Steuern" },
    text: {
      bg: "Подготви данъчните си документи на едно място. Качваш фишове и разписки, а ние ти показваме какво още трябва да събереш.",
      de: "Bereite deine Steuerunterlagen an einem Ort vor. Du lädst Gehaltsabrechnungen und Belege hoch, und wir zeigen dir, was noch fehlt.",
    },
  },
  {
    id: "assistant",
    href: "/assistant",
    title: { bg: "Асистент", de: "Assistent" },
    text: {
      bg: "Не знаеш откъде да започнеш? Попитай асистента със свои думи, на български. Той те води до правилната услуга и ти казва следващата стъпка.",
      de: "Du weißt nicht, wo du anfangen sollst? Frag den Assistenten in deinen eigenen Worten, auf Bulgarisch. Er führt dich zum richtigen Dienst und nennt dir den nächsten Schritt.",
    },
  },
  {
    id: "forum",
    href: "/forum",
    title: { bg: "Форум", de: "Forum" },
    text: {
      bg: "В нашия форум питаш други българи, четеш новини и предлагаш идеи какво да подобрим в HORIZON.",
      de: "Im Forum fragst du andere Bulgaren, liest Neuigkeiten und schlägst Ideen vor, was wir bei HORIZON verbessern können.",
    },
  },
]

/** The scripts whose function is live: a frozen function (see lib/navigation/mvp-freeze.ts) is not offered. */
export function liveVoiceScripts(): VoiceScript[] {
  return voiceScripts.filter((script) => !script.href || !isFrozenPath(script.href))
}

export function voiceAudioPath(locale: Locale, id: string) {
  return `/audio/guide/${locale}/${id}.mp3`
}
