import * as vscode from 'vscode';
import type { Webview } from 'vscode';
import type {
  WebviewToHostMessage,
  HostToWebviewMessage,
  SerializedRequest,
  UiNewCollectionMsg
} from '../shared/messages';
import type { CollectionStore } from '../store/collection-store';
import type { PanelManager } from './PanelManager';
import type { CollectionItem } from '../store/schema';
import { runRequest } from '../runner/request-runner';
import { importCollection } from '../import-export/importer';
import { exportCollection } from '../import-export/exporter';
import { WsManager } from '../ws/ws-manager';
import { invokeGrpc } from '../grpc/grpc-client';

/**
 * Routes incoming webview messages to the appropriate host services
 * (collection store, request runner, importers/exporters) and pushes results
 * back to the originating surface.
 *
 * Two surfaces exist (Thunder Client model):
 *  - SIDEBAR: the collection tree (activity bar). Receives collection/node
 *    events and import/export results.
 *  - PANEL: the request editor + response in the editor area. Receives the
 *    request to edit (`loadRequest`) and send-request results.
 */
export class MessageRouter {
  private readonly ws = new WsManager();

  constructor(
    private readonly store: CollectionStore,
    private readonly panelManager: PanelManager,
    private readonly getSidebarWebview: () => Webview | undefined
  ) {
    this.ws.on('open', (requestId) => this.postPanel({ type: 'ws:opened', requestId }));
    this.ws.on('message', (requestId, data, binary) =>
      this.postPanel({ type: 'ws:message', requestId, data, direction: 'in', binary })
    );
    this.ws.on('close', (requestId, code, reason) =>
      this.postPanel({ type: 'ws:closed', requestId, code, reason })
    );
    this.ws.on('error', (requestId, message) =>
      this.postPanel({ type: 'ws:closed', requestId, reason: message })
    );
  }

  public async handle(message: WebviewToHostMessage): Promise<void> {
    switch (message.type) {
      case 'getCollections':
        return this.pushCollections();

      case 'sendRequest':
        return this.handleSendRequest(message);

      case 'saveCollection': {
        try {
          await this.store.save(message.collection);
          this.postBoth({ type: 'collection:saved', collectionId: message.collection.uid, ok: true });
        } catch (err) {
          this.postBoth({
            type: 'collection:saved',
            collectionId: message.collection.uid,
            ok: false,
            error: errMsg(err)
          });
        }
        return;
      }

      case 'createNode': {
        const updated = this.store.upsertNode(message.collectionId, message.parentId, message.node);
        if (updated) {
          this.postBoth({
            type: 'node:created',
            collectionId: message.collectionId,
            parentId: message.parentId,
            node: message.node
          });
          await this.pushCollections();
        }
        return;
      }

      case 'updateNode': {
        this.store.updateNode(message.collectionId, message.nodeId, message.patch);
        this.postBoth({
          type: 'node:updated',
          collectionId: message.collectionId,
          node: { uid: message.nodeId, type: 'http-request', name: '', ...message.patch } as any
        });
        await this.pushCollections();
        return;
      }

      case 'updateCollection': {
        if (message.name) {
          await this.store.renameCollection(message.collectionId, message.name);
          await this.pushCollections();
        }
        return;
      }

      case 'deleteNode': {
        this.store.deleteNode(message.collectionId, message.nodeId);
        this.postBoth({ type: 'node:deleted', collectionId: message.collectionId, nodeId: message.nodeId });
        await this.pushCollections();
        return;
      }

      case 'duplicateNode': {
        this.store.duplicateNode(message.collectionId, message.nodeId);
        await this.pushCollections();
        return;
      }

      case 'importCollection':
        return this.handleImport(message);

      case 'exportCollection':
        return this.handleExport(message);

      case 'getEnvironments': {
        const collection = this.store.get(message.collectionId);
        if (collection) {
          this.postPanel({
            type: 'environments:list',
            collectionId: message.collectionId,
            environments: collection.environments ?? [],
            active: collection.activeEnvironment
          });
        }
        return;
      }

      case 'createEnvironment': {
        const env = await this.store.createEnvironment(message.collectionId, message.name);
        if (env) await this.pushEnvironments(message.collectionId);
        return;
      }

      case 'updateEnvironment': {
        await this.store.updateEnvironment(message.collectionId, message.environmentUid, {
          name: message.name,
          variables: message.variables
        });
        await this.pushEnvironments(message.collectionId);
        return;
      }

      case 'deleteEnvironment': {
        await this.store.deleteEnvironment(message.collectionId, message.environmentUid);
        await this.pushEnvironments(message.collectionId);
        return;
      }

      case 'setActiveEnvironment': {
        const collection = this.store.get(message.collectionId);
        if (collection) {
          collection.activeEnvironment = message.environmentName;
          await this.store.save(collection);
        }
        return;
      }

      case 'openExternal':
        await vscode.env.openExternal(vscode.Uri.parse(message.url));
        return;

      case 'ui:newCollection':
        return this.handleNewCollection(message);

      case 'ui:pickFolder':
        return this.handlePickFolder();

      case 'ui:openRequest':
        return this.handleOpenRequest(message.collectionId, message.nodeId);

      case 'ui:deleteNode':
        return this.handleDeleteNode(message.collectionId, message.nodeId);

      case 'ui:renameNode':
        return this.handleRenameNode(message.collectionId, message.nodeId);

      case 'ui:newRequest':
        return this.handleNewRequest(message.collectionId, message.parentId);

      case 'ui:newFolder':
        return this.handleNewFolder(message.collectionId, message.parentId);

      case 'ui:deleteCollection':
        return this.handleDeleteCollection(message.collectionId);

      case 'ui:hideCollection':
        return this.handleHideCollection(message.collectionId);

      case 'ui:renameCollection':
        return this.handleRenameCollection(message.collectionId);

      case 'ui:import':
        return this.handleImportDialog();

      case 'ui:pickFile':
        return this.handlePickFile();

      case 'ui:export':
        return this.handleExportDialog(message.collectionId);

      case 'ws:connect':
        this.ws.connect(message.requestId, message.url, message.headers ?? {});
        return;

      case 'ws:send':
        this.ws.send(message.requestId, message.payload);
        return;

      case 'ws:close':
        this.ws.close(message.requestId);
        return;

      case 'grpc:invoke':
        return this.handleGrpcInvoke(message);

      case 'runTests':
        // Scripting is handled inline during sendRequest; this message is a
        // placeholder for future standalone test execution.
        return;
    }
  }

  /* --------------------------------- handlers --------------------------------- */

  private async pushCollections(): Promise<void> {
    const collections = this.store.list();
    this.postSidebar({ type: 'collections:list', collections });
  }

  private async pushEnvironments(collectionId: string): Promise<void> {
    const collection = this.store.get(collectionId);
    if (collection) {
      this.postPanel({
        type: 'environments:list',
        collectionId,
        environments: collection.environments ?? [],
        active: collection.activeEnvironment
      });
    }
  }

  private async handleSendRequest(message: Extract<WebviewToHostMessage, { type: 'sendRequest' }>): Promise<void> {
    try {
      const config = vscode.workspace.getConfiguration('requestlab');
      const result = await runRequest(message.request, {
        environment: message.environment,
        timeout: config.get<number>('requestTimeout', 0),
        followRedirects: config.get<boolean>('followRedirects', true)
      });
      // Run post-response test scripts (if any) so the panel can show results.
      if (message.request.script?.res?.trim()) {
        const { runResponseScript } = await import('../runner/test-runner');
        result.testResults = await runResponseScript(message.request.script.res, {
          statusCode: result.statusCode,
          statusText: result.statusText,
          headers: result.headers,
          body: result.data,
          duration: result.duration
        }, message.environment);
      }
      // Persist env vars written by scripts back into the active environment.
      if (message.collectionUid && message.environmentUid && result.testResults?.envVars) {
        await this.store.upsertEnvironmentVariables(
          message.collectionUid,
          message.environmentUid,
          result.testResults.envVars
        );
        this.pushEnvironments(message.collectionUid);
      }
      this.postPanel({ type: 'sendRequest:result', requestId: message.requestId, result, error: null });
    } catch (err) {
      this.postPanel({ type: 'sendRequest:result', requestId: message.requestId, result: null, error: errMsg(err) });
    }
  }

  private async handleImport(message: Extract<WebviewToHostMessage, { type: 'importCollection' }>): Promise<void> {
    try {
      const { collection } = await importCollection({
        format: message.format,
        filePath: message.sourcePath,
        name: message.targetName
      });
      await this.store.importCollection(collection, message.targetName, message.dirPath?.trim());
      await this.pushCollections();
      this.postBoth({ type: 'import:result', collection, error: null });
    } catch (err) {
      this.postBoth({ type: 'import:result', collection: null, error: errMsg(err) });
    }
  }

  private async handleExport(message: Extract<WebviewToHostMessage, { type: 'exportCollection' }>): Promise<void> {
    try {
      const collection = this.store.get(message.collectionId);
      if (!collection) throw new Error('Collection not found');
      await exportCollection(collection, { format: message.format, filePath: message.targetPath });
      this.postBoth({ type: 'export:result', path: message.targetPath, error: null });
    } catch (err) {
      this.postBoth({ type: 'export:result', path: null, error: errMsg(err) });
    }
  }

  private async handleGrpcInvoke(message: Extract<WebviewToHostMessage, { type: 'grpc:invoke' }>): Promise<void> {
    try {
      const { data, duration } = await invokeGrpc({
        endpoint: message.endpoint,
        protoPath: message.protoPath,
        service: message.service,
        method: message.method,
        message: message.message
      });
      this.postPanel({ type: 'grpc:result', requestId: message.requestId, data, duration, error: null });
    } catch (err) {
      this.postPanel({ type: 'grpc:result', requestId: message.requestId, data: null, duration: 0, error: errMsg(err) });
    }
  }

  /* -------------------------- native dialog actions -------------------------- */

  /** Creates a collection immediately, no name prompt (Thunder Client style). */
  private async handleNewCollection(message: UiNewCollectionMsg): Promise<void> {
    const existing = this.store.list();
    const name = message.name?.trim() || this.nextAvailableName('New Collection', existing.map((c) => c.name));
    const collection = await this.store.create(name, message.dirPath?.trim());
    void this.store.save(collection);
    await this.pushCollections();
  }

  /** Shows a native folder picker; the sidebar fills the collection path input. */
  private async handlePickFolder(): Promise<void> {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: 'Select folder'
    });
    this.postSidebar({ type: 'pickFolder:result', path: uris?.[0]?.fsPath ?? null });
  }

  /** Shows a native file picker for choosing an import source file. */
  private async handlePickFile(): Promise<void> {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: false,
      openLabel: 'Select file to import',
      filters: { 'Collection files': ['json', 'yaml', 'yml'] }
    });
    const uri = uris?.[0];
    this.postSidebar({
      type: 'pickFile:result',
      path: uri?.fsPath ?? null,
      fileName: uri?.fsPath ? uri.fsPath.split(/[\\/]/).pop() ?? null : null
    });
  }

  /** Creates a request immediately (no name prompt) and opens it in the panel. */
  private async handleNewRequest(collectionId: string, parentId?: string | null): Promise<void> {
    const existing = this.store.get(collectionId);
    const base = 'New Request';
    const used = existing ? collectNames(existing.items) : [];
    const name = this.nextAvailableName(base, used);
    const { createEmptyRequest } = await import('../store/schema');
    const node = createEmptyRequest(name);
    this.store.upsertNode(collectionId, parentId ?? null, node);
    const updated = this.store.get(collectionId);
    if (updated) await this.store.save(updated);
    await this.pushCollections();
    // Open the new request directly in the editor panel.
    await this.handleOpenRequest(collectionId, node.uid);
  }

  /** Creates a folder immediately and asks the sidebar to inline-rename it. */
  private async handleNewFolder(collectionId: string, parentId?: string | null): Promise<void> {
    const existing = this.store.get(collectionId);
    const base = 'New Folder';
    const used = existing ? collectNames(existing.items) : [];
    const name = this.nextAvailableName(base, used);
    const { createEmptyFolder } = await import('../store/schema');
    const node = createEmptyFolder(name);
    this.store.upsertNode(collectionId, parentId ?? null, node);
    const updated = this.store.get(collectionId);
    if (updated) await this.store.save(updated);
    this.postSidebar({ type: 'node:created', collectionId, parentId: parentId ?? null, node, startRename: true });
    await this.pushCollections();
  }

  private async handleDeleteCollection(collectionId: string): Promise<void> {
    const collection = this.store.get(collectionId);
    if (!collection) return;
    const answer = await vscode.window.showWarningMessage(
      `Delete collection "${collection.name}" and all its requests? This cannot be undone.`,
      { modal: true },
      'Delete'
    );
    if (answer !== 'Delete') return;
    await this.store.deleteCollection(collectionId);
    await this.pushCollections();
  }

  /** Unloads a collection from the sidebar, keeping its file on disk. */
  private async handleHideCollection(collectionId: string): Promise<void> {
    const collection = this.store.get(collectionId);
    if (!collection) return;
    await this.store.hideCollection(collectionId);
    await this.pushCollections();
    vscode.window.showInformationMessage(
      `RequestLab: "${collection.name}" is hidden. Import its file again to restore it.`
    );
  }

  private async handleRenameCollection(collectionId: string): Promise<void> {
    const collection = this.store.get(collectionId);
    if (!collection) return;
    const name = await vscode.window.showInputBox({ prompt: 'New collection name', value: collection.name });
    if (!name || name === collection.name) return;
    await this.store.renameCollection(collectionId, name);
    await this.pushCollections();
  }

  /** Opens a request from the sidebar tree into the editor-area panel. */
  private async handleOpenRequest(collectionId: string, nodeId: string): Promise<void> {
    const collection = this.store.get(collectionId);
    const node = collection ? findNode(collection.items, nodeId) : undefined;
    if (!collection || !node) return;

    this.panelManager.show();

    if (node.type === 'http-request' || node.type === 'graphql-request') {
      const request: SerializedRequest = {
        uid: node.uid,
        name: node.name,
        method: node.request.method,
        url: node.request.url,
        headers: node.request.headers ?? [],
        params: node.request.params ?? [],
        body: node.request.body ?? { mode: 'none' },
        auth: node.request.auth,
        script: node.request.script,
        settings: node.request.settings
      };
      this.postPanel({ type: 'loadRequest', collectionId, nodeId: node.uid, request });
    }
  }

  private async handleDeleteNode(collectionId: string, nodeId: string): Promise<void> {
    const collection = this.store.get(collectionId);
    const node = collection ? findNode(collection.items, nodeId) : undefined;
    const label = node ? `"${node.name}"` : 'this item';
    const answer = await vscode.window.showWarningMessage(
      `Delete ${label}? This cannot be undone.`,
      { modal: true },
      'Delete'
    );
    if (answer !== 'Delete') return;
    this.store.deleteNode(collectionId, nodeId);
    const updated = this.store.get(collectionId);
    if (updated) await this.store.save(updated);
    await this.pushCollections();
  }

  private async handleRenameNode(collectionId: string, nodeId: string): Promise<void> {
    const collection = this.store.get(collectionId);
    const node = collection ? findNode(collection.items, nodeId) : undefined;
    if (!node) return;
    const name = await vscode.window.showInputBox({ prompt: 'New name', value: node.name });
    if (!name || name === node.name) return;
    this.store.updateNode(collectionId, nodeId, { name });
    const updated = this.store.get(collectionId);
    if (updated) await this.store.save(updated);
    await this.pushCollections();
  }

  private async handleImportDialog(): Promise<void> {
    const format = await vscode.window.showQuickPick(
      [
        { label: 'postman', description: 'Postman Collection v2.1' },
        { label: 'openapi', description: 'OpenAPI 3.0 / Swagger 2' },
        { label: 'insomnia', description: 'Insomnia v4/v5' }
      ],
      { placeHolder: 'Select import format' }
    );
    if (!format) return;
    const uris = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'Collection files': ['json', 'yaml', 'yml'] },
      title: `Import ${format.label} collection`
    });
    if (!uris?.length) return;
    try {
      const { collection } = await importCollection({
        format: format.label as 'postman' | 'openapi' | 'insomnia',
        filePath: uris[0].fsPath
      });
      await this.store.importCollection(collection, collection.name);
      await this.pushCollections();
      this.postBoth({ type: 'import:result', collection, error: null });
      vscode.window.showInformationMessage(`RequestLab: imported "${collection.name}"`);
    } catch (err) {
      const msg = errMsg(err);
      this.postBoth({ type: 'import:result', collection: null, error: msg });
      vscode.window.showErrorMessage(`RequestLab import failed: ${msg}`);
    }
  }

  private async handleExportDialog(collectionId: string): Promise<void> {
    const collection = this.store.get(collectionId);
    if (!collection) return;
    const uri = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(`${collection.name}.requestlab.json`),
      filters: { 'Postman Collection': ['json'] },
      saveLabel: 'Export'
    });
    if (!uri) return;
    try {
      await exportCollection(collection, { format: 'postman', filePath: uri.fsPath });
      this.postBoth({ type: 'export:result', path: uri.fsPath, error: null });
      vscode.window.showInformationMessage(`RequestLab: exported to ${uri.fsPath}`);
    } catch (err) {
      const msg = errMsg(err);
      this.postBoth({ type: 'export:result', path: null, error: msg });
      vscode.window.showErrorMessage(`RequestLab export failed: ${msg}`);
    }
  }

  /* --------------------------------- posting --------------------------------- */

  private postSidebar(message: HostToWebviewMessage): void {
    this.getSidebarWebview()?.postMessage(message);
  }

  private postPanel(message: HostToWebviewMessage): void {
    this.panelManager.postMessage(message);
  }

  private postBoth(message: HostToWebviewMessage): void {
    this.postSidebar(message);
    this.postPanel(message);
  }

  private nextAvailableName(base: string, existing: string[]): string {
    if (!existing.includes(base)) return base;
    let i = 2;
    while (existing.includes(`${base} (${i})`)) i++;
    return `${base} (${i})`;
  }
}

/** Recursively find a collection item by uid. */
function findNode(items: CollectionItem[], uid: string): CollectionItem | undefined {
  for (const item of items) {
    if (item.uid === uid) return item;
    if (item.type === 'folder') {
      const found = findNode(item.items, uid);
      if (found) return found;
    }
  }
  return undefined;
}

/** Collect every sibling name (recursively) for deduplicating new items. */
function collectNames(items: CollectionItem[]): string[] {
  const names: string[] = [];
  const walk = (list: CollectionItem[]) => {
    for (const item of list) {
      names.push(item.name);
      if (item.type === 'folder') walk(item.items);
    }
  };
  walk(items);
  return names;
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
