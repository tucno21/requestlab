import { useResponseStore } from '../stores/collection-store';
import { formatBytes, formatDuration, statusColorClass, stringifyBody, detectLanguage } from './common';

export function ResponseViewer() {
  const loading = useResponseStore((s) => s.loading);
  const result = useResponseStore((s) => s.result);
  const error = useResponseStore((s) => s.error);
  const clear = useResponseStore((s) => s.clear);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-fg-muted text-sm">
        <span className="animate-pulse">Sending request…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4 text-center">
        <span className="text-red-400 text-sm font-semibold mb-1">Request failed</span>
        <span className="text-fg-muted text-xs font-mono break-all">{error}</span>
        <button type="button" onClick={clear} className="mt-3 text-xs text-accent hover:underline">
          Clear
        </button>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex-1 flex items-center justify-center text-fg-muted text-sm">
        Response will appear here after sending a request.
      </div>
    );
  }

  const contentType = String(result.headers['content-type'] ?? result.headers['Content-Type'] ?? '');
  const bodyText = stringifyBody(result.data, contentType);
  const language = detectLanguage(contentType);
  const headerEntries = Object.entries(result.headers);
  const tests = result.testResults;

  return (
    <div className="flex flex-col h-full">
      {/* Status bar */}
      <div className="flex items-center gap-4 px-3 py-1.5 border-b border-border bg-bg-secondary text-xs">
        <span className={`font-mono font-bold ${statusColorClass(result.statusCode)}`}>
          {result.statusCode} {result.statusText}
        </span>
        <span className="text-fg-muted">{formatDuration(result.duration)}</span>
        <span className="text-fg-muted">{formatBytes(result.size)}</span>
        {tests && (
          <span className={tests.failed > 0 ? 'text-red-400' : 'text-emerald-400'}>
            ✓ {tests.passed} ✗ {tests.failed}
          </span>
        )}
        <span className="text-fg-subtle ml-auto truncate-fade">{contentType}</span>
      </div>

      {/* Test results */}
      {tests && tests.results.length > 0 && (
        <details className="border-b border-border" open={tests.failed > 0}>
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
      )}

      {/* Body */}
      <div className="flex-1 overflow-auto">
        <pre className="p-3 text-xs font-mono whitespace-pre-wrap break-all text-fg">{bodyText}</pre>
      </div>

      {/* Headers */}
      {headerEntries.length > 0 && (
        <details className="border-t border-border max-h-1/3 overflow-auto" open>
          <summary className="px-3 py-1.5 text-xs text-fg-muted cursor-pointer hover:text-fg bg-bg-secondary">
            Headers ({headerEntries.length})
          </summary>
          <div className="p-2 space-y-0.5">
            {headerEntries.map(([k, v]) => (
              <div key={k} className="flex text-xs font-mono">
                <span className="text-fg-muted min-w-[160px] truncate-fade">{k}:</span>
                <span className="text-fg truncate-fade">{String(v)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      <span className="hidden">{language}</span>
    </div>
  );
}
