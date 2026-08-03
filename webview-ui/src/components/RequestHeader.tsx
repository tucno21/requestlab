import { Settings } from 'lucide-react';
import { HTTP_METHODS, methodColor } from './common';
import type { SerializedRequest } from '@shared/messages';

export interface RequestHeaderProps {
  draft: SerializedRequest | null;
  saving: boolean;
  environmentsList: Array<{ uid: string; name: string }>;
  activeEnvironment: string | null;
  activeCollectionId: string | null;
  update: (patch: Partial<SerializedRequest>) => void;
  saveNow: () => void;
  send: () => void;
  onManageEnv: () => void;
  setActiveEnvironment: (collectionId: string, name: string) => void;
}

/**
 * Full-width toolbar above the editor/response split. Owns the request name,
 * HTTP method, URL, environment selector, environment manager, Save and Send.
 */
export function RequestHeader({
  draft,
  saving,
  environmentsList,
  activeEnvironment,
  activeCollectionId,
  update,
  saveNow,
  send,
  onManageEnv,
  setActiveEnvironment
}: RequestHeaderProps) {
  const input =
    'bg-input-bg text-input-fg border border-input-border rounded-sm px-2 py-1 font-mono outline-none focus:border-focus placeholder:text-input-placeholder disabled:opacity-50';
  const method = draft?.method ?? 'GET';

  return (
    <div className="flex flex-col border-b border-border shrink-0">
      {/* Request name + environment selector */}
      <div className="flex items-center gap-2 px-3 pt-2 pb-1">
        <span className="text-[11px] text-fg-muted uppercase tracking-wide w-14 shrink-0">Name</span>
        <input
          type="text"
          value={draft?.name ?? ''}
          onChange={(e) => draft && update({ name: e.target.value })}
          placeholder={draft ? 'Request name' : 'Select a request to start editing'}
          className={`${input} flex-1 text-xs`}
          spellCheck={false}
          disabled={!draft}
        />
        <select
          value={activeEnvironment ?? ''}
          onChange={(e) => activeCollectionId && setActiveEnvironment(activeCollectionId, e.target.value)}
          disabled={!activeCollectionId}
          title="Active environment"
          className={`${input} text-xs max-w-[140px] shrink-0`}
        >
          <option value="">No environment</option>
          {environmentsList.map((e) => (
            <option key={e.uid} value={e.name}>
              {e.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onManageEnv}
          title="Manage environments"
          className="bg-bg-secondary hover:bg-bg-hover text-fg border border-border rounded-sm px-2 py-1 text-xs shrink-0 flex items-center"
        >
          <Settings size={13} />
        </button>
        <button
          type="button"
          onClick={saveNow}
          title="Save changes"
          disabled={!draft}
          className="bg-bg-secondary hover:bg-bg-hover text-fg border border-border rounded-sm px-3 py-1 text-xs shrink-0 disabled:opacity-50"
        >
          Save
        </button>
        {draft && (
          <span className={`text-[11px] whitespace-nowrap ${saving ? 'text-fg-muted' : 'text-accent'}`}>
            {saving ? 'saving…' : 'saved'}
          </span>
        )}
      </div>

      {/* URL bar */}
      <div className="flex items-center gap-2 px-3 pb-2">
        <select
          value={method}
          onChange={(e) => draft && update({ method: e.target.value })}
          disabled={!draft}
          className={`${input} text-xs font-semibold ${methodColor(method)}`}
        >
          {HTTP_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={draft?.url ?? ''}
          onChange={(e) => draft && update({ url: e.target.value })}
          placeholder="https://api.example.com/users"
          className={`${input} flex-1 text-[13px] min-w-0`}
          spellCheck={false}
          disabled={!draft}
        />
        <button
          type="button"
          onClick={send}
          title="Send request"
          disabled={!draft}
          className="bg-accent hover:bg-accent-hover text-accent-fg rounded-sm px-4 py-1 text-xs font-semibold shrink-0 disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}
