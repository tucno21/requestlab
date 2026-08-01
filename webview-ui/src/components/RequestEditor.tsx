import { useEffect, useRef, useState } from 'react';
import { useCollectionStore } from '../stores/collection-store';
import { HTTP_METHODS, methodColor } from './common';
import type { SerializedRequest } from '@shared/messages';
import type { RequestBody } from '@shared/store/schema';

type Tab = 'params' | 'headers' | 'body' | 'auth' | 'tests';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'params', label: 'Params' },
  { id: 'headers', label: 'Headers' },
  { id: 'body', label: 'Body' },
  { id: 'auth', label: 'Auth' },
  { id: 'tests', label: 'Tests' }
];

const BODY_MODES: Array<{ id: RequestBody['mode']; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'json', label: 'JSON' },
  { id: 'text', label: 'Text' },
  { id: 'xml', label: 'XML' },
  { id: 'form', label: 'Form-urlencoded' },
  { id: 'multipartForm', label: 'Multipart' },
  { id: 'raw', label: 'Raw' }
];

/** Editable key/value rows (headers, params, form fields, …). */
function KeyValueEditor({
  rows,
  onChange
}: {
  rows: Array<{ key: string; value: string; enabled: boolean }>;
  onChange: (rows: Array<{ key: string; value: string; enabled: boolean }>) => void;
}) {
  const addRow = () => onChange([...rows, { key: '', value: '', enabled: true }]);
  const updateRow = (i: number, patch: Partial<{ key: string; value: string; enabled: boolean }>) =>
    onChange(rows.map((h, idx) => (idx === i ? { ...h, ...patch } : h)));
  const removeRow = (i: number) => onChange(rows.filter((_, idx) => idx !== i));

  if (!rows.length) {
    return (
      <div>
        <button type="button" onClick={addRow} className="text-xs text-accent hover:underline">
          + Add row
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={r.enabled}
            onChange={(e) => updateRow(i, { enabled: e.target.checked })}
            className="accent-accent"
          />
          <input
            value={r.key}
            onChange={(e) => updateRow(i, { key: e.target.value })}
            placeholder="key"
            className="flex-1 bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus"
          />
          <input
            value={r.value}
            onChange={(e) => updateRow(i, { value: e.target.value })}
            placeholder="value"
            className="flex-1 bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus"
          />
          <button type="button" onClick={() => removeRow(i)} className="text-fg-subtle hover:text-red-400 px-1" title="Remove">
            ✕
          </button>
        </div>
      ))}
      <button type="button" onClick={addRow} className="text-xs text-accent hover:underline">
        + Add row
      </button>
    </div>
  );
}

function BodyEditor({ body, onChange }: { body: RequestBody; onChange: (b: RequestBody) => void }) {
  const setMode = (mode: RequestBody['mode']) => onChange({ ...body, mode });
  const mode = body?.mode ?? 'none';

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        {BODY_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`px-2 py-0.5 text-[11px] rounded-sm border ${
              mode === m.id
                ? 'bg-bg-active border-border text-list-active'
                : 'border-border-subtle text-fg-muted hover:text-fg'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'none' && <p className="text-xs text-fg-muted">No body.</p>}

      {mode === 'form' && (
        <KeyValueEditor
          rows={(body.formUrlEncoded ?? []).map((f) => ({ key: f.key, value: f.value, enabled: f.enabled }))}
          onChange={(rows) =>
            onChange({
              ...body,
              mode: 'form',
              formUrlEncoded: rows.map((r) => ({ uid: crypto.randomUUID(), ...r }))
            })
          }
        />
      )}

      {mode === 'multipartForm' && (
        <KeyValueEditor
          rows={(body.multipartForm ?? []).map((f) => ({ key: f.key, value: f.value, enabled: f.enabled }))}
          onChange={(rows) =>
            onChange({
              ...body,
              mode: 'multipartForm',
              multipartForm: rows.map((r) => ({ uid: crypto.randomUUID(), ...r, type: 'text' as const }))
            })
          }
        />
      )}

      {mode === 'json' && (
        <textarea
          value={body.json ?? ''}
          onChange={(e) => onChange({ ...body, mode: 'json', json: e.target.value })}
          placeholder='{ "hello": "world" }'
          spellCheck={false}
          className="w-full h-40 bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus placeholder:text-input-placeholder resize-y"
        />
      )}

      {mode === 'text' && (
        <textarea
          value={body.text ?? ''}
          onChange={(e) => onChange({ ...body, mode: 'text', text: e.target.value })}
          spellCheck={false}
          className="w-full h-40 bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus resize-y"
        />
      )}

      {mode === 'xml' && (
        <textarea
          value={body.xml ?? ''}
          onChange={(e) => onChange({ ...body, mode: 'xml', xml: e.target.value })}
          spellCheck={false}
          className="w-full h-40 bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus resize-y"
        />
      )}

      {mode === 'raw' && (
        <textarea
          value={body.raw ?? ''}
          onChange={(e) => onChange({ ...body, mode: 'raw', raw: e.target.value })}
          spellCheck={false}
          className="w-full h-40 bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus resize-y"
        />
      )}
    </div>
  );
}

function AuthEditor({ request, onChange }: { request: SerializedRequest; onChange: (r: SerializedRequest) => void }) {
  const auth = request.auth ?? { mode: 'none' as const };
  const mode = auth.mode ?? 'none';

  const setMode = (m: NonNullable<SerializedRequest['auth']>['mode']) =>
    onChange({ ...request, auth: { mode: m } });

  const text = (label: string, value: string, set: (v: string) => void) => (
    <label className="block">
      <span className="text-[11px] text-fg-muted">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => set(e.target.value)}
        spellCheck={false}
        className="w-full bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus mt-0.5"
      />
    </label>
  );

  return (
    <div className="space-y-3 max-w-md">
      <div className="flex items-center gap-1">
        {(['none', 'basic', 'bearer', 'apikey', 'digest', 'awsv4', 'oauth1', 'oauth2'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`px-2 py-0.5 text-[11px] rounded-sm border capitalize ${
              mode === m ? 'bg-bg-active border-border text-list-active' : 'border-border-subtle text-fg-muted hover:text-fg'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      {mode === 'none' && <p className="text-xs text-fg-muted">No authentication.</p>}

      {mode === 'basic' && (
        <>
          {text('Username', auth.basic?.username ?? '', (v) =>
            onChange({ ...request, auth: { mode, basic: { username: v, password: auth.basic?.password ?? '' } } }))}
          {text('Password', auth.basic?.password ?? '', (v) =>
            onChange({ ...request, auth: { mode, basic: { username: auth.basic?.username ?? '', password: v } } }))}
        </>
      )}

      {mode === 'bearer' && (
        <>
          {text('Token', auth.bearer?.token ?? '', (v) =>
            onChange({ ...request, auth: { mode, bearer: { token: v, prefix: auth.bearer?.prefix ?? '' } } }))}
          {text('Prefix (optional)', auth.bearer?.prefix ?? '', (v) =>
            onChange({ ...request, auth: { mode, bearer: { token: auth.bearer?.token ?? '', prefix: v } } }))}
        </>
      )}

      {mode === 'apikey' && (
        <>
          {text('Key', auth.apikey?.key ?? '', (v) =>
            onChange({
              ...request,
              auth: { mode, apikey: { key: v, value: auth.apikey?.value ?? '', addTo: auth.apikey?.addTo ?? 'header' } }
            }))}
          {text('Value', auth.apikey?.value ?? '', (v) =>
            onChange({
              ...request,
              auth: { mode, apikey: { key: auth.apikey?.key ?? '', value: v, addTo: auth.apikey?.addTo ?? 'header' } }
            }))}
          <label className="block">
            <span className="text-[11px] text-fg-muted">Add to</span>
            <select
              value={auth.apikey?.addTo ?? 'header'}
              onChange={(e) =>
                onChange({
                  ...request,
                  auth: {
                    mode,
                    apikey: { key: auth.apikey?.key ?? '', value: auth.apikey?.value ?? '', addTo: e.target.value as 'header' | 'query' }
                  }
                })
              }
              className="w-full bg-input-bg border border-input-border rounded-sm px-2 py-1 text-xs outline-none focus:border-focus mt-0.5"
            >
              <option value="header">Header</option>
              <option value="query">Query param</option>
            </select>
          </label>
        </>
      )}

      {mode === 'digest' && (
        <>
          {text('Username', auth.digest?.username ?? '', (v) =>
            onChange({ ...request, auth: { mode, digest: { username: v, password: auth.digest?.password ?? '' } } }))}
          {text('Password', auth.digest?.password ?? '', (v) =>
            onChange({ ...request, auth: { mode, digest: { username: auth.digest?.username ?? '', password: v } } }))}
        </>
      )}

      {(mode === 'awsv4' || mode === 'oauth1' || mode === 'oauth2') && (
        <p className="text-xs text-fg-muted">
          {mode === 'awsv4' ? 'AWS Signature v4' : mode === 'oauth1' ? 'OAuth 1.0' : 'OAuth 2.0'} — full editor coming soon.
        </p>
      )}
    </div>
  );
}

/** Local mutable copy of the selected request, edited in the UI, auto-saved. */
export function RequestEditor() {
  const selectedRequest = useCollectionStore((s) => s.selectedRequest);
  const sendCurrentRequest = useCollectionStore((s) => s.sendCurrentRequest);
  const persist = useCollectionStore((s) => s.persistCurrentRequest);

  const [draft, setDraft] = useState<SerializedRequest | null>(selectedRequest);
  const [tab, setTab] = useState<Tab>('params');
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef<number | undefined>(undefined);

  // Re-sync draft when the selected request changes.
  if (selectedRequest && draft?.uid !== selectedRequest.uid) {
    setDraft(selectedRequest);
    setTab('params');
  }

  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  if (!draft) {
    return (
      <div className="flex-1 flex items-center justify-center text-fg-muted text-sm">
        Select a request from the sidebar, or create a new one.
      </div>
    );
  }

  const update = (patch: Partial<SerializedRequest>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    // Keep the store in sync so Send uses the latest, and auto-save (debounced).
    useCollectionStore.setState({ selectedRequest: next });
    setSaving(true);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      persist();
      setSaving(false);
    }, 500);
  };

  const saveNow = () => {
    useCollectionStore.setState({ selectedRequest: draft });
    persist();
    setSaving(false);
  };

  const send = () => {
    useCollectionStore.setState({ selectedRequest: draft });
    persist();
    void sendCurrentRequest();
  };

  const input = 'bg-input-bg text-input-fg border border-input-border rounded-sm px-2 py-1 font-mono outline-none focus:border-focus placeholder:text-input-placeholder';

  return (
    <div className="flex flex-col h-full">
      {/* URL bar */}
      <div className="flex items-center gap-2 p-2 border-b border-border">
        <select
          value={draft.method}
          onChange={(e) => update({ method: e.target.value })}
          className={`${input} text-xs font-semibold ${methodColor(draft.method)}`}
        >
          {HTTP_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={draft.url}
          onChange={(e) => update({ url: e.target.value })}
          placeholder="https://api.example.com/users"
          className={`${input} flex-1 text-[13px]`}
          spellCheck={false}
        />
        <span className={`text-[11px] ${saving ? 'text-fg-muted' : 'text-accent'}`}>
          {saving ? 'saving…' : 'saved'}
        </span>
        <button
          type="button"
          onClick={saveNow}
          title="Save changes"
          className="bg-bg-secondary hover:bg-bg-hover text-fg border border-border rounded-sm px-3 py-1 text-xs"
        >
          Save
        </button>
        <button
          type="button"
          onClick={send}
          className="bg-accent hover:bg-accent-hover text-accent-fg rounded-sm px-4 py-1 text-xs font-semibold"
        >
          Send
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border bg-bg-secondary">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs border-r border-border ${
              tab === t.id ? 'text-list-active bg-bg-active' : 'text-fg-muted hover:text-fg'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-3">
        {tab === 'params' && (
          <div className="space-y-2">
            <div className="text-[11px] text-fg-muted">Query params ({draft.params.length})</div>
            <KeyValueEditor
              rows={draft.params.map((p) => ({ key: p.key, value: p.value, enabled: p.enabled }))}
              onChange={(rows) => update({ params: rows })}
            />
          </div>
        )}

        {tab === 'headers' && (
          <div className="space-y-2">
            <div className="text-[11px] text-fg-muted">Headers ({draft.headers.length})</div>
            <KeyValueEditor
              rows={draft.headers.map((h) => ({ key: h.key, value: h.value, enabled: h.enabled }))}
              onChange={(rows) => update({ headers: rows })}
            />
          </div>
        )}

        {tab === 'body' && <BodyEditor body={draft.body} onChange={(b) => update({ body: b })} />}

        {tab === 'auth' && <AuthEditor request={draft} onChange={update} />}

        {tab === 'tests' && (
          <p className="text-xs text-fg-muted">Test scripts arrive in a later phase.</p>
        )}
      </div>
    </div>
  );
}
