import type { Locale } from "@/lib/i18n/dictionaries"

export type EmailConnectionCopy = {
  heading: string
  intro: string
  connect: string
  connecting: string
  connectedAs: string
  connectedNote: string
  reconnect: string
  reconnectRequired: string
  connectionFailed: string
  authorizationDeclined: string
  sessionExpired: string
  providerProblem: string
  saveProblem: string
  disconnect: string
  disconnectQuestion: string
  confirmDisconnect: string
  cancelDisconnect: string
  disconnected: string
  successNotice: string
  notConfiguredNotice: string
  connectionUnavailable: string
  disclosure: string
  disclosureText: string
  securityNote: string
  googleWarning: string
}

export const emailIntegrationPageCopy: Record<Locale, { title: string; heading: string; sectionLabel: string }> = {
  de: { title: "E-Mail-Verbindung", heading: "E-Mail-Verbindung", sectionLabel: "Integrationen" },
  bg: { title: "Връзка с имейл", heading: "Връзка с имейл", sectionLabel: "Интеграции" },
}

export const emailConnectionCopy: Record<Locale, EmailConnectionCopy> = {
  de: {
    heading: "Verbinde dein persönliches E-Mail-Postfach",
    intro: "Versende von dir freigegebene Dokumente und Anfragen direkt über deine eigene E-Mail-Adresse.",
    connect: "Gmail verbinden",
    connecting: "Verbindung wird gestartet …",
    connectedAs: "Verbunden mit",
    connectedNote: "Du prüfst Empfänger, Inhalt und Anhänge vor jedem Versand und bestätigst ihn ausdrücklich.",
    reconnect: "Gmail erneut verbinden",
    reconnectRequired: "Die Verbindung muss erneuert werden. Bitte verbinde Gmail erneut.",
    connectionFailed: "Gmail konnte nicht verbunden werden. Grund: Die Autorisierung oder Speicherung ist fehlgeschlagen.",
    authorizationDeclined: "Die Verbindung wurde abgebrochen oder von Google nicht erlaubt. Es wurde nichts verbunden. Du kannst es jederzeit noch einmal versuchen.",
    sessionExpired: "Die Anmeldung bei Google ist abgelaufen. Bitte starte „Gmail verbinden“ noch einmal.",
    providerProblem: "Google hat die Verbindung nicht bestätigt. Bitte versuche es in einer Minute noch einmal.",
    saveProblem: "Die Verbindung konnte nicht gespeichert werden. Bitte versuche es noch einmal.",
    disconnect: "Verbindung trennen",
    disconnectQuestion: "Möchtest du die Gmail-Verbindung wirklich trennen? HORIZON bleibt weiterhin nutzbar.",
    confirmDisconnect: "Verbindung jetzt trennen",
    cancelDisconnect: "Abbrechen",
    disconnected: "Die Gmail-Verbindung wurde getrennt.",
    successNotice: "Dein Gmail-Postfach ist verbunden.",
    notConfiguredNotice: "Die Gmail-Verbindung ist auf diesem Server nicht konfiguriert.",
    connectionUnavailable: "Der Verbindungsstatus konnte gerade nicht geladen werden. Bitte versuche es erneut.",
    disclosure: "Was bedeutet das?",
    disclosureText: "Wenn du dein E-Mail-Postfach verbindest, darf HORIZON Nachrichten über deine Gmail-Adresse versenden. Der Zugriff umfasst nicht das Lesen, Suchen, Ändern oder Löschen von Nachrichten. Vor jedem Versand kannst du Empfänger, Inhalt und Anhänge prüfen und musst den Versand ausdrücklich bestätigen. Du kannst die Verbindung jederzeit trennen.",
    securityNote: "Die Verbindung ist optional. Du kannst HORIZON auch ohne sie weiter nutzen.",
    googleWarning: "Google zeigt dir beim Verbinden evtl. den Hinweis „Google hat diese App nicht überprüft“. Das ist normal, solange die Prüfung läuft. Tippe auf „Erweitert“ und dann auf „Weiter zu horizon-platform.de“. HORIZON darf damit nur E-Mails senden, die du selbst bestätigst. Mails lesen, suchen oder löschen kann HORIZON nicht.",
  },
  bg: {
    heading: "Свържи личния си имейл",
    intro: "Използвай личния си имейл, за да изпращаш одобрени от теб документи и запитвания директно от своя адрес.",
    connect: "Свържи Gmail",
    connecting: "Свързването започва …",
    connectedAs: "Свързан адрес",
    connectedNote: "Преди всяко изпращане проверяваш получателя, съдържанието и приложенията и потвърждаваш действието.",
    reconnect: "Свържи Gmail отново",
    reconnectRequired: "Връзката трябва да бъде подновена. Свържи Gmail отново.",
    connectionFailed: "Gmail не можа да бъде свързан. Причина: потвърждението или запазването не успя.",
    authorizationDeclined: "Свързването беше прекратено или Google не го позволи. Не е създадена връзка. Можеш да опиташ отново по всяко време.",
    sessionExpired: "Влизането в Google е изтекло. Натисни „Свържи Gmail“ отново.",
    providerProblem: "Google не потвърди връзката. Опитай отново след минута.",
    saveProblem: "Връзката не можа да бъде запазена. Опитай отново.",
    disconnect: "Прекъсни връзката",
    disconnectQuestion: "Наистина ли искаш да прекъснеш връзката с Gmail? HORIZON ще остане достъпен.",
    confirmDisconnect: "Прекъсни връзката",
    cancelDisconnect: "Отказ",
    disconnected: "Връзката с Gmail е прекъсната.",
    successNotice: "Личният ти Gmail е свързан.",
    notConfiguredNotice: "Връзката с Gmail не е конфигурирана на този сървър.",
    connectionUnavailable: "Статусът на връзката не можа да бъде зареден. Опитай отново.",
    disclosure: "Разбери какво означава това",
    disclosureText: "Когато свържеш имейла си, HORIZON получава разрешение да изпраща съобщения от твоя Gmail адрес. Достъпът не включва четене, търсене, промяна или изтриване на съобщения. Преди всяко изпращане ще можеш да провериш получателя, съдържанието и приложенията и трябва изрично да потвърдиш действието. Можеш да прекъснеш връзката по всяко време.",
    securityNote: "Връзката е по избор. Можеш да продължиш да използваш HORIZON и без нея.",
    googleWarning: "При свързването Google може да покаже съобщение „Google не е проверил това приложение“. Това е нормално, докато проверката е в ход. Натисни „Разширени“, после „Към horizon-platform.de“. HORIZON може само да изпраща писма, които ти сам потвърдиш. Не може да чете, търси или трие имейли.",
  },
}
