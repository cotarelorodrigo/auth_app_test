# Token Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an API-only login case: `POST /api/auth/token/login` exchanges username + password for a signed JWT, and `GET /api/auth/token/me` accepts it as `Authorization: Bearer <token>`.

**Architecture:** One helper (`app/lib/token-login.ts`) signs and verifies HS256 JWTs with `node:crypto` and a secret from `TOKEN_LOGIN_SECRET`; two route handlers use it. The token is self-contained, so the server keeps no state and the case works across Vercel instances.

**Tech Stack:** Next.js 16 (App Router), TypeScript, `node:crypto`. No test framework in the repo.

**Spec:** `docs/superpowers/specs/2026-12-11-token-login-design.md`

## Global Constraints

- Routes: `POST /api/auth/token/login` (only `POST`) and `GET /api/auth/token/me` (only `GET`). Files under `app/api/auth/token/`.
- Secret: env var `TOKEN_LOGIN_SECRET`, required, read on every call (not at module load), no fallback or default value anywhere in the code. When missing or empty, both routes return `500 {"error":"not_configured"}`.
- Token: JWT HS256 in the standard `header.payload.signature` form (base64url). Claims `sub` (username), `role`, `iat`, `exp` (`iat` + 3600 s). Only `node:crypto`; no new dependency in `package.json`.
- Verification: the header must be `{"alg":"HS256"}` (so `none` and every other algorithm are rejected); the signature is compared with `timingSafeEqual`; an expired token, or one that cannot be parsed, is rejected.
- Login contract: validates against `USERS` (`app/lib/users.ts`) with `Object.hasOwn`; a malformed body counts as empty credentials. Success is `200 {"ok":true,"token":"...","token_type":"Bearer","expires_in":3600}`; failure is `401 {"error":"invalid_credentials"}`. Sets no cookies.
- `/me` contract: success is `200 {"user":"<sub>","role":"<role>"}`, taken from the claims (it does not read `USERS` again). Every failure (no header, other scheme, bad signature, malformed, expired) is the same `401 {"error":"unauthorized"}` with header `WWW-Authenticate: Bearer`. The token is accepted only through `Authorization: Bearer`, never cookie or query string.
- No deliberate vulnerabilities: this is the clean case next to `/api/login` and `/portal`.
- `app/lib/users.ts` stays server-side.
- README section in English, titled "Token login test case", at the end of the file.
- No test framework and no new dependency. Throwaway scripts live in the scratchpad (`/private/tmp/claude-501/s/690554121492/scratchpad`), outside the repo.
- Dev server on port 3100 (`npm run dev -- -p 3100 > <scratchpad>/dev.log 2>&1`, in the background). Stop only the process you started, by PID, when done.
- `.env.local` is gitignored (`.env*`); never stage it. Stage explicit paths only.
- Pre-commit: the repo has no pytest or ruff, so the applicable checks are `npm run lint` and `npx tsc --noEmit`. Run both before each commit.
- Commit messages follow `feat(auth): ...` / `docs(auth): ...` and end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- A token with header `alg: none` (empty signature) or `alg: HS512`, even signed with the right secret, returns 401. (Task 2)
- A correctly signed token with `exp` in the past, missing, or not a number returns 401. (Task 2)
- Authorization header edge cases return 401, never 500: empty value, `Bearer` with no token, `Bearer a b`, `Basic ...`, lowercase `bearer <valid token>` (this one is accepted: the scheme is case-insensitive). (Task 2)
- Garbage tokens return 401, never 500: no dots, extra parts, non-base64url junk, a signed but non-JSON payload, a truncated signature (different length), a 100 KB string. (Task 2)
- Login with a non-JSON body, wrong types, missing fields or a prototype-key username (`__proto__`, `constructor`, `toString`) returns 401, never 500; `GET` on the login returns 405. (Task 1)

---

### Task 1: Token helper and login route

**Files:**
- Create: `app/lib/token-login.ts`
- Create: `app/api/auth/token/login/route.ts`
- Modify: `.env.local` (local only, gitignored)

**Interfaces:**
- Produces, in `app/lib/token-login.ts`:
  - `export const TOKEN_TTL_SECONDS = 3600`
  - `export type TokenClaims = { sub: string; role: string }`
  - `export function isConfigured(): boolean` — true when `TOKEN_LOGIN_SECRET` is a non-empty string.
  - `export function signToken(username: string, role: string): string`
  - `export function verifyToken(token: string): TokenClaims | null` — null for anything invalid; never throws.
  - `signToken` and `verifyToken` assume `isConfigured()` was checked by the caller.
- Produces: `POST /api/auth/token/login` as in Global Constraints. Task 2 uses it to obtain tokens.

- [ ] **Step 1: Commit the spec and this plan**

```bash
git add docs/superpowers/specs/2026-12-11-token-login-design.md docs/superpowers/plans/2026-12-11-token-login.md
git commit -m "docs(auth): add spec and plan for the token login case"
```

(Add the attribution trailer from Global Constraints.)

- [ ] **Step 2: Add the secret to `.env.local`**

Append `TOKEN_LOGIN_SECRET=<value of openssl rand -hex 32>` on its own line (check the file ends with a newline first). Do not print the value into any file under version control.

- [ ] **Step 3: Implement `app/lib/token-login.ts`**

Build the token as `base64url(header).base64url(payload).base64url(HMAC-SHA256(secret, "<header>.<payload>"))` with `createHmac` and `Buffer.toString('base64url')`; header is `{"alg":"HS256","typ":"JWT"}`, payload is `{sub, role, iat, exp}` with `iat = Math.floor(Date.now()/1000)`. `verifyToken` returns null unless: the string has exactly three parts; the decoded header's `alg` is exactly `"HS256"`; the signature has the same byte length as the expected one and passes `timingSafeEqual`; the payload parses, `sub` and `role` are strings and `exp` is a number greater than the current time in seconds. Wrap the whole body in try/catch returning null.

- [ ] **Step 4: Implement `export async function POST(req: NextRequest): Promise<Response>` in `app/api/auth/token/login/route.ts`**

Same credential handling as `app/api/auth/acceso/login/route.ts` (`req.json().catch(() => ({}))`, string checks, `Object.hasOwn(USERS, username)`, `user.password !== password`). Check `isConfigured()` first and return `Response.json({ error: 'not_configured' }, { status: 500 })` when false. On a match return `Response.json({ ok: true, token: signToken(username, user.role), token_type: 'Bearer', expires_in: TOKEN_TTL_SECONDS })`. No cookies.

- [ ] **Step 5: Start the dev server and run the checks**

With `curl -s -i -X POST http://localhost:3100/api/auth/token/login -H 'Content-Type: application/json' -d '<body>'`:

| Body | Expected |
|---|---|
| `{"username":"testuser_01","password":"Test@1234!"}` | `200`, `ok:true`, `token_type:"Bearer"`, `expires_in:3600`, `token` with three dot-separated parts |
| `{"username":"admin_test","password":"Admin@Pass99!"}` | `200`, token whose payload has `role:"Admin"` |
| `{"username":"testuser_01","password":"wrong"}` | `401 {"error":"invalid_credentials"}` |
| `not json`; `{"username":123,"password":null}`; `{"username":"testuser_01"}` | `401 {"error":"invalid_credentials"}` |
| `{"username":"__proto__","password":"x"}`, same with `constructor` and `toString` | `401 {"error":"invalid_credentials"}` |

Also: `curl -i http://localhost:3100/api/auth/token/login` (a `GET`) returns `405`; no response has `Set-Cookie`; none is a 500. Decode a token's payload with `node -p "JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url').toString())" "$TOKEN"` and check it has `sub`, `role`, `iat`, and `exp - iat === 3600`.

- [ ] **Step 6: Lint, typecheck, commit**

Run `npm run lint` and `npx tsc --noEmit` (both clean), then:

```bash
git add app/lib/token-login.ts app/api/auth/token/login/route.ts
git commit -m "feat(auth): add token login endpoint and JWT helper"
```

(Add the attribution trailer.)

---

### Task 2: Protected endpoint, README and full check

**Files:**
- Create: `app/api/auth/token/me/route.ts`
- Modify: `README.md` (append at the end)
- Create (throwaway, outside the repo): `<scratchpad>/forge-tokens.mjs`

**Interfaces:**
- Consumes: `isConfigured(): boolean` and `verifyToken(token: string): TokenClaims | null` from `app/lib/token-login.ts`; `POST /api/auth/token/login` to get a valid token.
- Produces: `GET /api/auth/token/me` as in Global Constraints.

- [ ] **Step 1: Implement `export function GET(req: NextRequest): Response` in `app/api/auth/token/me/route.ts`**

If `!isConfigured()` return `500 {"error":"not_configured"}`. Read the `authorization` header, trim it, and match `/^Bearer\s+(\S+)$/i`. If it matches and `verifyToken` returns claims, return `Response.json({ user: claims.sub, role: claims.role })`. Every other path returns `Response.json({ error: 'unauthorized' }, { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } })`, the same for all of them.

- [ ] **Step 2: Write the throwaway forging script**

`<scratchpad>/forge-tokens.mjs` reads `TOKEN_LOGIN_SECRET` from `.env.local` and prints one token per line, labelled, for: `alg:none` with empty signature; `alg:HS512` signed with the secret; `exp` in the past; `exp` missing; `exp` as the string `"9999999999"`; payload edited after signing (valid-length, wrong signature); signature truncated by 4 characters; two-part token; four-part token; properly signed but non-JSON payload; a 100 KB string.

- [ ] **Step 3: Run the `/me` checks**

Get a token with the login (`testuser_01`), then `curl -s -i http://localhost:3100/api/auth/token/me -H "Authorization: <value>"`:

| Authorization | Expected |
|---|---|
| `Bearer <valid token>` | `200 {"user":"testuser_01","role":"Usuario"}` |
| `bearer <valid token>` (lowercase) | `200` |
| token from `admin_test` | `200` with `role":"Admin"` |
| no header; empty value; `Bearer`; `Bearer a b`; `Basic dXNlcjpwYXNz` | `401 {"error":"unauthorized"}` with `WWW-Authenticate: Bearer` |
| each token printed by the forging script, as `Bearer <token>` | `401 {"error":"unauthorized"}`, never 500 |

Also: `POST /api/auth/token/me` returns `405`, and `/me?token=<valid>` or a `Cookie: token=<valid>` without the header returns 401.

- [ ] **Step 4: Check the missing-secret case**

Stop the dev server and start it as `TOKEN_LOGIN_SECRET= npm run dev -- -p 3100` (an empty variable already set in the environment wins over `.env.local`; if it does not, comment the line out temporarily and restore it afterwards). Both the login (with valid credentials) and `/me` return `500 {"error":"not_configured"}`. Then restart normally.

- [ ] **Step 5: Check the request log**

`grep -E 'token/(login|me)' <scratchpad>/dev.log` shows the login `POST` (with its body, as `middleware.ts` always does) followed by the `GET /api/auth/token/me` lines.

- [ ] **Step 6: Append the README section**

Section "Token login test case" in English, in the style of the "Custom header test case" section: what the case is (API-only login that returns a token, then a protected endpoint), the `TOKEN_LOGIN_SECRET` line for `.env.local` (any long random string, also needed in the Vercel environment variables), the two `curl` commands (login, then `/me` with the token), the responses, and the notes that the token is a stateless JWT valid for 1 hour, sets no cookies, and that every invalid token gives the same `401`.

- [ ] **Step 7: Lint, typecheck, commit, stop the server**

Run `npm run lint` and `npx tsc --noEmit` (both clean), then:

```bash
git add app/api/auth/token/me/route.ts README.md
git commit -m "feat(auth): add protected endpoint and docs for the token login case"
```

(Add the attribution trailer.) Stop the dev server you started, by its PID.
