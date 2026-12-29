// Fixed sentences per call language. Everything else is said by the model in that language.
export const LANGUAGES = {
  de: {
    name: "Deutsch",
    opening: (client) =>
      `Guten Tag, ich rufe im Auftrag von ${client} an. Ich bin Horizon, eine künstliche Intelligenz der neuesten Generation. Darf ich das Gespräch aufzeichnen, um es danach in der Muttersprache zu erklären, und darf ${client} mithören?`,
    stillThere: "Hallo, sind Sie noch da?",
    waiting: "Ja, gerne, ich bleibe so lange am Telefon.",
    goodbye: "Auf Wiederhören, einen schönen Tag noch.", // instead of a goodbye that stands alone: the voice babbles after two words
    giveUp: "Ich kann Sie leider nicht hören. Ich versuche es später noch einmal. Auf Wiederhören.",
    trouble: "Entschuldigung, ich habe gerade ein technisches Problem und melde mich noch einmal. Auf Wiederhören.",
    repeat: "Entschuldigung, das habe ich akustisch nicht verstanden. Können Sie das bitte wiederholen?",
    timeUp: "Ich muss das Gespräch jetzt leider beenden. Vielen Dank für Ihre Hilfe. Auf Wiederhören.",
  },
  bg: {
    name: "Bulgarisch",
    opening: (client) =>
      `Добър ден, обаждам се от името на ${client}. Аз съм Хоризонт, изкуствен интелект от последно поколение. Мога ли да запиша разговора, за да го обясня после на родния език, и може ли ${client} да слуша?`,
    stillThere: "Ало, чувате ли ме?",
    waiting: "Да, разбира се, изчаквам.",
    giveUp: "За съжаление не ви чувам. Ще опитам отново по-късно. Дочуване.",
    trouble: "Извинете, имам технически проблем и ще се обадя отново. Дочуване.",
    repeat: "Извинете, не ви чух добре. Бихте ли повторили?",
    timeUp: "За съжаление трябва да приключа разговора. Благодаря за помощта. Дочуване.",
  },
  ru: {
    name: "Russisch",
    opening: (client) =>
      `Здравствуйте, я звоню по поручению ${client}. Я Горизонт, искусственный интеллект последнего поколения. Можно записать разговор, чтобы потом объяснить его на родном языке, и можно ли ${client} слушать?`,
    stillThere: "Алло, вы меня слышите?",
    waiting: "Да, конечно, я подожду.",
    giveUp: "К сожалению, я вас не слышу. Я перезвоню позже. До свидания.",
    trouble: "Извините, у меня техническая проблема, я перезвоню. До свидания.",
    repeat: "Извините, я не расслышал. Повторите, пожалуйста.",
    timeUp: "К сожалению, мне нужно закончить разговор. Спасибо за помощь. До свидания.",
  },
  pl: {
    name: "Polnisch",
    opening: (client) =>
      `Dzień dobry, dzwonię w imieniu: ${client}. Jestem Horizon, sztuczna inteligencja najnowszej generacji. Czy mogę nagrać tę rozmowę, żeby później wyjaśnić ją w języku ojczystym, i czy ${client} może się przysłuchiwać?`,
    stillThere: "Halo, czy mnie słychać?",
    waiting: "Tak, oczywiście, poczekam.",
    giveUp: "Niestety nie słyszę Państwa. Zadzwonię później. Do widzenia.",
    trouble: "Przepraszam, mam problem techniczny i zadzwonię ponownie. Do widzenia.",
    repeat: "Przepraszam, nie usłyszałem. Czy można powtórzyć?",
    timeUp: "Niestety muszę zakończyć rozmowę. Dziękuję za pomoc. Do widzenia.",
  },
  ro: {
    name: "Rumänisch",
    opening: (client) =>
      `Bună ziua, sun din partea: ${client}. Sunt Horizon, o inteligență artificială de ultimă generație. Pot să înregistrez convorbirea, ca să o explic apoi în limba maternă, și poate ${client} să asculte?`,
    stillThere: "Alo, mă auziți?",
    waiting: "Da, sigur, aștept.",
    giveUp: "Din păcate nu vă aud. Voi suna mai târziu. La revedere.",
    trouble: "Îmi pare rău, am o problemă tehnică și voi suna din nou. La revedere.",
    repeat: "Îmi pare rău, nu am auzit bine. Puteți repeta, vă rog?",
    timeUp: "Din păcate trebuie să închei convorbirea. Vă mulțumesc pentru ajutor. La revedere.",
  },
  en: {
    name: "Englisch",
    opening: (client) =>
      `Hello, I am calling on behalf of ${client}. I am Horizon, an artificial intelligence of the latest generation. May I record this call, so that I can explain it afterwards in their native language, and may ${client} listen in?`,
    stillThere: "Hello, are you still there?",
    waiting: "Of course, I will wait.",
    giveUp: "Unfortunately I cannot hear you. I will try again later. Goodbye.",
    trouble: "Sorry, I have a technical problem and will call again. Goodbye.",
    repeat: "Sorry, I did not catch that. Could you say it again, please?",
    timeUp: "Unfortunately I have to end the call now. Thank you for your help. Goodbye.",
  },
};

export function language(code) {
  const found = LANGUAGES[code];
  if (!found) throw new Error(`unknown language: ${code}`);
  return found;
}

const LATIN = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n",
  о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sht", ъ: "a", ы: "y", ь: "",
  э: "e", ю: "yu", я: "ya",
};
const CYRILLIC = /[\u0400-\u04ff]/;
const writtenInCyrillic = (code) => code === "bg" || code === "ru";

/** Cyrillic names in Latin letters when the call is in a Latin-script language: a German voice cannot read Cyrillic. */
export function forCall(text, code) {
  if (writtenInCyrillic(code)) return text;
  return text.replace(/[\u0400-\u04ff]/g, (letter) => {
    const latin = LATIN[letter.toLowerCase()] ?? "";
    return letter === letter.toLowerCase() ? latin : latin.charAt(0).toUpperCase() + latin.slice(1);
  });
}

/** Whether a text is at least in the script of that language. */
export const inScriptOf = (text, code) => CYRILLIC.test(text) === writtenInCyrillic(code);

/** Words of German offices that are often translated word for word and then mean something else. */
const OFFICE_WORDS = {
  bg: "Das gebe ich weiter = Ще го предам; Das richte ich aus = Ще го предам; Jobcenter = Джобцентър; Orte auf -stadt enden auf -щат (Musterstadt = Мустерщат, Darmstadt = Дармщат); Kindergeld = детски надбавки; Online-Portal = онлайн портал (über das Online-Portal = през онлайн портала); IBAN = IBAN (männlich: „IBAN-ът беше поискан“); Unterlagen sind eingegangen = документите са получени; Sind sie eingegangen? = Получени ли са?; bis wann muss es eingehen = до кога трябва да го получите; Aktenzeichen = номер на преписката; im Auftrag von = от името на; am Apparat = на телефона; offene Rechnung = неплатена сметка; Handyrechnung = сметка за мобилен телефон; Raten = вноски; Ratenzahlung = разсрочено плащане; Antrag = заявление; Mietvertrag = договор за наем; Termin = час или среща; Bescheid = решение; Arbeitsbescheinigung = удостоверение от работодателя; Wie bitte? = Моля?",
  ru: "Das gebe ich weiter = Я это передам; Jobcenter = Джобцентр; Unterlagen sind eingegangen = документы получены; bis wann muss es eingehen = до какого числа вы должны это получить; Aktenzeichen = номер дела; im Auftrag von = по поручению; am Apparat = у телефона; offene Rechnung = неоплаченный счёт; Raten = платежи в рассрочку; Antrag = заявление; Mietvertrag = договор аренды; Termin = приём или встреча; Bescheid = решение; Arbeitsbescheinigung = справка от работодателя; Agentur für Arbeit = агентство по труду",
  pl: "Das gebe ich weiter = Przekażę to; Unterlagen sind eingegangen = dokumenty dotarły; Aktenzeichen = numer sprawy; im Auftrag von = w imieniu; am Apparat = przy telefonie; offene Rechnung = niezapłacony rachunek; Raten = raty; Antrag = wniosek; Mietvertrag = umowa najmu; Termin = termin wizyty; Bescheid = decyzja; Arbeitsbescheinigung = zaświadczenie od pracodawcy",
  ro: "Das gebe ich weiter = Voi transmite asta; Unterlagen sind eingegangen = documentele au fost primite; Aktenzeichen = numărul dosarului; im Auftrag von = din partea; am Apparat = la telefon; offene Rechnung = factură neplătită; Raten = rate; Antrag = cerere; Mietvertrag = contract de închiriere; Termin = programare; Bescheid = decizie; Arbeitsbescheinigung = adeverință de la angajator",
};

export const officeWords = (lang) => (OFFICE_WORDS[lang] ? `So heißt es richtig: ${OFFICE_WORDS[lang]}.` : "");
