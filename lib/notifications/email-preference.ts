/** Keeps every view of the account-wide "e-mail reminders" setting in step. */
const EVENT = "horizon:email-reminders"

export function announceEmailReminders(enabled: boolean) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: enabled }))
}

export function onEmailReminders(listener: (enabled: boolean) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<boolean>).detail === true)
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}
