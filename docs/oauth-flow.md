# OAuth 2.0 in RoutePilot Editorial Health (M6)

How the Space App gets permission to read a Storyblok space, step by step. Written to be rehearsed for an interview: every check has a "why".

> **Status.** The flow is built to Storyblok's documented protocol and tested end to end against a **local stand-in authorization server** (`apps/api/dev/oauth-stand-in.ts`, clearly labelled, not Storyblok). It has **not yet run against the real Storyblok**, because the account has no Space Plugin access. Section 9 lists what to verify once it does.

---

## 1. OAuth in one page

OAuth 2.0 lets an app act on a user's behalf **without ever seeing their password**. The user approves the app on the provider's own page; the provider gives the app a token with limited rights.

| OAuth role               | In this project                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------- |
| **Resource owner**       | The Storyblok editor who opens the app                                                  |
| **Client**               | `apps/api` (a _confidential_ client: it can keep a secret, because it runs on a server) |
| **Authorization server** | Storyblok OAuth: `app.storyblok.com/oauth/authorize`, `api*.storyblok.com/oauth/token`  |
| **Resource server**      | Storyblok Management API (M7)                                                           |
| **User agent**           | The browser, inside Storyblok's iframe. It only carries redirects and an opaque cookie. |

We use the **Authorization Code** grant (RFC 6749 section 4.1) with **PKCE** (RFC 7636):

- The browser only ever carries a short-lived, single-use **authorization code**.
- Our server swaps the code for tokens in a direct, server-to-server call, authenticated with the **client secret**.
- **PKCE** additionally binds the code to a secret (the _verifier_) that only our server knows. PKCE was designed for apps that cannot keep a client secret, but OAuth 2.1 and the OAuth Security BCP (RFC 9700) recommend it for every client, and Storyblok's documented flow uses it.

Three tokens and values to keep apart:

| Value                | Lifetime                                        | Who sees it                 | Purpose                                      |
| -------------------- | ----------------------------------------------- | --------------------------- | -------------------------------------------- |
| authorization `code` | seconds, single use                             | browser (in a URL), our API | Proves the user approved; swapped for tokens |
| `access_token`       | ~15 min (`expires_in: 899` in Storyblok's docs) | our API only                | Sent as `Authorization: Bearer` to the MAPI  |
| `refresh_token`      | long                                            | our API only                | Gets a new access token without the user     |

## 2. What is verified, and where

| Fact                                                                                                      | Source                                                                                          |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Authorize URL `https://app.storyblok.com/oauth/authorize`; params incl. `state`, `code_challenge`, `S256` | [OAuth flow docs](https://www.storyblok.com/docs/plugins/oauth-authorization-flow)              |
| Callback carries `code`, `state`, `space_id`                                                              | same                                                                                            |
| Token endpoint per region (EU `api.storyblok.com`, US `api-us`, CA `api-ca`, AP `api-ap`)                 | same                                                                                            |
| Token request fields; refresh with `grant_type=refresh_token`                                             | same                                                                                            |
| `GET /oauth/user_info` returns `user` (`id`, `friendly_name`), `space` (`id`, `name`), `roles`            | docs + `isUserInfo` in `@storyblok/app-extension-auth` 2.2.4                                    |
| Client authentication `client_secret_post`, form-encoded body                                             | `openidClient()` in `@storyblok/app-extension-auth` 2.2.4                                       |
| Space plugin returns to Storyblok via `https://app.storyblok.com/oauth/app_redirect` when top-level       | OAuth flow docs                                                                                 |
| Region from space id (legacy ranges and 49-bit ids)                                                       | `@storyblok/region-helper` 1.7.0 (used directly)                                                |
| Session cookies `SameSite=None; Secure; HttpOnly; Partitioned`                                            | `@storyblok/app-extension-auth` 2.2.4 cookie code                                               |
| The official package comments that Storyblok _ignores_ `scope`                                            | `handleSignInRequest` source comment. **To verify** live; we still request only `read_content`. |

## 3. Where things live

```mermaid
flowchart LR
  subgraph Browser["Browser (Storyblok iframe)"]
    SPA["Space App (Vue)<br/>holds NO tokens"]
    C1[("cookie rp_tx<br/>random tx id, 10 min")]
    C2[("cookie rp_sid<br/>random session id")]
  end
  subgraph Server["apps/api (Fastify)"]
    R["auth.routes.ts<br/>cookies + redirects"]
    S["AuthService<br/>protocol + sessions"]
    O["StoryblokOAuthClient<br/>3 HTTP calls"]
    K[("KeyValueStore<br/>AES-256-GCM values,<br/>hashed keys")]
  end
  subgraph SB["Storyblok"]
    AZ["/oauth/authorize"]
    TK["/oauth/token (regional)"]
    UI["/oauth/user_info (regional)"]
  end
  SPA -- "same-origin /api/*" --> R
  R --> S --> O
  S <--> K
  O -- "code + verifier + secret" --> TK
  O -- "Bearer access token" --> UI
  SPA -. "navigation (302)" .-> AZ
```

Layering: `auth.routes.ts` knows HTTP (cookies, redirects), `AuthService` knows the protocol and storage but not Fastify, `StoryblokOAuthClient` knows only Storyblok's HTTP API. Each is tested on its own.

## 4. The flow, step by step

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (iframe)
  participant SPA as Space App
  participant API as apps/api
  participant ST as Store
  participant AS as Storyblok OAuth

  SPA->>API: GET /api/session
  API-->>SPA: 401 UNAUTHENTICATED
  SPA->>B: location = /api/auth/start
  B->>API: GET /api/auth/start
  API->>API: txId, state, verifier = random 256 bit<br/>challenge = BASE64URL(SHA256(verifier))
  API->>ST: SET oauth_tx:sha256(txId) = enc{state, verifier} EX 600
  API-->>B: 302 app.storyblok.com/oauth/authorize?client_id&response_type=code<br/>&redirect_uri&scope=read_content&state&code_challenge&code_challenge_method=S256<br/>Set-Cookie rp_tx=txId (HttpOnly, 10 min)
  B->>AS: authorize (editor approves, or already approved)
  AS-->>B: 302 /api/auth/callback?code&state&space_id
  B->>API: GET /api/auth/callback (cookie rp_tx)
  API->>ST: TAKE oauth_tx:sha256(txId) (read + delete)
  API->>API: timing-safe state check, region = getRegion(space_id)
  API->>AS: POST {region}/oauth/token<br/>code, code_verifier, redirect_uri, client_id, client_secret
  AS-->>API: access_token, refresh_token, expires_in
  API->>AS: GET {region}/oauth/user_info (Bearer)
  AS-->>API: user, space, roles
  API->>API: user_info.space.id === space_id ?
  API->>ST: SET session:sha256(sid) = enc{user, space, roles, region, tokens} EX 8h
  API-->>B: 302 to /, Set-Cookie rp_sid=sid, clear rp_tx
  B->>SPA: load /
  SPA->>API: GET /api/session (cookie rp_sid)
  API-->>SPA: 200 { user, space, roles }  (never tokens)
```

### Steps 1-3: the Space App asks "who am I?"

`GET /api/session` is the app's first call. A 401 makes it navigate **the iframe itself** to `/api/auth/start` (`window.location.assign`, not `fetch`: OAuth is a sequence of full-page redirects).

### Steps 4-7: `GET /api/auth/start` prepares the login

- **`state`** (random, 256 bits): a value the callback must echo back. It binds the callback to _this_ browser's login attempt.
- **PKCE verifier** (random, 43 chars) and **challenge** = `BASE64URL(SHA256(verifier))`. Only the challenge goes to Storyblok now; the verifier goes later, in the server-to-server token request. Unit test: the RFC 7636 Appendix B example vector.
- Both are stored **server-side** under a random **transaction id**; the browser only gets that id in an HttpOnly cookie. Storyblok's docs suggest storing `state` in a cookie; we store a pointer to it instead, so neither the state nor the verifier is ever in the browser's cookie jar.
- `scope=read_content`: least privilege, hard-coded (not an env variable that could be misconfigured).

### Steps 8-10: Storyblok asks the editor and redirects back

Storyblok shows its consent screen (only the first time) and redirects to our `redirect_uri` with `code`, `state` and `space_id`. If the editor declines, it sends `error=access_denied`.

### Steps 11-12: the callback validates before spending anything

In this order, cheapest and most decisive first:

1. **Transaction cookie present?** No: this callback did not start in this browser (for example Storyblok's redirect straight after installing the app). We **never exchange a code we did not ask for**; the browser goes to `/` and the app starts a proper login.
2. **`TAKE` the transaction** (read and delete in one step). Missing or older than 10 minutes: `invalid_state`. Because it is deleted, a replayed callback URL finds nothing.
3. **`state` matches**, compared in constant time. If not: `invalid_state`, and the code is **not** exchanged.
4. **Query shape** (Zod): `code` and `state` length-capped, `space_id` a plain positive integer.
5. **Region** from `space_id`, via the official `@storyblok/region-helper`.

### Steps 13-14: token exchange (server to server)

`POST {regional host}/oauth/token`, form-encoded, with `client_id` and `client_secret` in the body (`client_secret_post`). Storyblok checks that `SHA256(code_verifier)` equals the challenge from step 7, that the code is unused and that `redirect_uri` is identical. The response is validated with Zod; an unexpected shape is an error, never `undefined` in a session.

### Steps 15-17: who is this, and which space?

`user_info` returns user, space and roles. `space_id` came through the browser and could have been edited; `user_info` came from Storyblok over TLS with our token. If they disagree: `space_mismatch`, no session. (Test: changing `space_id` in the callback URL.)

### Steps 18-19: the session

- A **new** random session id every login; any previous session of this browser is deleted (**session fixation** defence).
- The record (user, space, roles, region, both tokens, expiry times) is **AES-256-GCM encrypted** with `SESSION_ENCRYPTION_KEY`, with the store key as authenticated data, so a record copied to another key fails to decrypt.
- Store keys contain `sha256(sessionId)`, not the id: a leaked key list cannot be turned into cookies.
- The browser gets only `rp_sid`, an HttpOnly cookie. JavaScript, including injected script, cannot read it, and no token is ever in it.

### Steps 20-23: back in the app

`/api/session` now returns `{ user, space, roles }`. Handlers only ever see that (`request.auth`); tokens are handed out by `AuthService.getAccessContext()` to the Management API client in M7.

## 5. The iframe journey

The Space App runs inside an iframe on `app.storyblok.com`. To the browser, our cookies are therefore **third-party cookies**, which browsers increasingly block.

```mermaid
flowchart TD
  A["Storyblok loads the app in its iframe"] --> B{"window.top === window.self?"}
  B -- "yes: opened top-level<br/>(after a top-level callback, bookmark)" --> R["location = app.storyblok.com/oauth/app_redirect"]
  R --> A
  B -- "no: inside Storyblok" --> E{"?auth_error in URL?"}
  E -- yes --> M["Show message + 'Sign in' button<br/>(no automatic retry: no loops)"]
  E -- no --> S["GET /api/session"]
  S -- 200 --> OK["Signed in"]
  S -- 401 --> L{"Login started < 60 s ago?"}
  L -- no --> ST["iframe navigates to /api/auth/start"]
  L -- "yes: cookie was not kept" --> CB["Explain blocked third-party cookies"]
```

Cookie attributes on HTTPS (`src/session/cookies.ts`):

| Attribute        | Why                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `SameSite=None`  | Otherwise the browser does not send the cookie inside a cross-site iframe                                     |
| `Secure`         | Required for `SameSite=None`                                                                                  |
| `Partitioned`    | CHIPS: stored per top-level site (`app.storyblok.com`), so Chrome allows it, and it cannot track across sites |
| `__Host-` prefix | Browser refuses it unless `Secure`, `Path=/`, no `Domain`: a sibling subdomain cannot plant or overwrite it   |
| `HttpOnly`       | Not readable from JavaScript                                                                                  |

**Partitioning has a consequence.** A cookie set while the app is _top-level_ lives in our own partition, not in the `app.storyblok.com` one. So if a callback ever lands top-level, the iframe will not see that cookie: the app bounces back into Storyblok (`app_redirect`), gets a 401 inside the iframe, and logs in again inside the iframe. Because the editor already approved the app, Storyblok's authorize step redirects straight back without a screen, so this second hop is quick. This is reasoned from the official package, which uses the same cookie attributes; **to verify live**.

On `http://localhost` (development only; `env.ts` refuses plain http anywhere else) the app is not embedded, so cookies are `rp_*`, `SameSite=Lax`, without `Secure`.

## 6. Refresh

Access tokens live about 15 minutes. `getAccessContext(sessionId)` refreshes when fewer than 60 seconds remain (the same margin as the official package).

```mermaid
sequenceDiagram
  participant H1 as Request 1
  participant H2 as Request 2
  participant S as AuthService
  participant AS as Storyblok /oauth/token

  H1->>S: getAccessContext(sid)
  S->>S: token expires in < 60 s
  S->>AS: refresh_token grant
  H2->>S: getAccessContext(sid)
  S-->>H2: waits for the SAME refresh (in-flight map)
  AS-->>S: new access_token (+ maybe new refresh_token)
  S->>S: save session (rotated refresh token replaces the old one)
  S-->>H1: new token
  S-->>H2: new token
```

| Outcome                                                        | Result                                                            |
| -------------------------------------------------------------- | ----------------------------------------------------------------- |
| Success, no `refresh_token` in response                        | Keep the old refresh token (RFC 6749 section 6)                   |
| Success with a new `refresh_token` (rotation)                  | Replace it; the old one may already be invalid                    |
| `400/401` (`invalid_grant`): revoked, expired, app uninstalled | Delete the session, `401 UNAUTHENTICATED` (the app logs in again) |
| Network, timeout, `5xx`, `429`                                 | Keep the session, `502 UPSTREAM_ERROR` (a later request retries)  |

Why only one refresh per session: if Storyblok rotates refresh tokens, two parallel refreshes would spend the same token twice and the second would fail, logging the editor out. The in-flight map coordinates requests **in one process**. Across serverless instances (M9a), the refresh runs under a lock in the store: `SET refresh_lock:<sha256(sid)> <random owner> NX EX 15`. The holder re-reads the session (another instance may have just refreshed), refreshes, saves, and releases the lock with a compare-and-delete Lua script, so it never deletes a lock that expired and was taken by someone else. Other instances poll the session every 100 ms for up to 5 s and use the new token; if none appears they answer `502` and keep the session (the client retries after the lock expired).

Refreshing never extends the session: `sessionExpiresAt` (8 hours by default) is absolute. Re-login is silent while the editor is signed in to Storyblok, so a short session costs nothing.

## 7. Regions

The authorize URL is always `app.storyblok.com`, because the space (and so the region) is unknown until the callback. Token and user_info calls go to the space's regional host. `regionOfSpace()` wraps `getRegion()` from `@storyblok/region-helper`, which handles both legacy ranges (EU below 1,000,000, US below 2,000,000, ...) and newer 49-bit ids that encode the region in bits 48 to 52 (Rami's EU space id is one of these, and is a test case). China is not supported: it shares the EU range and uses different hosts.

The region is stored in the session, so M7's Management API client uses the right host (EU `mapi.storyblok.com`, others `api-<region>.storyblok.com`).

## 8. Failure handling

The callback is a page navigation, so failures redirect to `/?auth_error=<reason>` (a fixed list in `packages/shared/src/auth.ts`). The Space App maps the reason to text; nothing from the URL is rendered.

| Reason                  | When                                                                        |
| ----------------------- | --------------------------------------------------------------------------- |
| `access_denied`         | The editor declined                                                         |
| `invalid_state`         | No/expired/used transaction, or `state` mismatch                            |
| `invalid_callback`      | `code`/`state`/`space_id` missing or malformed                              |
| `unsupported_region`    | Space id maps to no supported region                                        |
| `space_mismatch`        | `user_info.space.id` differs from `space_id`                                |
| `token_rejected`        | Storyblok rejected the code (expired, reused, wrong verifier, wrong secret) |
| `storyblok_unavailable` | Network, timeout, 5xx, or an unexpected response shape                      |
| `login_failed`          | Anything else; details in the log under the request id                      |

The log line has the reason and Storyblok's OAuth `error` code, never the code, state, tokens or cookies (`redactUrl` plus Pino path redaction; tests assert it).

## 9. Testing OAuth without production secrets

**Automated** (`pnpm --filter @routepilot/api test`): `tests/auth-flow.test.ts` and `tests/auth-service.test.ts` start the **local stand-in** on a random port and run the real code against it over HTTP. The stand-in enforces client id and secret, exact `redirect_uri`, PKCE S256, single-use codes that expire after 60 s, refresh tokens (optionally rotating) and Bearer-protected `user_info`, so a broken verifier or state check fails the tests. Unit tests stub `fetch` to check the exact request Storyblok will receive.

**Manually in a browser:**

```
# apps/api/.env  (fake values; never real credentials here)
STORYBLOK_CLIENT_ID=local-client
STORYBLOK_CLIENT_SECRET=local-secret
APP_BASE_URL=http://localhost:5173
SESSION_ENCRYPTION_KEY=<openssl rand -base64 32>
STORYBLOK_OAUTH_ORIGIN_OVERRIDE=http://127.0.0.1:4010

pnpm --filter @routepilot/api oauth:stand-in   # terminal 1: red "LOCAL OAUTH STAND-IN" page
pnpm dev:api                                   # terminal 2
pnpm dev:space-app                             # terminal 3, open http://localhost:5173
```

The override is refused when `NODE_ENV=production`, so it cannot be left on by mistake.

**What the stand-in cannot prove** (checklist for the first live run with real plugin credentials, kept in a secret manager or a local `.env` only, never in chat or the repo):

- [ ] Consent screen and redirect work inside the Storyblok iframe; the second hop described in section 5.
- [ ] `user_info` shape for a real user, including custom roles.
- [ ] Whether Storyblok enforces `scope=read_content` (try a write with the token; expect 401/403).
- [ ] Whether refresh tokens rotate; real `expires_in`.
- [ ] What Storyblok sends to `redirect_uri` right after installation.
- [ ] Safari behaviour (no CHIPS by default): expect the "cookie blocked" message.

## 10. Production token persistence

- **Store (done in M9a):** `RedisStore` (`apps/api/src/session/redis-store.ts`, `redis` 6.4) implements the same `KeyValueStore` (`SET key value EX ttl`, `GET`, `GETDEL`, `DEL`, `SET NX EX`, compare-and-delete). Required in production; setup in [deployment.md](deployment.md).
- **Encryption at rest** is already in place, so a Redis dump contains no usable tokens or session ids. Key rotation: support a list of keys (decrypt with any, encrypt with the newest).
- **Refresh lock** across instances (done in M9a): see section 6.
- **Uninstall:** Storyblok's app webhooks could delete all sessions of a space; until then, an uninstalled app's refresh fails and the session ends.
- **Revocation:** Storyblok documents no token revocation endpoint, so logout deletes our session; tokens expire on their own.

## 11. Differences from the Part 1 plan

- Session lifetime 8 hours instead of 7 days (silent re-login makes the shorter, safer window free).
- `/api/auth/start` takes no `space_id`: the authorize request has no space parameter; the space arrives in the callback.
- The callback redirects to `/` without `space_id`/`user_id` in the URL: our session is keyed by an opaque id, not by space and user.
- `scope` is a constant, not `OAUTH_SCOPE` in the environment.
- Encryption key and store abstraction as planned; Redis added in M9a.
