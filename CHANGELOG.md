# Changelog

All notable changes to **RequestLab** are documented in this file.

## [1.6.2] - 2026-08-03

### Fixed
- Response panel no longer keeps the previous request's response (body, headers, cookies, timeline, raw, snippet) when switching to a different request; it is cleared on request change.

## [1.6.0] - 2026-08-03

### Added
- `rl.setVar(key, value)` / `rl.getVar(key)` in post-response scripts (`script.res`): write variables back to the active environment, Postman "Tests scripts" style. Written vars are persisted to the collection and available to the next request via `{{variable}}`.

## [1.5.0] - 2026-08-03

### Added
- Native `.requestlab.json` import format in the import dialog (RequestLab option), with compact 2-column format buttons that fit the modal.
- Official **RequestLab Test Suite** (154 requests across 39 folders) with testing guide, coverage report and API reference (`docs/`).
- Snippet tab: generate typed models from the JSON response in C#, Dart, Go, Java, Kotlin, Python or TypeScript with copy button.
- New Collection modal: name + optional folder path (browse), with custom-path collections persisted via a manifest.
- Sidebar view and activity bar icons (SVG + marketplace PNG icon).

### Changed
- Collections and folders are now collapsible dropdowns, collapsed by default, with lucide-react icons.
- Import collections via modal with destination folder selection (source folder / custom folder / default storage).
- Bilingual README (English default + Spanish) with language buttons and main view screenshot.
- Replaced unicode icons with lucide-react icons across the webview.

### Fixed
- Importing native `.requestlab.json` files no longer fails with the Postman schema-version error.

## [0.1.0] - 2026

### Added
- Initial HTTP client with Monaco editor, environments, tests, WebSocket and gRPC support.
- Full-width toolbar with horizontal request/response split; response panel with cookies, timeline and raw tabs.
- GraphQL body mode, form (urlencoded/multipart) with file uploads, and bidirectional URL/params sync.
