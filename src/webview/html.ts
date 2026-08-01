import * as vscode from 'vscode';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Cryptographically-random nonce for the Content-Security-Policy. */
export function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}

export type WebviewTarget = 'sidebar' | 'panel';

/**
 * Builds the HTML for the RequestLab webview. The same Vite bundle is served to
 * both surfaces; a `window.__REQUESTLAB_TARGET` flag tells the React app which
 * layout to render (collection tree in the sidebar, editor+response in the panel).
 */
export function getFullAppHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  target: WebviewTarget
): string {
  const mediaUri = vscode.Uri.joinPath(extensionUri, 'media');
  const assetsDir = path.join(mediaUri.fsPath, 'assets');
  const nonce = getNonce();

  let jsFile = 'index.js';
  let cssFile = 'index.css';
  try {
    const files = fs.readdirSync(assetsDir);
    // Match the entry files by exact name. The build now emits many extra
    // chunks (Monaco languages + workers); picking "the first *.js" can load
    // a worker/language bundle as the entry, leaving the app stuck on the
    // loading fallback.
    const js = files.find((f) => f === 'index.js');
    const css = files.find((f) => f === 'index.css');
    if (js) jsFile = js;
    if (css) cssFile = css;
  } catch {
    return placeholderHtml(webview, 'RequestLab webview not built yet. Run `npm run build:webview`.');
  }

  const jsUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaUri, 'assets', jsFile));
  const cssUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaUri, 'assets', cssFile));

  const csp = [
    "default-src 'none'",
    `img-src ${webview.cspSource} https: data:`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `script-src 'nonce-${nonce}' ${webview.cspSource}`,
    `font-src ${webview.cspSource} data:`,
    `connect-src ${webview.cspSource} http: https: ws: wss:`,
    `worker-src ${webview.cspSource} blob:`
  ].join('; ');

  const errorTrap = `<script nonce="${nonce}">
    window.__REQUESTLAB_TARGET = ${JSON.stringify(target)};
    window.addEventListener('error', function (e) {
      var el = document.getElementById('rl-boot-error');
      if (el) el.textContent = 'Boot error: ' + (e && e.message ? e.message : e);
    });
    window.addEventListener('unhandledrejection', function (e) {
      var el = document.getElementById('rl-boot-error');
      if (el) el.textContent = 'Unhandled rejection: ' + (e && e.reason ? (e.reason.message || e.reason) : e);
    });
  </script>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <title>RequestLab</title>
  <link rel="stylesheet" href="${cssUri.toString()}" />
</head>
<body>
  <div id="root"><div id="rl-fallback" style="padding:16px;color:var(--vscode-descriptionForeground);font-family:var(--vscode-font-family);font-size:13px;">Loading RequestLab…</div></div>
  <pre id="rl-boot-error" style="padding:8px;color:#f85149;font-family:monospace;font-size:12px;white-space:pre-wrap;"></pre>
  ${errorTrap}
  <script type="module" nonce="${nonce}" src="${jsUri.toString()}"></script>
</body>
</html>`;
}

function placeholderHtml(_webview: vscode.Webview, message: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /></head>
<body style="color:var(--vscode-descriptionForeground);font-family:var(--vscode-font-family);padding:16px;font-size:13px;">
  <p>${message}</p>
</body></html>`;
}
