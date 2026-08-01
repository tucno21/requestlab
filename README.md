# RequestLab

Explore and test APIs from VSCode — like Postman and Thunder Client.

## Features

- HTTP / WebSocket / gRPC request client
- Collections stored as JSON (Postman-inspired schema)
- Import from Postman v2.1, OpenAPI/Swagger, Insomnia
- Export to Postman v2.1
- Environments & variables
- Pre-request scripts and tests (QuickJS sandbox)
- Cookies, proxies, client certificates

## Development

```bash
npm install
npm run build
```

Press `F5` in VSCode to launch an Extension Development Host with RequestLab loaded.

## Architecture

```
src/          → Extension Host (Node.js): engine, converters, store, webview bridge
webview-ui/   → React + Vite + Tailwind v4 webview (the UI)
media/        → built webview assets consumed by the host
```

## License

MIT
