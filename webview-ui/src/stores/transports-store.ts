import { create } from 'zustand';
import { onMessage, send } from '../messenger/client';

interface WsEntry {
  id: string;
  direction: 'in' | 'out';
  data: string;
  time: number;
}

interface TransportState {
  wsRequestId: string | null;
  wsConnected: boolean;
  wsConnecting: boolean;
  wsLog: WsEntry[];
  connectWs: (url: string, headers?: Record<string, string>) => void;
  sendWs: (payload: string) => void;
  disconnectWs: () => void;
  clearWs: () => void;

  grpcLoading: boolean;
  grpcResult: { data: unknown; duration: number } | null;
  grpcError: string | null;
  invokeGrpc: (opts: { endpoint: string; protoPath: string; service: string; method: string; message: string }) => void;
  clearGrpc: () => void;
}

let grpcRequestId = '';

export const useTransportStore = create<TransportState>((set, get) => {
  onMessage((msg) => {
    switch (msg.type) {
      case 'ws:opened':
        if (msg.requestId === get().wsRequestId) {
          set({ wsConnected: true, wsConnecting: false });
        }
        break;
      case 'ws:message':
        if (msg.requestId === get().wsRequestId) {
          set((s) => ({
            wsLog: [...s.wsLog, { id: crypto.randomUUID(), direction: msg.direction, data: msg.data, time: Date.now() }]
          }));
        }
        break;
      case 'ws:closed':
        if (msg.requestId === get().wsRequestId || get().wsRequestId) {
          set({ wsConnected: false, wsConnecting: false });
        }
        break;
      case 'grpc:result':
        if (msg.requestId === grpcRequestId) {
          set({ grpcLoading: false, grpcResult: msg.error ? null : { data: msg.data, duration: msg.duration }, grpcError: msg.error });
        }
        break;
    }
  });

  return {
    wsRequestId: null,
    wsConnected: false,
    wsConnecting: false,
    wsLog: [],

    connectWs: (url, headers) => {
      const requestId = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      set({ wsRequestId: requestId, wsConnecting: true, wsConnected: false, wsLog: [] });
      send({ type: 'ws:connect', requestId, url, headers });
    },
    sendWs: (payload) => {
      const requestId = get().wsRequestId;
      if (!requestId) return;
      set((s) => ({
        wsLog: [...s.wsLog, { id: crypto.randomUUID(), direction: 'out', data: payload, time: Date.now() }]
      }));
      send({ type: 'ws:send', requestId, payload });
    },
    disconnectWs: () => {
      const requestId = get().wsRequestId;
      if (requestId) send({ type: 'ws:close', requestId });
      set({ wsConnected: false, wsConnecting: false });
    },
    clearWs: () => set({ wsLog: [] }),

    grpcLoading: false,
    grpcResult: null,
    grpcError: null,
    invokeGrpc: (opts) => {
      const requestId = `grpc_${Date.now()}`;
      grpcRequestId = requestId;
      set({ grpcLoading: true, grpcResult: null, grpcError: null });
      send({ type: 'grpc:invoke', requestId, ...opts });
    },
    clearGrpc: () => set({ grpcResult: null, grpcError: null })
  };
});
