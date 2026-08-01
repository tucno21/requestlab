import * as vscode from 'vscode';
import type { WebviewToHostMessage } from '../shared/messages';
import { getFullAppHtml } from './html';

/**
 * Hosts the collection-tree webview in the activity-bar sidebar (the Thunder
 * Client / Postman model). The SAME Vite bundle is used as the editor-area
 * panel, but rendered with target="sidebar" so it shows only the collection
 * tree + toolbar + context menu.
 */
export class SidebarViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'requestlab.sidebarView';

  private _view?: vscode.WebviewView;
  private readonly extensionUri: vscode.Uri;
  private readonly onAction: (action: WebviewToHostMessage) => void;

  constructor(extensionUri: vscode.Uri, onAction: (action: WebviewToHostMessage) => void) {
    this.extensionUri = extensionUri;
    this.onAction = onAction;
  }

  public get view(): vscode.WebviewView | undefined {
    return this._view;
  }

  public get webview(): vscode.Webview | undefined {
    return this._view?.webview;
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this._view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')]
    };
    webviewView.webview.html = getFullAppHtml(webviewView.webview, this.extensionUri, 'sidebar');

    webviewView.webview.onDidReceiveMessage((data: WebviewToHostMessage) => {
      if (!data || typeof data !== 'object' || !('type' in data)) return;
      this.onAction(data);
    });
  }

  public postMessage(message: unknown): void {
    this._view?.webview.postMessage(message);
  }
}
