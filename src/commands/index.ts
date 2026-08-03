import * as vscode from 'vscode';
import type { CollectionStore } from '../store/collection-store';
import type { PanelManager } from '../webview/PanelManager';
import { createEmptyRequest, createEmptyFolder } from '../store/schema';

/**
 * Registers all RequestLab commands declared in package.json. The Command
 * Palette commands are a convenience alongside the sidebar toolbar buttons.
 * Collection refreshes target the SIDEBAR tree (the collection list now lives
 * in the activity bar); the editor panel is only shown when editing/sending.
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  store: CollectionStore,
  panel: PanelManager,
  postSidebar: (msg: unknown) => void
): void {
  const refresh = () => postSidebar({ type: 'collections:list', collections: store.list() });

  const open = vscode.commands.registerCommand('requestlab.open', () => {
    panel.show();
  });

  const send = vscode.commands.registerCommand('requestlab.sendRequest', refresh);

  const newCollection = vscode.commands.registerCommand('requestlab.newCollection', async () => {
    const name = nextAvailableName('New Collection', store.list().map((c) => c.name));
    const collection = await store.create(name);
    await store.save(collection);
    refresh();
    vscode.commands.executeCommand('requestlab.sidebarView.focus');
    vscode.window.showInformationMessage(`RequestLab: created collection "${name}"`);
  });

  const newRequest = vscode.commands.registerCommand('requestlab.newRequest', async () => {
    const collections = store.list();
    if (!collections.length) {
      vscode.window.showWarningMessage('Create a collection first.');
      return;
    }
    const target = await pickCollection(collections, 'Add request to collection');
    if (!target) return;
    const name = await vscode.window.showInputBox({ prompt: 'Request name', value: 'New Request' });
    if (!name) return;
    store.upsertNode(target.uid, null, createEmptyRequest(name));
    await store.save(store.get(target.uid)!);
    refresh();
  });

  const newFolder = vscode.commands.registerCommand('requestlab.newFolder', async () => {
    const collections = store.list();
    if (!collections.length) return;
    const target = await pickCollection(collections, 'Add folder to collection');
    if (!target) return;
    const name = await vscode.window.showInputBox({ prompt: 'Folder name', value: 'New Folder' });
    if (!name) return;
    store.upsertNode(target.uid, null, createEmptyFolder(name));
    await store.save(store.get(target.uid)!);
    refresh();
  });

  const saveCollection = vscode.commands.registerCommand('requestlab.saveCollection', async () => {
    const collections = store.list();
    const target = await pickCollection(collections, 'Save collection');
    if (!target) return;
    const full = store.get(target.uid);
    if (!full) return;
    await store.save(full);
    vscode.window.showInformationMessage(`RequestLab: saved "${target.name}"`);
  });

  const importCollection = vscode.commands.registerCommand('requestlab.importCollection', async () => {
    vscode.commands.executeCommand('requestlab.sidebarView.focus');
    const format = await vscode.window.showQuickPick(
      [
        { label: 'requestlab', description: 'Native .requestlab.json' },
        { label: 'postman', description: 'Postman Collection v2.1' },
        { label: 'openapi', description: 'OpenAPI 3.0 / Swagger 2' },
        { label: 'insomnia', description: 'Insomnia v4/v5' }
      ],
      { placeHolder: 'Select import format' }
    );
    if (!format) return;
    const uris = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'Collection files': ['json', 'yaml', 'yml'] }
    });
    if (!uris?.length) return;
    const { importCollection: doImport } = await import('../import-export/importer');
    try {
      const { collection } = await doImport({
        format: format.label as 'postman' | 'openapi' | 'insomnia' | 'requestlab',
        filePath: uris[0].fsPath
      });
      await store.importCollection(collection, collection.name);
      refresh();
      vscode.window.showInformationMessage(`RequestLab: imported "${collection.name}"`);
    } catch (err) {
      vscode.window.showErrorMessage(`RequestLab import failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  const exportCollection = vscode.commands.registerCommand('requestlab.exportCollection', async () => {
    const collections = store.list();
    const target = await pickCollection(collections, 'Export collection');
    if (!target) return;
    const uri = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(`${target.name}.requestlab.json`),
      filters: { 'Postman Collection': ['json'] },
      saveLabel: 'Export'
    });
    if (!uri) return;
    const collection = store.get(target.uid);
    if (!collection) return;
    const { exportCollection: doExport } = await import('../import-export/exporter');
    try {
      await doExport(collection, { format: 'postman', filePath: uri.fsPath });
      vscode.window.showInformationMessage(`RequestLab: exported to ${uri.fsPath}`);
    } catch (err) {
      vscode.window.showErrorMessage(`RequestLab export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  context.subscriptions.push(
    open, send, newCollection, newRequest, newFolder, saveCollection, importCollection, exportCollection
  );
}

function nextAvailableName(base: string, existing: string[]): string {
  if (!existing.includes(base)) return base;
  let i = 2;
  while (existing.includes(`${base} (${i})`)) i++;
  return `${base} (${i})`;
}

async function pickCollection(
  collections: { uid: string; name: string }[],
  title: string
): Promise<{ uid: string; name: string } | undefined> {
  if (!collections.length) return undefined;
  const picked = await vscode.window.showQuickPick(
    collections.map((c) => ({ label: c.name, uid: c.uid })),
    { placeHolder: title }
  );
  return picked ? { uid: picked.uid, name: picked.label } : undefined;
}
