/**
 * RequestLab host ↔ webview message contract.
 *
 * Both the extension host (Node) and the webview (React) import these types so
 * the RPC surface stays in sync. The wire transport is VS Code's
 * `webview.postMessage` / `onDidReceiveMessage`, wrapped by a small typed
 * helper (see src/webview/messenger-host.ts and webview-ui/src/messenger).
 *
 * Convention:
 *  - Webview → Host messages are REQUESTS  (name starts with a verb).
 *  - Host → Webview messages are EVENTS/PUSHES (name starts with a noun + verb).
 */

import type {
  CollectionItem,
  Environment,
  HttpRequestDef,
  KeyValue,
  RequestLabCollection
} from '../store/schema';

/* ============================ Webview → Host ============================ */

export interface SendRequestMsg {
  type: 'sendRequest';
  requestId: string;
  request: SerializedRequest;
  environment?: Record<string, string>;
  /** Owning collection, used to persist env vars written by `rl.setVar`. */
  collectionUid?: string;
  environmentUid?: string;
}

export interface GetCollectionsMsg {
  type: 'getCollections';
}

export interface SaveCollectionMsg {
  type: 'saveCollection';
  collection: RequestLabCollection;
}

export interface CreateNodeMsg {
  type: 'createNode';
  collectionId: string;
  parentId: string | null;
  node: CollectionItem;
}

export interface UpdateNodeMsg {
  type: 'updateNode';
  collectionId: string;
  nodeId: string;
  patch: Partial<CollectionItem>;
}

export interface UpdateCollectionMsg {
  type: 'updateCollection';
  collectionId: string;
  name: string;
}

export interface DeleteNodeMsg {
  type: 'deleteNode';
  collectionId: string;
  nodeId: string;
}

export interface DuplicateNodeMsg {
  type: 'duplicateNode';
  collectionId: string;
  nodeId: string;
}

export interface ImportCollectionMsg {
  type: 'importCollection';
  format: 'postman' | 'openapi' | 'insomnia' | 'requestlab';
  sourcePath: string;
  targetName?: string;
  /** Optional directory for the imported collection file; empty/undefined = default storage root. */
  dirPath?: string;
}

export interface ExportCollectionMsg {
  type: 'exportCollection';
  collectionId: string;
  format: 'postman';
  targetPath: string;
}

export interface GetEnvironmentsMsg {
  type: 'getEnvironments';
  collectionId: string;
}

export interface CreateEnvironmentMsg {
  type: 'createEnvironment';
  collectionId: string;
  name: string;
}

export interface UpdateEnvironmentMsg {
  type: 'updateEnvironment';
  collectionId: string;
  environmentUid: string;
  name?: string;
  variables?: KeyValue[];
}

export interface DeleteEnvironmentMsg {
  type: 'deleteEnvironment';
  collectionId: string;
  environmentUid: string;
}

export interface SetActiveEnvironmentMsg {
  type: 'setActiveEnvironment';
  collectionId: string;
  environmentName: string;
}

export interface RunTestsMsg {
  type: 'runTests';
  requestId: string;
  script: string;
  response: unknown;
}

export interface WsConnectMsg {
  type: 'ws:connect';
  requestId: string;
  url: string;
  headers?: Record<string, string>;
}
export interface WsSendMsg {
  type: 'ws:send';
  requestId: string;
  payload: string;
}
export interface WsCloseMsg {
  type: 'ws:close';
  requestId: string;
}

export interface GrpcInvokeMsg {
  type: 'grpc:invoke';
  requestId: string;
  endpoint: string;
  protoPath: string;
  service: string;
  method: string;
  message: string;
}

export interface OpenExternalMsg {
  type: 'openExternal';
  url: string;
}

/* ---- UI action requests (webview asks host to show native dialogs) ---- */

export interface UiNewCollectionMsg {
  type: 'ui:newCollection';
  name?: string;
  /** Optional directory for the collection file; empty/undefined = default storage root. */
  dirPath?: string;
}
export interface UiPickFolderMsg {
  type: 'ui:pickFolder';
}
export interface UiOpenRequestMsg {
  type: 'ui:openRequest';
  collectionId: string;
  nodeId: string;
}
export interface UiDeleteNodeMsg {
  type: 'ui:deleteNode';
  collectionId: string;
  nodeId: string;
}
export interface UiRenameNodeMsg {
  type: 'ui:renameNode';
  collectionId: string;
  nodeId: string;
}
export interface UiNewRequestMsg {
  type: 'ui:newRequest';
  collectionId: string;
  parentId?: string | null;
}
export interface UiNewFolderMsg {
  type: 'ui:newFolder';
  collectionId: string;
  parentId?: string | null;
}
export interface UiDeleteCollectionMsg {
  type: 'ui:deleteCollection';
  collectionId: string;
}
export interface UiHideCollectionMsg {
  type: 'ui:hideCollection';
  collectionId: string;
}
export interface UiRenameCollectionMsg {
  type: 'ui:renameCollection';
  collectionId: string;
}
export interface UiImportDialogMsg {
  type: 'ui:import';
}
export interface UiPickFileMsg {
  type: 'ui:pickFile';
}
export interface UiExportDialogMsg {
  type: 'ui:export';
  collectionId: string;
}

/** Webview signals its React app mounted; host can now deliver buffered pushes. */
export interface PanelReadyMsg {
  type: 'panel:ready';
}

export type WebviewToHostMessage =
  | SendRequestMsg
  | GetCollectionsMsg
  | SaveCollectionMsg
  | CreateNodeMsg
  | UpdateNodeMsg
  | UpdateCollectionMsg
  | DeleteNodeMsg
  | DuplicateNodeMsg
  | ImportCollectionMsg
  | ExportCollectionMsg
  | GetEnvironmentsMsg
  | CreateEnvironmentMsg
  | UpdateEnvironmentMsg
  | DeleteEnvironmentMsg
  | SetActiveEnvironmentMsg
  | RunTestsMsg
  | WsConnectMsg
  | WsSendMsg
  | WsCloseMsg
  | GrpcInvokeMsg
  | OpenExternalMsg
  | UiNewCollectionMsg
  | UiPickFolderMsg
  | UiOpenRequestMsg
  | UiDeleteNodeMsg
  | UiRenameNodeMsg
  | UiNewRequestMsg
  | UiNewFolderMsg
  | UiDeleteCollectionMsg
  | UiHideCollectionMsg
  | UiRenameCollectionMsg
  | UiImportDialogMsg
  | UiPickFileMsg
  | UiExportDialogMsg
  | PanelReadyMsg;

/* ============================ Host → Webview ============================ */

export interface CollectionsListMsg {
  type: 'collections:list';
  collections: RequestLabCollection[];
}

export interface SendRequestResultMsg {
  type: 'sendRequest:result';
  requestId: string;
  result: RequestResult | null;
  error: string | null;
}

export interface CollectionSavedMsg {
  type: 'collection:saved';
  collectionId: string;
  ok: boolean;
  error?: string;
}

export interface NodeCreatedMsg {
  type: 'node:created';
  collectionId: string;
  parentId: string | null;
  node: CollectionItem;
  /** The sidebar should immediately start inline-renaming this new node. */
  startRename?: boolean;
}

export interface NodeUpdatedMsg {
  type: 'node:updated';
  collectionId: string;
  node: CollectionItem;
}

export interface NodeDeletedMsg {
  type: 'node:deleted';
  collectionId: string;
  nodeId: string;
}

/** Host → panel: load this request into the editor (sent when sidebar opens a request). */
export interface LoadRequestMsg {
  type: 'loadRequest';
  collectionId: string;
  nodeId: string;
  request: SerializedRequest;
}

export interface ImportResultMsg {
  type: 'import:result';
  collection: RequestLabCollection | null;
  error: string | null;
}

export interface ExportResultMsg {
  type: 'export:result';
  path: string | null;
  error: string | null;
}

export interface PickFolderResultMsg {
  type: 'pickFolder:result';
  path: string | null;
}

export interface PickFileResultMsg {
  type: 'pickFile:result';
  path: string | null;
  fileName: string | null;
}

export interface EnvironmentsMsg {
  type: 'environments:list';
  collectionId: string;
  environments: Environment[];
  active?: string;
}

export interface ThemeChangedMsg {
  type: 'theme:changed';
  kind: 'light' | 'dark' | 'highContrast';
  css: string; // VS Code theme CSS variables injected into :root
}

export interface WsMessageMsg {
  type: 'ws:message';
  requestId: string;
  data: string;
  direction: 'in' | 'out';
  binary?: boolean;
}
export interface WsClosedMsg {
  type: 'ws:closed';
  requestId: string;
  code?: number;
  reason?: string;
}
export interface WsOpenedMsg {
  type: 'ws:opened';
  requestId: string;
}

export interface GrpcResultMsg {
  type: 'grpc:result';
  requestId: string;
  data: unknown;
  duration: number;
  error: string | null;
}

export type HostToWebviewMessage =
  | CollectionsListMsg
  | SendRequestResultMsg
  | CollectionSavedMsg
  | NodeCreatedMsg
  | NodeUpdatedMsg
  | NodeDeletedMsg
  | LoadRequestMsg
  | ImportResultMsg
  | ExportResultMsg
  | PickFolderResultMsg
  | PickFileResultMsg
  | EnvironmentsMsg
  | ThemeChangedMsg
  | WsMessageMsg
  | WsClosedMsg
  | WsOpenedMsg
  | GrpcResultMsg;

/* ============================ Shared payloads ============================ */

/**
 * A request as sent over the wire. Bodies are kept as strings so they survive
 * the structured-clone IPC (Monaco models live only in the webview).
 */
export interface SerializedRequest {
  uid?: string;
  name?: string;
  method: string;
  url: string;
  headers: Array<{ key: string; value: string; enabled: boolean }>;
  params: Array<{ key: string; value: string; enabled: boolean }>;
  body: HttpRequestDef['body'];
  auth?: HttpRequestDef['auth'];
  script?: { req?: string; res?: string };
  settings?: HttpRequestDef['settings'];
}

export interface RequestResult {
  statusCode: number;
  statusText: string;
  headers: Record<string, unknown>;
  data: unknown;
  dataBuffer: string; // base64 for binary
  /** Raw HTTP message (status line + headers + original body) as received. */
  raw?: string;
  size: number;
  duration: number;
  /** Phase durations in ms (null when not measurable). */
  timings?: ResponseTimings;
  timeline?: TimelineEntry[];
  testResults?: TestSummary;
}

export interface ResponseTimings {
  dns: number | null;
  connect: number | null;
  ssl: number | null;
  send: number | null;
  wait: number | null;
  download: number | null;
  total: number;
}

export interface TestSummary {
  passed: number;
  failed: number;
  results: Array<{ name: string; passed: boolean; error?: string }>;
  /** Environment variables written by the script via `rl.setVar`. */
  envVars?: Record<string, string>;
}

export interface TimelineEntry {
  t: number;
  phase: 'request' | 'response' | 'redirect' | 'error';
  message: string;
  detail?: unknown;
}
