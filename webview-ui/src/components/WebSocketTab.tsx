import { useRef, useState } from 'react';
import { useTransportStore } from '../stores/transports-store';

/** WebSocket client tab (works independently of the HTTP request). */
export function WebSocketTab() {
  const { wsConnected, wsConnecting, wsLog, connectWs, sendWs, disconnectWs, clearWs } = useTransportStore();
  const [url, setUrl] = useState('');
  const [payload, setPayload] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  const toggle = () => {
    if (wsConnected || wsConnecting) disconnectWs();
    else if (url.trim()) connectWs(url.trim());
  };

  const send = () => {
    if (!payload.trim()) return;
    sendWs(payload);
    setPayload('');
  };

  const input = 'bg-input-bg text-input-fg border border-input-border rounded-sm px-2 py-1 font-mono outline-none focus:border-focus placeholder:text-input-placeholder';

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="wss://echo.websocket.org"
          className={`${input} flex-1 text-xs`}
          spellCheck={false}
          onKeyDown={(e) => e.key === 'Enter' && toggle()}
        />
        <button
          type="button"
          onClick={toggle}
          disabled={!url.trim()}
          className={`rounded-sm px-3 py-1 text-xs font-semibold disabled:opacity-50 ${
            wsConnected ? 'bg-bg-hover text-fg border border-border' : 'bg-accent hover:bg-accent-hover text-accent-fg'
          }`}
        >
          {wsConnecting ? 'Connecting…' : wsConnected ? 'Disconnect' : 'Connect'}
        </button>
        <button type="button" onClick={clearWs} title="Clear log" className="text-xs text-fg-subtle hover:text-fg px-1">
          Clear
        </button>
      </div>

      <div
        ref={logRef}
        className="flex-1 overflow-auto my-2 border border-border-subtle rounded-sm p-2 space-y-1 bg-bg-secondary"
      >
        {!wsLog.length && (
          <div className="text-xs text-fg-muted">
            {wsConnected ? 'Connected. Send a message below.' : 'Connect to a WebSocket to start.'}
          </div>
        )}
        {wsLog.map((e) => (
          <div key={e.id} className="flex items-start gap-2 text-xs font-mono">
            <span className={e.direction === 'in' ? 'text-emerald-400' : 'text-blue-400'}>
              {e.direction === 'in' ? '‹' : '›'}
            </span>
            <span className="text-fg whitespace-pre-wrap break-all flex-1">{e.data}</span>
            <span className="text-fg-subtle text-[10px]">{new Date(e.time).toLocaleTimeString()}</span>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={payload}
          onChange={(e) => setPayload(e.target.value)}
          placeholder="Message to send"
          className={`${input} flex-1 text-xs`}
          spellCheck={false}
          onKeyDown={(e) => e.key === 'Enter' && send()}
        />
        <button
          type="button"
          onClick={send}
          disabled={!wsConnected}
          className="bg-accent hover:bg-accent-hover text-accent-fg rounded-sm px-3 py-1 text-xs font-semibold disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}
