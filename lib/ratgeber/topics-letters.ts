import type { GuideTopic } from "./types"

/**
 * Letters a resident actually receives and does not understand: a Mahnung, a
 * refused Kindergeld claim, a tax assessment, a Jobcenter decision.
 *
 * These pages are written for the search a worried reader types the day the letter
 * arrives ("какво означава Mahnung"). Every deadline below was read from the
 * statute on gesetze-im-internet.de on 2026-12-23 and is cited in `sources`; the
 * register of what was checked is `docs/research/LETTER_GUIDES_OFFICIAL_SOURCES.md`.
 * Re-check the statute before changing a number here.
 *
 * Amounts, fees and rates are deliberately absent: they change, and the letter in
 * the reader's hand is the authority for them. The pages explain what the letter
 * is, which clock it starts and what to check; they do not give legal advice.
 */
export const guideTopicsLetters: GuideTopic[] = [
  {
    slug: "mahnung",
    category: "letters",
    germanName: "Mahnung",
    keywords: {
      bg: [
        "какво означава Mahnung",
        "Mahnung писмо",
        "Mahnbescheid какво да правя",
        "Inkasso писмо Германия",
        "напомняне за плащане Германия",
      ],
      de: ["Mahnung erhalten", "Mahnbescheid Widerspruch", "Inkasso Schreiben", "Zahlungserinnerung", "Vollstreckungsbescheid Einspruch"],
    },
    content: {
      bg: {
        title: "Какво означава Mahnung? Писмо за неплатена сметка",
        summary:
          "Mahnung е напомняне, че не си платил навреме. Виж как да я различиш от Mahnbescheid от съда, кой срок тече и какво да провериш, преди да платиш.",
        intro:
          "Mahnung е писмо от фирма, която смята, че й дължиш пари: фактура, абонамент, билет, онлайн поръчка. Само по себе си това не е решение на съд и няма срок по закон, но в писмото обикновено е посочена дата за плащане. Опасното е друго: понякога под името „Mahnung“ или „Inkasso“ идва документ от съда, и тогава срокът е две седмици. Първата работа е да разбереш кое от двете държиш в ръка.",
        scope: [
          "Zahlungserinnerung — любезно напомняне, често с нов срок за плащане.",
          "Mahnung — по-строго писмо, понякога 1., 2. или „последна“ Mahnung. Не е документ на съда.",
          "Inkasso-писмо — от фирма, на която вземането е прехвърлено или възложено. И то не е документ на съда.",
          "Mahnbescheid — документ от съда (Amtsgericht), връчва се официално. Съдът не е проверил дали вземането е основателно.",
          "Vollstreckungsbescheid — следва, ако не си възразил срещу Mahnbescheid навреме. Дава на кредитора право да събира принудително.",
        ],
        steps: [
          {
            title: "Определи какъв документ държиш",
            body: "Погледни подателя и заглавието. Ако пише Amtsgericht или Mahnbescheid и е връчен официално (с отбелязана дата на връчване), това е съдебен документ и срокът тече от деня на връчването. Обикновена Mahnung или Inkasso-писмо по пощата или имейл не е такъв.",
          },
          {
            title: "Запиши датата и срока",
            body: "При Mahnbescheid законът дава две седмици от връчването, за да платиш или да възразиш (Widerspruch) пред съда. Срокът не се удължава, затова го запиши веднага. При обикновена Mahnung срокът е този, който е написан в писмото.",
          },
          {
            title: "Провери дали вземането е истинско",
            body: "Сравни името, номера на фактурата, периода и сумата с това, което знаеш. Провери дали вече си платил, дали си прекратил договора навреме и дали фирмата изобщо е твоят кредитор. Ако не си сигурен, поискай писмено подробна сметка на вземането (Forderungsaufstellung).",
          },
          {
            title: "Реши: плащане, частично или възражение",
            body: "Ако дългът е основателен, плащането спира по-нататъшните разходи. Ако е основателен само отчасти, можеш да възразиш частично. Ако е неоснователен, възрази писмено. При Mahnbescheid възражението е Widerspruch пред съда в срока от две седмици; формулярът е приложен към документа.",
          },
          {
            title: "Запази всичко",
            body: "Пази писмото, плика (датата на връчване е важна), доказателствата за плащане и кореспонденцията. Ако получиш Vollstreckungsbescheid, срещу него има Einspruch, пак в срок от две седмици от връчването.",
          },
        ],
        documents: [
          "Самото писмо и пликът, ако документът е връчен официално",
          "Оригиналната фактура или договор",
          "Доказателство за плащане (банков извлек, касова бележка)",
          "Писмото за прекратяване на договора, ако си го прекратявал",
          "Пълната кореспонденция с фирмата",
        ],
        pitfalls: [
          "Да не отвориш официален плик от съда, защото „сигурно е реклама“. Срокът тече от връчването, не от деня, в който си го прочел.",
          "Да не отговориш на Mahnbescheid, защото сумата ти се струва грешна. Ако не възразиш навреме, може да последва Vollstreckungsbescheid.",
          "Да платиш веднага, без да провериш. Mahnbescheid е издаден, без съдът да е проверил основателността на вземането, така че проверката е твоя.",
          "Да кликнеш линк или да платиш по SMS или имейл, които не можеш да свържеш с известен кредитор. Потребителските организации предупреждават, че такива съобщения често са неискрени.",
          "Да смяташ, че всяка Mahnung те прави длъжник в забава. Кога настъпва забава, зависи от фактурата и от датите, не само от наличието на писмо.",
        ],
        faq: [
          {
            question: "Каква е разликата между Mahnung и Mahnbescheid?",
            answer:
              "Mahnung идва от кредитора и няма срок по закон освен посочения в писмото. Mahnbescheid идва от съда по искане на кредитора, връчва се официално и дава две седмици за плащане или Widerspruch. Съдът не проверява дали вземането е основателно.",
          },
          {
            question: "Кога съм в забава (Verzug)?",
            answer:
              "По общо правило, ако не платиш след Mahnung, която е изпратена след падежа. Забава може да настъпи и без Mahnung, например при дата на плащане по календар. За вземане за плащане забавата настъпва най-късно 30 дни след падежа и получаването на фактурата, а при потребители само ако във фактурата изрично е посочено това последствие.",
          },
          {
            question: "Трябва ли да плащам разходите на Inkasso?",
            answer:
              "Ако наистина си в забава, обикновено носиш разумните разходи на кредитора. Ако дългът е неоснователен или не си бил в забава, нямаш такова задължение. Размерът на таксите варира, затова не го приемай без проверка и поискай подробна сметка.",
          },
          {
            question: "Какво става, ако изпусна срока за Widerspruch?",
            answer:
              "Кредиторът може да поиска Vollstreckungsbescheid. Срещу него още има Einspruch в срок от две седмици от връчването. Ако и този срок мине, документът може да се изпълни принудително.",
          },
        ],
      },
      de: {
        title: "Mahnung erhalten: Was sie bedeutet und was jetzt gilt",
        summary:
          "Eine Mahnung erinnert an eine unbezahlte Forderung. So unterscheidest du sie vom gerichtlichen Mahnbescheid, welche Frist läuft und was du vor dem Zahlen prüfst.",
        intro:
          "Eine Mahnung ist ein Schreiben eines Unternehmens, das glaubt, du schuldest ihm Geld: Rechnung, Abo, Ticket, Online-Bestellung. Sie ist keine Entscheidung eines Gerichts und hat keine gesetzliche Frist, meist steht aber ein Zahlungstermin im Schreiben. Gefährlich ist etwas anderes: Manchmal ist das, was wie eine Mahnung oder ein Inkasso-Schreiben aussieht, ein Mahnbescheid vom Gericht, und dann beträgt die Frist zwei Wochen. Zuerst klärst du, welches der beiden Schreiben du in der Hand hältst.",
        scope: [
          "Zahlungserinnerung – freundliche Erinnerung, oft mit neuer Zahlungsfrist.",
          "Mahnung – strengeres Schreiben, teils 1., 2. oder „letzte“ Mahnung. Kein Gerichtsdokument.",
          "Inkasso-Schreiben – von einem Unternehmen, dem die Forderung abgetreten oder übertragen wurde. Ebenfalls kein Gerichtsdokument.",
          "Mahnbescheid – Dokument des Amtsgerichts, wird förmlich zugestellt. Das Gericht hat nicht geprüft, ob die Forderung berechtigt ist.",
          "Vollstreckungsbescheid – folgt, wenn du dem Mahnbescheid nicht rechtzeitig widersprichst. Der Gläubiger darf dann vollstrecken.",
        ],
        steps: [
          {
            title: "Klären, welches Dokument vorliegt",
            body: "Absender und Überschrift ansehen. Steht dort Amtsgericht oder Mahnbescheid und wurde es förmlich zugestellt (mit Zustellungsdatum), ist es ein Gerichtsdokument und die Frist läuft ab Zustellung. Eine gewöhnliche Mahnung oder ein Inkasso-Schreiben per Post oder E-Mail ist das nicht.",
          },
          {
            title: "Datum und Frist notieren",
            body: "Beim Mahnbescheid gibt das Gesetz zwei Wochen ab Zustellung, um zu zahlen oder dem Gericht gegenüber Widerspruch zu erheben. Die Frist wird nicht verlängert, also sofort notieren. Bei einer normalen Mahnung gilt die Frist aus dem Schreiben.",
          },
          {
            title: "Prüfen, ob die Forderung stimmt",
            body: "Name, Rechnungsnummer, Zeitraum und Betrag mit deinen Unterlagen vergleichen. Prüfen, ob du schon bezahlt hast, den Vertrag rechtzeitig gekündigt hast und ob die Firma überhaupt dein Gläubiger ist. Bei Zweifeln schriftlich eine genaue Forderungsaufstellung verlangen.",
          },
          {
            title: "Entscheiden: zahlen, teilweise oder widersprechen",
            body: "Ist die Forderung berechtigt, verhindert die Zahlung weitere Kosten. Ist sie nur teilweise berechtigt, kann der Widerspruch auf einen Teil beschränkt werden. Ist sie unberechtigt, schriftlich widersprechen. Beim Mahnbescheid ist das der Widerspruch beim Gericht innerhalb von zwei Wochen; das Formular liegt dem Bescheid bei.",
          },
          {
            title: "Alles aufbewahren",
            body: "Schreiben, Briefumschlag (das Zustellungsdatum ist wichtig), Zahlungsnachweise und Schriftverkehr aufbewahren. Kommt ein Vollstreckungsbescheid, gibt es dagegen den Einspruch, ebenfalls binnen zwei Wochen ab Zustellung.",
          },
        ],
        documents: [
          "Das Schreiben und der Umschlag, wenn förmlich zugestellt",
          "Ursprüngliche Rechnung oder Vertrag",
          "Zahlungsnachweis (Kontoauszug, Quittung)",
          "Kündigungsschreiben, falls gekündigt wurde",
          "Der gesamte Schriftverkehr mit der Firma",
        ],
        pitfalls: [
          "Gerichtspost ungeöffnet liegen lassen, weil sie „bestimmt Werbung“ ist. Die Frist läuft ab Zustellung, nicht ab dem Tag des Lesens.",
          "Auf einen Mahnbescheid nicht reagieren, weil der Betrag falsch erscheint. Ohne rechtzeitigen Widerspruch kann ein Vollstreckungsbescheid folgen.",
          "Sofort zahlen, ohne zu prüfen. Ein Mahnbescheid ergeht, ohne dass das Gericht die Berechtigung der Forderung geprüft hat. Die Prüfung liegt bei dir.",
          "Links anklicken oder per SMS oder E-Mail zahlen, wenn du den Gläubiger nicht zuordnen kannst. Verbraucherzentralen warnen, dass solche Nachrichten oft unseriös sind.",
          "Davon ausgehen, dass jede Mahnung automatisch Verzug begründet. Wann Verzug eintritt, hängt von Rechnung und Daten ab, nicht allein vom Schreiben.",
        ],
        faq: [
          {
            question: "Was ist der Unterschied zwischen Mahnung und Mahnbescheid?",
            answer:
              "Die Mahnung kommt vom Gläubiger und hat keine gesetzliche Frist außer der im Schreiben genannten. Der Mahnbescheid kommt vom Gericht auf Antrag des Gläubigers, wird förmlich zugestellt und gibt zwei Wochen zum Zahlen oder Widersprechen. Das Gericht prüft nicht, ob die Forderung berechtigt ist.",
          },
          {
            question: "Wann bin ich im Verzug?",
            answer:
              "In der Regel, wenn du nach einer Mahnung, die nach Fälligkeit erfolgt, nicht zahlst. Verzug kann auch ohne Mahnung eintreten, etwa bei einem kalendermäßig bestimmten Zahlungstermin. Bei Geldforderungen tritt er spätestens 30 Tage nach Fälligkeit und Zugang der Rechnung ein, bei Verbrauchern aber nur, wenn die Rechnung auf diese Folge besonders hingewiesen hat.",
          },
          {
            question: "Muss ich Inkassokosten zahlen?",
            answer:
              "Wenn du tatsächlich im Verzug bist, trägst du in der Regel die angemessenen Kosten des Gläubigers. Ist die Forderung unberechtigt oder warst du nicht im Verzug, besteht diese Pflicht nicht. Die Höhe der Gebühren schwankt, deshalb nicht ungeprüft akzeptieren und eine Aufstellung verlangen.",
          },
          {
            question: "Was passiert, wenn ich die Widerspruchsfrist verpasse?",
            answer:
              "Der Gläubiger kann den Vollstreckungsbescheid beantragen. Dagegen gibt es noch den Einspruch binnen zwei Wochen ab Zustellung. Verstreicht auch diese Frist, kann der Bescheid vollstreckt werden.",
          },
        ],
      },
    },
    sources: [
      { label: "§ 692 ZPO — Mahnbescheid (zwei Wochen)", url: "https://www.gesetze-im-internet.de/zpo/__692.html" },
      { label: "§ 700 ZPO — Einspruch gegen den Vollstreckungsbescheid", url: "https://www.gesetze-im-internet.de/zpo/__700.html" },
      { label: "§ 339 ZPO — Einspruchsfrist", url: "https://www.gesetze-im-internet.de/zpo/__339.html" },
      { label: "§ 286 BGB — Verzug des Schuldners", url: "https://www.gesetze-im-internet.de/bgb/__286.html" },
      {
        label: "Verbraucherzentrale — Gerichtliches Mahnverfahren: Was tun bei einem Mahnbescheid?",
        url: "https://www.verbraucherzentrale.de/wissen/geld-versicherungen/kredit-schulden-insolvenz/gerichtliches-mahnverfahren-was-tun-bei-einem-mahnbescheid-10851",
      },
      { label: "Verbraucherzentrale — Inkasso-Check", url: "https://www.verbraucherzentrale.de/inkasso-check-start" },
    ],
  },
  {
    slug: "kindergeld-ablehnung",
    category: "letters",
    germanName: "Kindergeld Ablehnungsbescheid",
    keywords: {
      bg: [
        "отказ за Kindergeld",
        "Kindergeld Ablehnung",
        "Einspruch Kindergeld",
        "Familienkasse отказ писмо",
        "Kindergeld отказано какво да направя",
      ],
      de: ["Kindergeld abgelehnt", "Kindergeld Ablehnungsbescheid", "Einspruch Kindergeld", "Familienkasse Einspruch Frist", "Kindergeld Bescheid prüfen"],
    },
    content: {
      bg: {
        title: "Отказ за Kindergeld: какво да направиш в срока",
        summary:
          "Получил си писмо от Familienkasse, че Kindergeld е отказано. Виж откога тече срокът от един месец за Einspruch, какво да провериш и как да възразиш.",
        intro:
          "Отказът за Kindergeld идва като решение (Bescheid) от Familienkasse. Срещу него можеш да подадеш Einspruch, но срокът е кратък: един месец след като решението се счита за връчено. Затова първото нещо е да намериш датата на писмото и да не го оставяш настрана. Често причината е липсващ документ или неясна ситуация, което се оправя по-лесно, ако действаш бързо.",
        scope: [
          "Familienkasse определя и изплаща Kindergeld с решение (Bescheid).",
          "Отказът може да е цялостен, за част от периода или да прекратява вече отпуснато Kindergeld.",
          "В писмото трябва да има обосновка (Begründung) и поука за обжалване (Rechtsbehelfsbelehrung): къде и в какъв срок се подава Einspruch.",
          "Kindergeld се изплаща със задна дата най-много за последните шест месеца преди месеца на подаване на заявлението.",
        ],
        steps: [
          {
            title: "Намери датата и срока",
            body: "Срокът за Einspruch е един месец след връчването на решението. По закон писмо, пуснато по пощата в Германия, се счита за връчено на четвъртия ден след пускането му. Ако е изпратено в чужбина, това е един месец след пускането. Запиши крайната дата и подай по-рано, не в последния ден.",
          },
          {
            title: "Прочети обосновката",
            body: "Виж защо е отказано: липсващи документи, неясно жилище или пребиваване, липса на данъчен идентификационен номер, липсваща информация за детето. Често е нещо, което можеш да докажеш или да допълниш.",
          },
          {
            title: "Подай Einspruch",
            body: "Einspruch се подава писмено или електронно, или устно в Familienkasse (zur Niederschrift). Достатъчно е да се разбира кой възразява и срещу кое решение. Можеш да го подадеш чрез онлайн услугата на Bundesagentur für Arbeit или с писмо до Familienkasse, посочена в решението.",
          },
          {
            title: "Приложи доказателства",
            body: "Законът предвижда да се посочат фактите и доказателствата, на които се основава възражението. Приложи липсващите документи или обясни какво липсва. Ако не можеш да ги събереш в срока, подай Einspruch навреме и допълни по-късно.",
          },
          {
            title: "Запази потвърждението и чакай решение",
            body: "Запази копие и доказателство за изпращането. Familienkasse ще отговори с решение по Einspruch (Einspruchsentscheidung). Ако е пак отрицателно, в поуката ще пише какви възможности имаш.",
          },
        ],
        documents: [
          "Решението (Bescheid) и плика, ако има дата на пощенско клеймо",
          "Документите, които липсват според обосновката",
          "Актове за раждане и данъчен идентификационен номер на детето",
          "Доказателство за адрес или пребиваване",
          "Копие на подадения Einspruch и доказателство за изпращане",
        ],
        pitfalls: [
          "Да изчакаш „докато събереш всичко“. Срокът е един месец и тече независимо от документите.",
          "Да броиш от деня, в който си отворил писмото. Броенето е от връчването, по закон четвъртия ден след пускането му по пощата.",
          "Да пишеш само „не съм съгласен“ без да посочиш кое решение оспорваш. Трябва да се разбира кой възразява и срещу какво.",
          "Да подадеш ново заявление вместо Einspruch. Новото заявление не замества Einspruch, а срокът за стария отказ продължава да тече.",
          "Да изпратиш документа само на имейл на случаен служител. Използвай каналите, посочени в поуката за обжалване.",
        ],
        faq: [
          {
            question: "Колко време имам за Einspruch срещу отказ за Kindergeld?",
            answer:
              "Един месец след връчването на решението. По закон писмо, пуснато по пощата в Германия, се счита за връчено на четвъртия ден след пускането. Ако в решението липсва или е грешна поуката за обжалване, срокът е до една година.",
          },
          {
            question: "Може ли да подам Einspruch, ако още нямам всички документи?",
            answer:
              "Да, достатъчно е да се разбира кой възразява и срещу кое решение. Фактите и доказателствата е добре да се посочат, но можеш да ги допълниш след това. Не чакай последния ден.",
          },
          {
            question: "Какво да направя, ако срокът вече мина?",
            answer:
              "Провери дали в решението има поука за обжалване и дали е правилна. Ако е липсвала или е грешна, срокът е една година. В други случаи е възможно ново заявление или молба за промяна, но това зависи от случая: поискай съвет от консултант или от Familienkasse.",
          },
        ],
      },
      de: {
        title: "Kindergeld abgelehnt: Was du innerhalb der Frist tun kannst",
        summary:
          "Die Familienkasse hat dein Kindergeld abgelehnt. So findest du den Fristbeginn für den Einspruch (ein Monat), was du prüfst und wie du Einspruch einlegst.",
        intro:
          "Eine Ablehnung des Kindergelds kommt als Bescheid der Familienkasse. Dagegen kannst du Einspruch einlegen, die Frist ist aber kurz: ein Monat nach der Bekanntgabe des Bescheids. Also zuerst das Datum des Schreibens suchen und es nicht liegen lassen. Oft ist die Ursache ein fehlender Nachweis oder eine unklare Lage, die sich leichter klären lässt, wenn du schnell reagierst.",
        scope: [
          "Die Familienkasse setzt das Kindergeld durch Bescheid fest und zahlt es aus.",
          "Die Ablehnung kann vollständig sein, nur einen Zeitraum betreffen oder ein bisher gezahltes Kindergeld beenden.",
          "Der Bescheid muss eine Begründung und eine Rechtsbehelfsbelehrung enthalten: wo und in welcher Frist der Einspruch einzulegen ist.",
          "Festgesetztes Kindergeld wird rückwirkend nur für die letzten sechs Monate vor dem Monat der Antragstellung ausgezahlt.",
        ],
        steps: [
          {
            title: "Datum und Frist ermitteln",
            body: "Die Einspruchsfrist beträgt einen Monat nach Bekanntgabe des Bescheids. Ein im Inland per Post übermittelter Bescheid gilt gesetzlich am vierten Tag nach der Aufgabe zur Post als bekannt gegeben, bei Übermittlung ins Ausland einen Monat nach der Aufgabe zur Post. Das Fristende notieren und früher abgeben, nicht am letzten Tag.",
          },
          {
            title: "Begründung lesen",
            body: "Nachsehen, warum abgelehnt wurde: fehlende Unterlagen, unklarer Wohnsitz oder Aufenthalt, fehlende Steuer-ID, fehlende Angaben zum Kind. Oft ist es etwas, das sich belegen oder nachreichen lässt.",
          },
          {
            title: "Einspruch einlegen",
            body: "Der Einspruch wird schriftlich oder elektronisch eingereicht oder zur Niederschrift erklärt. Es genügt, wenn erkennbar ist, wer ihn einlegt und gegen welchen Bescheid. Möglich ist die Online-Funktion der Bundesagentur für Arbeit oder ein Schreiben an die im Bescheid genannte Familienkasse.",
          },
          {
            title: "Nachweise beifügen",
            body: "Nach dem Gesetz sollen die Tatsachen und Beweismittel genannt werden, auf die sich der Einspruch stützt. Fehlende Unterlagen beifügen oder erklären, was fehlt. Kannst du sie nicht rechtzeitig beschaffen, den Einspruch trotzdem fristgerecht einlegen und später ergänzen.",
          },
          {
            title: "Bestätigung aufbewahren und auf Entscheidung warten",
            body: "Eine Kopie und einen Nachweis über den Versand aufbewahren. Die Familienkasse antwortet mit einer Einspruchsentscheidung. Fällt sie wieder negativ aus, steht in der Rechtsbehelfsbelehrung, welche Möglichkeiten dir bleiben.",
          },
        ],
        documents: [
          "Der Bescheid und der Umschlag, wenn ein Poststempel vorhanden ist",
          "Die laut Begründung fehlenden Unterlagen",
          "Geburtsurkunden und Steuer-ID des Kindes",
          "Nachweis zu Wohnsitz oder Aufenthalt",
          "Kopie des Einspruchs und Versandnachweis",
        ],
        pitfalls: [
          "Warten, bis alles beisammen ist. Die Frist beträgt einen Monat und läuft unabhängig von den Unterlagen.",
          "Ab dem Tag zählen, an dem du den Brief geöffnet hast. Maßgeblich ist die Bekanntgabe, bei Post im Inland gesetzlich der vierte Tag nach Aufgabe zur Post.",
          "Nur „ich bin nicht einverstanden“ schreiben, ohne den Bescheid zu bezeichnen. Es muss erkennbar sein, wer wogegen Einspruch einlegt.",
          "Einen neuen Antrag stellen statt Einspruch einzulegen. Ein neuer Antrag ersetzt den Einspruch nicht, die Frist gegen die alte Ablehnung läuft weiter.",
          "Das Schreiben nur per E-Mail an eine beliebige Person senden. Die in der Rechtsbehelfsbelehrung genannten Wege nutzen.",
        ],
        faq: [
          {
            question: "Wie lange habe ich Zeit für den Einspruch gegen die Kindergeld-Ablehnung?",
            answer:
              "Einen Monat nach Bekanntgabe des Bescheids. Ein im Inland per Post versandter Bescheid gilt gesetzlich am vierten Tag nach der Aufgabe zur Post als bekannt gegeben. Fehlt die Rechtsbehelfsbelehrung oder ist sie falsch, gilt eine Frist von einem Jahr.",
          },
          {
            question: "Kann ich Einspruch einlegen, wenn mir noch Unterlagen fehlen?",
            answer:
              "Ja, es genügt, dass erkennbar ist, wer Einspruch einlegt und gegen welchen Bescheid. Tatsachen und Beweismittel sollen genannt werden, lassen sich aber nachreichen. Nicht bis zum letzten Tag warten.",
          },
          {
            question: "Was kann ich tun, wenn die Frist abgelaufen ist?",
            answer:
              "Prüfen, ob der Bescheid eine richtige Rechtsbehelfsbelehrung hatte. Fehlte sie oder war sie falsch, gilt ein Jahr. In anderen Fällen kommen ein neuer Antrag oder ein Änderungsantrag in Betracht, das hängt vom Einzelfall ab: lass dich von einer Beratungsstelle oder der Familienkasse beraten.",
          },
        ],
      },
    },
    sources: [
      { label: "§ 70 EStG — Festsetzung und Zahlung des Kindergeldes", url: "https://www.gesetze-im-internet.de/estg/__70.html" },
      { label: "§ 355 AO — Einspruchsfrist (ein Monat)", url: "https://www.gesetze-im-internet.de/ao_1977/__355.html" },
      { label: "§ 122 AO — Bekanntgabe des Verwaltungsakts", url: "https://www.gesetze-im-internet.de/ao_1977/__122.html" },
      { label: "§ 356 AO — Rechtsbehelfsbelehrung", url: "https://www.gesetze-im-internet.de/ao_1977/__356.html" },
      { label: "§ 357 AO — Einlegung des Einspruchs", url: "https://www.gesetze-im-internet.de/ao_1977/__357.html" },
      { label: "Bundesagentur für Arbeit — Einspruch Kindergeld (eServices)", url: "https://web.arbeitsagentur.de/feso/ui/einstieg" },
    ],
  },
  {
    slug: "steuerbescheid",
    category: "letters",
    germanName: "Steuerbescheid",
    keywords: {
      bg: [
        "Steuerbescheid какво да проверя",
        "Steuerbescheid Einspruch",
        "данъчно решение Германия",
        "Finanzamt писмо след декларация",
        "Nachzahlung Steuer Германия",
      ],
      de: ["Steuerbescheid prüfen", "Steuerbescheid Einspruch Frist", "Vorbehalt der Nachprüfung", "Einkommensteuerbescheid", "Steuernachzahlung"],
    },
    content: {
      bg: {
        title: "Steuerbescheid: какво да провериш и кога е срокът",
        summary:
          "Steuerbescheid е решението на Finanzamt по данъчната ти декларация. Виж какво да провериш, откога тече срокът от един месец за Einspruch и защо не спира плащането.",
        intro:
          "Steuerbescheid е решението на Finanzamt след твоята данъчна декларация: колко данък е определен, колко е вече удържано и дали получаваш връщане или трябва да доплатиш. Ако нещо в него не е вярно, можеш да подадеш Einspruch, но срокът е един месец. Затова го прочети веднага, а не когато дойде напомнянето за плащане.",
        scope: [
          "Определя данъка за годината на базата на твоята декларация и на данните, с които разполага Finanzamt.",
          "Показва връщане (Erstattung) или доплащане (Nachzahlung).",
          "Може да съдържа Erläuterungen: разяснения какво не е признато от декларацията ти.",
          "Може да е с Vorbehalt der Nachprüfung или предварителен по някои въпроси, тоест Finanzamt може да го промени по-късно.",
        ],
        steps: [
          {
            title: "Намери датата и срока",
            body: "Срокът за Einspruch е един месец след връчването. По закон документ, пуснат по пощата в Германия, се счита за връчен на четвъртия ден след пускането. Ако получаваш документите електронично, брой от датата, посочена в уведомлението, и действай по-рано.",
          },
          {
            title: "Провери личните данни",
            body: "Име, адрес, данъчен номер, семейно положение, данъчен клас, деца и изповедание (за църковния данък). Грешка тук променя размера на данъка.",
          },
          {
            title: "Сравни доходите и удръжките",
            body: "Сумите за заплатата, удържания данък и осигуровките трябва да съвпадат с Lohnsteuerbescheinigung и с декларацията, която си подал. Виж Erläuterungen: там се посочва кои разходи не са признати и защо.",
          },
          {
            title: "Реши дали да подадеш Einspruch",
            body: "Ако нещо е грешно или не е признато без основание, подай Einspruch писмено или електронно, или устно в Finanzamt (zur Niederschrift). Посочи решението, кое оспорваш и защо, и приложи доказателства. Не е нужно да си сигурен в обосновката, за да спазиш срока.",
          },
          {
            title: "Плати навреме, ако има доплащане",
            body: "Einspruch сам по себе си не спира събирането на данъка. Ако има доплащане, платете в срока, посочен в решението, или поискай отсрочка на изпълнението (Aussetzung der Vollziehung). Ако не платиш, могат да се натрупат разходи.",
          },
        ],
        documents: [
          "Steuerbescheid с всички страници и Erläuterungen",
          "Данъчната декларация, която си подал",
          "Lohnsteuerbescheinigung и други удостоверения за доходи",
          "Разписки и доказателства за разходите, които не са признати",
          "Пликът или уведомлението, за да се докаже датата на получаване",
        ],
        pitfalls: [
          "Да изчакаш „докато оправя документите“. Срокът е един месец и тече от връчването.",
          "Да предположиш, че Einspruch спира плащането. Не го спира: събирането продължава, освен ако не се поиска и одобри отсрочка.",
          "Да не прочетеш Erläuterungen. Там е обяснено какво не е признато и защо.",
          "Да пренебрегнеш бележка за Vorbehalt der Nachprüfung. Тя означава, че Finanzamt може да промени решението по-късно, а не че всичко е в ред завинаги.",
          "Да подадеш Einspruch устно по телефона. Трябва да е писмено, електронно или записано на място в Finanzamt.",
        ],
        faq: [
          {
            question: "Колко време имам за Einspruch срещу Steuerbescheid?",
            answer:
              "Един месец след връчването. По закон документ, пуснат по пощата в Германия, се счита за връчен на четвъртия ден след пускането, а при изпращане в чужбина един месец след пускането. Ако в решението липсва или е грешна поуката за обжалване, срокът е една година.",
          },
          {
            question: "Трябва ли да плащам, докато е висящ Einspruch?",
            answer:
              "По правило да. Подаването на Einspruch не спира изпълнението на решението. Можеш да поискаш Aussetzung der Vollziehung, ако има сериозни съмнения в законосъобразността или плащането би било непропорционално тежко.",
          },
          {
            question: "Как се подава Einspruch?",
            answer:
              "Писмено или електронно, или устно в Finanzamt, чието решение оспорваш. Достатъчно е да се разбира кой възразява и срещу кое решение. Фактите и доказателствата трябва да се посочат, но могат да се допълнят.",
          },
          {
            question: "Какво означава Vorbehalt der Nachprüfung?",
            answer:
              "Finanzamt си запазва възможността да преразгледа решението и да го промени по-късно, дори след изтичане на срока за Einspruch. Това не означава, че има грешка в твоя случай.",
          },
        ],
      },
      de: {
        title: "Steuerbescheid: Was du prüfst und wann die Frist endet",
        summary:
          "Der Steuerbescheid ist die Entscheidung des Finanzamts zu deiner Steuererklärung. So prüfst du ihn, ab wann die Einspruchsfrist von einem Monat läuft und warum der Einspruch die Zahlung nicht aufhält.",
        intro:
          "Der Steuerbescheid ist die Entscheidung des Finanzamts nach deiner Steuererklärung: wie viel Steuer festgesetzt wurde, wie viel schon einbehalten ist und ob du eine Erstattung bekommst oder nachzahlen musst. Stimmt etwas nicht, kannst du Einspruch einlegen, die Frist beträgt aber einen Monat. Deshalb sofort lesen und nicht erst, wenn die Zahlungserinnerung kommt.",
        scope: [
          "Setzt die Steuer für das Jahr auf Grundlage deiner Erklärung und der dem Finanzamt vorliegenden Daten fest.",
          "Zeigt eine Erstattung oder eine Nachzahlung.",
          "Kann Erläuterungen enthalten, was gegenüber deiner Erklärung nicht berücksichtigt wurde.",
          "Kann unter dem Vorbehalt der Nachprüfung oder in Teilen vorläufig ergehen, das Finanzamt darf ihn also später ändern.",
        ],
        steps: [
          {
            title: "Datum und Frist ermitteln",
            body: "Die Einspruchsfrist beträgt einen Monat nach Bekanntgabe. Ein im Inland per Post übermittelter Bescheid gilt gesetzlich am vierten Tag nach der Aufgabe zur Post als bekannt gegeben. Bei elektronischer Bereitstellung vom Datum in der Benachrichtigung ausgehen und früher handeln.",
          },
          {
            title: "Persönliche Angaben prüfen",
            body: "Name, Anschrift, Steuernummer, Familienstand, Steuerklasse, Kinder und Religionszugehörigkeit (Kirchensteuer). Ein Fehler hier verändert die Höhe der Steuer.",
          },
          {
            title: "Einkünfte und Abzüge abgleichen",
            body: "Arbeitslohn, einbehaltene Steuer und Vorsorgeaufwendungen sollen mit der Lohnsteuerbescheinigung und deiner Erklärung übereinstimmen. Die Erläuterungen lesen: dort steht, welche Ausgaben nicht anerkannt wurden und warum.",
          },
          {
            title: "Über den Einspruch entscheiden",
            body: "Ist etwas falsch oder ohne Grund nicht berücksichtigt, Einspruch schriftlich oder elektronisch einreichen oder beim Finanzamt zur Niederschrift erklären. Den Bescheid bezeichnen, sagen, was angefochten wird und warum, und Belege beifügen. Für die Frist musst du dir in der Begründung nicht sicher sein.",
          },
          {
            title: "Bei Nachzahlung rechtzeitig zahlen",
            body: "Der Einspruch hält die Vollziehung nicht auf. Bei einer Nachzahlung innerhalb der im Bescheid genannten Frist zahlen oder Aussetzung der Vollziehung beantragen. Wer nicht zahlt, riskiert zusätzliche Kosten.",
          },
        ],
        documents: [
          "Steuerbescheid mit allen Seiten und Erläuterungen",
          "Die eingereichte Steuererklärung",
          "Lohnsteuerbescheinigung und andere Einkommensnachweise",
          "Belege für nicht anerkannte Ausgaben",
          "Umschlag oder Benachrichtigung als Nachweis des Zugangs",
        ],
        pitfalls: [
          "Warten, bis die Unterlagen geordnet sind. Die Frist beträgt einen Monat und läuft ab Bekanntgabe.",
          "Annehmen, der Einspruch stoppe die Zahlung. Er hemmt die Vollziehung nicht; ohne genehmigte Aussetzung wird weiter erhoben.",
          "Die Erläuterungen nicht lesen. Dort steht, was nicht anerkannt wurde und warum.",
          "Den Vermerk Vorbehalt der Nachprüfung übersehen. Er bedeutet, dass das Finanzamt den Bescheid später ändern darf, nicht dass alles endgültig in Ordnung ist.",
          "Den Einspruch telefonisch einlegen. Er muss schriftlich, elektronisch oder zur Niederschrift beim Finanzamt erfolgen.",
        ],
        faq: [
          {
            question: "Wie lange habe ich Zeit für den Einspruch gegen einen Steuerbescheid?",
            answer:
              "Einen Monat nach Bekanntgabe. Ein im Inland per Post versandter Bescheid gilt gesetzlich am vierten Tag nach der Aufgabe zur Post als bekannt gegeben, bei Versand ins Ausland einen Monat nach der Aufgabe zur Post. Fehlt die Rechtsbehelfsbelehrung oder ist sie falsch, gilt eine Frist von einem Jahr.",
          },
          {
            question: "Muss ich zahlen, solange der Einspruch läuft?",
            answer:
              "In der Regel ja. Der Einspruch hemmt die Vollziehung nicht. Du kannst die Aussetzung der Vollziehung beantragen, wenn ernstliche Zweifel an der Rechtmäßigkeit bestehen oder die Vollziehung eine unbillige Härte wäre.",
          },
          {
            question: "Wie lege ich Einspruch ein?",
            answer:
              "Schriftlich oder elektronisch oder zur Niederschrift beim Finanzamt, dessen Bescheid du angreifst. Es genügt, wenn erkennbar ist, wer Einspruch einlegt und gegen welchen Bescheid. Tatsachen und Beweismittel sollen genannt werden, können aber ergänzt werden.",
          },
          {
            question: "Was bedeutet Vorbehalt der Nachprüfung?",
            answer:
              "Das Finanzamt behält sich vor, den Bescheid später erneut zu prüfen und zu ändern, auch nach Ablauf der Einspruchsfrist. Das heißt nicht, dass in deinem Fall ein Fehler vorliegt.",
          },
        ],
      },
    },
    sources: [
      { label: "§ 355 AO — Einspruchsfrist (ein Monat)", url: "https://www.gesetze-im-internet.de/ao_1977/__355.html" },
      { label: "§ 122 AO — Bekanntgabe des Verwaltungsakts", url: "https://www.gesetze-im-internet.de/ao_1977/__122.html" },
      { label: "§ 356 AO — Rechtsbehelfsbelehrung", url: "https://www.gesetze-im-internet.de/ao_1977/__356.html" },
      { label: "§ 357 AO — Einlegung des Einspruchs", url: "https://www.gesetze-im-internet.de/ao_1977/__357.html" },
      { label: "§ 361 AO — Aussetzung der Vollziehung", url: "https://www.gesetze-im-internet.de/ao_1977/__361.html" },
      { label: "ELSTER — Steuererklärung und Bescheide online", url: "https://www.elster.de" },
    ],
  },
  {
    slug: "jobcenter-bescheid",
    category: "letters",
    germanName: "Jobcenter Bescheid",
    keywords: {
      bg: [
        "Jobcenter Bescheid",
        "Jobcenter Widerspruch",
        "писмо от Jobcenter",
        "отказ от Jobcenter какво да правя",
        "Jobcenter Einladung",
      ],
      de: ["Jobcenter Bescheid prüfen", "Jobcenter Widerspruch Frist", "Widerspruch einlegen", "Rechtsbehelfsbelehrung", "Jobcenter Schreiben"],
    },
    content: {
      bg: {
        title: "Писмо от Jobcenter: Bescheid и срок за Widerspruch",
        summary:
          "Решение (Bescheid) от Jobcenter се обжалва с Widerspruch в срок от един месец. Виж откога тече срокът, какво да провериш и къде да подадеш възражението.",
        intro:
          "Писмата от Jobcenter са два вида: решения (Bescheid), с които се отпускат, отказват, променят или връщат пари, и покани или въпроси (например Anhörung или покана за среща). Срещу решение можеш да подадеш Widerspruch, но срокът е един месец след като решението ти е било обявено. Когато нещо е неясно, не го оставяй: сроковете и разходите се трупат тихо.",
        scope: [
          "Bewilligungsbescheid — решение за отпускане, с размера и периода.",
          "Ablehnungsbescheid — отказ за помощ или за част от нея.",
          "Änderungs- или Aufhebungsbescheid — промяна или прекратяване на вече отпусната помощ, понякога с искане да върнеш пари.",
          "Покани и въпроси — например Anhörung или Meldeaufforderung. Те имат собствени срокове и дати, посочени в писмото.",
        ],
        steps: [
          {
            title: "Определи дали е решение или покана",
            body: "Решението (Bescheid) съдържа поука за обжалване (Rechtsbehelfsbelehrung), която казва къде и в какъв срок да възразиш. Поканата или въпросът обикновено посочва дата или срок за отговор. Ако пише „Anhörung“, имаш право да изразиш становище преди решението.",
          },
          {
            title: "Запиши срока",
            body: "Срокът за Widerspruch е един месец след като решението е обявено, а при обявяване в чужбина три месеца. По закон писмо, пуснато по пощата в Германия, се счита за връчено на четвъртия ден след пускането. Запиши крайната дата и действай по-рано.",
          },
          {
            title: "Провери данните и изчисленията",
            body: "Сравни периода, състава на домакинството, наема, доходите и сумите с реалното ти положение. Много грешки са в данни, които Jobcenter е работило с остарели или липсващи документи.",
          },
          {
            title: "Подай Widerspruch",
            body: "Подава се писмено, електронно по предвидения за това начин или устно на място, до службата, издала решението. Законът допуска и подаване до друг орган в Германия, който трябва да го препрати, но най-сигурно е до Jobcenter. Приложи доказателства и поискай потвърждение за получаването.",
          },
          {
            title: "Следи за отговор и за по-нататъшни срокове",
            body: "След Widerspruch Jobcenter издава Widerspruchsbescheid. Ако не си съгласен и с него, поуката за обжалване ще казва как да продължиш. Не пропускай и нови срокове, ако идва ново писмо.",
          },
        ],
        documents: [
          "Решението (Bescheid) с всички страници и поуката за обжалване",
          "Плика или доказателство кога е получено писмото",
          "Договор за наем и последни сметки",
          "Доказателства за доходи, банкови извлечения, документи за семейството",
          "Копие на Widerspruch и доказателство за изпращане",
        ],
        pitfalls: [
          "Да не отвориш писмото. Срокът тече от обявяването на решението, не от деня на прочитане.",
          "Да пропуснеш датата от покана за явяване (Meldeaufforderung) или от Anhörung. Пропускането може да доведе до неприятни последици, така че обади се навреме, ако не можеш да дойдеш.",
          "Да отговориш само по телефона. Телефонният разговор не заменя писмения Widerspruch.",
          "Да подпишеш или върнеш документ, който не разбираш. Поискай разяснение преди това.",
          "Да мислиш, че срокът винаги е един месец. Ако поуката за обжалване липсва или е грешна, срокът е по-дълъг, но не разчитай на това без проверка.",
        ],
        faq: [
          {
            question: "Колко време имам за Widerspruch срещу решение на Jobcenter?",
            answer:
              "Един месец след като решението е обявено, а при обявяване в чужбина три месеца. По закон писмо, пуснато по пощата в Германия, се счита за връчено на четвъртия ден след пускането. Ако поуката за обжалване липсва или е неправилна, срокът е една година.",
          },
          {
            question: "Трябва ли да съм сигурен в обосновката, за да подам Widerspruch?",
            answer:
              "Не за спазването на срока. Важно е да е ясно кой възразява и срещу кое решение. Обосновката и доказателствата е добре да се добавят, но могат да се допълнят и след това.",
          },
          {
            question: "Къде се подава Widerspruch?",
            answer:
              "При службата, издала решението. Законът допуска и подаване до друг орган в Германия, който трябва да го препрати без забавяне, но най-сигурно е да го подадеш директно в Jobcenter и да запазиш доказателство.",
          },
          {
            question: "Какво е Anhörung?",
            answer:
              "Това е писмо, с което службата те пита за мнение преди да вземе решение, което може да е във вреда на твоите интереси. Отговори в посочения срок и приложи доказателства.",
          },
        ],
      },
      de: {
        title: "Schreiben vom Jobcenter: Bescheid und Widerspruchsfrist",
        summary:
          "Gegen einen Bescheid des Jobcenters legst du innerhalb eines Monats Widerspruch ein. So findest du den Fristbeginn, was du prüfst und wo du den Widerspruch einreichst.",
        intro:
          "Schreiben vom Jobcenter sind von zwei Arten: Bescheide, mit denen Leistungen bewilligt, abgelehnt, geändert oder zurückgefordert werden, und Aufforderungen oder Rückfragen, etwa eine Anhörung oder eine Einladung zum Termin. Gegen einen Bescheid kannst du Widerspruch einlegen, die Frist beträgt einen Monat nach Bekanntgabe. Ist etwas unklar, nicht liegen lassen: Fristen und Kosten laufen leise weiter.",
        scope: [
          "Bewilligungsbescheid – Entscheidung über die Bewilligung, mit Höhe und Zeitraum.",
          "Ablehnungsbescheid – Ablehnung der Leistung oder eines Teils.",
          "Änderungs- oder Aufhebungsbescheid – Änderung oder Ende einer bereits bewilligten Leistung, teils mit Rückforderung.",
          "Aufforderungen und Rückfragen – etwa Anhörung oder Meldeaufforderung. Sie haben eigene Fristen und Termine, die im Schreiben stehen.",
        ],
        steps: [
          {
            title: "Klären, ob es ein Bescheid oder eine Aufforderung ist",
            body: "Ein Bescheid enthält eine Rechtsbehelfsbelehrung, die sagt, wo und in welcher Frist Widerspruch einzulegen ist. Eine Aufforderung oder Rückfrage nennt meist einen Termin oder eine Antwortfrist. Steht dort „Anhörung“, kannst du dich vor der Entscheidung äußern.",
          },
          {
            title: "Frist notieren",
            body: "Die Widerspruchsfrist beträgt einen Monat nach Bekanntgabe, bei Bekanntgabe im Ausland drei Monate. Ein im Inland per Post übermittelter Bescheid gilt gesetzlich am vierten Tag nach der Aufgabe zur Post als bekannt gegeben. Das Fristende notieren und früher handeln.",
          },
          {
            title: "Angaben und Berechnung prüfen",
            body: "Zeitraum, Haushaltsmitglieder, Miete, Einkommen und Beträge mit deiner tatsächlichen Lage abgleichen. Viele Fehler beruhen darauf, dass das Jobcenter mit veralteten oder fehlenden Unterlagen gerechnet hat.",
          },
          {
            title: "Widerspruch einlegen",
            body: "Er wird schriftlich, elektronisch auf dem dafür vorgesehenen Weg oder zur Niederschrift bei der Stelle eingereicht, die den Bescheid erlassen hat. Das Gesetz lässt auch den Eingang bei einer anderen inländischen Behörde zu, die ihn weiterleiten muss, am sichersten ist aber das Jobcenter selbst. Belege beifügen und eine Eingangsbestätigung verlangen.",
          },
          {
            title: "Auf Antwort und weitere Fristen achten",
            body: "Auf den Widerspruch ergeht ein Widerspruchsbescheid. Bist du auch damit nicht einverstanden, steht in der Rechtsbehelfsbelehrung, wie es weitergeht. Auch bei neuer Post die Fristen neu prüfen.",
          },
        ],
        documents: [
          "Der Bescheid mit allen Seiten und der Rechtsbehelfsbelehrung",
          "Umschlag oder Nachweis, wann das Schreiben eingegangen ist",
          "Mietvertrag und aktuelle Nebenkostenabrechnung",
          "Einkommensnachweise, Kontoauszüge, Unterlagen zur Familie",
          "Kopie des Widerspruchs und Versandnachweis",
        ],
        pitfalls: [
          "Den Brief nicht öffnen. Die Frist läuft ab Bekanntgabe, nicht ab dem Tag des Lesens.",
          "Einen Termin aus einer Meldeaufforderung oder Anhörung verpassen. Das kann nachteilige Folgen haben, deshalb rechtzeitig Bescheid geben, wenn du nicht kommen kannst.",
          "Nur telefonisch antworten. Ein Anruf ersetzt keinen schriftlichen Widerspruch.",
          "Ein Dokument unterschreiben oder zurückschicken, das du nicht verstehst. Vorher um Erklärung bitten.",
          "Davon ausgehen, dass die Frist immer einen Monat beträgt. Fehlt die Rechtsbehelfsbelehrung oder ist sie falsch, ist die Frist länger, darauf nicht ungeprüft verlassen.",
        ],
        faq: [
          {
            question: "Wie lange habe ich Zeit für den Widerspruch gegen einen Jobcenter-Bescheid?",
            answer:
              "Einen Monat nach Bekanntgabe, bei Bekanntgabe im Ausland drei Monate. Ein im Inland per Post übermittelter Bescheid gilt gesetzlich am vierten Tag nach der Aufgabe zur Post als bekannt gegeben. Fehlt die Rechtsbehelfsbelehrung oder ist sie unrichtig, gilt eine Frist von einem Jahr.",
          },
          {
            question: "Muss ich den Widerspruch begründen, um die Frist zu wahren?",
            answer:
              "Für die Frist nicht. Wichtig ist, dass erkennbar ist, wer Widerspruch einlegt und gegen welchen Bescheid. Begründung und Nachweise sollten folgen und lassen sich nachreichen.",
          },
          {
            question: "Wo reiche ich den Widerspruch ein?",
            answer:
              "Bei der Stelle, die den Bescheid erlassen hat. Das Gesetz lässt auch den Eingang bei einer anderen inländischen Behörde zu, die ihn unverzüglich weiterleiten muss. Am sichersten ist die direkte Abgabe beim Jobcenter mit Nachweis.",
          },
          {
            question: "Was ist eine Anhörung?",
            answer:
              "Das ist ein Schreiben, mit dem die Behörde dir Gelegenheit zur Stellungnahme gibt, bevor sie eine für dich nachteilige Entscheidung trifft. In der genannten Frist antworten und Belege beifügen.",
          },
        ],
      },
    },
    sources: [
      { label: "§ 84 SGG — Widerspruchsfrist (ein Monat, drei Monate im Ausland)", url: "https://www.gesetze-im-internet.de/sgg/__84.html" },
      { label: "§ 66 SGG — Rechtsbehelfsbelehrung", url: "https://www.gesetze-im-internet.de/sgg/__66.html" },
      { label: "§ 37 SGB X — Bekanntgabe des Verwaltungsaktes", url: "https://www.gesetze-im-internet.de/sgb_10/__37.html" },
    ],
  },
]
