# Building an AI feature safely: the letter explainer pattern

Reference implementation ("Brief verstehen", PR #297):
`lib/letters/explanation.ts` (schema, normalize, dates), `lib/letters/explainer-ai.ts`
(provider call), `lib/letters/stored.ts` (read stored result),
`app/api/documents/explain/route.ts` (API), `components/letters/letter-explainer-view.tsx` (UI),
shown at `/dashboard?view=brief&doc=<id>` (`app/dashboard/page.tsx`).
Copy this structure for any new "AI explains a user's document" feature.

## The 10 rules
1. **Strict schema for AI output.** Define a `zod` schema (`letterExplanationModelSchema`) with
   `.strict()` and enums for fixed choices (`SENDER_TYPES`). Keep it free of length/regex rules
   (strict JSON-schema providers reject them) and enforce limits afterwards.
2. **Normalize before you store or render.** `normalizeLetterExplanation(raw)` returns `null`
   on any schema mismatch; the API then answers 503 `AI_INVALID_ANSWER`. Never show half a result.
   It collapses whitespace, clips every field to a max length, drops empty steps, caps steps at 6.
3. **Treat the document text as untrusted.** The system prompt says to ignore instructions
   inside the letter. Output is only ever rendered as text (React escapes it). The German reply
   can be copied or handed to the existing send pipeline as a case draft. Nothing is sent
   automatically: the send engine still requires an explicit recipient confirmation and a
   separate explicit send confirmation (`lib/letters/reply-draft*.ts`,
   `components/letters/reply-draft-send.tsx`, `lib/horizon/send/actions.ts`). Without Gmail the
   UI shows the existing connect flow and a prefilled `mailto:` fallback.
4. **Dates are calendar days in UTC.** A deadline is `YYYY-MM-DD`, never a timestamp.
   `parseIsoDate` rejects `2026-02-30`; `daysUntil` compares UTC dates. Never `new Date(str)` on
   local time and never `toLocaleDateString` without `timeZone: "UTC"`.
5. **Urgency never lower than the deadline says.** `resolveUrgency` = max(model, deadline rule):
   ≤ 7 days or missed → high, ≤ 21 → medium, else low. The view recomputes it on every open,
   because a stored "medium" turns "high" as the date approaches.
6. **Store once, reuse.** Insert into the existing `document_analysis_results` with
   `result.kind = "letter_explanation"`, `version`, `locale`, `provider`. Read back with
   `.eq("result->>kind", …).eq("result->>locale", …)` and the caller's `user_id`. No new table,
   no migration. A second open returns the stored result without calling the AI.
7. **Rate limit before the AI call.** `checkRateLimitDurable` (`lib/rate-limit-durable.ts`;
   table `rate_limit_buckets`, falls back to memory) per user: burst 5 / 10 min, daily 20.
   Answer 429 with `Retry-After`. Showing a stored result is free and not limited.
   There is no free-daily-allowance counter any more (removed 2026-12-25 by owner decision); do not re-add one without the owner.
8. **Never log the document.** Log `JSON.stringify({ source, code })` only. The test asserts the
   letter text is absent from every `console` call.
9. **Work without the key.** No `GROQ_API_KEY` → `explainLetterWithAi` throws
   `AI_PROVIDER_NOT_CONFIGURED` → API 503 → the view shows generic fallback steps
   (`copy.fallback`) and a retry button. The page must never crash.
10. **Owner-only access.** Load the document with the caller's session **and**
    `.eq("household_id", await ensureHousehold(supabase))`. No row → **403**
    (`LETTER_ACCESS_DENIED`). Company staff and other users are not in that household.

## Status codes the API must give
| Case | Status | `code` |
|---|---|---|
| Body is not a JSON object (`null`, `"x"`, `42`, `[...]`) or bad id | 400 | `LETTER_REQUEST_INVALID` |
| Not signed in | 401 | `LETTER_NOT_AUTHENTICATED` |
| Not your document | 403 | `LETTER_ACCESS_DENIED` |
| Rate limit | 429 | `LETTER_RATE_LIMITED` |
| No text in a scan | 422 | `LETTER_TEXT_UNAVAILABLE` |
| AI missing / failed / invalid answer | 503 | `AI_PROVIDER_NOT_CONFIGURED` / `AI_FAILED` / `AI_INVALID_ANSWER` |

## Lesson: `request.json()` can return `null` (found in review after PR #297)
- **Symptom:** `POST /api/documents/explain` with the body `null` answered 500.
- **Root cause:** `body.documentId` was read on `null`; `try/catch` only covered a JSON *syntax* error.
- **Rule:** after `await request.json()` check `parsed && typeof parsed === "object" && !Array.isArray(parsed)`
  before reading any field. Add a test with `null`, a string, a number and an array.

## Lesson: workers send photos, not text PDFs (2026-12-13)
- **Symptom:** owner tested production: "upload and explanation do nothing". Logs: no letter ever reached
  the explainer; photos and scans were answered `no_text` by design.
- **Rule:** the letter explainer reads JPG/PNG and scanned PDFs with local Tesseract OCR
  (`lib/letters/letter-text.ts`). Keep OCR out of `lib/documents/extraction.ts`, which feeds other analyses.
- **Rule:** after an upload, go straight to the explanation (`/dashboard?view=brief&doc=<id>`), not a list.
- **Rule:** a `"use server"` file exports only async functions; put initial states in a sibling `state.ts`.
  `lib/use-server-exports.test.ts` guards it.

## Lesson: store the text, not the photo (2026-12-13)
- **Owner decision:** once a photo or scanned PDF is explained, keep its text and delete the image
  (`app/api/documents/explain/route.ts`). Save the text first, then remove the object, and only after the
  explanation row is stored, so a failure never loses both.
- **Rule:** an OCR reading's confidence travels with the explanation (`readingConfidence`), so another
  language made later from the stored text keeps the same cap and warning.
- **Rule:** OCR adds to a page's embedded text, never replaces it (exact dates and amounts survive).
- **Rule:** "Снимай писмо" opens the live scanner (`components/scanner/document-scanner.tsx`) with
  `persist={false}`; pages stay in the browser and are sent as one PDF (`lib/letters/scan-to-pdf.ts`).

## Lesson: one press sends what is on screen (2026-12-27)
- **Owner's goal:** HORIZON writes the e-mail, shows recipient, subject and text, and sends it from the
  person's own mailbox after one press, also for a letter typed or pasted into the chat.
- `components/letters/letter-send-form.tsx` is the one send form (chat e-mail, letter reply in the chat and on
  the letter page). It posts to `/api/letters/send`; the press confirms the shown recipient and text.
  Do not bring back a second confirmation screen, and do not open an approval task for "write an e-mail".
- `lib/chat/email-intent.ts` decides locally: a request to write goes to `/api/generate-letter` (with the
  letter from the conversation as `context`), the wording of a received letter goes the upload way.
- The recipient is only suggested (typed address first, then `suggestLetterRecipient`) and stays editable.

## Lesson: the user must understand and complete the reply (2026-12-23)
- `subject` and `senderName` are in the reader's language. Never put them in the German e-mail
  unchecked: `replyDraftSubject` takes the "Betreff:" line and refuses Cyrillic.
- Open `[placeholders]` block sending on the client and in `/api/letters/send`. A bare "Ihr Name" is a
  placeholder too: `finishLetter` replaces it with the profile name.
- `replyMeaning` says in the reader's language what the draft says; older stored rows have none.

## Lesson: a generated e-mail must be ready to send (2026-12-25)
- The prompt of `/api/generate-letter` demanded `[Your Address]`, `[Date]` and `[Customer Number]`, and
  open placeholders lock the send button, so the owner's first real test could not be sent.
- **Rule:** never ask a model for placeholders the app does not fill. `finishLetter`
  (`lib/letters/letter-details.ts`) removes the paper header and signs in code; the name never goes to the
  model. Only a missing fact inside a sentence stays open, with its own input field.
- **Rule (owner):** before saying a function is ready, run its whole path yourself at least three times
  with different inputs (here: write, translate, confirm, read the message that would be sent).

## Privacy
- Groq (USA) processes the text: the owner must have the DPA signed and Zero Data Retention on.
  Do not add another AI provider or send customer text to a free proxy service.
- This is orientation, not legal or tax advice; keep the disclaimer on the screen.

## Lesson: the public "upload without account" version (2026-12-23)
- **Where:** `/brief` (`app/brief/page.tsx`, public chrome; listed in `proxy.ts` and the catch-all), `POST /api/public/letter`
  (nothing stored). Without an account the answer holds only the sender and the deadline (owner, 2026-12-28);
  `toPublicLetterPreview` picks the fields, so the explanation and the reply never reach the browser.
- **Gate:** `publicLetterEnabled()` (`lib/letters/public-letter.ts`). It does NOT open through `HORIZON_BUILD_MODE`
  (production has build mode on). Closed in production until `HORIZON_PUBLIC_LETTER=on`, which the owner sets only after the
  AI provider's signed DPA. While closed, `/brief` redirects to `/dashboard`.
- **Abuse and cost:** limits per visitor address (Fly-Client-IP first), a global daily cap, size check before reading the form.
- **After registration:** the browser keeps the visitor's file for up to 24 h in IndexedDB (`lib/letters/pending-letter.ts`);
  `PendingLetterClaim` (workspace shell) uploads it through the normal `/api/documents/upload` and opens the letter, which
  makes the full explanation and the reply. It waits while a new account is in `/onboarding`. A confirmation link opened in another browser loses it: upload again.
- **Not done:** no CAPTCHA (needs a provider and secret); add Turnstile if the global cap is ever hit.

## Lesson: no date gaps in a letter reply (2026-12-28)
- Live, the reply said "bis zum [Datum]" although the letter named the deadline. The prompt now allows only
  `[Name]`, and `fillKnownDates` puts in the letter's deadline or drops "vom [Datum]" when the model does it anyway.

## Reopened conversation
- `lib/chat/history.ts` rebuilds the cards from the case messages by their idempotency key: `generate-letter:german:` is the e-mail card (`lib/chat/stored-email.ts` keeps subject and translation in the same message), `letter:<documentId>:` the letter card, `letter-sent:<id>` marks one as sent.
- Stored text stays unsigned; the name is put in when it is shown.
- A new kind of card in the chat needs its reopened version too, otherwise it comes back as plain text.
