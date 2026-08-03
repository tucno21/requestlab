import { useEffect, useState } from 'react';
import { onMessage, pickFile, pickFolder, importCollection } from '../messenger/client';

const input =
  'bg-input-bg text-input-fg border border-input-border rounded-sm px-2 py-1 text-xs outline-none focus:border-focus placeholder:text-input-placeholder w-full';

const FORMATS: Array<{ value: 'postman' | 'openapi' | 'insomnia' | 'requestlab'; label: string; description: string }> = [
  { value: 'requestlab', label: 'RequestLab', description: 'Native .requestlab.json' },
  { value: 'postman', label: 'Postman', description: 'Postman Collection v2.1' },
  { value: 'openapi', label: 'OpenAPI', description: 'OpenAPI 3.0 / Swagger 2' },
  { value: 'insomnia', label: 'Insomnia', description: 'Insomnia v4/v5' }
];

type Destination = 'source' | 'custom' | 'default';

/**
 * Modal to import a collection: choose the format, pick the source file and
 * decide where the collection file will be saved.
 *  - "Same folder as the source file" uses the file's directory.
 *  - "Custom folder" lets you pick any directory.
 *  - "Default storage" (fallback) saves into the default storage location,
 *    exactly like creating a new collection without a path.
 */
export function ImportCollectionModal({ onClose }: { onClose: () => void }) {
  const [format, setFormat] = useState<'postman' | 'openapi' | 'insomnia' | 'requestlab'>('requestlab');
  const [sourcePath, setSourcePath] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [dest, setDest] = useState<Destination>('default');
  const [customDir, setCustomDir] = useState('');

  useEffect(() => {
    const off = onMessage((msg) => {
      if (msg.type === 'pickFile:result' && msg.path) {
        setSourcePath(msg.path);
        setSourceName(msg.fileName ?? msg.path);
        if (dest === 'default') setDest('source');
      } else if (msg.type === 'pickFolder:result' && msg.path) {
        setCustomDir(msg.path);
        setDest('custom');
      }
    });
    return off;
  }, [dest]);

  const save = () => {
    if (!format || !sourcePath.trim()) return;
    let dirPath: string | undefined;
    if (dest === 'source') {
      const idx = Math.max(sourcePath.lastIndexOf('/'), sourcePath.lastIndexOf('\\'));
      if (idx >= 0) dirPath = sourcePath.substring(0, idx);
    } else if (dest === 'custom') {
      dirPath = customDir.trim() || undefined;
    }
    importCollection(format, sourcePath.trim(), dirPath);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/40 flex items-center justify-center" onClick={onClose}>
      <div
        className="bg-panel text-panel-fg border border-border rounded-lg shadow-2xl w-[560px] max-w-[92vw] p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold text-fg mb-1">Import collection</h3>
        <p className="text-[11px] text-fg-muted mb-3">
          Pick the format and source file, then choose where to save the collection.
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] text-fg-muted uppercase tracking-wide mb-1">Format</label>
            <div className="grid grid-cols-2 gap-2">
              {FORMATS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFormat(f.value)}
                  title={f.description}
                  className={`rounded-sm border px-3 py-1.5 text-xs text-left ${
                    format === f.value
                      ? 'border-accent bg-accent/10 text-fg'
                      : 'border-border bg-bg-secondary text-fg-muted hover:bg-bg-hover'
                  }`}
                >
                  <span className="block font-semibold">{f.label}</span>
                  <span className="block text-[10px] opacity-80">{f.description}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-fg-muted uppercase tracking-wide mb-1">Source file</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={sourceName || sourcePath}
                onChange={(e) => {
                  setSourcePath(e.target.value);
                  setSourceName('');
                }}
                placeholder="Select a RequestLab / Postman / OpenAPI / Insomnia file…"
                className={input}
                spellCheck={false}
              />
              <button
                type="button"
                onClick={() => pickFile()}
                title="Browse for a file"
                className="bg-bg-secondary hover:bg-bg-hover text-fg border border-border rounded-sm px-3 py-1 text-xs shrink-0"
              >
                Browse
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-fg-muted uppercase tracking-wide mb-1">
              Where to save the collection
            </label>
            <div className="space-y-1.5">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="dest"
                  checked={dest === 'source'}
                  onChange={() => setDest('source')}
                  className="mt-0.5"
                />
                <span className="text-xs text-fg">
                  Same folder as the source file
                  <span className="block text-[10px] text-fg-muted">Save next to the file you import.</span>
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="dest"
                  checked={dest === 'custom'}
                  onChange={() => setDest('custom')}
                  className="mt-0.5"
                />
                <span className="text-xs text-fg">
                  Choose another folder
                  <span className="block text-[10px] text-fg-muted">Pick any directory on your machine.</span>
                </span>
              </label>
              {dest === 'custom' && (
                <div className="flex items-center gap-2 pl-6">
                  <input
                    type="text"
                    value={customDir}
                    onChange={(e) => setCustomDir(e.target.value)}
                    placeholder="D:\Collections\Imported"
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
              )}
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="dest"
                  checked={dest === 'default'}
                  onChange={() => setDest('default')}
                  className="mt-0.5"
                />
                <span className="text-xs text-fg">
                  Default storage location
                  <span className="block text-[10px] text-fg-muted">
                    The same place new collections go (e.g. .requestlab in your workspace).
                  </span>
                </span>
              </label>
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
            disabled={!sourcePath.trim()}
            title={sourcePath.trim() ? 'Import collection' : 'Select a source file first'}
            className="bg-accent hover:bg-accent-hover text-accent-fg rounded-sm px-4 py-1 text-xs font-semibold disabled:opacity-50"
          >
            Import
          </button>
        </div>
      </div>
    </div>
  );
}
