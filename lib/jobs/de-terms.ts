/**
 * The job and place words a Bulgarian-speaking person is likely to type, in the German
 * the job exchange expects. A small fixed list, no AI: a word that is not in it is left
 * as typed and the screen tells the person to write it in German.
 */
const JOBS: Record<string, string> = {
  "болногледачка": "Pflegekraft", "болногледач": "Pflegekraft", "санитар": "Pflegehelfer", "медицинска сестра": "Krankenpfleger",
  "заварчик": "Schweißer", "шофьор": "Fahrer", "камионджия": "Berufskraftfahrer", "складов работник": "Lagerarbeiter", "склад": "Lagerarbeiter",
  "чистач": "Reinigungskraft", "чистачка": "Reinigungskraft", "строител": "Bauarbeiter", "зидар": "Maurer", "бояджия": "Maler",
  "готвач": "Koch", "помощник готвач": "Küchenhilfe", "сервитьор": "Kellner", "сервитьорка": "Kellnerin", "продавач": "Verkäufer",
  "продавачка": "Verkäuferin", "електротехник": "Elektriker", "електротехник монтажник": "Elektriker", "монтажник": "Monteur",
  "механик": "Mechaniker", "автомеханик": "Kfz-Mechaniker", "пекар": "Bäcker", "градинар": "Gärtner", "дърводелец": "Tischler",
  "водопроводчик": "Installateur", "оператор на машина": "Maschinenbediener", "работник в производство": "Produktionshelfer",
  "пакетиране": "Verpacker", "куриер": "Kurier", "хамалин": "Helfer", "общ работник": "Helfer", "охранител": "Sicherheitsmitarbeiter",
  "рецепционист": "Rezeptionist", "детегледачка": "Kinderbetreuerin", "учител": "Lehrer", "счетоводител": "Buchhalter",
  "програмист": "Softwareentwickler", "инженер": "Ingenieur",
}

const PLACES: Record<string, string> = {
  "берлин": "Berlin", "хамбург": "Hamburg", "мюнхен": "München", "кьолн": "Köln", "франкфурт": "Frankfurt am Main",
  "щутгарт": "Stuttgart", "дюселдорф": "Düsseldorf", "дортмунд": "Dortmund", "есен": "Essen", "лайпциг": "Leipzig",
  "дрезден": "Dresden", "хановер": "Hannover", "нюрнберг": "Nürnberg", "бремен": "Bremen", "дуйсбург": "Duisburg",
  "бохум": "Bochum", "манхайм": "Mannheim", "карлсруе": "Karlsruhe", "аугсбург": "Augsburg", "висбаден": "Wiesbaden",
  "майнц": "Mainz", "киел": "Kiel", "любек": "Lübeck", "росток": "Rostock", "саарбрюкен": "Saarbrücken",
  "вюрцбург": "Würzburg", "регенсбург": "Regensburg", "улм": "Ulm", "бон": "Bonn", "аахен": "Aachen", "германия": "Deutschland",
}

function lookup(table: Record<string, string>, value: string): string {
  const key = value.trim().toLowerCase().replace(/\s+/g, " ")
  return table[key] ?? value
}

export function toGermanJobWord(value: string): string {
  return lookup(JOBS, value)
}

export function toGermanPlace(value: string): string {
  return lookup(PLACES, value)
}

export function hasCyrillic(value: string): boolean {
  return /[\u0400-\u04FF]/.test(value)
}

const LANGUAGES: Record<string, string> = {
  "немски": "Deutsch", "английски": "Englisch", "български": "Bulgarisch", "румънски": "Rumänisch", "руски": "Russisch",
  "полски": "Polnisch", "турски": "Türkisch", "френски": "Französisch", "италиански": "Italienisch", "испански": "Spanisch",
  "украински": "Ukrainisch", "сръбски": "Serbisch", "гръцки": "Griechisch", "арабски": "Arabisch",
}

/** The language names a Bulgarian speaker types, in German for the CV. */
export function toGermanLanguage(value: string): string {
  return lookup(LANGUAGES, value)
}
