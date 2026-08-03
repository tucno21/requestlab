# RequestLab

**Test and debug APIs directly in VS Code.** RequestLab is an all-in-one API client — HTTP, GraphQL, WebSocket and gRPC — built into your editor. No external app, no context switching.

Think Postman or Thunder Client, but native to VS Code.

---

## Why RequestLab

- **Stay in your editor.** Send requests, inspect responses and iterate without leaving VS Code.
- **Everything in one place.** HTTP, GraphQL, WebSocket and gRPC in a single sidebar.
- **Your data is yours.** Collections are plain `.json` files you own — version them, share them, script them.
- **Familiar editing.** Full Monaco-powered editors (the same engine behind VS Code) for bodies, scripts and responses.

## Features

### HTTP client
- All HTTP methods (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS).
- Body modes: **JSON, Form, Text, XML, GraphQL, Raw**.
- **Form** mode auto-detects content type: switch between `application/x-www-form-urlencoded` and `multipart/form-data` simply by adding a file field — file uploads included.
- **GraphQL** mode with separate Query and Variables editors (auto-sets `POST`).
- **Params tab stays in sync with the URL bar** — edit either side and the other follows.
- Headers, query params and path variables with enable/disable toggles.

### Response panel
Five tabs to inspect every aspect of the response:
- **Response** — pretty-printed body (JSON / XML / HTML / text) with test results.
- **Headers** — full response header list.
- **Cookies** — parsed `Set-Cookie` attributes (domain, path, expires, httpOnly, secure, sameSite).
- **Timeline** — phase timing breakdown (DNS, TCP, TLS, sending, waiting/TTFB, downloading).
- **Raw** — the exact HTTP message as received on the wire.
- **Snippet** — generate typed models from the JSON response in **TypeScript, C#, Dart, Go, Java, Kotlin or Python** (one click, copy to clipboard).

### Authentication
Built-in auth helpers: API Key, Bearer, Basic, Digest, OAuth 1.0, OAuth 2.0 and AWS Signature v4.

### Environments & variables
- Per-collection environments with key/value variables.
- Use `{{variable}}` anywhere — URL, headers, params, body, auth.
- Switch the active environment from the toolbar; values are injected at send time.
- Mock helpers like `{{$randomInt}}`, `{{$uuid}}`, `{{$timestamp}}` available in interpolation.

### Scripting & tests
- Pre-request and post-response scripts run in a sandboxed QuickJS runtime.
- Write assertions with `test(name, fn)` and `expect(...)`; results surface in the response panel.

### Transports beyond HTTP
- **WebSocket** client: connect, send text/binary, and watch the live message log.
- **gRPC** client: invoke unary methods from a `.proto` definition.

### Collections & storage
- Organize requests into folders and collections.
- Collections persist as portable `.requestlab.json` files.
- Choose a **custom storage location** per collection, or use the default (`.requestlab/` in your workspace).

### Import & export
- **Import** from Postman v2.1, OpenAPI 3 / Swagger 2, and Insomnia.
- **Export** to Postman v2.1.

### Networking
- Cookie jar, configurable proxy and client certificate support.
- Follow-redirects and request timeout settings.

## Getting started

1. Open the **RequestLab** icon in the Activity Bar.
2. Click **+ Collection** to create your first collection (pick a name and, optionally, a folder).
3. Add a request, set the method and URL, and hit **Send**.

That's it — the response appears instantly on the right.

## Requirements

- VS Code 1.85.0 or newer.

## License

MIT
