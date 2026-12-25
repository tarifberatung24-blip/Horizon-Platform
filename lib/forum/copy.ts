import type { Locale } from "@/lib/i18n/dictionaries"
import type { ForumIdeaStatus, ForumOfficialTopic } from "./contract"

type ForumCopy = {
  eyebrow: string
  title: string
  intro: string
  rules: string
  composeTitle: string
  category: string
  community: string
  feedback: string
  postTitle: string
  postBody: string
  publish: string
  publishing: string
  published: string
  feedTitle: string
  empty: string
  official: string
  member: string
  pinned: string
  locked: string
  useful: string
  reacted: string
  comment: string
  reply: string
  send: string
  report: string
  deleteMine: string
  deleteFailed: string
  reportHint: string
  reportReason: string
  reportSent: string
  reportsOpen: string
  reportAccept: string
  reportDismiss: string
  announcementTitle: string
  announcementTopic: string
  publishAnnouncement: string
  forumAdministration: string
  hide: string
  show: string
  close: string
  open: string
  postFailed: string
  commentFailed: string
  actionFailed: string
  topic: Record<ForumOfficialTopic, string>
  showAllLanguages: string
  onlyMyLanguage: string
  languageName: Record<string, string>
  otherLanguageNote: string
  readVersion: string
  source: string
  viewAll: string
  viewIdeas: string
  ideasHint: string
  support: string
  supported: string
  ideaStatus: Record<ForumIdeaStatus, string>
  noStatus: string
  languageLabel: string
  createOtherVersion: string
  noOtherVersion: string
  sourceName: string
  sourceUrl: string
  saveAsDraft: string
  draftSaved: string
  draftsTitle: string
  publishDraft: string
  deleteDraft: string
  setStatus: string
}

const copy: Record<Locale, ForumCopy> = {
  bg: {
    eyebrow: "Общност",
    title: "Форум",
    intro: "Споделяй опит, задай въпрос или помогни с практична информация за живота в Германия.",
    rules: "Не публикувай лични данни, документи, адреси, номера на случаи или правни съвети за конкретен човек.",
    composeTitle: "Нова публикация",
    category: "Тема",
    community: "Обсъждане",
    feedback: "Идея или подобрение за HORIZON",
    postTitle: "Заглавие",
    postBody: "Текст",
    publish: "Публикувай",
    publishing: "Публикува се…",
    published: "Публикацията е видима във форума.",
    feedTitle: "Последни публикации",
    empty: "Още няма публикации. Ти можеш да започнеш разговора.",
    official: "HORIZON by VZG",
    member: "Член на общността",
    pinned: "Важно",
    locked: "Коментарите са затворени",
    useful: "Полезно",
    reacted: "Отбелязано",
    comment: "коментар",
    reply: "Напиши коментар",
    send: "Изпрати",
    report: "Сигнал",
    deleteMine: "Изтрий",
    deleteFailed: "Не успяхме да изтрием. Опитай пак.",
    reportHint: "Сигналът се вижда само от екипа за модерация.",
    reportReason: "Какъв е проблемът?",
    reportSent: "Сигналът е изпратен.",
    reportsOpen: "Отворени сигнали",
    reportAccept: "Скрий съдържанието",
    reportDismiss: "Отхвърли сигнала",
    announcementTitle: "Официална информация",
    announcementTopic: "Категория",
    publishAnnouncement: "Публикувай информация",
    forumAdministration: "Модериране на Forum",
    hide: "Скрий",
    show: "Покажи",
    close: "Затвори",
    open: "Отвори",
    postFailed: "Публикацията не беше запазена. Провери текста и опитай отново.",
    commentFailed: "Коментарът не беше изпратен.",
    actionFailed: "Действието не беше изпълнено. Опитай отново.",
    topic: {
      platform: "Промяна в платформата",
      law: "Промяна в закона",
      promotion: "Реклама / партньорска информация",
      innovation: "Нова възможност",
      news: "Новини",
    },
    showAllLanguages: "Покажи и публикации на другия език",
    onlyMyLanguage: "Само публикации на български",
    languageName: { bg: "Български", de: "Deutsch" },
    otherLanguageNote: "Тази публикация е на друг език.",
    readVersion: "Прочети версията на",
    source: "Източник",
    viewAll: "Всички публикации",
    viewIdeas: "Идеи и подобрения",
    ideasHint: "Предложи идея или подобрение за HORIZON. Подкрепи чужда идея с един клик и обсъдете я в коментарите.",
    support: "Подкрепям идеята",
    supported: "Подкрепена",
    ideaStatus: { planned: "Планирано", done: "Готово" },
    noStatus: "Без статус",
    languageLabel: "Език",
    createOtherVersion: "Създай и версия на друг език (чернова)",
    noOtherVersion: "Без",
    sourceName: "Източник (име)",
    sourceUrl: "Източник (линк)",
    saveAsDraft: "Запази като чернова",
    draftSaved: "Черновата е запазена. Публикувай я от модерирането.",
    draftsTitle: "Чернови",
    publishDraft: "Публикувай",
    deleteDraft: "Изтрий",
    setStatus: "Статус на идеята",
  },
  de: {
    eyebrow: "Community",
    title: "Forum",
    intro: "Teile Erfahrungen, stelle Fragen oder hilf mit praktischen Informationen zum Leben in Deutschland.",
    rules: "Bitte veröffentliche keine persönlichen Daten, Dokumente, Adressen, Aktenzeichen oder Rechtsberatung für einzelne Personen.",
    composeTitle: "Neuer Beitrag",
    category: "Thema",
    community: "Austausch",
    feedback: "Idee oder Verbesserung für HORIZON",
    postTitle: "Titel",
    postBody: "Text",
    publish: "Veröffentlichen",
    publishing: "Wird veröffentlicht…",
    published: "Der Beitrag ist jetzt im Forum sichtbar.",
    feedTitle: "Aktuelle Beiträge",
    empty: "Noch gibt es keine Beiträge. Starte die Unterhaltung.",
    official: "HORIZON by VZG",
    member: "Community-Mitglied",
    pinned: "Wichtig",
    locked: "Kommentare sind geschlossen",
    useful: "Hilfreich",
    reacted: "Markiert",
    comment: "Kommentar",
    reply: "Kommentar schreiben",
    send: "Senden",
    report: "Melden",
    deleteMine: "Löschen",
    deleteFailed: "Das Löschen hat nicht geklappt. Versuche es noch einmal.",
    reportHint: "Die Meldung ist nur für das Moderationsteam sichtbar.",
    reportReason: "Was ist das Problem?",
    reportSent: "Die Meldung wurde gesendet.",
    reportsOpen: "Offene Meldungen",
    reportAccept: "Inhalt ausblenden",
    reportDismiss: "Meldung ablehnen",
    announcementTitle: "Offizielle Information",
    announcementTopic: "Kategorie",
    publishAnnouncement: "Information veröffentlichen",
    forumAdministration: "Forum moderieren",
    hide: "Ausblenden",
    show: "Einblenden",
    close: "Schließen",
    open: "Öffnen",
    postFailed: "Der Beitrag wurde nicht gespeichert. Prüfe den Text und versuche es erneut.",
    commentFailed: "Der Kommentar wurde nicht gesendet.",
    actionFailed: "Die Aktion konnte nicht ausgeführt werden. Bitte versuche es erneut.",
    topic: {
      platform: "Änderung an der Plattform",
      law: "Gesetzesänderung",
      promotion: "Werbung / Partnerinformation",
      innovation: "Neue Möglichkeit",
      news: "Nachrichten",
    },
    showAllLanguages: "Auch Beiträge in der anderen Sprache anzeigen",
    onlyMyLanguage: "Nur Beiträge auf Deutsch",
    languageName: { bg: "Български", de: "Deutsch" },
    otherLanguageNote: "Dieser Beitrag ist in einer anderen Sprache verfasst.",
    readVersion: "Version lesen auf",
    source: "Quelle",
    viewAll: "Alle Beiträge",
    viewIdeas: "Ideen & Verbesserungen",
    ideasHint: "Schlage eine Idee oder Verbesserung für HORIZON vor. Unterstütze fremde Ideen mit einem Klick und diskutiert sie in den Kommentaren.",
    support: "Idee unterstützen",
    supported: "Unterstützt",
    ideaStatus: { planned: "Geplant", done: "Erledigt" },
    noStatus: "Kein Status",
    languageLabel: "Sprache",
    createOtherVersion: "Auch Version in anderer Sprache anlegen (Entwurf)",
    noOtherVersion: "Keine",
    sourceName: "Quelle (Name)",
    sourceUrl: "Quelle (Link)",
    saveAsDraft: "Als Entwurf speichern",
    draftSaved: "Der Entwurf ist gespeichert. Veröffentliche ihn in der Moderation.",
    draftsTitle: "Entwürfe",
    publishDraft: "Veröffentlichen",
    deleteDraft: "Löschen",
    setStatus: "Status der Idee",
  },
}

export function getForumCopy(locale: Locale): ForumCopy {
  return copy[locale]
}
