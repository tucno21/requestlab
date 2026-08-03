import { useEffect, useState } from 'react';
import { onMessage, newCollection, pickFolder } from '../messenger/client';

const input =
  'bg-input-bg text-input-fg border border-input-border rounded-sm px-2 py-1 text-xs outline-none focus:border-focus placeholder:text-input-placeholder w-full';

/**
 * Modal to create a new collection: a name and an optional directory where the
 * collection file will be saved. Empty path = the default storage location.
 */
export function NewCollectionModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [dirPath, setDirPath] = useState('');

  useEffect(() => {
    const off = onMessage((msg) => {
      if (msg.type === 'pickFolder:result' && msg.path) setDirPath(msg.path);
    });
    return off;
  }, []);

  const save = () => {
    newCollection(name.trim() || undefined, dirPath.trim() || undefined);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/40 flex items-center justify-center" onClick={onClose}>
      <div
        className="bg-panel text-panel-fg border border-border rounded-lg shadow-2xl w-[520px] max-w-[92vw] p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold text-fg mb-1">New collection</h3>
        <p className="text-[11px] text-fg-muted mb-3">Choose a name and, optionally, where to save the collection file.</p>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] text-fg-muted uppercase tracking-wide mb-1">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Collection"
              className={input}
              autoFocus
              spellCheck={false}
            />
          </div>

          <div>
            <label className="block text-[11px] text-fg-muted uppercase tracking-wide mb-1">
              Path (optional — leave empty to use the default storage location)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={dirPath}
                onChange={(e) => setDirPath(e.target.value)}
                placeholder="D:\Collections\MyApi"
                className={input}
                spellCheck={false}
              />
              <button
                type="button"
                onClick={() => pickFolder()}
                title="Browse for a folder"
                className="bg-bg-secondary hover:bg-bg-hover text-fg border border-border rounded-sm px-3 py-1 text-xs shrink-0"
              >
                Browse
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-fg-muted hover:text-fg border border-border rounded-sm px-3 py-1"
          >
            Cancel
          </button>
          <div className="flex-1" />
          <button
            type="button"
            onClick={save}
            disabled={!name.trim()}
            title={name.trim() ? 'Create collection' : 'Enter a name first'}
            className="bg-accent hover:bg-accent-hover text-accent-fg rounded-sm px-4 py-1 text-xs font-semibold disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
