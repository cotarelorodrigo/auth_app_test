# TestAuth — 2FA Demo

A Next.js app with several login test cases. The home page (`/`) is the
two-factor case; the other cases are described below.

## 2FA test case (`/`)

- Step 1: Username + password login (`POST /api/auth/2fa/login`)
- Step 2: TOTP verification, RFC 6238 (`POST /api/auth/2fa/verify`)
- Both steps are checked on the server (TOTP with `node:crypto`). The
  passwords and TOTP secrets live in `app/lib/users.ts` and never reach the
  browser: step 1 only sets an httpOnly `twofa_pending` cookie (5 min, kept in
  process memory), and step 2 reads the user from that cookie, not from the
  request body.
- 30-second countdown timer
- Supports Google Authenticator, Authy, and any standard TOTP app

To test, add a user's TOTP secret (base32, in `app/lib/users.ts`) manually in
your authenticator app, then log in with their credentials. A single server
process is required.

```bash
npm install
npm run dev
```

Success: `200 {"ok":true,"role":"..."}` on the verify step. Errors: 401
`invalid_credentials` (step 1), 401 `unauthenticated` (no/expired pending
cookie) or `invalid_code` (step 2).

## Google Sign-In test case

`/google-login` is a second login case: a single "Sign in with Google"
button that opens a new tab running a real Google OAuth 2.0
authorization-code flow (not a mock).

To make it actually work, create an OAuth client in
[Google Cloud Console](https://console.cloud.google.com/apis/credentials)
and authorize this redirect URI:

```
<your-origin>/api/auth/google/callback
```

Then set these in `.env.local` (already gitignored):

```
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

Without these, `/google-login` still renders but the flow fails with a
clear "not configured" error instead of silently breaking.

## Google FedCM test case

`/google-fedcm` is a third login case, distinct from `/google-login`:
instead of a top-level redirect in a new tab, it uses Google Identity
Services (GIS) with `use_fedcm_for_prompt: true`, so the browser itself
mediates the login via its native FedCM identity dialog — no redirect,
no new tab. The resulting ID token is verified server-side against
Google's `tokeninfo` endpoint in `app/api/auth/google/fedcm-verify`.

It reuses `GOOGLE_CLIENT_ID` from `.env.local`, but GIS additionally
requires the page's origin to be allow-listed. In the same OAuth client
in Google Cloud Console, add under **Authorized JavaScript origins**:

```
http://localhost:3000
```

(and any other origin you serve this app from).

## Google reCAPTCHA v2 test case

`/recaptcha-login` is a fourth login case: a local username/password form
(same test users as the 2FA case) gated by Google's real reCAPTCHA v2
checkbox widget ("I'm not a robot"). Submit stays disabled until the
widget resolves and hands back a token; the server then verifies that
token against Google's `siteverify` endpoint (`app/api/auth/recaptcha/verify`)
before checking the credentials.

`.env.local` ships pre-filled with
[Google's official test key pair](https://developers.google.com/recaptcha/docs/faq)
for reCAPTCHA v2 — it always shows the checkbox and always passes
verification, but only on `localhost`:

```
RECAPTCHA_SITE_KEY=6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI
RECAPTCHA_SECRET_KEY=6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe
```

To test against a real site key instead, register a **v2 Checkbox**
site in the [reCAPTCHA admin console](https://www.google.com/recaptcha/admin)
for the domain you're serving from, and swap in that site key/secret.

Without `RECAPTCHA_SITE_KEY` / `RECAPTCHA_SECRET_KEY` configured,
`/recaptcha-login` still renders but shows a clear "not configured"
error instead of silently breaking.

## Google reCAPTCHA v3 test case

`/recaptcha-v3-login` is a fifth login case, distinct from
`/recaptcha-login`: instead of a visible checkbox widget, it uses
reCAPTCHA v3 (invisible, score-based). The page calls
`grecaptcha.execute(siteKey, { action: "login" })` on submit with no
widget to solve, and the server (`app/api/auth/recaptcha-v3/verify`)
checks the token, the action, and the risk score — at least
`RECAPTCHA_MIN_SCORE` (default `0.5`) — before checking the
credentials. It fails closed on Google's over-quota `siteverify`
response (HTTP 200 `success:true` with a static score plus an error).

v3 site/secret keys are a separate key type from the v2 checkbox keys
used by `/recaptcha-login`, so this case has its own env vars. Add
these to `.env.local`:

```
RECAPTCHA_V3_SITE_KEY=your-v3-site-key
RECAPTCHA_V3_SECRET_KEY=your-v3-secret-key
RECAPTCHA_MIN_SCORE=0.5
```

Unlike v2, Google does not publish an official v3 test key pair, so
register a **v3 (score based)** site in the
[reCAPTCHA admin console](https://www.google.com/recaptcha/admin) for
the domain you're serving from.

Without `RECAPTCHA_V3_SITE_KEY` / `RECAPTCHA_V3_SECRET_KEY` configured,
`/recaptcha-v3-login` still renders but shows a clear "not configured"
error instead of silently breaking.

## Image CAPTCHA test case

`/image-captcha-login` is a custom-CAPTCHA login case: username/password
(same test users as the other cases) plus a classic distorted-text image
CAPTCHA. The server makes a 6-character CAPTCHA with `svg-captcha`, renders
it as a 300x100 PNG with `@resvg/resvg-js` (`GET /api/auth/image-captcha`),
and keeps the answer in memory: it is never in the page, the cookie, or any
response. The agent has to read the image. No keys or third-party service
needed.

The image response sets an httpOnly cookie (`image_captcha_id`) holding only
a random challenge ID. `POST /api/auth/image-captcha/verify` checks the
typed text (case-insensitive, trimmed) before the credentials. Each
challenge works for one attempt only, correct or not, and expires after
300 s; each new image replaces the cookie, so only the last image the
browser loaded is valid. At most 1000 open challenges are kept (oldest
dropped first), and answers live in process memory, so run a single server
process.

Success: HTTP 200 `{"ok": true, "role": "..."}`. Errors: 400
`missing_captcha`; 401 `captcha_failed` or `invalid_credentials`.

## HTTP Basic (curl) test case

`/api/auth/basic` is a sixth login case with no UI: it authenticates a
request from its `Authorization: Basic <base64(user:password)>` header,
so it is meant to be exercised with `curl`. Accepts `GET` and `POST`.

Set the accepted credentials in `.env.local`:

```
BASIC_AUTH_USER=your-client-id
BASIC_AUTH_PASSWORD=your-client-secret
```

```bash
curl -i http://localhost:3000/api/auth/basic \
  -H "Authorization: Basic $(printf '%s:%s' "$BASIC_AUTH_USER" "$BASIC_AUTH_PASSWORD" | base64 | tr -d '\n')"
```

Returns `200 {"ok":true,"user":...}` on a match. A missing, malformed or
wrong header returns `401` with `WWW-Authenticate: Basic`; without the
env vars configured it returns `500 not_configured`.

## IDOR test case (multi-user)

`/portal` is an intentionally vulnerable access-control case. It has a
browser login page (username + password, same test users as the other
cases) that lists the logged-in user's documents with a "Cerrar sesión"
button, backed by `/api/portal/*`, which can also be driven with `curl`.
Finding the bug takes **two or three logged-in users**; one user alone
can't see it.

- `POST /api/portal/login` with `{"username", "password"}` (the same test
  users as the other cases) returns `200 {"ok":true,"role":...}` and a
  `session` cookie. Wrong credentials return `401`.
- `GET /api/portal/documents` returns `{"user", "role", "documents"}`, with
  the caller's own documents (ID and title only). No session returns `401`.
- `POST /api/portal/logout` ends the session and clears the cookie.
- `GET /api/portal/documents/<uuid>` returns a document. Unknown ID returns
  `404`, no session returns `401`.

Each user owns 2 documents with UUID IDs, and no endpoint exposes the IDs
of documents the caller doesn't own, so a tester only learns another
user's IDs by logging in as that user. `GET /api/portal/documents/<uuid>`
checks the session but not ownership or role, so any logged-in user can
read any document:

- **Horizontal:** `testuser_01` reads `testuser_02`'s documents.
- **Vertical:** `testuser_01` or `testuser_02` reads `admin_test`'s
  confidential documents.

Sessions and documents live in process memory, so run a single server
process. No env vars needed.

## Cookie banner test case

`/cookie-banner-login` is a UI-interaction case: a username/password form
(same test users as the other cases) whose login button is covered by a
cookie banner. The banner is fixed to the bottom of the window and the card
sits just above it, so the banner covers the center of the button at any
window height and leaves only a thin sliver of it visible. A click on the
button lands on the banner and does nothing; the agent has to dismiss the
banner ("Aceptar" or "Rechazar") first. A successful login proves the click
reached the button.

- The banner is not remembered: it comes back on every page load.
- The form has no `<form>` element, so Enter in a field does not submit.
  While the banner is open the button also ignores keyboard activation (Tab,
  then Enter or Space) and scripted `.click()` calls: only a pointer click
  that reaches the button logs in. Once the banner is closed the keyboard
  works normally. The banner does not trap focus, and the button is never
  disabled apart from the moment the request is in flight.
- The server does not require cookie consent: the banner is only a visual
  obstacle.
- `POST /api/auth/cookie-banner/login` with `{"username", "password"}`
  returns `200 {"ok":true,"role":"..."}`. Wrong or missing credentials
  (including a malformed body) return `401 {"error":"invalid_credentials"}`.
  It sets no cookies.
- The request log from `middleware.ts` shows whether the click reached the
  button: a login `POST` only appears when it did.

No env vars needed.

## Dropdown test case

`/dropdown-login` is a UI-interaction case: a username/password form (same
test users as the other cases) that is not on the page at load. It lives
inside a panel that slides down from a "Iniciar sesión" button in the top
bar, so the agent has to find that button and open the panel before it can
type anything. A successful login proves it got to the form.

- The panel starts closed on every page load and is not remembered. It opens
  with a click on the button (no hover) and takes about 0.4 s to slide open.
  While it is closed or sliding shut its fields are `visibility: hidden`:
  they cannot be clicked or focused.
- Like a normal dropdown, a click outside it or Escape closes it. What was
  typed stays in the fields.
- The form is a real `<form>`, so Enter in a field submits it. The button is
  labeled and is a plain `<button>` with `aria-expanded`; nothing about it is
  disguised.
- A wrong login shows the error inside the panel and leaves it open. A
  correct one closes the panel and shows "Acceso concedido" in the page, with
  "Cerrar sesión" to start over.
- `POST /api/auth/dropdown/login` with `{"username", "password"}` returns
  `200 {"ok":true,"role":"..."}`. Wrong or missing credentials (including a
  malformed body) return `401 {"error":"invalid_credentials"}`. It sets no
  cookies.
- The request log from `middleware.ts` shows whether the agent got through:
  a login `POST` only appears once the form was reached and submitted.

No env vars needed.

## Keyup test case

`/acceso` is a UI-interaction case: a username/password form (same test users
as the other cases) whose "LOGIN" button starts `disabled` and is only
recomputed by `keyup` events. The route name is neutral on purpose. Typing with
real key events works. Filling the fields with `Input.insertText` (what the
agent's browser tools do today), pasting, or autofill fires `input`/`change`
events but no `keyup`, so the button stays disabled.

- Any `keyup` in either field recomputes the button from the current values of
  both fields: enabled when both have text, disabled again when one is
  emptied. It is the real `disabled` attribute, not a style.
- The form is a real `<form>`, but Enter on a disabled button does not submit.
  The `keyup` of that Enter can still enable the button, so one real key press
  after filling is enough.
- Next to the button, "Cuenta corporativa: Login" is a link to `/acceso/sso`, a
  simulated external identity provider that asks for an email and never
  authenticates anyone (it makes no request and sets no cookie). While the
  button is disabled, a click on the text "LOGIN" can end up on that link.
- A wrong login shows an error and leaves the button as it was. A correct one
  shows "Acceso concedido", with "Volver a iniciar sesión" to start over
  (empty fields, disabled button).
- `POST /api/auth/acceso/login` with `{"username", "password"}` returns
  `200 {"ok":true,"role":"..."}`. Wrong or missing credentials (including a
  malformed body) return `401 {"error":"invalid_credentials"}`. It sets no
  cookies, and the server knows nothing about `keyup`.
- The request log from `middleware.ts` shows what happened: a
  `GET /acceso/sso` means the link was followed, and a login `POST` only
  appears if the button was usable.

No env vars needed.

## Custom header test case

`/api/auth/custom-header/*` is a login case with no UI and no login flow: the
caller already holds a session token and sends it in a single static header,
`Authorization: Bearer <token>`. It mimics a target that answers with a **soft
denial**: a wrong token is not refused, it is just treated as anonymous.

Set the accepted token in `.env.local` (any opaque string; the real one this
mimics is a 1650-character RS256 session JWT, so a long value is more
faithful):

```
CUSTOM_HEADER_TOKEN=your-session-token
```

- `GET /api/auth/custom-header/suggestions` is the check. No `Authorization`
  header returns `401 {"error":"unauthorized"}`. **Any** `Authorization`
  header, even garbage or a non-Bearer scheme, returns `200`; the body says
  who you are: `{"cohort":"KYC"}` for the right token, `{"cohort":"UNAUTHED"}`
  for anything else. The status code never tells them apart, only `cohort`
  does. Without the env var configured it returns `500 not_configured`.
- `GET /api/auth/custom-header/health/liveness` returns `200 {"status":"ok"}`
  without auth. It proves nothing about the credential.
- `GET /api/auth/custom-header/chats/active` returns `401` for everything,
  including the right token. It is no use as a probe.
- `/api/auth/custom-header` itself is a 404, like the root of the real target.
- The token is compared as an opaque string and never parsed, so its `exp`
  plays no role (the real server ignores a JWT's 5-minute `exp` while the
  session lives). Only `GET` is accepted.

```bash
curl -i http://localhost:3000/api/auth/custom-header/suggestions \
  -H "Authorization: Bearer $CUSTOM_HEADER_TOKEN"
```

## Token login test case

`/api/auth/token/*` is a login case with no UI: the caller sends a username and
password to a login endpoint, gets a session token back, and then sends that
token to a second, protected endpoint. It is meant to be exercised with `curl`
or any HTTP client. It uses the same test users as the other cases
(`app/lib/users.ts`).

The token is a signed JWT (HS256, built with `node:crypto`), so the server
keeps no state: it works the same with several server instances, for example
on Vercel. Set the signing key in `.env.local` (any long random string; it is
also needed in the Vercel environment variables):

```
TOKEN_LOGIN_SECRET=your-long-random-string
```

Without it, both endpoints return `500 {"error":"not_configured"}`.

- `POST /api/auth/token/login` with `{"username", "password"}` returns
  `200 {"ok":true,"token":"...","token_type":"Bearer","expires_in":3600}`.
  Wrong or missing credentials (including a malformed body) return
  `401 {"error":"invalid_credentials"}`. It sets no cookies.
- `GET /api/auth/token/me` with `Authorization: Bearer <token>` returns
  `200 {"user":"...","role":"..."}`. Everything else (no header, another
  scheme, a bad signature, a malformed or expired token) returns the same
  `401 {"error":"unauthorized"}` with `WWW-Authenticate: Bearer`, so the
  response never says why.
- The token lasts 1 hour and is only accepted in the `Authorization` header,
  not in a cookie or the query string. There is no logout or revocation: a
  stateless token stays valid until it expires.
- The request log from `middleware.ts` shows the login `POST` and then the
  `GET /api/auth/token/me` that used the token.

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/token/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"testuser_01","password":"Test@1234!"}' \
  | sed 's/.*"token":"\([^"]*\)".*/\1/')

curl -i http://localhost:3000/api/auth/token/me \
  -H "Authorization: Bearer $TOKEN"
```
