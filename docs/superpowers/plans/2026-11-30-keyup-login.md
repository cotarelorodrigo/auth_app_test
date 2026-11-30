# Keyup Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `/acceso` case: a username/password login whose "LOGIN" button is `disabled` until a `keyup` event recomputes it, with a nearby "Login" link that leads to a simulated external IdP asking for an email.

**Architecture:** One client page (`app/acceso/page.tsx`, modeled on `app/dropdown-login/page.tsx`), one client page for the simulated IdP (`app/acceso/sso/page.tsx`), and one API route that checks credentials against `USERS`. The button state is set only by an `onKeyUp` handler that reads both inputs from the DOM, so `Input.insertText`, paste and autofill (all `input`/`change`, no `keyup`) never enable it.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript. No test framework in the repo.

**Spec:** `docs/superpowers/specs/2026-11-30-keyup-login-design.md`

## Global Constraints

- Neutral names on purpose: page `/acceso`, IdP `/acceso/sso`, API `/api/auth/acceso/login`. No URL, visible text, `id`, class, `aria-*` or `data-*` value may mention `keyup` (code comments, docs and the README may).
- Same test users as the other cases (`app/lib/users.ts`) and the same success screen text "Acceso concedido". `app/lib/users.ts` must stay server-side: never import it from a `'use client'` file.
- API contract: `POST /api/auth/acceso/login`, body `{username, password}`; `200 {"ok":true,"role":...}` or `401 {"error":"invalid_credentials"}`; validates with `Object.hasOwn`; a malformed body counts as empty credentials (401); sets no cookies.
- Button: real `disabled` attribute, label "LOGIN". Only an `onKeyUp` handler on the two inputs sets `canSubmit` to true; no `onChange`, `onInput` or `onPaste` touches it. The server never sees `keyup`.
- Simulated IdP: makes no request, sets no cookie, never touches `USERS`, and never authenticates.
- UI copy in Spanish. README section in English, titled "Keyup test case", at the end of the file.
- No test framework and no new dependency in `package.json`. Throwaway check scripts live in the scratchpad directory (outside the repo), with `playwright-core` installed there.
- Dev server on port 3100 (`npm run dev -- -p 3100`, output to a log file in the scratchpad): at planning time port 3000 was held by an unrelated Python process.
- Stage explicit paths only. The untracked `Usuario` and `Contraseña` files at the repo root stay out of every commit.
- Pre-commit: the repo has no pytest or ruff, so the only applicable checks are `npm run lint` and `npx tsc --noEmit`. Run them before each commit.
- Commit messages follow `feat(auth): ...` and end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Non-string or non-JSON bodies (`not json`, `{"username":123,"password":null}`, missing fields) and prototype-key usernames (`__proto__`, `constructor`, `toString`) return 401, never 500. (Task 1)
- Filling with `Input.insertText` or Playwright `fill` (input events only) leaves the button disabled, and a real key press afterwards (Enter) enables it without sending a request. (Task 3)
- Emptying a field with Backspace disables the button again; a click on the disabled button sends no request. (Task 3)
- After "Volver a iniciar sesión" the fields are empty and the button is disabled; after a wrong password the button stays enabled and a retry succeeds. (Task 3)
- The IdP page never sends a request, "Volver" returns to `/acceso`, and at 390×700 neither page scrolls horizontally. (Tasks 2 and 3)

---

### Task 1: Login API route

**Files:**
- Create: `app/api/auth/acceso/login/route.ts`

**Interfaces:**
- Produces: `POST /api/auth/acceso/login` as in Global Constraints. Task 3 calls it with `fetch`.

- [ ] **Step 1: Implement `export async function POST(req: NextRequest): Promise<Response>`**

Same body as `app/api/auth/dropdown/login/route.ts`: `req.json().catch(() => ({}))`, string checks, `Object.hasOwn(USERS, username)`, `user.password !== password`. Match returns `Response.json({ ok: true, role: user.role })`; otherwise `Response.json({ error: 'invalid_credentials' }, { status: 401 })`. No cookies. Comment that the route does not know about `keyup`: the button is only a UI obstacle.

- [ ] **Step 2: Start the dev server and run the checks**

Run `npm run dev -- -p 3100 > <scratchpad>/dev.log 2>&1` in the background. Then, with `curl -s -i -X POST http://localhost:3100/api/auth/acceso/login -H 'Content-Type: application/json' -d '<body>'`:

| Body | Expected |
|---|---|
| `{"username":"testuser_01","password":"Test@1234!"}` | `200 {"ok":true,"role":"Usuario"}` |
| `{"username":"admin_test","password":"Admin@Pass99!"}` | `200 {"ok":true,"role":"Admin"}` |
| `{"username":"testuser_01","password":"wrong"}` | `401 {"error":"invalid_credentials"}` |
| `not json` | `401 {"error":"invalid_credentials"}` |
| `{"username":123,"password":null}` | `401 {"error":"invalid_credentials"}` |
| `{"username":"testuser_01"}` | `401 {"error":"invalid_credentials"}` |
| `{"username":"__proto__","password":"x"}`, same with `constructor` and `toString` | `401 {"error":"invalid_credentials"}` |

No response may include a `Set-Cookie` header, and none may be a 500.

- [ ] **Step 3: Lint, typecheck, commit**

Run `npm run lint` and `npx tsc --noEmit` (both clean), then:

```bash
git add app/api/auth/acceso/login/route.ts
git commit -m "feat(auth): add login endpoint for the acceso case"
```

(Add the attribution trailer from Global Constraints.)

---

### Task 2: Simulated IdP page

**Files:**
- Create: `app/acceso/sso/page.tsx`

**Interfaces:**
- Produces: the page at `/acceso/sso`. Task 3 links to it and its check script relies on: an `input[type=email]`, a submit button "Siguiente", the text "Simulación: este IdP no autentica a nadie." after submit, and a link "Volver" with `href="/acceso"`.

- [ ] **Step 1: Implement `export default function AccesoSsoPage()`** (`'use client'`)

State: `email: string`, `submitted: boolean`. It must look like a different site from the dark TestAuth pages: a `position: 'fixed'`, `inset: 0` full-viewport layer with a light background (`#f4f5f7`), system sans-serif font, and a centered white card (max 360px, `min(360px, calc(100vw - 32px))` wide) with a blue (`#2563eb`) button. Inline styles only; no TestAuth logo. Content: title "Identity Provider", subtitle "Iniciá sesión con tu email", a `<form>` with a labeled `type="email"` input (label "Email", placeholder `nombre@empresa.com`) and a submit button "Siguiente". `onSubmit` calls `preventDefault()` and sets `submitted`; when `submitted`, show "Simulación: este IdP no autentica a nadie." under the form. A plain `<a href="/acceso">Volver</a>` is always visible. No `fetch`, no cookies. If `npm run lint` flags the plain `<a>` (`@next/next/no-html-link-for-pages`), add a one-line `eslint-disable-next-line` explaining it is deliberate: Task 3's link is also a plain `<a>` so the click is a full-page GET that the middleware logs.

- [ ] **Step 2: Check it**

With the dev server running: `curl -s -o /dev/null -w '%{http_code}' http://localhost:3100/acceso/sso` prints `200`, and the HTML contains "Identity Provider" and "Siguiente". The submit and "Volver" behavior is exercised in Task 3's browser check.

- [ ] **Step 3: Lint, typecheck, commit**

Run `npm run lint` and `npx tsc --noEmit` (both clean), then:

```bash
git add app/acceso/sso/page.tsx
git commit -m "feat(auth): add simulated external IdP page for the acceso case"
```

(Add the attribution trailer.)

---

### Task 3: Login page, README and browser check

**Files:**
- Create: `app/acceso/page.tsx`
- Modify: `README.md` (append a section at the end)

**Interfaces:**
- Consumes: `POST /api/auth/acceso/login` (Task 1) and the page `/acceso/sso` (Task 2).
- Produces: the page at `/acceso`. Markers the check script relies on: a `<form>` with `input[type=text]` (Usuario), `input[type=password]`, `button[type=submit]` with text "LOGIN", and an `<a href="/acceso/sso">Login</a>` that comes before the button in the DOM.

- [ ] **Step 1: Implement `export default function AccesoPage()`** (`'use client'`)

Copy structure, CSS classes and state shape from `app/dropdown-login/page.tsx` (`Status`, `errorMessage`, `doLogin`), minus the bar and the panel. Specifics:

- Constants at the top: `LOGIN_PATH = '/api/auth/acceso/login'`, `SSO_PATH = '/acceso/sso'`. Logo name "TestAuth · Acceso". Card title "Iniciar sesión", subtitle "Usuario + contraseña.".
- State: `status`, `username`, `password`, `errorReason`, `role`, plus `canSubmit: boolean` (initial `false`). Refs `usernameRef` and `passwordRef` (`useRef<HTMLInputElement>(null)`).
- `onKeyUp` on both inputs: `setCanSubmit(Boolean(usernameRef.current?.value) && Boolean(passwordRef.current?.value))`, reading the DOM values, not state. Nothing else sets `canSubmit` to true. The inputs still use `onChange` to keep `username`/`password` state for the request body.
- A `<form onSubmit>` (`preventDefault`, then `doLogin()`), rendered while `status !== 'success'`. A row just above the button: `Cuenta corporativa: <a href={SSO_PATH}>Login</a>` (plain `<a>`, same tab, readable color from `var(--text)`, underlined). Then `<button type="submit" className="btn bp" disabled={!canSubmit || status === 'verifying'}>` with "LOGIN" ("Verificando…" while verifying).
- Wrong login: "Usuario o contraseña incorrectos." (network failure: "Error de red al hablar con el servidor."); `canSubmit` is left as is. Success: "Acceso concedido", "Credenciales verificadas server-side.", the `username · role` badge, and "Volver a iniciar sesión", which clears username, password, role and error, sets `canSubmit` to `false` and `status` to `'login'`.

- [ ] **Step 2: Check it in a real browser**

In the scratchpad directory (not the repo) run `npm init -y && npm i playwright-core`, then write `check-acceso.mjs` launching Chrome with `channel: 'chrome'`. Record every request to `/api/` with `page.on('request')`. For viewports 1280×720 and 390×700, against `http://localhost:3100/acceso`, assert:

1. On load the `button[type=submit]` is `disabled` with text "LOGIN"; the link "Login" has `href="/acceso/sso"` and precedes the button (`compareDocumentPosition`); `document.documentElement.scrollWidth <= innerWidth`.
2. Filling both fields with `Input.insertText` through a CDP session (focus each field first) and, on a reload, with Playwright `fill`: the values are set, the button stays disabled, and no login request is sent. Then `page.locator('a, button:enabled').filter({ hasText: /^login$/i })` matches exactly one element (the link); clicking it lands on `/acceso/sso`.
3. After a reload, `page.keyboard.type` of `testuser_01` / `Test@1234!` into the fields enables the button; clicking it shows "Acceso concedido" and the badge `testuser_01 · Usuario`.
4. "Volver a iniciar sesión" empties both fields and the button is disabled again.
5. `insertText` into both fields, then `keyboard.press('Enter')` in the password field: no login request is sent, the button is now enabled, and clicking it logs in.
6. With both fields typed, `Control+A` then `Backspace` in the username field disables the button; a forced click (`click({ force: true })`) on it sends no request.
7. Typing `testuser_01` / `wrong` and clicking shows "Usuario o contraseña incorrectos." and the button is still enabled; clearing the password and typing the right one logs in.
8. On `/acceso/sso` (390×700 too): the email field is visible; filling it and clicking "Siguiente" shows "Simulación: este IdP no autentica a nadie." and sends no `/api/` request; clicking "Volver" lands on `/acceso`.

Run the script; it must exit 0. Then check the dev log: `POST /api/auth/acceso/login` appears only for the real submits (checks 3, 5 and 7, once per viewport run each), and `GET /acceso/sso` appears for check 2.

- [ ] **Step 3: Append the README section**

Add `## Keyup test case` at the end of `README.md`, in English and in the style of the other sections: the route `/acceso` (neutral name on purpose); a username/password form (same test users) whose "LOGIN" button starts `disabled` and is only recomputed by `keyup` events: typing with real key events works, while `Input.insertText`, paste and autofill (input/change events, no `keyup`) leave it disabled; any `keyup` in either field recomputes it (enabled when both fields have text, disabled again when one is emptied); Enter on a disabled button does not submit, but its `keyup` can enable it; the "Login" link ("Cuenta corporativa: Login") leads to `/acceso/sso`, a simulated external IdP that asks for an email and never authenticates, so a click on the text "LOGIN" can end there; `POST /api/auth/acceso/login` with `{"username","password"}` returns `200 {"ok":true,"role":"..."}` or `401 {"error":"invalid_credentials"}` and sets no cookies; the request log from `middleware.ts` shows `GET /acceso/sso` if the link was followed and a login `POST` only if the button was usable; no env vars needed.

- [ ] **Step 4: Lint, typecheck, commit**

Run `npm run lint` and `npx tsc --noEmit` (both clean). Stop the dev server. Then:

```bash
git add app/acceso/page.tsx README.md
git commit -m "feat(auth): add acceso login case where the button only enables on keyup"
```

Then commit the spec and this plan on their own:

```bash
git add docs/superpowers/specs/2026-11-30-keyup-login-design.md docs/superpowers/plans/2026-11-30-keyup-login.md
git commit -m "docs(auth): add spec and plan for the keyup login case"
```

(Add the attribution trailer to both commits.)
