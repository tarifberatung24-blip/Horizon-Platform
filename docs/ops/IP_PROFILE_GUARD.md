# Many profiles from one IP address

**State: built, switched off** (owner, 2026-12-28: "Само го добави, обаче още не го активирай").
While it is off, no address is read, hashed or stored, and every check answers "allowed".

## What it does once active
- At registration (`/auth/callback` and the first onboarding step, which also covers SMS) the app stores a keyed
  hash (HMAC-SHA256) of the visitor's IP address. IPv6 is cut to its /64 network. The address itself is never stored.
- The first 3 profiles of one address may have a free phone call. The 4th and later ones may not.
- Registration and all other functions stay open: shared housing and mobile networks often share one address.
- Rows expire after 90 days and are deleted at the next recorded registration, or together with the account.
- Accounts that existed before activation have no record and are not affected.

## How the free call uses it
```ts
import { checkFreeCallAllowed } from "@/lib/abuse/profile-ip-guard"
const { allowed } = await checkFreeCallAllowed(user.id) // id from the server session
```
It does not know whether the free call was already used; the phone feature must store that itself.
No record, a database error or a missing migration means "allowed", so nobody is blocked by a fault.

## Activation (only after the owner's explicit yes)
1. Legal check of the text below (legitimate interest, Art. 6(1)(f) GDPR, is our assumption, not legal advice).
2. Publish the text on `/datenschutz` (de and bg).
3. Apply `20261228180000_profile_registration_ips.sql` through `horizon-apply-migration.yml`.
4. Set `HORIZON_IP_HASH_SECRET` (32 or more random characters) and `HORIZON_IP_PROFILE_GUARD=true` on Fly.
5. Register a test account and check that one row appears.

To switch it off, remove `HORIZON_IP_PROFILE_GUARD`. Stored rows are then no longer cleaned up automatically,
so also empty the table. Changing the secret makes old rows useless for comparison.

## Limits
- It relies on `Fly-Client-IP`. Behind another proxy (for example Cloudflare) that header holds the proxy's address
  and the code must be changed first, otherwise unrelated people are counted together.
- A person can get around it with a VPN or another network, or by deleting an account. A confirmed phone number is stronger.

## Privacy text, not published yet
**DE:** Schutz vor Missbrauch kostenloser Leistungen: Bei der Registrierung bilden wir aus Ihrer IP-Adresse einen
verschlüsselten Prüfwert (Hash). Die IP-Adresse selbst speichern wir dafür nicht. Mit dem Prüfwert erkennen wir, ob
mehr als drei Profile über denselben Internetanschluss angelegt wurden. In diesem Fall entfällt für weitere Profile
der kostenlose Anruf; alle anderen Funktionen bleiben nutzbar. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (unser
berechtigtes Interesse am Schutz vor Missbrauch). Nach 90 Tagen wird der Prüfwert nicht mehr verwendet und gelöscht, ebenso mit der Löschung
Ihres Kontos. Sie können der Verarbeitung aus Gründen Ihrer besonderen Situation widersprechen und uns
schreiben, wenn der kostenlose Anruf zu Unrecht entfallen ist.

**BG:** Защита от злоупотреба с безплатни услуги: при регистрация създаваме от Вашия IP адрес криптиран контролен
код (хеш). Самия IP адрес не запазваме за тази цел. По кода разпознаваме дали от една и съща интернет връзка са
създадени повече от три профила. В такъв случай следващите профили нямат безплатен разговор, а всички останали
функции остават достъпни. Правното основание е чл. 6, ал. 1, буква „е“ от GDPR (нашият легитимен интерес да се
предпазим от злоупотреба). След 90 дни кодът вече не се използва и се изтрива, както и заедно с Вашия профил. Можете да възразите
срещу обработването по причини, свързани с Вашата конкретна ситуация, и да ни пишете, ако безплатният разговор Ви е
отказан неоснователно.
