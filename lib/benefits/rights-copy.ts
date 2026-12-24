import type { RightsAnswers, RightsLocale, RightsStatus } from "./rights"

type Option<V> = { value: V; label: string }

export type RightsStep = {
  id: keyof RightsAnswers
  title: string
  hint?: string
  options: Option<string | number | boolean>[]
}

export type RightsCopy = {
  eyebrow: string
  title: string
  description: string
  step: string
  back: string
  restart: string
  resultTitle: string
  disclaimer: string
  asOf: string
  none: string
  statusHeadings: Record<RightsStatus, string>
  why: string
  next: string
  sources: string
  chatHeading: string
  chatText: string
  chatCta: string
  chatPrompt: string
  steps: RightsStep[]
}

const yes = (l: RightsLocale) => (l === "bg" ? "Да" : "Ja")
const no = (l: RightsLocale) => (l === "bg" ? "Не" : "Nein")

/** The wording of the "Какво ми се полага" screen. Short questions, one per screen. */
export function rightsCopy(locale: RightsLocale): RightsCopy {
  const bg = locale === "bg"
  return {
    eyebrow: bg ? "Помощи и кредити" : "Hilfen und Kredite",
    title: bg ? "Какво ми се полага" : "Was steht mir zu",
    description: bg ? "Няколко кратки въпроса. После виждаш кои помощи може да важат за теб, с официална връзка." : "Ein paar kurze Fragen. Danach siehst du, welche Hilfen für dich gelten können, mit offiziellem Link.",
    step: bg ? "Въпрос {n} от {total}" : "Frage {n} von {total}",
    back: bg ? "Назад" : "Zurück",
    restart: bg ? "Започни отначало" : "Neu starten",
    resultTitle: bg ? "Това може да ти се полага" : "Das kann dir zustehen",
    disclaimer: bg
      ? "Това е ориентация, не е одобрение и не е правен съвет. Решава съответната институция. Заявленията подаваш ти. Отговорите остават само в твоя браузър."
      : "Das ist eine Orientierung, keine Zusage und keine Rechtsberatung. Die zuständige Stelle entscheidet. Anträge stellst du selbst. Deine Antworten bleiben nur in deinem Browser.",
    asOf: bg ? "Правила към {date}" : "Regeln Stand {date}",
    none: bg ? "По тези отговори не виждаме помощ, която да си струва. Ако нещо се промени, опитай пак." : "Nach diesen Antworten sehen wir keine passende Hilfe. Wenn sich etwas ändert, versuche es erneut.",
    statusHeadings: {
      may_apply: bg ? "Може да важи, подай заявление" : "Kann gelten, Antrag stellen",
      wait: bg ? "Още не, изчакай" : "Noch nicht, abwarten",
      check: bg ? "Провери при институцията" : "Bei der Stelle prüfen",
    },
    why: bg ? "Защо" : "Warum",
    next: bg ? "Следваща стъпка" : "Nächster Schritt",
    sources: bg ? "Официални източници" : "Offizielle Quellen",
    chatHeading: bg ? "Имаш въпрос?" : "Fragen?",
    chatText: bg ? "Питай чата как да подадеш заявление или какви документи да подготвиш." : "Frag den Chat, wie du den Antrag stellst oder welche Unterlagen du brauchst.",
    chatCta: bg ? "Към чата" : "Zum Chat",
    chatPrompt: bg ? "Искам да подам заявление за помощ в Германия. С коя да започна и какви документи ми трябват?" : "Ich möchte eine Hilfe in Deutschland beantragen. Womit fange ich an und welche Unterlagen brauche ich?",
    steps: [
      {
        id: "citizenship",
        title: bg ? "Какво е гражданството ти?" : "Welche Staatsangehörigkeit hast du?",
        hint: bg ? "България и Румъния са в ЕС." : "Bulgarien und Rumänien gehören zur EU.",
        options: [
          { value: "eu", label: bg ? "ЕС или ЕИП" : "EU oder EWR" },
          { value: "other", label: bg ? "Друго" : "Andere" },
        ],
      },
      {
        id: "arrival",
        title: bg ? "Колко време си в Германия с адресна регистрация?" : "Wie lange bist du mit Anmeldung in Deutschland?",
        options: [
          { value: "not_registered", label: bg ? "Още нямам регистрация (Anmeldung)" : "Noch keine Anmeldung" },
          { value: "under_3_months", label: bg ? "По-малко от 3 месеца" : "Weniger als 3 Monate" },
          { value: "over_3_months", label: bg ? "3 месеца или повече" : "3 Monate oder länger" },
        ],
      },
      {
        id: "work",
        title: bg ? "Каква е ситуацията ти с работа?" : "Wie sieht es mit Arbeit aus?",
        options: [
          { value: "employed", label: bg ? "Работя по трудов договор" : "Ich bin angestellt" },
          { value: "self_employed", label: bg ? "Работя за себе си (Gewerbe)" : "Ich bin selbstständig (Gewerbe)" },
          { value: "job_seeking", label: bg ? "Търся работа" : "Ich suche Arbeit" },
          { value: "none", label: bg ? "Не работя" : "Ich arbeite nicht" },
          { value: "benefit", label: bg ? "Вече получавам Bürgergeld" : "Ich bekomme schon Bürgergeld" },
        ],
      },
      {
        id: "children",
        title: bg ? "Колко деца живеят с теб?" : "Wie viele Kinder leben bei dir?",
        hint: bg ? "Деца под 18 години." : "Kinder unter 18 Jahren.",
        options: [
          { value: 0, label: "0" },
          { value: 1, label: "1" },
          { value: 2, label: "2" },
          { value: 3, label: bg ? "3 или повече" : "3 oder mehr" },
        ],
      },
      {
        id: "babyOrExpecting",
        title: bg ? "Бременна ли си или има бебе под 1 година?" : "Bist du schwanger oder gibt es ein Baby unter einem Jahr?",
        options: [
          { value: true, label: yes(locale) },
          { value: false, label: no(locale) },
        ],
      },
      {
        id: "income",
        title: bg ? "Стига ли доходът за наем и живот?" : "Reicht das Einkommen für Miete und Leben?",
        hint: bg ? "Груба преценка за цялото домакинство." : "Grobe Einschätzung für den ganzen Haushalt.",
        options: [
          { value: "tight", label: bg ? "Едва стига" : "Es reicht knapp" },
          { value: "ok", label: bg ? "Стига" : "Es reicht" },
        ],
      },
      {
        id: "housing",
        title: bg ? "Къде живееш?" : "Wie wohnst du?",
        options: [
          { value: "rent", label: bg ? "Под наем" : "Zur Miete" },
          { value: "own", label: bg ? "В собствено жилище" : "Im Eigentum" },
          { value: "none", label: bg ? "Друго (при други, без договор)" : "Anders (bei anderen, ohne Vertrag)" },
        ],
      },
      {
        id: "planningToBuyHome",
        title: bg ? "Мислиш ли да купиш жилище в Германия?" : "Willst du in Deutschland eine Wohnung oder ein Haus kaufen?",
        options: [
          { value: true, label: yes(locale) },
          { value: false, label: no(locale) },
        ],
      },
      {
        id: "business",
        title: bg ? "Имаш ли или планираш ли собствена фирма (Gewerbe)?" : "Hast du ein Gewerbe oder planst du eins?",
        options: [
          { value: "none", label: bg ? "Не" : "Nein" },
          { value: "planned", label: bg ? "Планирам" : "Geplant" },
          { value: "under_5", label: bg ? "Имам, под 5 години" : "Ja, unter 5 Jahre alt" },
          { value: "over_5", label: bg ? "Имам, над 5 години" : "Ja, über 5 Jahre alt" },
        ],
      },
    ],
  }
}

/** Questions that make no sense for the answers so far are skipped. */
export function visibleRightsSteps(steps: RightsStep[], answers: Partial<RightsAnswers>): RightsStep[] {
  return steps.filter((step) => {
    if (step.id === "planningToBuyHome") return (answers.children ?? 0) > 0 && answers.housing !== "own"
    return true
  })
}
