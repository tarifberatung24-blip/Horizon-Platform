import "server-only"

import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

import { publicOrigin } from "@/lib/http/public-origin"

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo"
const GMAIL_SEND_ENDPOINT = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
const GMAIL_SCOPE = "openid email https://www.googleapis.com/auth/gmail.send"

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`missing_${name}`)
  return value
}

export const GOOGLE_CALLBACK_PATH = "/api/integrations/google/callback"

export function googleOAuthConfig() {
  return {
    clientId: required("HORIZON_GOOGLE_CLIENT_ID"),
    clientSecret: required("HORIZON_GOOGLE_CLIENT_SECRET"),
  }
}

/**
 * The OAuth callback address for the host the user is on right now.
 *
 * It is derived from the request instead of a stored setting, so a move to a new
 * domain (Render to Fly, a custom domain) cannot leave a stale address behind that
 * sends the user to the old host. The state cookie is bound to the host that
 * started the flow, so the callback must come back to that same host.
 * The address must still be listed under "Authorized redirect URIs" in Google Cloud.
 */
export function googleRedirectUri(request: Request): string {
  return new URL(GOOGLE_CALLBACK_PATH, publicOrigin(request)).toString()
}

function encryptionKey(): Buffer {
  const raw = required("HORIZON_EMAIL_TOKEN_ENCRYPTION_KEY")
  const key = Buffer.from(raw, "base64")
  if (key.length !== 32) throw new Error("invalid_HORIZON_EMAIL_TOKEN_ENCRYPTION_KEY")
  return key
}

export function sealToken(value: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".")
}

export function openToken(value: string): string {
  const [ivText, tagText, ciphertextText] = value.split(".")
  if (!ivText || !tagText || !ciphertextText) throw new Error("invalid_sealed_token")
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"))
  decipher.setAuthTag(Buffer.from(tagText, "base64url"))
  return Buffer.concat([decipher.update(Buffer.from(ciphertextText, "base64url")), decipher.final()]).toString("utf8")
}

export function oauthStateHash(state: string): string {
  return createHash("sha256").update(`${state}:${required("HORIZON_EMAIL_TOKEN_ENCRYPTION_KEY")}`).digest("hex")
}

export function googleConsentUrl(state: string, redirectUri: string): string {
  const config = googleOAuthConfig()
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: GMAIL_SCOPE,
    state,
  })
  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`
}

/**
 * Google's OAuth error code (e.g. `invalid_grant`, `redirect_uri_mismatch`,
 * `invalid_client`). Only the short code is kept: it names the misconfiguration
 * without carrying a token, a code or any user data, so it is safe to log.
 */
async function googleErrorCode(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === "string" && /^[a-z_]{1,64}$/.test(body.error)) return body.error
  } catch {
    // Non-JSON body: fall through to the status.
  }
  return `http_${response.status}`
}

export async function exchangeGoogleCode(code: string, redirectUri: string) {
  const config = googleOAuthConfig()
  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
  })
  if (!response.ok) throw new Error(`google_token_exchange_failed:${await googleErrorCode(response)}`)
  return response.json() as Promise<{ access_token: string; refresh_token?: string; expires_in: number; scope?: string }>
}

export async function refreshGoogleAccessToken(refreshToken: string) {
  const config = googleOAuthConfig()
  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: config.clientId, client_secret: config.clientSecret, grant_type: "refresh_token" }),
  })
  if (!response.ok) throw new Error(`google_token_refresh_failed:${await googleErrorCode(response)}`)
  return response.json() as Promise<{ access_token: string; expires_in: number }>
}

export async function googleAccount(accessToken: string): Promise<string> {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, { headers: { authorization: `Bearer ${accessToken}` } })
  if (!response.ok) throw new Error("google_profile_failed")
  const data = await response.json() as { email?: string }
  if (!data.email) throw new Error("google_profile_missing_email")
  return data.email
}

/** RFC 2047 encoded-word for a non-ASCII subject, so umlauts and Cyrillic survive in Gmail. */
export function encodeMailSubject(subject: string): string {
  return /^[\x20-\x7e]*$/.test(subject) ? subject : `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`
}

function base64Url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url")
}

/** Message text with CRLF line ends only, as RFC 5322 requires; a bare LF inside a CRLF message is a common spam signal. */
function crlf(text: string): string {
  return text.replace(/\r\n|\r|\n/g, "\r\n")
}

export function buildGmailMime(message: { to: string; from: string; replyTo?: string; subject: string; body: string; attachments: readonly { filename: string; contentType: string; bytes: Uint8Array }[] }, now: Date = new Date()): string {
  const head = [`Date: ${now.toUTCString().replace("GMT", "+0000")}`, `From: ${message.from}`, `To: ${message.to}`, ...(message.replyTo ? [`Reply-To: ${message.replyTo}`] : []), `Subject: ${encodeMailSubject(message.subject)}`, "MIME-Version: 1.0"]
  const body = crlf(message.body)
  if (message.attachments.length === 0) {
    // A plain letter is one text/plain part, not a multipart wrapper around a single part.
    return [...head, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", body, ""].join("\r\n")
  }
  const boundary = `=_HORIZON_${randomBytes(12).toString("hex")}`
  const lines = [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", `--${boundary}`, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", body]
  for (const attachment of message.attachments) {
    lines.push(`--${boundary}`, `Content-Type: ${attachment.contentType}; name="${attachment.filename}"`, `Content-Disposition: attachment; filename="${attachment.filename}"`, "Content-Transfer-Encoding: base64", "", Buffer.from(attachment.bytes).toString("base64").replace(/(.{76})/g, "$1\r\n"))
  }
  lines.push(`--${boundary}--`, "")
  return lines.join("\r\n")
}

export async function sendGmail(accessToken: string, message: { to: string; from: string; replyTo?: string; subject: string; body: string; attachments: readonly { filename: string; contentType: string; bytes: Uint8Array }[] }) {
  const response = await fetch(GMAIL_SEND_ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ raw: base64Url(buildGmailMime(message)) }),
  })
  if (!response.ok) throw new Error("gmail_send_failed")
  return response.json() as Promise<{ id?: string; threadId?: string }>
}
