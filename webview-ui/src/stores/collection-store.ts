import { create } from 'zustand';
import type { CollectionItem, Environment, KeyValue, RequestLabCollection } from '@shared/store/schema';
import {
  onMessage,
  send,
  sendRequestAndWait,
  requestCollections
} from '../messenger/client';
import type { SerializedRequest, RequestResult } from '@shared/messages';

interface CollectionState {
  collections: RequestLabCollection[];
  activeCollectionId: string | null;
  selectedNodeId: string | null;
  selectedRequest: SerializedRequest | null;
  environments: Record<string, string>;
  environmentsList: Environment[];
  activeEnvironment: string | null;
  loading: boolean;
  pendingRename: { collectionId: string; nodeId: string } | null;

  init: () => void;
  selectNode: (collectionId: string, nodeId: string) => void;
  setActiveCollection: (collectionId: string) => void;
  saveCollection: (collection: RequestLabCollection) => void;
  persistCurrentRequest: () => void;
  sendCurrentRequest: () => Promise<void>;
  loadEnvironments: (collectionId: string) => void;
  setActiveEnvironment: (collectionId: string, name: string) => void;
  createEnvironment: (collectionId: string, name: string) => void;
  updateEnvironment: (collectionId: string, uid: string, patch: { name?: string; variables?: KeyValue[] }) => void;
  deleteEnvironment: (collectionId: string, uid: string) => void;
}

/** Flatten the ACTIVE environment's variables into a {{var}} → value map. */
function activeEnvVars(list: Environment[], active: string | null): Record<string, string> {
  const env = list.find((e) => e.name === active) ?? list[0];
  if (!env) return {};
  const vars: Record<string, string> = {};
  for (const v of env.variables) if (v.enabled) vars[v.key] = v.value;
  return vars;
}

function findNode(items: CollectionItem[], id: string): CollectionItem | null {
  for (const item of items) {
    if (item.uid === id) return item;
    if (item.type === 'folder') {
      const found = findNode(item.items, id);
      if (found) return found;
    }
  }
  return null;
}

function toSerialized(item: CollectionItem): SerializedRequest {
  if (item.type !== 'http-request' && item.type !== 'graphql-request') {
    throw new Error('not a request');
  }
  const r = item.request;
  return {
    uid: item.uid,
    name: item.name,
    method: r.method,
    url: r.url,
    headers: (r.headers ?? []).map((h) => ({ key: h.key, value: h.value, enabled: h.enabled })),
    params: (r.params ?? []).map((p) => ({ key: p.key, value: p.value, enabled: p.enabled })),
    body: r.body,
    auth: r.auth,
    script: r.script,
    settings: r.settings
  };
}

export const useCollectionStore = create<CollectionState>((set, get) => ({
  collections: [],
  activeCollectionId: null,
  selectedNodeId: null,
  selectedRequest: null,
  environments: {},
  environmentsList: [],
  activeEnvironment: null,
  loading: true,
  pendingRename: null,

  init: () => {
    onMessage((msg) => {
      switch (msg.type) {
        case 'collections:list':
          set({ collections: msg.collections, loading: false });
          break;
        case 'environments:list':
          set((s) => ({
            environmentsList: msg.environments,
            activeEnvironment: msg.active ?? null,
            environments: activeEnvVars(msg.environments, msg.active ?? null)
          }));
          break;
        case 'node:created':
          if (msg.startRename) {
            set({ pendingRename: { collectionId: msg.collectionId, nodeId: msg.node.uid } });
          }
          requestCollections();
          break;
        case 'node:updated':
        case 'node:deleted':
        case 'collection:saved':
          requestCollections();
          break;
        case 'loadRequest':
          set({
            activeCollectionId: msg.collectionId,
            selectedNodeId: msg.nodeId,
            selectedRequest: msg.request
          });
          send({ type: 'getEnvironments', collectionId: msg.collectionId });
          break;
      }
    });
    requestCollections();
  },

  selectNode: (collectionId, nodeId) => {
    const collection = get().collections.find((c) => c.uid === collectionId);
    if (!collection) return;
    const node = findNode(collection.items, nodeId);
    if (!node || (node.type !== 'http-request' && node.type !== 'graphql-request')) return;
    try {
      set({
        activeCollectionId: collectionId,
        selectedNodeId: nodeId,
        selectedRequest: toSerialized(node)
      });
    } catch {
      /* ignore non-request nodes */
    }
  },

  setActiveCollection: (collectionId) => set({ activeCollectionId: collectionId }),

  loadEnvironments: (collectionId) => send({ type: 'getEnvironments', collectionId }),

  setActiveEnvironment: (collectionId, name) => {
    set((s) => ({ activeEnvironment: name, environments: activeEnvVars(s.environmentsList, name) }));
    send({ type: 'setActiveEnvironment', collectionId, environmentName: name });
  },

  createEnvironment: (collectionId, name) => send({ type: 'createEnvironment', collectionId, name }),

  updateEnvironment: (collectionId, uid, patch) =>
    send({ type: 'updateEnvironment', collectionId, environmentUid: uid, name: patch.name, variables: patch.variables }),

  deleteEnvironment: (collectionId, uid) => send({ type: 'deleteEnvironment', collectionId, environmentUid: uid }),

  saveCollection: (collection) => send({ type: 'saveCollection', collection }),

  /** Persist the current request edits back to the host (debounced by callers). */
  persistCurrentRequest: () => {
    const { activeCollectionId, selectedNodeId, selectedRequest } = get();
    if (!activeCollectionId || !selectedNodeId || !selectedRequest) return;
    send({
      type: 'updateNode',
      collectionId: activeCollectionId,
      nodeId: selectedNodeId,
      patch: {
        name: selectedRequest.name,
        request: {
          method: selectedRequest.method,
          url: selectedRequest.url,
          headers: selectedRequest.headers.map((h) => ({ uid: crypto.randomUUID(), key: h.key, value: h.value, enabled: h.enabled })),
          params: selectedRequest.params.map((p) => ({ uid: crypto.randomUUID(), key: p.key, value: p.value, enabled: p.enabled })),
          body: selectedRequest.body,
          auth: selectedRequest.auth,
          script: selectedRequest.script,
          settings: selectedRequest.settings
        }
      }
    });
  },

  sendCurrentRequest: async () => {
    const { selectedRequest, environments, activeCollectionId, environmentsList, activeEnvironment } = get();
    if (!selectedRequest) return;
    const activeEnv = environmentsList.find((e) => e.name === (activeEnvironment ?? undefined));
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    useResponseStore.getState().setLoading(requestId);
    try {
      const result = await sendRequestAndWait(
        requestId,
        selectedRequest,
        environments,
        {
          collectionUid: activeCollectionId ?? undefined,
          environmentUid: activeEnv?.uid
        }
      );
      useResponseStore.getState().setResult(requestId, result);
    } catch (err) {
      useResponseStore.getState().setError(requestId, err instanceof Error ? err.message : String(err));
    }
  }
}));

/* --------------------------- response store (separate slice) --------------------------- */

interface ResponseState {
  requestId: string | null;
  loading: boolean;
  result: RequestResult | null;
  error: string | null;
  setLoading: (requestId: string) => void;
  setResult: (requestId: string, result: RequestResult) => void;
  setError: (requestId: string, error: string) => void;
  clear: () => void;
}

export const useResponseStore = create<ResponseState>((set) => ({
  requestId: null,
  loading: false,
  result: null,
  error: null,
  setLoading: (requestId) => set({ requestId, loading: true, result: null, error: null }),
  setResult: (requestId, result) =>
    set((s) => (s.requestId === requestId ? { loading: false, result, error: null } : s)),
  setError: (requestId, error) =>
    set((s) => (s.requestId === requestId ? { loading: false, result: null, error } : s)),
  clear: () => set({ requestId: null, loading: false, result: null, error: null })
}));
