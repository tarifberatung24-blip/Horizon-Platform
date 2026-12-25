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
  "софия": "Sofia", "пловдив": "Plovdiv", "варна": "Varna", "бургас": "Burgas", "русе": "Ruse", "стара загора": "Stara Zagora",
  "плевен": "Pleven", "добрич": "Dobritsch", "сливен": "Sliwen", "шумен": "Schumen", "перник": "Pernik", "хасково": "Chaskowo",
  "ямбол": "Jambol", "пазарджик": "Pasardschik", "благоевград": "Blagoewgrad", "велико търново": "Weliko Tarnowo", "враца": "Wraza",
  "габрово": "Gabrowo", "видин": "Widin", "монтана": "Montana", "кърджали": "Kardschali", "силистра": "Silistra", "ловеч": "Lowetsch",
  "търговище": "Targowischte", "разград": "Rasgrad", "кюстендил": "Kjustendil", "смолян": "Smoljan", "пещера": "Peschtera",
  "българия": "Bulgarien", "румъния": "Rumänien", "полша": "Polen", "турция": "Türkei", "сърбия": "Serbien", "гърция": "Griechenland",
  "букурещ": "Bukarest", "вюрцбург": "Würzburg", "регенсбург": "Regensburg", "улм": "Ulm", "бон": "Bonn", "аахен": "Aachen", "германия": "Deutschland",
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

/** For the CV text: the German name when known, otherwise Latin letters (never Cyrillic). "Пловдив, България" is read part by part. */
export function toCvPlace(value: string): string {
  return value.split(",").map((part) => toLatinName(lookup(PLACES, part.trim()))).filter(Boolean).join(", ")
}

/** Words that appear in names of firms and schools and have a normal German word. */
const ORG_WORDS: Record<string, string> = {
  "гимназия": "Gymnasium", "професионална": "Berufliches", "техникум": "Technikum", "университет": "Universität", "колеж": "College",
  "училище": "Schule", "средно": "Mittel", "основно": "Grund", "по": "für", "и": "und", "ресторант": "Restaurant", "транспорт": "Transport",
  "метал": "Metall", "дърво": "Holz", "строителство": "Bau", "строителна": "Bau", "фирма": "Firma", "хотел": "Hotel", "магазин": "Geschäft",
  "склад": "Lager", "завод": "Werk", "болница": "Krankenhaus", "клиника": "Klinik", "пример": "Beispiel", "машиностроене": "Maschinenbau",
  "механотехника": "Mechanotechnik", "дървообработване": "Holzverarbeitung", "електротехника": "Elektrotechnik", "туризъм": "Tourismus",
}

/** A firm or school name for a German reader: known words in German, the rest (names) in Latin letters. */
export function toCvOrg(value: string): string {
  if (!hasCyrillic(value)) return value
  return value
    .split(/(\s+)/)
    .map((part) => (/^\s+$/.test(part) ? part : ORG_WORDS[part.toLowerCase()] ?? toLatinName(part)))
    .join("")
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
  const exact = lookup(LANGUAGES, value)
  if (exact !== value) return exact
  // "Български език", "български (майчин)": the first known word decides.
  const word = value.toLowerCase().split(/[^\p{L}]+/u).find((part) => part in LANGUAGES)
  return word ? LANGUAGES[word] : toLatinName(value)
}

const LATIN: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
  п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya",
  ы: "y", э: "e", ё: "yo",
}

/**
 * Names of people, firms and schools cannot be translated, but a German employer cannot read Cyrillic.
 * They are written in Latin letters (the Bulgarian "streamlined" system, also used in passports).
 */
export function transliterate(value: string): string {
  return value.replace(/[\u0400-\u04FF]/g, (char) => {
    const lower = LATIN[char.toLowerCase()]
    if (lower === undefined) return char
    return char === char.toLowerCase() ? lower : lower.charAt(0).toUpperCase() + lower.slice(1)
  })
}

/** A name for a German reader: unchanged when it has no Cyrillic, otherwise in Latin letters. */
export function toLatinName(value: string): string {
  return hasCyrillic(value) ? transliterate(value) : value
}
