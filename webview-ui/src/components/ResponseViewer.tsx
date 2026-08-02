import { useState } from 'react';
import { useCollectionStore, useResponseStore } from '../stores/collection-store';
import { formatBytes, formatDuration, statusColorClass, stringifyBody, detectLanguage, methodColor } from './common';
import { MonacoEditor } from './MonacoEditor';
import type { SerializedRequest } from '@shared/messages';

type ResponseTab = 'response' | 'headers';

/**
 * Right-hand response panel (Thunder Client / Bruno style). Always visible:
 * an empty, ready-to-receive state is shown before any request is sent.
 * Two tabs switch between the response body and the response headers.
 */
export function ResponseViewer() {
  const [tab, setTab] = useState<ResponseTab>('response');
  const loading = useResponseStore((s) => s.loading);
  const result = useResponseStore((s) => s.result);
  const error = useResponseStore((s) => s.error);
  const clear = useResponseStore((s) => s.clear);
  const request = useCollectionStore((s) => s.selectedRequest);

  const headerEntries = result ? Object.entries(result.headers) : [];
  const tests = result?.testResults;
  const contentType = result ? String(result.headers['content-type'] ?? result.headers['Content-Type'] ?? '') : '';
  const bodyText = result ? stringifyBody(result.data, contentType) : '';
  const language = result ? detectLanguage(contentType) : 'plaintext';

  const copyBody = () => {
    if (result && navigator.clipboard) void navigator.clipboard.writeText(bodyText);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Tabs */}
      <div className="flex items-center gap-1 px-2 border-b border-border bg-bg-secondary shrink-0">
        {(['response', 'headers'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-xs border-b-2 -mb-px transition-colors ${
              tab === t ? 'border-accent text-list-active' : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            {t === 'response' ? 'Response' : 'Headers'}
            {t === 'headers' && result && (
              <span className="ml-1.5 text-[10px] text-fg-subtle">{headerEntries.length}</span>
            )}
          </button>
        ))}
        <span className="ml-auto pr-2 text-[10px] text-fg-subtle uppercase tracking-wide">Response</span>
      </div>

      {/* Status / context bar */}
      <div className="flex items-center gap-3 px-3 py-1.5 border-b border-border bg-bg-secondary shrink-0">
        {result ? (
          <>
            <span className={`font-mono font-bold text-xs ${statusColorClass(result.statusCode)}`}>
              {result.statusCode} {result.statusText}
            </span>
            <span className="text-fg-muted text-xs">{formatDuration(result.duration)}</span>
            <span className="text-fg-muted text-xs">{formatBytes(result.size)}</span>
            {tests && (
              <span className={`text-xs ${tests.failed > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                ✓ {tests.passed} ✗ {tests.failed}
              </span>
            )}
            <span className="text-fg-subtle text-[11px] ml-auto truncate-fade">{contentType || 'no content-type'}</span>
            <button
              type="button"
              onClick={copyBody}
              title="Copy response body"
              className="text-xs text-fg-muted hover:text-fg border border-border rounded-sm px-2 py-0.5"
            >
              Copy
            </button>
          </>
        ) : (
          <>
            <span className="text-fg-muted text-xs">No request sent yet</span>
            {request && (
              <span className="text-fg-subtle text-[11px] ml-auto font-mono truncate-fade">
                {request.method} {request.url}
              </span>
            )}
          </>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {tab === 'response' ? (
          loading ? (
            <div className="h-full flex items-center justify-center text-fg-muted text-sm">
              <span className="animate-pulse">Sending request…</span>
            </div>
          ) : error ? (
            <div className="h-full flex flex-col items-center justify-center p-4 text-center">
              <span className="text-red-400 text-sm font-semibold mb-1">Request failed</span>
              <span className="text-fg-muted text-xs font-mono break-all max-w-full">{error}</span>
              <button type="button" onClick={clear} className="mt-3 text-xs text-accent hover:underline">
                Clear
              </button>
            </div>
          ) : result ? (
            <>
              {tests && tests.results.length > 0 && (
                <div className="border-b border-border shrink-0">
                  <details open={tests.failed > 0}>
                    <summary className="px-3 py-1.5 text-xs text-fg-muted cursor-pointer hover:text-fg bg-bg-secondary">
                      Tests ({tests.passed} passed, {tests.failed} failed)
                    </summary>
                    <div className="p-2 space-y-1 max-h-40 overflow-auto">
                      {tests.results.map((t, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs font-mono">
                          <span className={t.passed ? 'text-emerald-400' : 'text-red-400'}>
                            {t.passed ? '✓' : '✗'}
                          </span>
                          <span className="text-fg truncate-fade flex-1">{t.name}</span>
                          {!t.passed && t.error && <span className="text-red-400 text-[11px] truncate-fade">{t.error}</span>}
                        </div>
                      ))}
                    </div>
                  </details>
                </div>
              )}
              <div className="h-full min-h-0">
                <MonacoEditor language={language} value={bodyText} onChange={() => {}} height="100%" readOnly />
              </div>
            </>
          ) : (
            <EmptyResponse request={request} />
          )
        ) : (
          <div className="h-full overflow-auto p-3">
            {headerEntries.length > 0 ? (
              <div className="font-mono text-xs">
                {headerEntries.map(([k, v]) => (
                  <div key={k} className="flex gap-3 py-1.5 border-b border-border-subtle last:border-b-0">
                    <span className="text-fg-muted min-w-[200px] shrink-0 break-all">{k}</span>
                    <span className="text-fg break-all">{String(v)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-fg-muted text-xs">
                {result ? 'No headers in the response.' : 'Send a request to see its response headers.'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Empty state shown before the first response arrives. */
function EmptyResponse({ request }: { request: SerializedRequest | null }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 px-8 text-center">
      {/* Icon */}
      <div className="relative">
        <div className="w-16 h-16 rounded-2xl border border-border bg-bg-secondary flex items-center justify-center">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-fg-subtle"
          >
            <path d="M14 3v4a1 1 0 0 0 1 1h4" />
            <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z" />
            <path d="M9 13h6M9 17h4" />
          </svg>
        </div>
        <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 ring-2 ring-bg" />
      </div>

      <div>
        <p className="text-fg text-base font-semibold">Ready for your response</p>
        <p className="text-fg-muted text-xs mt-1.5 max-w-sm leading-relaxed">
          Send the request and the response body, headers and test results will appear here instantly.
        </p>
      </div>

      {/* Status placeholders */}
      <div className="flex items-center gap-2 text-[11px] font-mono">
        <span className="px-2.5 py-1 rounded-md border border-border bg-bg-secondary text-fg-muted">Status —</span>
        <span className="px-2.5 py-1 rounded-md border border-border bg-bg-secondary text-fg-muted">Time —</span>
        <span className="px-2.5 py-1 rounded-md border border-border bg-bg-secondary text-fg-muted">Size —</span>
      </div>

      {request && (
        <div className="flex items-center gap-2 max-w-full px-3 py-1.5 rounded-md border border-border bg-bg-secondary">
          <span className={`text-[11px] font-mono font-bold ${methodColor(request.method)}`}>{request.method}</span>
          <span className="text-[11px] font-mono text-fg-muted truncate-fade max-w-[280px]">
            {request.url || 'your endpoint'}
          </span>
        </div>
      )}
    </div>
  );
}
