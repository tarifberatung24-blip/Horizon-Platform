/**
 * The searchable destination catalog.
 *
 * One list backs the dashboard quick entries, the onboarding services and the
 * chat, so the surfaces cannot disagree about what
 * a service is called or where it lives. Each entry points at a real route; a
 * destination added here becomes reachable from every surface at once.
 */

import type { Locale } from "@/lib/i18n/dictionaries"
import { withoutFrozen } from "./mvp-freeze"

export type ServiceCatalogEntry = {
  id: string
  /** Unlocalized path. The caller prefixes the active locale. */
  href: string
  title: Record<Locale, string>
  detail: Record<Locale, string>
  /** Extra search words a person would actually type, per locale. */
  terms: Record<Locale, string>
  /** True for the user-meaningful functions offered in onboarding. */
  onboarding?: boolean
  /** One short line saying what the person gets, shown on the onboarding card. */
  benefit?: Record<Locale, string>
}

/** Every destination, including the ones frozen outside the MVP (see ./mvp-freeze). */
export const fullServiceCatalog: readonly ServiceCatalogEntry[] = [
  {
    id: "dashboard",
    href: "/dashboard",
    title: { bg: "Начало", de: "Übersicht" },
    detail: { bg: "Най-важните ти услуги", de: "Deine wichtigsten Dienste" },
    terms: { bg: "табло dashboard начало", de: "dashboard start home" },
  },
  {
    id: "guide",
    href: "/guide",
    title: { bg: "HORIZON Guide", de: "HORIZON Guide" },
    detail: { bg: "Помощ за личен случай", de: "Hilfe für einen persönlichen Vorgang" },
    terms: { bg: "помощ случай писмо отговор срок", de: "hilfe fall brief antwort frist" },
    onboarding: true,
    benefit: { bg: "Помощ за личен случай с ясни следващи стъпки", de: "Hilfe für einen persönlichen Vorgang mit klaren nächsten Schritten" }
  },
  {
    id: "inkasso",
    href: "/pruefung",
    title: { bg: "Inkasso Check", de: "Inkasso-Check" },
    detail: { bg: "Провери писмо за Inkasso или Mahnbescheid", de: "Ein Inkasso- oder Mahnschreiben prüfen" },
    terms: { bg: "инкассо inkasso писмо mahnung mahnbescheid вземане", de: "inkasso mahnung mahnbescheid forderung gläubiger" },
    onboarding: true,
    benefit: { bg: "Провери писмо за Inkasso и виж какво да направиш", de: "Ein Inkasso- oder Mahnschreiben prüfen und den nächsten Schritt sehen" }
  },
  {
    id: "schufa",
    href: "/schufa",
    title: { bg: "Шуфа помощ", de: "SCHUFA-Hilfe" },
    detail: { bg: "Безплатна справка и план за подобряване", de: "Kostenlose Auskunft und Plan zur Verbesserung" },
    terms: { bg: "шуфа schufa кредитна история платежоспособност точки", de: "schufa bonität auskunft kredit score" },
    onboarding: true,
    benefit: { bg: "Безплатна справка и план за подобряване", de: "Kostenlose Auskunft und Plan zur Verbesserung" }
  },
  {
    id: "email-generator",
    href: "/email-generator",
    title: { bg: "Изпрати писмо", de: "Brief senden" },
    detail: { bg: "Сканирай, напиши на български, изпрати на немски", de: "Scannen, auf Bulgarisch schreiben, auf Deutsch senden" },
    terms: { bg: "писмо отговор институция превод немски сканирай изпрати имейл pdf", de: "brief schreiben behörde antwort übersetzung scannen senden email pdf" },
    onboarding: true,
    benefit: { bg: "Сканирай, напиши на български и изпрати на немски", de: "Scannen, auf Bulgarisch schreiben und auf Deutsch senden" }
  },
  {
    id: "email",
    href: "/konto/integrationen/email",
    title: { bg: "Имейл", de: "E-Mail" },
    detail: { bg: "Свържи личния си Gmail и управлявай връзката", de: "Persönliches Gmail verbinden und verwalten" },
    terms: { bg: "имейл gmail поща свързване изпращане", de: "e-mail email gmail postfach verbinden senden" },
    onboarding: true,
    benefit: { bg: "Свържи имейла си за изпращане от твой адрес", de: "E-Mail verbinden und von deiner Adresse senden" }
  },
  {
    id: "vollmacht",
    href: "/konto/vollmacht",
    title: { bg: "Център за пълномощни", de: "Vollmacht-Center" },
    detail: { bg: "Подготви и управлявай пълномощно безплатно", de: "Vollmacht kostenlos vorbereiten und verwalten" },
    terms: { bg: "пълномощно представител институция доставчик", de: "vollmacht bevollmächtigung vertretung versorger behörde" },
    onboarding: true,
    benefit: { bg: "Подготви пълномощно безплатно", de: "Vollmacht kostenlos vorbereiten" }
  },
  {
    id: "documents",
    href: "/documents",
    title: { bg: "Качи писмо или документ", de: "Brief oder Dokument hochladen" },
    detail: { bg: "Виж какво означава и какво да направиш", de: "Sieh, was es bedeutet und was zu tun ist" },
    terms: { bg: "писмо качи документи pdf снимай сканирай", de: "brief hochladen dokumente pdf fotografieren scannen" },
    onboarding: true,
    benefit: { bg: "Виж какво означава и какво да направиш", de: "Sieh, was es bedeutet und was zu tun ist" }
  },
  {
    id: "contracts",
    href: "/vertraege",
    title: { bg: "Договори", de: "Verträge" },
    detail: { bg: "Договори и срокове", de: "Verträge und Fristen" },
    terms: { bg: "договор прекратяване разходи krankenkasse kfz ток газ", de: "vertrag kündigung kosten krankenkasse kfz strom gas" },
    onboarding: true,
    benefit: { bg: "Прегледай договорите и сроковете им", de: "Verträge und ihre Fristen im Blick behalten" }
  },
  {
    id: "kosten-senken",
    href: "/kosten-senken",
    title: { bg: "Намаляване на разходи", de: "Kosten senken" },
    detail: { bg: "Проверка на ток, газ или отопление", de: "Strom-, Gas- oder Heizkosten prüfen lassen" },
    terms: { bg: "ток газ отопление разход спестяване проверка", de: "strom gas heizung kosten sparen prüfung" },
    onboarding: true,
    benefit: { bg: "Провери разходите за ток, газ и отопление", de: "Strom-, Gas- und Heizkosten prüfen" }
  },
  {
    id: "steuer",
    href: "/steuer",
    title: { bg: "Данъци", de: "Steuern" },
    detail: { bg: "Подготви данъчни документи", de: "Steuerunterlagen vorbereiten" },
    terms: { bg: "данък декларация finanzamt kindergeld anspruch wohngeld", de: "steuer steuererklärung finanzamt kindergeld anspruch wohngeld" },
    onboarding: true,
    benefit: { bg: "Подготви данъчните си документи", de: "Steuerunterlagen vorbereiten" }
  },
  {
    id: "voice-guide",
    href: "/hoeren",
    title: { bg: "Чуй какво мога", de: "Hör, was ich kann" },
    detail: { bg: "Кратко гласово обяснение на услугите", de: "Kurze Sprachbeschreibung der Dienste" },
    terms: { bg: "глас слушай аудио обяснение информатор какво можеш помощ", de: "stimme hören audio erklärung sprache hilfe was kannst du" },
  },
  {
    id: "kindergeld",
    href: "/kindergeld",
    title: { bg: "Kindergeld", de: "Kindergeld" },
    detail: { bg: "Заявление за Kindergeld със снимка на документ", de: "Kindergeld-Antrag mit Foto eines Dokuments" },
    terms: { bg: "киндергелд детски добавки дете семейна каса familienkasse акт за раждане", de: "kindergeld familienkasse kind antrag geburtsurkunde" },
  },
  {
    id: "welcome-desk",
    href: "/welcome-desk",
    title: { bg: "Welcome Desk за работодатели", de: "Welcome Desk für Arbeitgeber" },
    detail: { bg: "Въвеждане на нови служители от чужбина, на техния език", de: "Neue Mitarbeitende aus dem Ausland in ihrer Sprache einarbeiten" },
    terms: { bg: "работодател welcome desk служители наемане онбординг чуждестранни работници", de: "arbeitgeber welcome desk mitarbeiter einstellung onboarding ausland" },
  },
  {
    id: "assistant",
    href: "/assistant",
    title: { bg: "HORIZON асистент", de: "HORIZON Assistent" },
    detail: { bg: "Въпроси по потвърдените ти данни", de: "Fragen zu deinen bestätigten Daten" },
    terms: { bg: "асистент чатбот въпрос помощ", de: "assistent chatbot frage hilfe" },
    onboarding: true,
    benefit: { bg: "Въпроси по твоите потвърдени данни", de: "Fragen zu deinen bestätigten Daten" }
  },
  {
    id: "phone",
    href: "/dashboard?view=calls",
    title: { bg: "Телефонен консултант", de: "Telefonberater" },
    detail: { bg: "Обажда се вместо теб и ти дава отчет", de: "Ruft für dich an und gibt dir einen Bericht" },
    terms: { bg: "обади се телефон обаждане разговор учреждение час термин", de: "anrufen telefon anruf gespräch behörde termin" },
  },
  {
    id: "jobs",
    href: "/dashboard?view=jobs",
    title: { bg: "Намери работа в Германия", de: "Arbeit in Deutschland finden" },
    detail: { bg: "Търси обяви по професия и град", de: "Stellen nach Beruf und Stadt suchen" },
    terms: { bg: "работа обяви търся работа джобцентър агенция по заетостта", de: "arbeit stellen job jobsuche stellenangebote arbeitssuche bewerbung" },
  },
  {
    id: "cv",
    href: "/dashboard?view=cv",
    title: { bg: "Автобиография за Германия", de: "Lebenslauf für Deutschland" },
    detail: { bg: "Кратки въпроси, готова автобиография на немски", de: "Kurze Fragen, fertiger Lebenslauf auf Deutsch" },
    terms: { bg: "автобиография сиви cv лебенслауф кандидатстване работа", de: "lebenslauf cv bewerbung bewerbungsunterlagen arbeit" },
  },
  {
    id: "rights",
    href: "/dashboard?view=rights",
    title: { bg: "Какво ми се полага", de: "Was steht mir zu" },
    detail: { bg: "Кратки въпроси, после кои помощи може да важат за теб", de: "Kurze Fragen, dann welche Hilfen für dich gelten können" },
    terms: { bg: "помощи полага право kindergeld wohngeld elterngeld kinderzuschlag кредит kfw семейство деца наем", de: "anspruch ansprüche leistungen hilfen kindergeld wohngeld elterngeld kinderzuschlag kfw kredit familie förderung" },
  },
  {
    id: "forum",
    href: "/forum",
    title: { bg: "HORIZON Forum", de: "HORIZON Forum" },
    detail: { bg: "Въпроси и опит от общността", de: "Fragen und Erfahrungen teilen" },
    terms: { bg: "форум мнение въпрос тема", de: "forum frage meinung thema" },
  },
  {
    id: "vollmacht-chat",
    href: "/dashboard?q=Vollmacht",
    title: { bg: "Пълномощно", de: "Vollmacht" },
    detail: { bg: "Подготви и подпиши пълномощно за служба", de: "Vollmacht für eine Stelle vorbereiten und unterschreiben" },
    terms: { bg: "пълномощно упълномощавам служба джобцентър подпис", de: "vollmacht bevollmächtigen amt stelle unterschreiben" },
  },
  {
    id: "security",
    href: "/security",
    title: { bg: "Сигурност и проверка", de: "Sicherheit und Prüfung" },
    detail: { bg: "Как пазим и проверяваме работата", de: "Wie wir schützen und prüfen" },
    terms: { bg: "сигурност проверка доверие запис пълномощно изкуствен интелект redhead", de: "sicherheit prüfung vertrauen aufnahme vollmacht künstliche intelligenz redhead" },
  },
  {
    id: "profile",
    href: "/profil",
    title: { bg: "Профил", de: "Profil" },
    detail: { bg: "Данни и настройки", de: "Angaben und Einstellungen" },
    terms: { bg: "акаунт настройки поверителност лични данни име фамилия дата на раждане телефон", de: "konto einstellungen datenschutz persönliche daten name geburtsdatum telefon" },
  },
]

/** The destinations offered today: the full catalog without the frozen functions. */
export const serviceCatalog: readonly ServiceCatalogEntry[] = withoutFrozen(fullServiceCatalog)

/** Every onboarding function, frozen ones included (admin statistics keep counting old choices). */
export const allOnboardingServices: readonly ServiceCatalogEntry[] = fullServiceCatalog.filter(
  (entry) => entry.onboarding === true && entry.benefit !== undefined,
)

/** The user-meaningful functions shown on the onboarding services step. */
export const onboardingServices: readonly ServiceCatalogEntry[] = serviceCatalog.filter(
  (entry) => entry.onboarding === true && entry.benefit !== undefined,
)

// Validity of a stored id does not depend on the freeze: priorities saved earlier stay recognised.
const onboardingServiceIds = new Set(
  fullServiceCatalog.filter((entry) => entry.onboarding === true && entry.benefit !== undefined).map((entry) => entry.id),
)

export function isOnboardingServiceId(value: unknown): value is string {
  return typeof value === "string" && onboardingServiceIds.has(value)
}

/** Substring filter over title, detail and terms. Empty query returns the whole catalog. */
export function filterServiceCatalog(query: string, locale: Locale): ServiceCatalogEntry[] {
  const term = query.trim().toLocaleLowerCase(locale)
  if (!term) return [...serviceCatalog]
  return serviceCatalog.filter((entry) =>
    `${entry.title[locale]} ${entry.detail[locale]} ${entry.terms[locale]}`
      .toLocaleLowerCase(locale)
      .includes(term),
  )
}
