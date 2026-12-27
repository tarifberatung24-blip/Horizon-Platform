/**
 * "Какво ми се полага" — a short orientation on which German benefits and
 * subsidised loans may apply to a person.
 *
 * Pure and deterministic: no model, no storage, no network. The answers stay in
 * the browser. It never promises an entitlement, never calculates an amount and
 * never files anything; every card points to the official source, and the
 * person applies themselves. Rules and figures are dated (`RIGHTS_RULES_AS_OF`).
 *
 * Sources read on 2026-12-24 (see docs in the research report):
 * - Kindergeld, first three months of an EU citizen: § 62 Abs. 1a EStG
 * - Bürgergeld, first three months / job-search-only residence: § 7 SGB II
 * - KfW 308 (Merkblatt Stand 08/2026), KfW 300 (Merkblatt Stand 12/2025),
 *   KfW StartGeld 067 (Merkblatt Stand 18.06.2026)
 * - Kleinunternehmer § 19 UStG, Investitionsabzugsbetrag § 7g EStG
 * The loan interest rates and the monthly Kindergeld/Kinderzuschlag amounts were
 * only seen on secondary sites, so they are shown as a dated hint or not at all.
 */

export const RIGHTS_RULES_AS_OF = "2026-12-24"

export type RightsLocale = "bg" | "de"
type Text = Record<RightsLocale, string>

export type Citizenship = "eu" | "other"
export type Arrival = "not_registered" | "under_3_months" | "over_3_months"
export type WorkStatus = "employed" | "self_employed" | "job_seeking" | "none" | "benefit"
export type ChildCount = 0 | 1 | 2 | 3
export type IncomeSituation = "tight" | "ok"
export type Housing = "rent" | "own" | "none"
export type BusinessStage = "none" | "planned" | "under_5" | "over_5"

export type RightsAnswers = {
  citizenship: Citizenship
  arrival: Arrival
  work: WorkStatus
  /** 3 means three or more. */
  children: ChildCount
  /** Pregnant, or the youngest child is under one year old. */
  babyOrExpecting: boolean
  income: IncomeSituation
  housing: Housing
  planningToBuyHome: boolean
  business: BusinessStage
}

export type RightsStatus = "may_apply" | "wait" | "check"

export type RightsLink = { label: Text; url: string }

export type RightsItem = {
  id:
    | "kindergeld"
    | "kinderzuschlag"
    | "wohngeld"
    | "buergergeld"
    | "elterngeld"
    | "bildung_teilhabe"
    | "kfw_home"
    | "kfw_startgeld"
    | "kleinunternehmer"
    | "investitionsabzug"
  status: RightsStatus
  title: Text
  /** One or two plain sentences: why this card is shown. */
  why: Text
  /** Optional dated figure, never a promise. */
  figure?: Text
  /** What the person should do or bring next. */
  next: Text
  links: RightsLink[]
}

const LINKS = {
  kindergeld: { label: { bg: "Familienkasse: Kindergeld", de: "Familienkasse: Kindergeld" }, url: "https://www.arbeitsagentur.de/familie-und-kinder/kindergeld" },
  estg62: { label: { bg: "Закон: § 62 EStG", de: "Gesetz: § 62 EStG" }, url: "https://www.gesetze-im-internet.de/estg/__62.html" },
  kiz: { label: { bg: "Familienkasse: Kinderzuschlag", de: "Familienkasse: Kinderzuschlag" }, url: "https://www.arbeitsagentur.de/familie-und-kinder/kinderzuschlag-kiiz" },
  wohngeld: { label: { bg: "Wohngeld (BMWSB)", de: "Wohngeld (BMWSB)" }, url: "https://www.bmwsb.bund.de/Webs/BMWSB/DE/themen/stadt-wohnen/wohnraumfoerderung/wohngeld/wohngeld-node.html" },
  buergergeld: { label: { bg: "Агенция по заетостта: Bürgergeld", de: "Bundesagentur: Bürgergeld" }, url: "https://www.arbeitsagentur.de/arbeitslos-arbeit-finden/buergergeld" },
  sgb2: { label: { bg: "Закон: § 7 SGB II", de: "Gesetz: § 7 SGB II" }, url: "https://www.gesetze-im-internet.de/sgb_2/__7.html" },
  elterngeld: { label: { bg: "Familienportal: Elterngeld", de: "Familienportal: Elterngeld" }, url: "https://familienportal.de/familienportal/familienleistungen/elterngeld" },
  but: { label: { bg: "Образование и участие (BMAS)", de: "Bildung und Teilhabe (BMAS)" }, url: "https://www.bmas.de/DE/Arbeit/Grundsicherung-Buergergeld/Leistungen-und-Bedarfe/Bildung-und-Teilhabe/bildung-und-teilhabe.html" },
  kfw308: { label: { bg: "KfW 308: страница", de: "KfW 308: Produktseite" }, url: "https://www.kfw.de/inlandsfoerderung/Privatpersonen/Bestehende-Immobilie/F%C3%B6rderprodukte/Wohneigentum-f%C3%BCr-Familien-Bestandserwerb-(308)/" },
  kfw308Merkblatt: { label: { bg: "KfW 308: Merkblatt (08/2026)", de: "KfW 308: Merkblatt (08/2026)" }, url: "https://www.kfw.de/PDF/Download-Center/F%C3%B6rderprogramme-(Inlandsf%C3%B6rderung)/PDF-Dokumente/6000005152_M_308.pdf" },
  kfw300Merkblatt: { label: { bg: "KfW 300: Merkblatt (12/2025)", de: "KfW 300: Merkblatt (12/2025)" }, url: "https://www.kfw.de/PDF/Download-Center/F%C3%B6rderprogramme-(Inlandsf%C3%B6rderung)/PDF-Dokumente/6000005060_M_300_WEF.pdf" },
  startgeld: { label: { bg: "KfW StartGeld: Merkblatt (06/2026)", de: "KfW StartGeld: Merkblatt (06/2026)" }, url: "https://www.kfw.de/PDF/Download-Center/F%C3%B6rderprogramme-(Inlandsf%C3%B6rderung)/PDF-Dokumente/6000002258_M_067_StartGeld.pdf" },
  ustg19: { label: { bg: "Закон: § 19 UStG", de: "Gesetz: § 19 UStG" }, url: "https://www.gesetze-im-internet.de/ustg_1980/__19.html" },
  estg7g: { label: { bg: "Закон: § 7g EStG", de: "Gesetz: § 7g EStG" }, url: "https://www.gesetze-im-internet.de/estg/__7g.html" },
} satisfies Record<string, RightsLink>

const KFW_308_CAP: Record<1 | 2 | 3, string> = { 1: "140.000", 2: "160.000", 3: "180.000" }

const isWorking = (work: WorkStatus) => work === "employed" || work === "self_employed"

/** Kindergeld for an EU citizen is paused for three months unless there is German work income (§ 62 Abs. 1a EStG). */
function kindergeld(a: RightsAnswers): RightsItem | null {
  if (a.children === 0) return null
  const base = {
    id: "kindergeld" as const,
    title: { bg: "Kindergeld", de: "Kindergeld" },
    figure: { bg: "Към 2026: 259 € на дете на месец. Провери сумата при Familienkasse.", de: "Stand 2026: 259 € je Kind und Monat. Betrag bei der Familienkasse prüfen." },
    links: [LINKS.kindergeld, LINKS.estg62],
  }
  if (a.arrival === "not_registered") {
    return {
      ...base,
      status: "check",
      why: { bg: "Нужни са адресна регистрация (Anmeldung) и данъчен номер (Steuer-ID). Без тях Familienkasse не може да започне.", de: "Voraussetzung sind Wohnsitz (Anmeldung) und Steuer-ID. Ohne beides kann die Familienkasse nicht starten." },
      next: { bg: "Първо направи Anmeldung. После подай заявление за Kindergeld.", de: "Zuerst Anmeldung machen, danach Kindergeld beantragen." },
    }
  }
  if (a.citizenship === "eu") {
    const first3 = a.arrival === "under_3_months"
    if (first3 && !isWorking(a.work)) {
      return {
        ...base,
        status: "wait",
        why: { bg: "През първите 3 месеца след регистрацията гражданин на ЕС няма право на Kindergeld, освен ако има доход от работа или самостоятелна дейност в Германия.", de: "In den ersten 3 Monaten nach der Anmeldung besteht als EU-Bürger kein Anspruch, außer mit Einkünften aus Arbeit oder Selbstständigkeit in Deutschland." },
        next: { bg: "Подготви акта за раждане и Steuer-ID. Подай заявлението след третия месец или веднага щом започнеш работа.", de: "Geburtsurkunde und Steuer-ID bereithalten. Antrag nach dem 3. Monat oder sobald du arbeitest." },
      }
    }
    if (isWorking(a.work)) {
      return {
        ...base,
        status: "may_apply",
        why: { bg: "Като гражданин на ЕС с работа в Германия и деца обикновено има смисъл да подадеш заявление.", de: "Als EU-Bürger mit Arbeit in Deutschland und Kindern lohnt sich in der Regel ein Antrag." },
        next: { bg: "Подай заявление в Familienkasse. Нужни: Steuer-ID, акт за раждане, адресна регистрация.", de: "Antrag bei der Familienkasse stellen. Nötig: Steuer-ID, Geburtsurkunde, Anmeldung." },
      }
    }
    return {
      ...base,
      status: "check",
      why: { bg: "След 3-те месеца важи само ако правото ти на пребиваване не е единствено заради търсене на работа. Familienkasse решава.", de: "Nach den 3 Monaten gilt das nur, wenn dein Aufenthaltsrecht nicht allein auf der Arbeitsuche beruht. Die Familienkasse entscheidet." },
      next: { bg: "Попитай Familienkasse и си подготви документите.", de: "Bei der Familienkasse nachfragen und Unterlagen bereitlegen." },
    }
  }
  return {
    ...base,
    status: "check",
    why: { bg: "Извън ЕС правото зависи от вида разрешение за пребиваване (§ 62 Abs. 2 EStG).", de: "Außerhalb der EU hängt der Anspruch von der Art des Aufenthaltstitels ab (§ 62 Abs. 2 EStG)." },
    next: { bg: "Имай готова карта за пребиваване и попитай Familienkasse.", de: "Aufenthaltstitel bereithalten und bei der Familienkasse nachfragen." },
  }
}

function kinderzuschlag(a: RightsAnswers): RightsItem | null {
  if (a.children === 0 || !isWorking(a.work) || a.income !== "tight") return null
  const waiting = a.citizenship === "eu" && a.arrival === "under_3_months"
  return {
    id: "kinderzuschlag",
    status: waiting ? "wait" : "may_apply",
    title: { bg: "Kinderzuschlag", de: "Kinderzuschlag" },
    why: waiting
      ? { bg: "Върви заедно с Kindergeld, а то е на пауза през първите 3 месеца.", de: "Hängt am Kindergeld, das in den ersten 3 Monaten pausiert sein kann." }
      : { bg: "Работиш, имаш деца и доходът едва стига. Тази помощ е за семейства с нисък доход от работа.", de: "Du arbeitest, hast Kinder und das Geld reicht knapp. Der Zuschlag ist für Familien mit niedrigem Erwerbseinkommen." },
    figure: { bg: "Към 2026: до 297 € на дете на месец, ако доходът е в границите. Провери в калкулатора.", de: "Stand 2026: bis zu 297 € je Kind und Monat, wenn das Einkommen passt. Im Rechner prüfen." },
    next: { bg: "Направи проверката в официалния калкулатор на Familienkasse, после подай заявление.", de: "Im Rechner der Familienkasse prüfen, dann Antrag stellen." },
    links: [LINKS.kiz],
  }
}

function wohngeld(a: RightsAnswers): RightsItem | null {
  if (a.work === "benefit" || a.housing === "none") return null
  if (a.income !== "tight") {
    return a.housing === "rent"
      ? {
          id: "wohngeld",
          status: "check",
          title: { bg: "Wohngeld", de: "Wohngeld" },
          why: { bg: "Плащаш наем. Дали доходът ти е под границата зависи от размера на домакинството и от наема.", de: "Du zahlst Miete. Ob dein Einkommen reicht, hängt von Haushaltsgröße und Miete ab." },
          next: { bg: "Пусни Wohngeld-калкулатора на твоята община.", de: "Den Wohngeld-Rechner deiner Gemeinde ausprobieren." },
          links: [LINKS.wohngeld],
        }
      : null
  }
  return {
    id: "wohngeld",
    status: a.housing === "rent" ? "may_apply" : "check",
    title: { bg: "Wohngeld", de: "Wohngeld" },
    why: a.housing === "rent"
      ? { bg: "Плащаш наем и доходът едва стига. Wohngeld е помощ за наема за хора с нисък доход.", de: "Du zahlst Miete und das Geld reicht knapp. Wohngeld ist ein Mietzuschuss für niedrige Einkommen." }
      : { bg: "Имаш собствено жилище. Има помощ за разходите по жилището (Lastenzuschuss), условията са по-строги.", de: "Du wohnst im Eigentum. Es gibt einen Lastenzuschuss, die Voraussetzungen sind strenger." },
    next: { bg: "Подай заявление в общината или Wohngeldstelle. Нужни: договор за наем, доказателство за доход.", de: "Antrag bei der Wohngeldstelle deiner Gemeinde. Nötig: Mietvertrag, Einkommensnachweise." },
    links: [LINKS.wohngeld],
  }
}

function buergergeld(a: RightsAnswers): RightsItem | null {
  if (a.work === "benefit" || a.income !== "tight") return null
  const links = [LINKS.buergergeld, LINKS.sgb2]
  if (a.work === "employed" || a.work === "self_employed") {
    return {
      id: "buergergeld",
      status: "check",
      title: { bg: "Bürgergeld (допълване)", de: "Bürgergeld (Aufstocken)" },
      why: { bg: "Ако заплатата не стига за семейството, Jobcenter може да допълни. Решава се според домакинството.", de: "Reicht der Lohn für die Familie nicht, kann das Jobcenter aufstocken. Es entscheidet sich am ganzen Haushalt." },
      next: { bg: "Попитай Jobcenter. Носи трудов договор, фишове за заплата, наем.", de: "Beim Jobcenter nachfragen. Arbeitsvertrag, Lohnabrechnungen, Mietvertrag mitbringen." },
      links,
    }
  }
  if (a.citizenship === "eu") {
    const first3 = a.arrival !== "over_3_months"
    return {
      id: "buergergeld",
      status: first3 ? "wait" : "check",
      title: { bg: "Bürgergeld", de: "Bürgergeld" },
      why: first3
        ? { bg: "През първите 3 месеца гражданин на ЕС без работа е изключен от Bürgergeld. Ако правото ти на пребиваване е само заради търсене на работа, изключението остава и след това (до 5 години пребиваване).", de: "In den ersten 3 Monaten sind EU-Bürger ohne Arbeit ausgeschlossen. Beruht das Aufenthaltsrecht nur auf der Arbeitsuche, bleibt der Ausschluss danach bestehen (bis 5 Jahre Aufenthalt)." }
        : { bg: "Ако правото ти на пребиваване е само заради търсене на работа, си изключен. Има изключение след 5 години пребиваване. Jobcenter решава.", de: "Beruht dein Aufenthaltsrecht nur auf der Arbeitsuche, bist du ausgeschlossen. Ausnahme nach 5 Jahren Aufenthalt. Das Jobcenter entscheidet." },
      next: { bg: "Не разчитай на тази помощ без консултация. Първо намери работа или потърси безплатен съвет (Sozialberatung).", de: "Nicht ohne Beratung darauf verlassen. Erst Arbeit suchen oder kostenlose Sozialberatung nutzen." },
      links,
    }
  }
  return {
    id: "buergergeld",
    status: "check",
    title: { bg: "Bürgergeld", de: "Bürgergeld" },
    why: { bg: "Малък или никакъв доход. Дали можеш да я получиш зависи от разрешението ти за пребиваване.", de: "Wenig oder kein Einkommen. Ob das geht, hängt von deinem Aufenthaltstitel ab." },
    next: { bg: "Попитай Jobcenter. Носи документ за самоличност, карта за пребиваване, наем.", de: "Beim Jobcenter nachfragen. Ausweis, Aufenthaltstitel, Mietvertrag mitbringen." },
    links,
  }
}

function elterngeld(a: RightsAnswers): RightsItem | null {
  if (!a.babyOrExpecting) return null
  const registered = a.arrival !== "not_registered"
  return {
    id: "elterngeld",
    status: registered && a.citizenship === "eu" ? "may_apply" : "check",
    title: { bg: "Elterngeld", de: "Elterngeld" },
    why: registered
      ? { bg: "Бременност или бебе под 1 година. Elterngeld е за родители, които се грижат за детето си и работят по-малко или не работят.", de: "Schwangerschaft oder Baby unter einem Jahr. Elterngeld ist für Eltern, die ihr Kind betreuen und weniger oder nicht arbeiten." }
      : { bg: "Нужно е местоживеене в Германия. Направи първо Anmeldung.", de: "Voraussetzung ist ein Wohnsitz in Deutschland. Zuerst Anmeldung." },
    next: { bg: "Заявлението е към Elterngeldstelle на твоята провинция. Подай го навреме, плащането е с ограничено връщане назад.", de: "Antrag bei der Elterngeldstelle deines Landes. Früh stellen, rückwirkend gibt es nur begrenzt." },
    links: [LINKS.elterngeld],
  }
}

function bildungTeilhabe(a: RightsAnswers): RightsItem | null {
  if (a.children === 0) return null
  if (a.income !== "tight" && a.work !== "benefit") return null
  return {
    id: "bildung_teilhabe",
    status: "may_apply",
    title: { bg: "Образование и участие", de: "Bildung und Teilhabe" },
    why: { bg: "Семейства с нисък доход получават допълнителна помощ за ученически пособия, обяд, екскурзии и клубове на децата.", de: "Familien mit niedrigem Einkommen bekommen Hilfe für Schulbedarf, Mittagessen, Ausflüge und Vereine der Kinder." },
    next: { bg: "Заявява се отделно в Jobcenter или общината. При Wohngeld или Kinderzuschlag трябва да подадеш заявление.", de: "Wird getrennt beantragt, beim Jobcenter oder der Kommune. Bei Wohngeld oder Kinderzuschlag musst du es beantragen." },
    links: [LINKS.but],
  }
}

function kfwHome(a: RightsAnswers): RightsItem | null {
  if (!a.planningToBuyHome || a.children === 0 || a.housing === "own") return null
  return {
    id: "kfw_home",
    status: "check",
    title: { bg: "KfW кредит за дом", de: "KfW-Kredit fürs Eigenheim" },
    why: { bg: "Семейство с дете, което купува първо жилище. Няма условие за гражданство или вид разрешение, но банката проверява платежоспособността.", de: "Familie mit Kind, die ihre erste Wohnung kauft. Keine Staatsangehörigkeits- oder Aufenthaltsbedingung, die Bank prüft aber die Bonität." },
    figure: {
      bg: `KfW 308 (стара сграда, енергиен клас F/G/H и ремонт): до ${KFW_308_CAP[a.children as 1 | 2 | 3]} € за ${a.children === 3 ? "3 и повече деца" : `${a.children} дете/деца`}. KfW 300 е за нов строеж. Лихвата виж на kfw.de (Stand Merkblatt 308: 08/2026).`,
      de: `KfW 308 (Bestand, Klasse F/G/H und Sanierung): bis ${KFW_308_CAP[a.children as 1 | 2 | 3]} € bei ${a.children === 3 ? "3 oder mehr Kindern" : `${a.children} Kind(ern)`}. KfW 300 ist für Neubau. Zins auf kfw.de (Merkblatt 308 Stand 08/2026).`,
    },
    next: {
      bg: "Заявката минава през банка и трябва да е подадена преди нотариалния договор. Доходът на домакинството е ограничен (90 000 € при 1 дете, +10 000 € за всяко следващо). Не купувай, преди да си проверил.",
      de: "Der Antrag läuft über eine Bank und muss vor dem Notarvertrag gestellt sein. Das Haushaltseinkommen ist begrenzt (90.000 € bei 1 Kind, +10.000 € je weiteres). Erst prüfen, dann kaufen.",
    },
    links: [LINKS.kfw308, LINKS.kfw308Merkblatt, LINKS.kfw300Merkblatt],
  }
}

function startgeld(a: RightsAnswers): RightsItem | null {
  if (a.business !== "planned" && a.business !== "under_5") return null
  return {
    id: "kfw_startgeld",
    status: "may_apply",
    title: { bg: "KfW StartGeld", de: "KfW StartGeld" },
    why: { bg: "Кредит за основаване на фирма или за фирма под 5 години (от първия приход).", de: "Kredit für Gründung oder Firmen unter 5 Jahren (ab dem ersten Umsatz)." },
    figure: { bg: "До 200 000 € на проект, от които най-много 80 000 € за оборотни средства (Merkblatt 06/2026).", de: "Bis 200.000 € je Vorhaben, davon höchstens 80.000 € für Betriebsmittel (Merkblatt 06/2026)." },
    next: { bg: "Заявява се чрез банка, преди да започне проектът. Подготви бизнес план.", de: "Antrag über eine Bank, bevor das Vorhaben beginnt. Businessplan vorbereiten." },
    links: [LINKS.startgeld],
  }
}

function kleinunternehmer(a: RightsAnswers): RightsItem | null {
  if (a.business === "none" && a.work !== "self_employed") return null
  return {
    id: "kleinunternehmer",
    status: "check",
    title: { bg: "Без ДДС (Kleinunternehmer)", de: "Kleinunternehmerregelung" },
    why: { bg: "При малък оборот не начисляваш ДДС. Важи при оборот до 25 000 € за предходната година и до 100 000 € за текущата (§ 19 UStG).", de: "Bei kleinem Umsatz ohne Umsatzsteuer: bis 25.000 € im Vorjahr und bis 100.000 € im laufenden Jahr (§ 19 UStG)." },
    next: { bg: "Отбележи го при Finanzamt. Реши с данъчен консултант, ако не си сигурен.", de: "Beim Finanzamt anzeigen. Bei Unsicherheit Steuerberatung fragen." },
    links: [LINKS.ustg19],
  }
}

function investitionsabzug(a: RightsAnswers): RightsItem | null {
  if (a.business === "none") return null
  return {
    id: "investitionsabzug",
    status: "check",
    title: { bg: "Данъчна отстъпка за инвестиции", de: "Investitionsabzugsbetrag" },
    why: { bg: "Можеш да приспаднеш до 50% от планирани покупки за фирмата още преди да ги направиш, ако печалбата е под 200 000 € (§ 7g EStG).", de: "Bis zu 50 % geplanter Anschaffungen können schon vorher abgezogen werden, wenn der Gewinn unter 200.000 € liegt (§ 7g EStG)." },
    next: { bg: "Обсъди с данъчен консултант, това е индивидуален данъчен въпрос.", de: "Mit der Steuerberatung klären, das ist eine individuelle Steuerfrage." },
    links: [LINKS.estg7g],
  }
}

const ORDER: Record<RightsStatus, number> = { may_apply: 0, wait: 1, check: 2 }

/** The cards for these answers: the likely ones first. Never an approval or an amount for the person. */
export function evaluateRights(answers: RightsAnswers): RightsItem[] {
  const items = [kindergeld, kinderzuschlag, wohngeld, buergergeld, elterngeld, bildungTeilhabe, kfwHome, startgeld, kleinunternehmer, investitionsabzug]
    .map((rule) => rule(answers))
    .filter((item): item is RightsItem => item !== null)
  return items
    .map((item, index) => ({ item, index }))
    .sort((x, y) => ORDER[x.item.status] - ORDER[y.item.status] || x.index - y.index)
    .map(({ item }) => item)
}

export const EMPTY_RIGHTS_ANSWERS: RightsAnswers = {
  citizenship: "eu",
  arrival: "over_3_months",
  work: "employed",
  children: 0,
  babyOrExpecting: false,
  income: "ok",
  housing: "rent",
  planningToBuyHome: false,
  business: "none",
}
