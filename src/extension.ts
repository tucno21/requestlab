import * as vscode from 'vscode';
import { registerCommands } from './commands';
import { SidebarViewProvider } from './webview/SidebarViewProvider';
import { PanelManager } from './webview/PanelManager';
import { MessageRouter } from './webview/message-router';
import { CollectionStore } from './store/collection-store';

let panelManager: PanelManager | undefined;
let store: CollectionStore | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  console.log('[RequestLab] extension activating');

  store = new CollectionStore(context);
  await store.load();

  panelManager = new PanelManager(context.extensionUri);

  // One router for both surfaces. Sidebar webview messages arrive here; the
  // panel's messages are forwarded through the same router.
  let router: MessageRouter | undefined;
  let sidebarProvider: SidebarViewProvider | undefined;
  const getRouter = (): MessageRouter => {
    if (!router) {
      router = new MessageRouter(
        store!,
        panelManager!,
        () => sidebarProvider?.webview
      );
    }
    return router;
  };

  panelManager.setOnMessage((msg) => {
    void getRouter().handle(msg);
  });

  sidebarProvider = new SidebarViewProvider(
    context.extensionUri,
    (action) => {
      void getRouter().handle(action);
    }
  );

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      SidebarViewProvider.viewType,
      sidebarProvider,
      { webviewOptions: { retainContextWhenHidden: true } }
    )
  );

  registerCommands(context, store, panelManager, (msg) => sidebarProvider?.postMessage(msg));

  console.log('[RequestLab] extension activated');
}

export function deactivate(): void {
  console.log('[RequestLab] extension deactivating');
}
