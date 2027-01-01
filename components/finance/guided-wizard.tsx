"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, CircleAlert, Loader2, Save, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useLanguage } from "@/lib/i18n/language-context"
import { BrandText, HorizonWordmark } from "@/components/brand/horizon-wordmark"
import { takePrefill } from "@/lib/horizon/forms/prefill"

type WizardKind = "kindergeld" | "steuer"
type Answer = string | boolean
type Field = { id: string; label: string; type?: "date" | "number" | "text"; required?: boolean }
type Step = { id: string; title: string; question: string; help: string; fields: Field[] }

// Labels, questions and help texts are authored as "Deutsch / Български" so the active locale shows only its own term
// instead of mixing both scripts on a single-language route.
function fieldLabel(label: string, de: boolean) {
  const [german, bulgarian] = label.split(" / ")
  return de ? german : (bulgarian ?? german)
}

const configs: Record<WizardKind, { steps: Step[]; href: string }> = {
  kindergeld: { href: "/kindergeld", steps: [
    { id: "applicant", title: "Antragsteller", question: "Wer stellt den Antrag? / Кой подава заявлението?", help: "Diese Angaben werden als persönliche Angaben gespeichert. / Тези данни се записват като лични данни.", fields: [{ id: "firstName", label: "Vorname / Име", required: true }, { id: "lastName", label: "Nachname / Фамилия", required: true }, { id: "address", label: "Adresse / Адрес", required: true }] },
    { id: "child", title: "Kind", question: "Für welches Kind? / За кое дете?", help: "Diese Angaben gehören zum Kind-Abschnitt. / Тези данни са от частта за детето.", fields: [{ id: "childName", label: "Name des Kindes / Име на детето", required: true }, { id: "childBirthDate", label: "Geburtsdatum / Дата на раждане", type: "date", required: true }] },
    { id: "eligibility", title: "Voraussetzungen", question: "Welche Situation trifft zu? / Каква е ситуацията?", help: "Es wird kein Anspruch berechnet. / Не се изчислява право на помощ.", fields: [{ id: "livesInGermany", label: "Kind lebt in Deutschland / Детето живее в Германия", required: true }, { id: "otherBenefits", label: "Andere Familienleistung / Друга семейна помощ", required: true }] },
  ] },
  steuer: { href: "/steuer", steps: [
    { id: "year", title: "Steuerjahr", question: "Für welches Steuerjahr? / За коя данъчна година?", help: "Das Steuerjahr bestimmt die später prüfbaren Formulare. / Годината определя кои формуляри се проверяват.", fields: [{ id: "taxYear", label: "Steuerjahr / Данъчна година", type: "number", required: true }] },
    { id: "income", title: "Einkommen", question: "Was steht in der Lohnsteuerbescheinigung? / Какво пише в Lohnsteuerbescheinigung?", help: "Zeile 3 und 4 deiner Bescheinigung vom Arbeitgeber. / Ред 3 и 4 от документа на работодателя.", fields: [{ id: "grossWage", label: "Bruttoarbeitslohn in EUR / Брутна заплата в EUR (ред 3)", type: "number", required: true }, { id: "wageTax", label: "Einbehaltene Lohnsteuer in EUR / Удържан данък в EUR (ред 4)", type: "number", required: true }] },
    { id: "expenses", title: "Ausgaben", question: "Was kannst du absetzen? / Какво можеш да приспаднеш?", help: "Leer lassen, wenn nichts zutrifft. / Остави празно, ако не се отнася.", fields: [{ id: "commuteKm", label: "Einfache Strecke zur Arbeit in km / Километри в една посока до работа", type: "number" }, { id: "homeOfficeDays", label: "Homeoffice-Tage im Jahr / Дни работа от вкъщи през годината", type: "number" }] },
  ] },
}

export function GuidedWizard({ kind, embedded = false }: { kind: WizardKind; embedded?: boolean }) {
  const { locale } = useLanguage(); const de = locale === "de"; const config = configs[kind]
  const [step, setStep] = useState(0); const [answers, setAnswers] = useState<Record<string, Answer>>({}); const [draftId, setDraftId] = useState<string>(); const [saveState, setSaveState] = useState("idle"); const [error, setError] = useState<string | null>(null); const [review, setReview] = useState(false); const [reading, setReading] = useState(false); const [notice, setNotice] = useState<string | null>(null); const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const current = config.steps[step]; const allFields = config.steps.flatMap((item) => item.fields); const filledFields = allFields.filter((field) => String(answers[field.id] ?? "").trim() !== "").length; const progress = review ? 100 : Math.round((filledFields / allFields.length) * 100)
  const requiredMissing = useMemo(() => current.fields.filter((field) => field.required && !String(answers[field.id] ?? "").trim()), [answers, current])
  useEffect(() => { let cancelled = false; if (kind !== "kindergeld") return; fetch(`/api/kindergeld/draft?locale=${locale}`).then(async (response) => { if (response.status === 401) return { draft: undefined }; if (!response.ok) throw new Error("DRAFT_LOAD_FAILED"); return response.json() }).then((payload: { draft?: { id: string; answers: Record<string, Answer>; current_step: number } }) => { if (!cancelled && payload.draft) { setDraftId(payload.draft.id); setAnswers((now) => ({ ...payload.draft!.answers, ...now })); setStep((now) => (now > 0 ? now : Math.min(payload.draft!.current_step, config.steps.length - 1))) } }).catch(() => { if (!cancelled) setError(de ? "Entwurf konnte nicht geladen werden." : "Черновата не може да се зареди.") }); return () => { cancelled = true } }, [config.steps.length, de, kind, locale])
  useEffect(() => { if (kind !== "kindergeld" || !Object.keys(answers).length) return; clearTimeout(saveTimer.current); saveTimer.current = setTimeout(async () => { setSaveState("saving"); try { const response = await fetch("/api/kindergeld/draft", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: draftId, locale, answers, currentStep: step }) }); if (response.status === 401) { setSaveState("idle"); return } const payload = await response.json() as { draft?: { id: string } }; if (!response.ok || !payload.draft) throw new Error("DRAFT_SAVE_FAILED"); setDraftId(payload.draft.id); setSaveState("saved") } catch { setSaveState("error") } }, 500); return () => clearTimeout(saveTimer.current) }, [answers, draftId, kind, locale, step])
  function update(id: string, value: Answer) { setAnswers((currentAnswers) => ({ ...currentAnswers, [id]: value })); setError(null); setNotice(null); setSaveState("idle") }
  function next() { if (requiredMissing.length) { setError(de ? "Bitte fülle die Pflichtfelder aus." : "Моля, попълни задължителните полета."); return } setError(null); if (step === config.steps.length - 1) setReview(true); else setStep(step + 1) }
  // Fills only the empty answers from the values read out of a document, then opens the summary
  // (or the first step that still lacks a required answer) so every value can be checked and changed.
  function applyFound(fields: Record<string, string>, lowConfidence: boolean) {
    const found = Object.entries(fields).filter(([id]) => config.steps.some((item) => item.fields.some((field) => field.id === id)))
    const added = found.filter(([id]) => !String(answers[id] ?? "").trim())
    const uncertain = (fields._uncertain ?? "").split(",").filter((id) => added.some(([addedId]) => addedId === id)).length > 0
    if (!added.length) { setNotice(de ? "Im Dokument wurden keine passenden Angaben gefunden. Du kannst sie von Hand eintragen." : "В документа не са намерени подходящи данни. Можеш да ги въведеш ръчно."); return }
    const merged = { ...answers, ...Object.fromEntries(added) }
    setAnswers(merged); setSaveState("idle")
    const firstMissing = config.steps.findIndex((item) => item.fields.some((field) => field.required && !String(merged[field.id] ?? "").trim()))
    if (firstMissing === -1) setReview(true); else { setReview(false); setStep(firstMissing) }
    setNotice((de ? `${added.length} Angaben aus dem Dokument übernommen. Bitte prüfe sie.` : `${added.length} данни са взети от документа. Провери ги.`) + (uncertain ? (de ? " Der Scan war beschädigt: Bruttolohn oder Lohnsteuer sind geraten. Vergleiche sie mit dem Papier." : " Скенът е повреден: брутната заплата или данъкът са налучкани. Сравни ги с хартията.") : "") + (lowConfidence ? (de ? " Das Foto war unscharf, die Werte können falsch sein." : " Снимката е неясна, стойностите може да са грешни.") : ""))
  }
  // A document read in the chat hands its values over once, in this tab only.
  useEffect(() => { const handed = takePrefill(kind); if (handed) applyFound(handed, false) // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // One press: read a photo or PDF of a document, fill only the empty answers, and open the summary
  // (or the first step that still lacks a required answer) so every value can be checked and changed.
  async function readDocument(file?: File) {
    if (!file) return
    setReading(true); setNotice(null); setError(null)
    try {
      const body = new FormData(); body.append("file", file); body.append("kind", kind)
      const response = await fetch("/api/forms/read-document", { method: "POST", body })
      const payload = await response.json().catch(() => null) as { status?: string; lowConfidence?: boolean; fields?: Record<string, string> } | null
      if (!response.ok || payload?.status !== "ok") { setError(response.status === 429 ? (de ? "Zu viele Versuche. Bitte warte kurz." : "Твърде много опити. Изчакай малко.") : payload?.status === "unreadable" ? (de ? "Das Dokument ist nicht lesbar. Bitte fotografiere es noch einmal, gerade und bei gutem Licht." : "Документът не се чете. Снимай го отново, прав и на добра светлина.") : (de ? "Das Dokument konnte nicht gelesen werden." : "Документът не можа да се прочете.")); return }
      applyFound(payload.fields ?? {}, payload.lowConfidence === true)
    } catch { setError(de ? "Das Dokument konnte nicht gelesen werden." : "Документът не можа да се прочете.") } finally { setReading(false) }
  }
  const saveLabel = saveState === "saving" ? (de ? "Speichert…" : "Записване…") : saveState === "saved" ? (de ? "Gespeichert" : "Записано") : saveState === "error" ? (de ? "Speichern fehlgeschlagen" : "Грешка при запис") : (de ? "Autosave bereit" : "Autosave готов")
  const title = de ? (kind === "steuer" ? "Steuererklärung vorbereiten" : "Kindergeld-Antrag vorbereiten") : (kind === "steuer" ? "Подготовка на данъчна декларация" : "Подготовка на заявление за Kindergeld")
  // Inside the chat the wizard is one card of the conversation: no page frame, no way back.
  const Frame = embedded ? "div" : "main"
  return <Frame className={embedded ? "paper p-4" : "min-h-screen bg-background px-4 py-10"}><div className="mx-auto max-w-3xl">{embedded ? <h2 className="text-lg font-semibold tracking-tight">{title}</h2> : <><Link href={config.href} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />{de ? "Zurück" : "Назад"}</Link><p className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-primary"><HorizonWordmark /> · {kind === "steuer" ? "Steuer" : "Kindergeld"}</p><h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1></>}<div className="mt-8 flex items-center gap-3"><div className="h-2 flex-1 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div><span className="text-sm font-medium">{progress}%</span></div><div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><Save className="size-4" />{saveLabel}</div><label className="paper mt-6 flex min-h-11 cursor-pointer items-center gap-3 p-4 text-sm font-semibold">{reading ? <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" /> : <Upload className="size-5 text-primary" aria-hidden="true" />}<span>{reading ? (de ? "Dokument wird gelesen…" : "Документът се чете…") : kind === "steuer" ? (de ? "Foto oder PDF der Lohnsteuerbescheinigung hochladen" : "Качи снимка или PDF на Lohnsteuerbescheinigung") : (de ? "Foto oder PDF (Geburtsurkunde, Meldebescheinigung) hochladen" : "Качи снимка или PDF (акт за раждане, Meldebescheinigung)")}</span><input className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png" disabled={reading} onChange={(event) => { void readDocument(event.target.files?.[0]); event.target.value = "" }} /></label>{notice && <p role="status" className="mt-3 text-sm text-muted-foreground">{notice}</p>}{review ? <section className={embedded ? "mt-6" : "paper mt-6 p-6 sm:p-8"}><h2 className="font-semibold">{de ? "Deine Angaben" : "Твоите отговори"}</h2><dl className="mt-6 space-y-4">{config.steps.flatMap((item) => item.fields).map((field) => <div key={field.id}><dt className="text-xs text-muted-foreground">{fieldLabel(field.label, de)}</dt><dd className="mt-1 break-words text-sm font-medium">{String(answers[field.id] ?? "") || "–"}</dd></div>)}</dl><div className="mt-8"><Button variant="outline" onClick={() => setReview(false)}><ArrowLeft className="mr-2 size-4" />{de ? "Ändern" : "Промени"}</Button></div>{kind === "kindergeld" ? <KindergeldNextSteps de={de} /> : <SteuerNextSteps de={de} />}</section> : <section className={embedded ? "mt-6" : "paper mt-6 p-6 sm:p-8"}><div className="flex items-start gap-3"><CircleAlert className="mt-1 size-5 shrink-0 text-primary" /><div><h2 className="font-semibold"><BrandText text={fieldLabel(current.question, de)} /></h2><p className="mt-2 text-sm leading-6 text-muted-foreground"><BrandText text={fieldLabel(current.help, de)} /></p></div></div><div className="mt-8 grid gap-5 sm:grid-cols-2">{current.fields.map((field) => <div key={field.id} className="space-y-2"><Label htmlFor={field.id}>{fieldLabel(field.label, de)}{field.required ? " *" : ""}</Label><Input id={field.id} type={field.type ?? "text"} value={String(answers[field.id] ?? "")} onChange={(event) => update(field.id, event.target.value)} /></div>)}</div>{error && <p className="mt-5 text-sm text-destructive" role="alert">{error}</p>}<div className="mt-8 flex justify-between gap-3"><Button variant="outline" onClick={() => setStep((value) => Math.max(value - 1, 0))} disabled={step === 0}><ArrowLeft className="mr-2 size-4" />{de ? "Zurück" : "Назад"}</Button><Button onClick={next} disabled={saveState === "saving"}>{step === config.steps.length - 1 ? (de ? "Prüfen" : "Преглед") : (de ? "Weiter" : "Напред")}<ArrowRight className="ml-2 size-4" /></Button></div></section>}</div></Frame>
}

const KG_LINKS = {
  online: "https://www.familienkasse.de",
  form: "https://www.arbeitsagentur.de/datei/kg1-antrag-kindergeld_ba036550.pdf",
  child: "https://www.arbeitsagentur.de/datei/kg1-anlagekind_ba033765.pdf",
  eu: "https://www.arbeitsagentur.de/datei/anlage-eu-zum-hauptantrag-kindergeld-kg1-aneu-_ba031900.pdf",
}

/** The end of the Kindergeld wizard: only the Familienkasse's own form counts, so point to it and list what to attach. */
function KindergeldNextSteps({ de }: { de: boolean }) {
  const link = "text-primary underline underline-offset-2"
  return <div className="mt-8 space-y-4 border-t border-border pt-6 text-sm" data-testid="kindergeld-next-steps">
    <h3 className="font-semibold">{de ? "So reichst du den Antrag ein" : "Как да подадеш заявлението"}</h3>
    <p className="text-muted-foreground">{de ? "Nur der Vordruck der Familienkasse gilt, ein frei geschriebener Brief reicht nicht. Übertrage deine Angaben von oben." : "Важи само формулярът на Familienkasse, свободно писмо не стига. Прехвърли отговорите отгоре."}</p>
    <ol className="list-decimal space-y-2 pl-5">
      <li><a className={link} href={KG_LINKS.online} target="_blank" rel="noopener noreferrer">{de ? "Online bei der Familienkasse beantragen" : "Онлайн във Familienkasse"}</a> {de ? "(mit BundID ohne Unterschrift)" : "(с BundID без подпис)"}</li>
      <li>{de ? "Oder ausdrucken und unterschreiben:" : "Или разпечатай и подпиши:"} <a className={link} href={KG_LINKS.form} target="_blank" rel="noopener noreferrer">KG1</a>, <a className={link} href={KG_LINKS.child} target="_blank" rel="noopener noreferrer">{de ? "Anlage Kind (je Kind)" : "Anlage Kind (за всяко дете)"}</a>{de ? ", bei EU-Staatsangehörigkeit auch " : ", при гражданство на друга ЕС страна и "}<a className={link} href={KG_LINKS.eu} target="_blank" rel="noopener noreferrer">Anlage EU</a></li>
    </ol>
    <div><p className="font-medium">{de ? "Bereithalten" : "Приготви"}</p><ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground"><li>{de ? "Steuer-ID von dir und dem Kind" : "Steuer-ID на теб и на детето"}</li><li>{de ? "Geburtsurkunde des Kindes" : "Акт за раждане на детето"}</li><li>{de ? "Bankverbindung (IBAN)" : "Банкова сметка (IBAN)"}</li></ul></div>
  </div>
}

/** The end of the tax wizard: the return itself is filed in ELSTER, so point there and list what to have ready. */
function SteuerNextSteps({ de }: { de: boolean }) {
  const link = "text-primary underline underline-offset-2"
  return <div className="mt-8 space-y-4 border-t border-border pt-6 text-sm" data-testid="steuer-next-steps">
    <h3 className="font-semibold">{de ? "So reichst du die Erklärung ein" : "Как да подадеш декларацията"}</h3>
    <p className="text-muted-foreground">{de ? "Eingereicht wird bei deinem Finanzamt, am einfachsten in ELSTER. Übertrage deine Angaben von oben." : "Подава се във Finanzamt, най-лесно през ELSTER. Прехвърли отговорите отгоре."}</p>
    <ol className="list-decimal space-y-2 pl-5">
      <li><a className={link} href="https://www.elster.de" target="_blank" rel="noopener noreferrer">{de ? "Mein ELSTER öffnen" : "Отвори Mein ELSTER"}</a> {de ? "(Registrierung dauert einige Tage, der Aktivierungscode kommt per Post)" : "(регистрацията отнема няколко дни, кодът за активиране идва по пощата)"}</li>
      <li>{de ? "Formular „Einkommensteuererklärung“ wählen, Hauptvordruck und Anlage N" : "Избери „Einkommensteuererklärung“, основен формуляр и Anlage N"}</li>
    </ol>
    <div><p className="font-medium">{de ? "Bereithalten" : "Приготви"}</p><ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground"><li>{de ? "Steuer-ID" : "Steuer-ID"}</li><li>{de ? "Lohnsteuerbescheinigung vom Arbeitgeber" : "Lohnsteuerbescheinigung от работодателя"}</li><li>{de ? "Bankverbindung (IBAN) für die Erstattung" : "IBAN за връщането на данъка"}</li></ul></div>
  </div>
}
