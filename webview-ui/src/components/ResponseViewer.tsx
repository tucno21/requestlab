import { useEffect, useRef, useState } from 'react';
import { useCollectionStore, useResponseStore } from '../stores/collection-store';
import { formatBytes, formatDuration, statusColorClass, stringifyBody, detectLanguage, methodColor } from './common';
import { MonacoEditor } from './MonacoEditor';
import { CODEGEN_LANGUAGES, generateTypes, type CodegenLanguage } from '../utils/codegen';
import type { SerializedRequest, ResponseTimings } from '@shared/messages';

type ResponseTab = 'response' | 'headers' | 'cookies' | 'timeline' | 'raw' | 'snippet';

const TABS: Array<{ id: ResponseTab; label: string }> = [
  { id: 'response', label: 'Response' },
  { id: 'headers', label: 'Headers' },
  { id: 'cookies', label: 'Cookies' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'raw', label: 'Raw' },
  { id: 'snippet', label: 'Snippet' }
];

interface Cookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  expires?: string;
  maxAge?: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
}

/** Pull the `Set-Cookie` values (Node keeps them as an array; string as fallback). */
function extractSetCookie(headers: Record<string, unknown>): string[] {
  const raw = headers['set-cookie'] ?? headers['Set-Cookie'];
  if (!raw) return [];
  return (Array.isArray(raw) ? raw : [raw]).map(String);
}

function parseCookie(str: string): Cookie | null {
  const parts = str.split(';');
  const first = parts.shift()?.trim();
  if (!first) return null;
  const eq = first.indexOf('=');
  if (eq < 0) return null;
  const cookie: Cookie = { name: first.slice(0, eq).trim(), value: first.slice(eq + 1).trim() };
  for (const p of parts) {
    const sep = p.trim().indexOf('=');
    const key = (sep < 0 ? p.trim() : p.slice(0, sep).trim()).toLowerCase();
    const val = sep < 0 ? '' : p.slice(sep + 1).trim();
    switch (key) {
      case 'domain': cookie.domain = val; break;
      case 'path': cookie.path = val; break;
      case 'expires': cookie.expires = val; break;
      case 'max-age': cookie.maxAge = val; break;
      case 'samesite': cookie.sameSite = val; break;
      case 'httponly': cookie.httpOnly = true; break;
      case 'secure': cookie.secure = true; break;
    }
  }
  return cookie;
}

function parseCookies(headers: Record<string, unknown>): Cookie[] {
  return extractSetCookie(headers).map(parseCookie).filter((c): c is Cookie => c !== null);
}

const TIMELINE_PHASES: Array<{ key: keyof ResponseTimings; label: string }> = [
  { key: 'dns', label: 'DNS lookup' },
  { key: 'connect', label: 'Connecting' },
  { key: 'ssl', label: 'TLS handshake' },
  { key: 'send', label: 'Sending request' },
  { key: 'wait', label: 'Waiting (TTFB)' },
  { key: 'download', label: 'Downloading' }
];

/**
 * Right-hand response panel (Postman / Bruno / Insomnia style). Always visible;
 * an empty, ready-to-receive state is shown before any request is sent.
 */
export function ResponseViewer() {
  const [tab, setTab] = useState<ResponseTab>('response');
  const [snippetLang, setSnippetLang] = useState<CodegenLanguage>('typescript');
  const loading = useResponseStore((s) => s.loading);
  const result = useResponseStore((s) => s.result);
  const error = useResponseStore((s) => s.error);
  const clear = useResponseStore((s) => s.clear);
  const request = useCollectionStore((s) => s.selectedRequest);

  // Clear the previous response when switching to a different request.
  const lastRequestUid = useRef<string | null>(null);
  useEffect(() => {
    const uid = request?.uid ?? null;
    if (uid !== lastRequestUid.current) {
      clear();
      lastRequestUid.current = uid;
    }
  }, [request?.uid, clear]);

  const headerEntries = result ? Object.entries(result.headers) : [];
  const cookies = result ? parseCookies(result.headers) : [];
  const timings = result?.timings;
  const tests = result?.testResults;
  const contentType = result ? String(result.headers['content-type'] ?? result.headers['Content-Type'] ?? '') : '';
  const bodyText = result ? stringifyBody(result.data, contentType) : '';
  const bodyLanguage = result ? detectLanguage(contentType) : 'plaintext';
  const raw = result?.raw ?? '';
  const snippetCode = result ? generateTypes(result.data, snippetLang) : null;

  const copyActiveTab = () => {
    if (!result) return;
    const text =
      tab === 'headers'
        ? headerEntries.map(([k, v]) => `${k}: ${String(v)}`).join('\n')
        : tab === 'cookies'
          ? cookies.map((c) => `${c.name}=${c.value}`).join('\n')
          : tab === 'timeline'
            ? TIMELINE_PHASES.map((p) => `${p.label}: ${timings?.[p.key] != null ? `${timings[p.key]} ms` : '—'}`).join('\n')
            : tab === 'raw'
              ? raw
              : tab === 'snippet'
                ? snippetCode ?? ''
                : bodyText;
    if (navigator.clipboard) void navigator.clipboard.writeText(text);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Tabs */}
      <div className="flex border-b border-border bg-bg-secondary shrink-0 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs border-r border-border whitespace-nowrap ${
              tab === t.id ? 'text-list-active bg-bg-active' : 'text-fg-muted hover:text-fg'
            }`}
          >
            {t.label}
            {t.id === 'headers' && result && headerEntries.length > 0 && (
              <span className="ml-1.5 text-[10px] text-fg-subtle">{headerEntries.length}</span>
            )}
            {t.id === 'cookies' && result && cookies.length > 0 && (
              <span className="ml-1.5 text-[10px] text-fg-subtle">{cookies.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Status / context bar */}
      <div className="flex items-center gap-3 px-3 py-1.5 border-b border-border bg-bg-secondary shrink-0">
        {result ? (
          <>
            <span className={`font-mono font-bold text-xs ${statusColorClass(result.statusCode)}`}>
              {result.statusCode} {result.statusText}
            </span>
            <span className="text-fg-muted text-xs whitespace-nowrap">{formatDuration(result.duration)}</span>
            <span className="text-fg-muted text-xs whitespace-nowrap">{formatBytes(result.size)}</span>
            {tests && (
              <span className={`text-xs whitespace-nowrap ${tests.failed > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                ✓ {tests.passed} ✗ {tests.failed}
              </span>
            )}
            <div className="flex-1 min-w-0" />
            <span className="text-fg-subtle text-[11px] truncate-fade shrink-0 max-w-[160px]">
              {contentType || 'no content-type'}
            </span>
            <button
              type="button"
              onClick={copyActiveTab}
              title={`Copy ${TABS.find((t) => t.id === tab)?.label ?? ''} content`}
              className="text-xs text-fg-muted hover:text-fg border border-border rounded-sm px-2 py-1 shrink-0"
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
        {!result ? (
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
          ) : (
            <EmptyResponse request={request} />
          )
        ) : tab === 'response' ? (
          <ResponseBody language={bodyLanguage} bodyText={bodyText} tests={tests} />
        ) : tab === 'headers' ? (
          headerEntries.length > 0 ? (
            <HeadersList entries={headerEntries} />
          ) : (
            <TabEmpty title="No response headers" hint="The response did not include any headers." />
          )
        ) : tab === 'cookies' ? (
          cookies.length > 0 ? (
            <CookiesList cookies={cookies} />
          ) : (
            <TabEmpty title="No cookies" hint="No Set-Cookie headers were received in this response." />
          )
        ) : tab === 'timeline' ? (
          <TimelineView timings={timings} />
        ) : tab === 'snippet' ? (
          snippetCode != null ? (
            <SnippetView code={snippetCode} language={snippetLang} onLanguageChange={setSnippetLang} />
          ) : (
            <TabEmpty title="Not a JSON response" hint="Generate types from an object or array in a JSON response body." />
          )
        ) : raw ? (
          <div className="h-full min-h-0">
            <MonacoEditor language="plaintext" value={raw} onChange={() => {}} height="100%" readOnly />
          </div>
        ) : (
          <TabEmpty title="No raw data" hint="There is nothing to show in raw form." />
        )}
      </div>
    </div>
  );
}

/* ------------------------------- tab bodies ------------------------------- */

function ResponseBody({
  language,
  bodyText,
  tests
}: {
  language: string;
  bodyText: string;
  tests: { passed: number; failed: number; results: Array<{ name: string; passed: boolean; error?: string }> } | undefined;
}) {
  return (
    <div className="flex flex-col h-full min-h-0">
      {tests && tests.results.length > 0 && (
        <div className="border-b border-border shrink-0">
          <details open={tests.failed > 0}>
            <summary className="px-3 py-1.5 text-xs text-fg-muted cursor-pointer hover:text-fg bg-bg-secondary">
              Tests ({tests.passed} passed, {tests.failed} failed)
            </summary>
            <div className="p-2 space-y-1 max-h-40 overflow-auto">
              {tests.results.map((t, i) => (
                <div key={i} className="flex items-center gap-2 text-xs font-mono">
                  <span className={t.passed ? 'text-emerald-400' : 'text-red-400'}>{t.passed ? '✓' : '✗'}</span>
                  <span className="text-fg truncate-fade flex-1">{t.name}</span>
                  {!t.passed && t.error && <span className="text-red-400 text-[11px] truncate-fade">{t.error}</span>}
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
      <div className="flex-1 min-h-0">
        <MonacoEditor language={language} value={bodyText} onChange={() => {}} height="100%" readOnly />
      </div>
    </div>
  );
}

function HeadersList({ entries }: { entries: Array<[string, unknown]> }) {
  return (
    <div className="h-full overflow-auto p-3">
      <div className="font-mono text-xs">
        {entries.map(([k, v]) => (
          <div key={k} className="flex gap-3 py-1.5 border-b border-border-subtle last:border-b-0">
            <span className="text-fg-muted min-w-[200px] shrink-0 break-all">{k}</span>
            <span className="text-fg break-all">{String(v)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CookiesList({ cookies }: { cookies: Cookie[] }) {
  const cols = ['Name', 'Value', 'Domain', 'Path', 'Expires', 'HttpOnly', 'Secure', 'SameSite'];
  return (
    <div className="h-full overflow-auto p-3">
      <table className="w-full text-xs font-mono border-collapse">
        <thead>
          <tr className="text-left text-fg-muted border-b border-border">
            {cols.map((c) => (
              <th key={c} className="py-1.5 pr-4 font-medium whitespace-nowrap">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cookies.map((c, i) => (
            <tr key={i} className="border-b border-border-subtle last:border-b-0 align-top">
              <td className="py-1.5 pr-4 text-fg font-semibold whitespace-nowrap">{c.name}</td>
              <td className="py-1.5 pr-4 text-fg break-all">{c.value}</td>
              <td className="py-1.5 pr-4 text-fg-muted break-all">{c.domain ?? '—'}</td>
              <td className="py-1.5 pr-4 text-fg-muted break-all">{c.path ?? '—'}</td>
              <td className="py-1.5 pr-4 text-fg-muted break-all">{c.expires ?? (c.maxAge ? `Max-Age ${c.maxAge}` : '—')}</td>
              <td className="py-1.5 pr-4 text-fg-muted">{c.httpOnly ? '✓' : '—'}</td>
              <td className="py-1.5 pr-4 text-fg-muted">{c.secure ? '✓' : '—'}</td>
              <td className="py-1.5 pr-4 text-fg-muted whitespace-nowrap">{c.sameSite ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TimelineView({ timings }: { timings: ResponseTimings | undefined }) {
  const total = timings?.total ?? 0;
  const hasData = timings != null && TIMELINE_PHASES.some((p) => timings[p.key] != null);

  if (!hasData) {
    return <TabEmpty title="No timing data" hint="Timing breakdown is not available for this response." />;
  }

  const max = Math.max(
    total,
    ...TIMELINE_PHASES.map((p) => timings![p.key] ?? 0)
  );

  return (
    <div className="h-full overflow-auto p-4 space-y-3">
      {TIMELINE_PHASES.map((p) => {
        const ms = timings[p.key];
        const pct = ms != null && max > 0 ? Math.max(2, Math.round((ms / max) * 100)) : 0;
        return (
          <div key={p.key} className="flex items-center gap-3">
            <span className="text-xs text-fg-muted w-32 shrink-0">{p.label}</span>
            <div className="flex-1 h-1.5 rounded-full bg-bg-secondary overflow-hidden">
              {ms != null && <div className="h-full rounded-full bg-accent/70" style={{ width: `${pct}%` }} />}
            </div>
            <span className="text-xs font-mono text-fg w-20 text-right shrink-0">
              {ms != null ? formatDuration(ms) : '—'}
            </span>
          </div>
        );
      })}
      <div className="flex items-center gap-3 pt-2 border-t border-border-subtle">
        <span className="text-xs font-medium text-fg w-32 shrink-0">Total</span>
        <div className="flex-1" />
        <span className="text-xs font-mono text-fg w-20 text-right shrink-0">{formatDuration(total)}</span>
      </div>
    </div>
  );
}

/* ------------------------------ snippet tab ------------------------------ */

function SnippetView({
  code,
  language,
  onLanguageChange
}: {
  code: string;
  language: CodegenLanguage;
  onLanguageChange: (l: CodegenLanguage) => void;
}) {
  const monacoLang = CODEGEN_LANGUAGES.find((l) => l.id === language)?.monaco ?? 'plaintext';
  const copy = () => {
    if (navigator.clipboard) void navigator.clipboard.writeText(code);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-bg-secondary shrink-0">
        <span className="text-[11px] text-fg-muted">Language</span>
        <select
          value={language}
          onChange={(e) => onLanguageChange(e.target.value as CodegenLanguage)}
          className="bg-input-bg text-input-fg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus"
        >
          {CODEGEN_LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
        <div className="flex-1" />
        <button
          type="button"
          onClick={copy}
          title="Copy generated code"
          className="text-xs text-fg-muted hover:text-fg border border-border rounded-sm px-2 py-1 shrink-0"
        >
          Copy
        </button>
      </div>
      <div className="flex-1 min-h-0">
        <MonacoEditor language={monacoLang} value={code} onChange={() => {}} height="100%" readOnly />
      </div>
    </div>
  );
}

/* ------------------------------ empty states ------------------------------ */

/** Full-panel empty state shown before the first response arrives. */
function EmptyResponse({ request }: { request: SerializedRequest | null }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 px-8 text-center">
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
          Send the request and the response body, headers, cookies, timing and raw data will appear here instantly.
        </p>
      </div>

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

/** Per-tab empty state for a tab that has no data to show. */
function TabEmpty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-2.5 text-center px-6">
      <div className="w-11 h-11 rounded-xl border border-border bg-bg-secondary flex items-center justify-center text-fg-subtle text-lg">
        ◔
      </div>
      <p className="text-fg text-sm font-medium">{title}</p>
      <p className="text-fg-muted text-xs max-w-xs leading-relaxed">{hint}</p>
    </div>
  );
}
