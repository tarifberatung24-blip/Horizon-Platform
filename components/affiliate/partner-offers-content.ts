import type { FillProduct } from "@/lib/affiliate/fill-card"
import type { Locale } from "@/lib/i18n/dictionaries"

/**
 * Copy for the fill card, the chat offer card and the Strom/Gas/DSL pages.
 * No prices, savings or customer counts: every claim stays verifiable.
 */
export const fillCardCopy: Record<
  Locale,
  {
    title: string
    intro: string
    check: string
    missing: string
    copy: string
    copied: string
    scanTitle: string
    scanHint: string
    scanCta: string
    scanning: string
    scanFailed: string
    scanLimited: string
    edit: string
    copyAll: string
    copiedAll: string
    scanNothing: string
    offerTitle: string
    offerNote: string
    offerCta: string
  }
> = {
  bg: {
    title: "Карта за попълване",
    intro: "Стойностите са в реда на полетата в калкулатора. Копирай всяка и я постави при партньора.",
    check: "провери",
    missing: "не е намерено — остави полето празно",
    copy: "Копирай",
    copied: "Копирано",
    scanTitle: "Сканирай документ и получи готови стойности",
    scanHint: "Снимай или качи талон, стара полица или сметка. Без вход в профила. Стойностите се четат за момента и не се запазват.",
    scanCta: "Снимай или качи документ",
    scanning: "Чета документа…",
    scanFailed: "Документът не можа да бъде прочетен. Опитай с по-ясна снимка.",
    scanLimited: "Много сканирания за кратко време. Опитай след няколко минути или попълни ръчно.",
    edit: "Поправи стойността",
    copyAll: "Копирай всичко",
    copiedAll: "Всичко е копирано",
    scanNothing: "В документа не намерих нужните данни. Можеш да попълниш калкулатора ръчно.",
    offerTitle: "Сравни и сключи",
    offerNote: "Договорът се сключва при партньора, не при HORIZON.",
    offerCta: "Към калкулатора",
  },
  de: {
    title: "Ausfüllhilfe",
    intro: "Die Werte stehen in der Reihenfolge der Rechner-Felder. Kopiere jeden Wert und füge ihn beim Partner ein.",
    check: "prüfen",
    missing: "nicht gefunden — Feld leer lassen",
    copy: "Kopieren",
    copied: "Kopiert",
    scanTitle: "Dokument scannen und fertige Werte erhalten",
    scanHint: "Foto oder Datei von Zulassungsbescheinigung, alter Police oder Rechnung. Ohne Anmeldung möglich. Die Werte werden nur kurz gelesen und nicht gespeichert.",
    scanCta: "Dokument fotografieren oder hochladen",
    scanning: "Dokument wird gelesen …",
    scanFailed: "Das Dokument konnte nicht gelesen werden. Versuche ein schärferes Foto.",
    scanLimited: "Zu viele Scans in kurzer Zeit. Versuche es in einigen Minuten erneut oder fülle von Hand aus.",
    edit: "Wert korrigieren",
    copyAll: "Alles kopieren",
    copiedAll: "Alles kopiert",
    scanNothing: "Im Dokument habe ich die nötigen Angaben nicht gefunden. Du kannst den Rechner von Hand ausfüllen.",
    offerTitle: "Vergleichen und abschließen",
    offerNote: "Der Vertrag wird beim Partner geschlossen, nicht bei HORIZON.",
    offerCta: "Zum Rechner",
  },
}

type OfferPageCopy = {
  meta: { title: string; description: string }
  eyebrow: string
  title: string
  lead: string
  bullets: string[]
  widget: { eyebrow: string; title: string; intro: string; privacy: string; loadCta: string; fallbackCta: string }
  notice: string
}

const POWER_GAS_NOTICE = {
  bg: "Тази страница подготвя данните ти. Сравнението и договорът са при партньора; няма гарантирано спестяване или най-добра тарифа.",
  de: "Diese Seite bereitet deine Angaben vor. Vergleich und Vertrag laufen beim Partner; es gibt keine garantierte Ersparnis und keinen „besten“ Tarif.",
} as const

const WIDGET_PRIVACY = {
  bg: "Калкулаторът е на партньора (CHECK24). Докато не натиснеш бутона, не се зарежда нищо от него. След клик партньорът може да постави бисквитки.",
  de: "Der Rechner stammt vom Partner (CHECK24). Bis zum Klick wird nichts von dort geladen. Danach kann der Partner Cookies setzen.",
} as const

export const offerPageCopy: Record<"strom" | "gas" | "dsl", Record<Locale, OfferPageCopy>> = {
  strom: {
    bg: {
      meta: { title: "Ток: сравни тарифи с данните от сметката", description: "Подготви пощенски код и годишно потребление от сметката си и сравни тарифи за ток при партньора." },
      eyebrow: "HORIZON by VZG · Ток",
      title: "Ток: подготви данните и сравни при партньора",
      lead: "Сканирай последната си сметка и получи готови стойности за калкулатора: пощенски код, потребление и текущи цени.",
      bullets: ["Стойности в реда на калкулатора", "Неясните стойности са отбелязани за проверка", "Договорът се сключва при партньора"],
      widget: { eyebrow: "Калкулатор", title: "Сравни тарифи за ток", intro: "Калкулаторът е на партньора. Препиши стойностите от картата за попълване.", privacy: WIDGET_PRIVACY.bg, loadCta: "Зареди калкулатора", fallbackCta: "Отвори при партньора" },
      notice: POWER_GAS_NOTICE.bg,
    },
    de: {
      meta: { title: "Strom: Tarife mit den Daten aus deiner Rechnung vergleichen", description: "Bereite Postleitzahl und Jahresverbrauch aus deiner Rechnung vor und vergleiche Stromtarife beim Partner." },
      eyebrow: "HORIZON by VZG · Strom",
      title: "Strom: Angaben vorbereiten und beim Partner vergleichen",
      lead: "Scanne deine letzte Rechnung und erhalte fertige Werte für den Rechner: Postleitzahl, Verbrauch und aktuelle Preise.",
      bullets: ["Werte in der Reihenfolge des Rechners", "Unsichere Werte sind zum Prüfen markiert", "Der Vertrag wird beim Partner geschlossen"],
      widget: { eyebrow: "Rechner", title: "Stromtarife vergleichen", intro: "Der Rechner stammt vom Partner. Übertrage die Werte aus der Ausfüllhilfe.", privacy: WIDGET_PRIVACY.de, loadCta: "Rechner laden", fallbackCta: "Beim Partner öffnen" },
      notice: POWER_GAS_NOTICE.de,
    },
  },
  gas: {
    bg: {
      meta: { title: "Газ: сравни тарифи с данните от сметката", description: "Подготви пощенски код и годишно потребление от сметката си и сравни тарифи за газ при партньора." },
      eyebrow: "HORIZON by VZG · Газ",
      title: "Газ: подготви данните и сравни при партньора",
      lead: "Сканирай последната си сметка и получи готови стойности за калкулатора: пощенски код, потребление и текущи цени.",
      bullets: ["Стойности в реда на калкулатора", "Неясните стойности са отбелязани за проверка", "Договорът се сключва при партньора"],
      widget: { eyebrow: "Калкулатор", title: "Сравни тарифи за газ", intro: "Калкулаторът е на партньора. Препиши стойностите от картата за попълване.", privacy: WIDGET_PRIVACY.bg, loadCta: "Зареди калкулатора", fallbackCta: "Отвори при партньора" },
      notice: POWER_GAS_NOTICE.bg,
    },
    de: {
      meta: { title: "Gas: Tarife mit den Daten aus deiner Rechnung vergleichen", description: "Bereite Postleitzahl und Jahresverbrauch aus deiner Rechnung vor und vergleiche Gastarife beim Partner." },
      eyebrow: "HORIZON by VZG · Gas",
      title: "Gas: Angaben vorbereiten und beim Partner vergleichen",
      lead: "Scanne deine letzte Rechnung und erhalte fertige Werte für den Rechner: Postleitzahl, Verbrauch und aktuelle Preise.",
      bullets: ["Werte in der Reihenfolge des Rechners", "Unsichere Werte sind zum Prüfen markiert", "Der Vertrag wird beim Partner geschlossen"],
      widget: { eyebrow: "Rechner", title: "Gastarife vergleichen", intro: "Der Rechner stammt vom Partner. Übertrage die Werte aus der Ausfüllhilfe.", privacy: WIDGET_PRIVACY.de, loadCta: "Rechner laden", fallbackCta: "Beim Partner öffnen" },
      notice: POWER_GAS_NOTICE.de,
    },
  },
  dsl: {
    bg: {
      meta: { title: "DSL и интернет: сравни при партньора", description: "Сравни DSL и интернет тарифи за твоя адрес при партньора." },
      eyebrow: "HORIZON by VZG · Интернет",
      title: "DSL и интернет: сравни при партньора",
      lead: "Наличността и цената зависят от адреса ти. Сравнението се прави изцяло при партньора.",
      bullets: ["Подготви адреса си", "Сравни скорост, срок и цена при партньора", "Договорът се сключва при партньора"],
      widget: { eyebrow: "Партньор", title: "Сравни интернет тарифи", intro: "Продължаваш към страницата на партньора, където въвеждаш адреса си.", privacy: "При клик се отваряш страницата на партньора (CHECK24) в нов прозорец. Дотогава не се зарежда нищо от него.", loadCta: "Към сравнението", fallbackCta: "Към сравнението" },
      notice: "HORIZON не сравнява тарифите и не гарантира наличност или цена. Сравнението и договорът са при партньора.",
    },
    de: {
      meta: { title: "DSL & Internet: beim Partner vergleichen", description: "Vergleiche DSL- und Internettarife für deine Adresse beim Partner." },
      eyebrow: "HORIZON by VZG · Internet",
      title: "DSL & Internet: beim Partner vergleichen",
      lead: "Verfügbarkeit und Preis hängen von deiner Adresse ab. Der Vergleich findet vollständig beim Partner statt.",
      bullets: ["Adresse bereithalten", "Tempo, Laufzeit und Preis beim Partner vergleichen", "Der Vertrag wird beim Partner geschlossen"],
      widget: { eyebrow: "Partner", title: "Internettarife vergleichen", intro: "Du gehst zur Seite des Partners und gibst dort deine Adresse ein.", privacy: "Mit dem Klick öffnest du die Seite des Partners (CHECK24) in einem neuen Fenster. Vorher wird nichts von dort geladen.", loadCta: "Zum Vergleich", fallbackCta: "Zum Vergleich" },
      notice: "HORIZON vergleicht die Tarife nicht und garantiert weder Verfügbarkeit noch Preis. Vergleich und Vertrag laufen beim Partner.",
    },
  },
}

/** CHECK24 power / gas widgets (partner id 1174585; Tarifcheck Kfz 203170 stays separate). */
export const check24Widgets: Record<Exclude<FillProduct, "kfz">, { containerId: string; src: string }> = {
  strom: {
    containerId: "c24pp-power-iframe",
    src: "https://files.check24.net/widgets/auto/1174585/c24pp-power-iframe/power-iframe.js",
  },
  gas: {
    containerId: "c24pp-gas-iframe",
    src: "https://files.check24.net/widgets/auto/1174585/c24pp-gas-iframe/gas-iframe.js",
  },
}
