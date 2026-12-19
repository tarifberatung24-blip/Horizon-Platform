/** `2027-01-05` (or a longer ISO timestamp) shown as `05.01.2027`; anything else is returned as is. */
export function formatDateOnly(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value
}
