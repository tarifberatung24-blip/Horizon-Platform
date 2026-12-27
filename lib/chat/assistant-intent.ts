/**
 * Typed chat messages that ask for one of the guided assistants. Matched locally by words
 * (no AI, nothing leaves the server), so the chat can offer the assistant at once instead
 * of sending a Kindergeld or tax question to a general answer.
 */
export type AssistantIntent = "kindergeld" | "steuer"

const KINDERGELD = ["kindergeld", "киндергелд", "детски добавки", "детски пари", "детско помощно"]
const STEUER = [
  "steuererklärung", "steuererklarung", "steuererkl", "einkommensteuer", "lohnsteuer", "steuerrückerstattung",
  "данъчна декларация", "данъчната декларация", "данъци", "данъчна", "декларация за данъци", "връщане на данъци", "възстановяване на данъци",
]

/** Long messages are real questions (a letter pasted in), not a request to start an assistant. */
const MAX_LENGTH = 160

export function detectAssistantIntent(message: string): AssistantIntent | null {
  const text = message.trim().toLowerCase()
  if (!text || text.length > MAX_LENGTH) return null
  if (KINDERGELD.some((word) => text.includes(word))) return "kindergeld"
  if (STEUER.some((word) => text.includes(word))) return "steuer"
  return null
}
