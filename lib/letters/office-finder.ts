/**
 * Where the person looks up the responsible office themselves, by postcode: the official
 * finder of the kind of office. Used when a letter names no e-mail address. Horizon never
 * composes an address from an office's name.
 */
const AGENTUR = "https://www.arbeitsagentur.de/ueber-uns/ansprechpartner"
const FINANZAMT = "https://www.bzst.de/DE/Service/Behoerdenwegweiser/Finanzamtsuche/GemFa/finanzamtsuche_node.html"
const AUSLAENDER = "https://bamf-navi.bamf.de/de/Themen/Behoerden/"

export function officeFinderUrl(senderType: string | null | undefined, text: string): string | null {
  if (senderType === "jobcenter" || senderType === "family_benefits" || /jobcenter|agentur für arbeit|arbeitsagentur|familienkasse/i.test(text)) return AGENTUR
  if (senderType === "tax_office" || /finanzamt/i.test(text)) return FINANZAMT
  if (/ausländer(behörde|amt)|zuwanderungsbehörde|amt für migration/i.test(text)) return AUSLAENDER
  return null
}
