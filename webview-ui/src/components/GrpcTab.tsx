import { useState } from 'react';
import { useTransportStore } from '../stores/transports-store';
import { MonacoEditor } from './MonacoEditor';

/** Unary gRPC client tab (local .proto file + JSON message). */
export function GrpcTab() {
  const { grpcLoading, grpcResult, grpcError, invokeGrpc, clearGrpc } = useTransportStore();
  const [endpoint, setEndpoint] = useState('');
  const [protoPath, setProtoPath] = useState('');
  const [service, setService] = useState('');
  const [method, setMethod] = useState('');
  const [message, setMessage] = useState('');

  const invoke = () => {
    if (!endpoint.trim() || !protoPath.trim() || !service.trim() || !method.trim()) return;
    invokeGrpc({
      endpoint: endpoint.trim(),
      protoPath: protoPath.trim(),
      service: service.trim(),
      method: method.trim(),
      message
    });
  };

  const input = 'bg-input-bg text-input-fg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus placeholder:text-input-placeholder';
  const label = 'block';
  const field = (l: string, value: string, set: (v: string) => void, ph: string) => (
    <label className={label}>
      <span className="text-[11px] text-fg-muted">{l}</span>
      <input type="text" value={value} onChange={(e) => set(e.target.value)} placeholder={ph} className={`${input} w-full mt-0.5`} spellCheck={false} />
    </label>
  );

  return (
    <div className="flex flex-col h-full overflow-auto space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {field('Endpoint', endpoint, setEndpoint, 'host:port')}
        {field('Proto file (absolute path)', protoPath, setProtoPath, 'C:\\path\\to\\service.proto')}
        {field('Service', service, setService, 'greet.Greeter')}
        {field('Method', method, setMethod, 'sayHello')}
      </div>

      <div>
        <span className="text-[11px] text-fg-muted">Message (JSON)</span>
        <MonacoEditor language="json" height={140} value={message} onChange={setMessage} />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={invoke}
          disabled={grpcLoading}
          className="bg-accent hover:bg-accent-hover text-accent-fg rounded-sm px-4 py-1 text-xs font-semibold disabled:opacity-50"
        >
          {grpcLoading ? 'Invoking…' : 'Invoke'}
        </button>
        <button type="button" onClick={clearGrpc} className="text-xs text-fg-subtle hover:text-fg px-1">
          Clear
        </button>
      </div>

      {grpcError && (
        <div className="text-xs text-red-400 font-mono whitespace-pre-wrap break-all border border-red-900/50 rounded-sm p-2">
          {grpcError}
        </div>
      )}

      {grpcResult && (
        <div>
          <div className="text-[11px] text-fg-muted">Response ({grpcResult.duration} ms)</div>
          <pre className="p-2 text-xs font-mono whitespace-pre-wrap break-all text-fg bg-bg-secondary border border-border-subtle rounded-sm max-h-48 overflow-auto">
            {JSON.stringify(grpcResult.data, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
