/**
 * Typed chat messages that ask for one of the services. Matched locally by words (no AI,
 * nothing leaves the server), so the chat can open the service inside the conversation at
 * once instead of sending the request to a general answer.
 */
import { mentionsLetter } from "./letter-turn"

export const CHAT_SERVICES = ["jobs", "cv", "rights", "kindergeld", "steuer", "forum", "voice", "welcome-desk", "vollmacht"] as const
export type ChatService = (typeof CHAT_SERVICES)[number]

export type ServiceIntent = {
  service: ChatService
  /** Words for the job search, taken from the request ("работа като заварчик в Мюнхен"). */
  search?: { what: string; where: string }
}

/** Order matters: "автобиография за работа" is the CV, "киндергелд помощи" is Kindergeld. */
const WORDS: ReadonlyArray<readonly [ChatService, RegExp]> = [
  ["vollmacht", /пълномощн\p{L}*|vollmacht|bevollmächtig/u],
  ["welcome-desk", /welcome[- ]?desk|уелкъм деск|наемане на (?:служители|работници)|наемам (?:хора|работници) от чужбина|mitarbeiter(?:innen)? einstellen|mitarbeiter einarbeiten/],
  ["forum", /(?<![\p{L}])(?:форум\p{L}*|forum)(?![\p{L}])/u],
  ["kindergeld", /kindergeld|киндергелд|детски (?:добавки|надбавки|пари)|детска (?:добавка|надбавка)|детско помощно/],
  ["steuer", /steuererkl|einkommensteuer|lohnsteuer|steuerrückerstattung|данъчна(?:та)? декларация|данъци|данъчна|декларация за данъци|връщане на данъци|възстановяване на данъци/],
  ["cv", /автобиография|лебенслауф|lebenslauf|(?<![\p{L}])(?:сиви|cv)(?![\p{L}])/u],
  ["rights", /какво ми се полага|какво ни се полага|полагат? (?:ли )?(?:ми|ни) (?:ли )?|имам ли право на помощ|социални помощи|какви помощи|wohngeld|elterngeld|kinderzuschlag|was steht mir zu|habe ich anspruch auf/],
  ["jobs", /търся (?:си )?(?:нова )?работа|намери(?:те)? ми (?:нова )?работа|обяви за работа|свободни (?:работни )?(?:места|позиции)|(?:трябва ми|искам|нужна ми е) (?:да си намеря )?(?:нова )?работа(?![\p{L}])|работа като|jobsuche|(?:job|stelle) als(?![\p{L}])|(?:brauche|möchte|will) (?:eine[n]? )?(?:neue[n]? )?(?:job|arbeit|stelle)(?![\p{L}])|stellenangebot|(?:suche|finde mir) (?:eine[n]? )?(?:neue[n]? )?(?:job|arbeit|stelle)(?![\p{L}])|arbeit als/u],
  ["voice", /какво (?:можеш|можете)(?: да правиш| да правите)?\s*[?!.]*$|какви услуги|чуй какво|гласов(?:ия|ият)? (?:водач|гид)|sprachführ|гласово обяснение|was kannst du(?: alles)?\s*[?!.]*$|was könnt ihr\s*[?!.]*$|welche dienste/],
]

/** Long messages are real questions (a letter pasted in), not a request to open a service. */
const MAX_LENGTH = 160

const NOT_A_PLACE = /^(?:германия|deutschland|bg|de)$/i

function jobSearch(message: string): { what: string; where: string } {
  const what = /(?:работа като|като|arbeit als|job als|stelle als|als)\s+([\p{L}-]{3,})/iu.exec(message)?.[1] ?? ""
  const where = /(?<![\p{L}])(?:в|във|около|край|in|bei|nähe)\s+(\p{Lu}[\p{L}-]{1,}(?:\s+am\s+\p{Lu}[\p{L}-]+)?)/u.exec(message)?.[1] ?? ""
  return { what, where: NOT_A_PLACE.test(where) ? "" : where }
}

export function detectServiceIntent(message: string): ServiceIntent | null {
  const text = message.trim().toLowerCase()
  if (!text || text.length > MAX_LENGTH) return null
  const service = WORDS.find(([, pattern]) => pattern.test(text))?.[0]
  if (!service) return null
  // "I got a letter from the Jobcenter about my job search" is about the letter, not a search.
  if ((service === "jobs" || service === "rights" || service === "voice") && mentionsLetter(message)) return null
  return service === "jobs" ? { service, search: jobSearch(message) } : { service }
}
