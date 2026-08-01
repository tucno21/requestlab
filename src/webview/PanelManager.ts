import * as vscode from 'vscode';
import type { WebviewToHostMessage } from '../shared/messages';
import { getFullAppHtml } from './html';

/**
 * Hosts the RequestLab request editor + response viewer as a WebviewPanel in
 * the editor area (Thunder Client model). A single instance is reused.
 *
 * Messages pushed to the panel are BUFFERED until the webview signals it has
 * mounted (`panel:ready`), otherwise `loadRequest` sent right after `show()`
 * would be dropped by the not-yet-loaded page.
 */
export class PanelManager {
  public static readonly viewType = 'requestlab.editorPanel';

  private panel: vscode.WebviewPanel | undefined;
  private onMessage: (msg: WebviewToHostMessage) => void = () => {};
  private ready = false;
  private queue: unknown[] = [];

  constructor(private readonly extensionUri: vscode.Uri) {}

  public setOnMessage(handler: (msg: WebviewToHostMessage) => void): void {
    this.onMessage = handler;
  }

  /** The panel's webview (used to read its postMessage target). */
  public get webview(): vscode.Webview | undefined {
    return this.panel?.webview;
  }

  public get isOpen(): boolean {
    return !!this.panel;
  }

  public show(): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.One, true);
      return;
    }

    this.panel = vscode.window.createWebviewPanel(
      PanelManager.viewType,
      'RequestLab',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')]
      }
    );
    this.ready = false;

    this.panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'media', 'activitybar-icon.svg');
    this.panel.webview.html = getFullAppHtml(this.panel.webview, this.extensionUri, 'panel');

    this.panel.webview.onDidReceiveMessage((data: WebviewToHostMessage) => {
      if (!data || typeof data !== 'object' || !('type' in data)) return;
      if (data.type === 'panel:ready') {
        this.ready = true;
        this.flush();
        return;
      }
      this.onMessage(data);
    });

    this.panel.onDidDispose(() => {
      this.panel = undefined;
      this.ready = false;
      this.queue = [];
    });
  }

  /** Post a message to the panel webview, buffering until it's ready. */
  public postMessage(message: unknown): void {
    if (!this.panel) return;
    if (!this.ready) {
      this.queue.push(message);
      return;
    }
    void this.panel.webview.postMessage(message);
  }

  private flush(): void {
    if (!this.panel) return;
    const pending = this.queue;
    this.queue = [];
    for (const msg of pending) void this.panel.webview.postMessage(msg);
  }
}
