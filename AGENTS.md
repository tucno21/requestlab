# AGENTS.md

Guidance for AI coding agents working on **RequestLab**, a VS Code extension that is an all-in-one API client (HTTP, GraphQL, WebSocket, gRPC) like Postman / Thunder Client.

## Project overview

- Two-part architecture, classic VS Code webview extension:
  - **Extension host (Node)** — `src/`, TypeScript (+ ported Bruno `.js`), bundled by **esbuild** into `dist/extension.js`.
  - **Webview frontend (React)** — `webview-ui/`, React 18 + **zustand** + Tailwind v4, built by **Vite** into `media/assets/`.
- Both sides communicate only through the typed RPC contract in `src/shared/messages.ts`.
- **One Vite bundle, two surfaces**: the webview branches on `window.__REQUESTLAB_TARGET` = `'sidebar'` (activity-bar tree) or `'panel'` (request editor + response viewer) in `webview-ui/src/App.tsx`.
- RequestLab is heavily derived from **Bruno**. The collection schema mirrors Bruno's 1:1; `src/engine/`, `src/converters/`, `src/common/` are ports of `@usebruno/*`. The `bruno/` folder at the repo root is a **gitignored** reference copy of upstream Bruno — never edit it, never ship it.
- Extension entry point: `src/extension.ts` (wires store, panel manager, message router, sidebar, commands). Commands registered in `src/commands/index.ts`.

## Commands (always run from repo root)

| Command | Purpose |
|---|---|
| `npm run typecheck` | Host typecheck (`tsc --noEmit`). **Run this after any host change.** |
| `npm run build` | Full build: webview (Vite) + host (esbuild). |
| `npm run build:host` | Host bundle only (`node esbuild.mjs --production`). |
| `npm run build:webview` | Webview bundle only. |
| `npm run package` | Same as `build` (used before VSIX packaging). |
| `npm test` | Smoke tests (`node scripts/run-smoke.mjs`). **Run after any runner/script/convert change.** |
| `npm run watch` | Concurrent host + webview watchers (use with "Run Extension" F5). |

Notes:
- **`npm run lint` is just `tsc --noEmit`** — there is no ESLint/Prettier config.
- Typecheck the webview separately if needed: `npm run typecheck --prefix webview-ui` (it has its own tsconfig).
- jest/ts-jest remain in devDependencies but are **not** used; `npm test` runs esbuild-bundled smoke tests.

## Build & packaging

- Host: `esbuild.mjs` bundles everything into a single CJS `dist/extension.js` (all runtime deps included). Externals: `vscode`, `fsevents`.
- Webview: `webview-ui/vite.config.ts` outputs to `../media` with `emptyOutDir: false` (keeps icons). **Output must be `assets/index.js` / `assets/index.css`** — `src/webview/html.ts` loads those exact names; picking "the first *.js" can load a Monaco worker chunk and break the app.
- Aliases (`@shared/messages`, `@shared/store/schema`, `@shared/*`) in `webview-ui/vite.config.ts` **must stay in sync** with `webview-ui/tsconfig.json` paths.
- Packaging: `npx vsce package` → `requestlab-<version>.vsix` (VSIX artifacts are gitignored). Release flow: bump `version` in `package.json` (and `package-lock.json`), add a `CHANGELOG.md` entry, then `npm run package` and `vsce package`.

## The native `.requestlab.json` collection format

- One collection == one JSON file. Schema types in `src/store/schema.ts`; full field-by-field reference in `docs/collection-json-format.md` (Spanish).
- Document: `{ format: "requestlab-collection", version: "1.0", name, uid, items, environments?, activeEnvironment? }`.
- `items` are `folder` or `http-request` / `graphql-request`. Requests have `method`, `url`, `params`, `headers`, `auth`, `body`, `script`, `assertions`, `settings`.
- Persistence: `src/store/collection-store.ts` scans `.requestlab/` (or `requestlab.storagePath`) for `*.requestlab.json`, normalizes missing `uid`s, and keeps two manifests (`.requestlab.paths.json`, `.requestlab.hidden.json`).
- Environments are per-collection `Environment[]` `{ uid, name, variables: KeyValue[] }`; one active by name.

## Key subsystems

- **HTTP execution**: `src/runner/request-runner.ts` (interpolate → headers/params/body → auth → run → normalize response), `src/runner/timing.ts` (phase timings), engine in `src/engine/` (axios network, auth modes, cookies, proxies).
- **Variable interpolation**: `src/common/interpolate/index.ts` — `{{var}}` (dot-notation) plus mock helpers `{{$randomUUID}}`, `{{$timestamp}}`, `{{$randomInt}}`, `{{$randomFirstName}}`, `{{$randomFullName}}`, `{{$randomEmail}}`, `{{$randomIPV4}}`, `{{$randomCity}}`, `{{$randomCountry}}`, `{{$randomCompanyName}}`.
- **Post-response scripts** (`script.res`): sandboxed `node:vm` in `src/runner/test-runner.ts` (5s timeout). Globals: `test(name, fn)`, `expect(...)` (toBe/toEqual/toBeTruthy/toBeFalsy/toContain/toHaveProperty/toBeGreaterThan/toBeLessThan/toMatch), `response`/`res` (`status`, `statusText`, `headers`, `body`, `duration`), and `rl.setVar(key, value)` / `rl.getVar(key)`.
  - `rl.setVar` writes to a map seeded with the current environment; `TestSummary.envVars` contains **only keys the script wrote**. Persisted via `store.upsertEnvironmentVariables(...)` in `src/webview/message-router.ts` `handleSendRequest`, then `environments:list` is pushed.
  - The webview must send `collectionUid`/`environmentUid` in `SendRequestMsg` for persistence to work (`webview-ui/src/stores/collection-store.ts` `sendCurrentRequest`).
- **Message routing**: `src/webview/message-router.ts` — one big discriminated-union `switch` in `handle()`. Naming convention: webview→host is verb-first (`sendRequest`, `saveCollection`, `ui:openRequest`); host→webview is noun-verb (`collections:list`, `sendRequest:result`, `loadRequest`). All types in `src/shared/messages.ts`.
- **Webview state**: zustand stores `useCollectionStore` (+ `useResponseStore`), `useTransportStore` in `webview-ui/src/stores/`. Host events → store updates → React. When adding/clearing response state, mirror `ResponseViewer.tsx`'s pattern of keying off `selectedRequest.uid`.
- **Converters**: `src/import-export/importer.ts` + `exporter.ts` route through `src/converters/` (Postman/OpenAPI/Insomnia/Bruno, mostly `.js`). Importing native `.requestlab.json` must go through the RequestLab format path (not Postman schema), which `54213d7` added.

## Testing

- `npm test` bundles each file in `test/smoke-*.ts` with esbuild and runs it via `node` (runner: `scripts/run-smoke.mjs`). `smoke-runner.ts` hits live httpbingo.org — needs network.
- Existing: `smoke-import.ts`, `smoke-runner.ts`, `smoke-response.ts`, `smoke-phase10.ts`, `smoke-scripts.ts` (covers `rl.setVar`). Add new `test/smoke-*.ts` files for runner/script/convert changes and register them in the `smokeFiles` array in `scripts/run-smoke.mjs`.
- Manual integration suite: `docs/RequestLab Test Suite.json` (154 requests) against live public APIs; see `docs/TESTING_GUIDE.md`, `docs/COVERAGE.md`, `docs/APIS_USED.md` (Spanish). Rule: every new API URL in docs must be verified live and logged in `APIS_USED.md`.

## Conventions

- TypeScript strict for host; `allowJs: true` because converters are `.js`. Webview uses moduleResolution Bundler + react-jsx.
- React 18 + zustand; `@monaco-editor/react` for editors; Tailwind v4; `lucide-react` icons (no unicode icons).
- `cryptoRandom()` (schema.ts) is the custom Bruno-compatible UID generator — use it for new entities.
- Settings live in `package.json` `contributes.configuration` (`requestlab.storagePath`, `followRedirects`, `requestTimeout`, `proxy`).
- Docs in `docs/` are written in Spanish; README is bilingual.
- Do not commit `*.vsix` (gitignored). Commit messages follow the repo style (imperative, e.g. "Add ...", "Bump extension version to ...", "Fix ...").

## Gotchas

- Never pick `media/assets` files by wildcard in `html.ts` — use exact `index.js`/`index.css`.
- After changing `src/shared/messages.ts`, both host and webview use it via the alias; keep types consistent and rebuild both.
- The webview cannot import Node builtins — everything crossing the boundary must be structured-clone safe (bodies are serialized as strings).
- Keep `webview-ui` tsconfig paths and vite alias in sync.
