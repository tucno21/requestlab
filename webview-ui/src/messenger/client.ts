/**
 * Typed messaging client for the webview side.
 *
 * Wraps the VS Code `acquireVsCodeApi().postMessage` transport with a request/
 * response API and typed event subscriptions. Mirrors the contract in
 * src/shared/messages.ts (host side).
 */
import type {
  WebviewToHostMessage,
  HostToWebviewMessage,
  SerializedRequest,
  RequestResult
} from '@shared/messages';

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState<T>(): T | undefined;
  setState(state: unknown): void;
}

declare global {
  interface Window {
    acquireVsCodeApi?: () => VsCodeApi;
  }
}

const vscodeApi = (): VsCodeApi => {
  if (!window.acquireVsCodeApi) {
    // Dev/preview fallback when running outside a webview (e.g. `vite preview`).
    const noop: VsCodeApi = {
      postMessage: (m) => console.debug('[mock vscode.postMessage]', m),
      getState: () => undefined,
      setState: () => {}
    };
    return noop;
  }
  return window.acquireVsCodeApi();
};

let api: VsCodeApi | null = null;
const getApi = (): VsCodeApi => (api ??= vscodeApi());

type Listener = (message: HostToWebviewMessage) => void;
const listeners = new Set<Listener>();

window.addEventListener('message', (event) => {
  const data = event.data as HostToWebviewMessage;
  if (!data || typeof data !== 'object' || !('type' in data)) return;
  listeners.forEach((fn) => {
    try {
      fn(data);
    } catch (err) {
      console.error('[messenger listener]', err);
    }
  });
});

/** Subscribe to host → webview messages. Returns an unsubscribe fn. */
export function onMessage(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Send a message to the host. */
export function send(message: WebviewToHostMessage): void {
  getApi().postMessage(message);
}

/* --------------------------- Request / response helpers --------------------------- */

/** Fire-and-forget push to host (no reply expected). */
export function notify(message: WebviewToHostMessage): void {
  send(message);
}

/**
 * Send a request and await the matching result by requestId.
 * Used for `sendRequest`, `runTests`, etc.
 */
export function sendRequestAndWait(
  requestId: string,
  request: SerializedRequest,
  environment?: Record<string, string>,
  context?: { collectionUid?: string; environmentUid?: string }
): Promise<RequestResult> {
  return new Promise((resolve, reject) => {
    const off = onMessage((msg) => {
      if (msg.type !== 'sendRequest:result' || msg.requestId !== requestId) return;
      off();
      if (msg.error) reject(new Error(msg.error));
      else if (msg.result) resolve(msg.result);
      else reject(new Error('Empty response from host'));
    });
    send({
      type: 'sendRequest',
      requestId,
      request,
      environment,
      collectionUid: context?.collectionUid,
      environmentUid: context?.environmentUid
    });
  });
}

/** Convenience: request the current collections list. */
export function requestCollections(): void {
  send({ type: 'getCollections' });
}

/* ---- UI action buttons (host shows native dialogs) ---- */

export function newCollection(name?: string, dirPath?: string): void {
  send({ type: 'ui:newCollection', name, dirPath });
}

/** Ask the host to open a folder picker; result arrives via `pickFolder:result`. */
export function pickFolder(): void {
  send({ type: 'ui:pickFolder' });
}

/** Ask the host to open a file picker; result arrives via `pickFile:result`. */
export function pickFile(): void {
  send({ type: 'ui:pickFile' });
}

export function newRequest(collectionId: string, parentId?: string | null): void {
  send({ type: 'ui:newRequest', collectionId, parentId: parentId ?? null });
}

export function newFolder(collectionId: string, parentId?: string | null): void {
  send({ type: 'ui:newFolder', collectionId, parentId: parentId ?? null });
}

export function deleteNode(collectionId: string, nodeId: string): void {
  send({ type: 'ui:deleteNode', collectionId, nodeId });
}

export function deleteCollection(collectionId: string): void {
  send({ type: 'ui:deleteCollection', collectionId });
}

/** Unload a collection from the sidebar without deleting its file on disk. */
export function hideCollection(collectionId: string): void {
  send({ type: 'ui:hideCollection', collectionId });
}

/** Inline rename (persisted immediately, no native dialog). */
export function renameNodeInline(collectionId: string, nodeId: string, name: string): void {
  send({ type: 'updateNode', collectionId, nodeId, patch: { name } });
}

export function renameCollectionInline(collectionId: string, name: string): void {
  send({ type: 'updateCollection', collectionId, name });
}

/** Open a request from the sidebar tree into the editor-area panel. */
export function openRequest(collectionId: string, nodeId: string): void {
  send({ type: 'ui:openRequest', collectionId, nodeId });
}

export function openImportDialog(): void {
  send({ type: 'ui:import' });
}

/** Import a collection file, optionally saving into a specific directory. */
export function importCollection(
  format: 'postman' | 'openapi' | 'insomnia' | 'requestlab',
  sourcePath: string,
  dirPath?: string
): void {
  send({ type: 'importCollection', format, sourcePath, dirPath });
}

export function openExportDialog(collectionId: string): void {
  send({ type: 'ui:export', collectionId });
}
