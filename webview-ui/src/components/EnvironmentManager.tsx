import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { KeyValue } from '@shared/store/schema';
import { useCollectionStore } from '../stores/collection-store';

interface LocalEnv {
  uid: string;
  name: string;
  variables: KeyValue[];
  isNew: boolean;
}

function EnvRow({ env, isActive, onActive, onChange, onDelete }: {
  env: LocalEnv;
  isActive: boolean;
  onActive: () => void;
  onChange: (patch: Partial<LocalEnv>) => void;
  onDelete: () => void;
}) {
  const updateVar = (i: number, patch: Partial<KeyValue>) => {
    const variables = env.variables.map((v, idx) => (idx === i ? { ...v, ...patch } : v));
    onChange({ variables });
  };
  return (
    <div className="border border-border rounded-md p-2 space-y-1">
      <div className="flex items-center gap-2">
        <input
          type="radio"
          checked={isActive}
          onChange={onActive}
          title="Use this environment"
          className="accent-accent"
        />
        <input
          type="text"
          value={env.name}
          onChange={(e) => onChange({ name: e.target.value })}
          className="flex-1 bg-input-bg border border-input-border rounded-sm px-2 py-1 text-xs outline-none focus:border-focus"
        />
        <button
          type="button"
          title="Delete environment"
          onClick={onDelete}
          className="text-fg-subtle hover:text-red-400 px-1 flex items-center"
        >
          <X size={13} />
        </button>
      </div>
      {env.variables.map((v, i) => (
        <div key={v.uid} className="flex items-center gap-1 pl-5">
          <input
            type="checkbox"
            checked={v.enabled}
            onChange={(e) => updateVar(i, { enabled: e.target.checked })}
            className="accent-accent"
          />
          <input
            value={v.key}
            onChange={(e) => updateVar(i, { key: e.target.value })}
            placeholder="var"
            className="flex-1 bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus"
          />
          <input
            value={v.value}
            onChange={(e) => updateVar(i, { value: e.target.value })}
            placeholder="value"
            className="flex-1 bg-input-bg border border-input-border rounded-sm px-2 py-1 font-mono text-xs outline-none focus:border-focus"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange({ variables: [...env.variables, { uid: crypto.randomUUID(), key: '', value: '', enabled: true }] })}
        className="text-xs text-accent hover:underline pl-5"
      >
        + Add variable
      </button>
    </div>
  );
}

/** Modal to manage environments for the active collection. */
export function EnvironmentManager({ onClose }: { onClose: () => void }) {
  const activeCollectionId = useCollectionStore((s) => s.activeCollectionId);
  const activeEnvironment = useCollectionStore((s) => s.activeEnvironment);
  const environmentsList = useCollectionStore((s) => s.environmentsList);
  const setActiveEnvironment = useCollectionStore((s) => s.setActiveEnvironment);
  const createEnvironment = useCollectionStore((s) => s.createEnvironment);
  const updateEnvironment = useCollectionStore((s) => s.updateEnvironment);
  const deleteEnvironment = useCollectionStore((s) => s.deleteEnvironment);

  const initial = useMemo(
    () =>
      environmentsList.map((e): LocalEnv => ({
        uid: e.uid,
        name: e.name,
        variables: e.variables.map((v) => ({ ...v })),
        isNew: false
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCollectionId]
  );
  const [envs, setEnvs] = useState<LocalEnv[]>(initial);
  const [saved, setSaved] = useState(false);

  if (!activeCollectionId) {
    return (
      <Overlay onClose={onClose}>
        <p className="text-fg-muted text-sm">Open a request to manage its collection environments.</p>
      </Overlay>
    );
  }

  const updateEnv = (uid: string, patch: Partial<LocalEnv>) =>
    setEnvs((list) => list.map((e) => (e.uid === uid ? { ...e, ...patch } : e)));

  const addEnv = () =>
    setEnvs((list) => [...list, { uid: crypto.randomUUID(), name: 'New Environment', variables: [], isNew: true }]);

  const removeEnv = (uid: string) => setEnvs((list) => list.filter((e) => e.uid !== uid));

  const saveAll = () => {
    for (const env of envs) {
      if (env.isNew) createEnvironment(activeCollectionId, env.name);
      else updateEnvironment(activeCollectionId, env.uid, { name: env.name, variables: env.variables });
    }
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1500);
  };

  const deletePersisted = (uid: string) => {
    deleteEnvironment(activeCollectionId, uid);
    removeEnv(uid);
  };

  return (
    <Overlay onClose={onClose}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-fg">Environments</h3>
        <span className="text-[11px] text-fg-muted">Use {'{{var}}'} in requests; the active environment is injected at send time.</span>
      </div>
      <div className="space-y-2 max-h-[45vh] overflow-auto pr-1">
        {!envs.length && <p className="text-fg-muted text-xs">No environments yet. Add one to define variables.</p>}
        {envs.map((env) => (
          <EnvRow
            key={env.uid}
            env={env}
            isActive={activeEnvironment === env.name}
            onActive={() => setActiveEnvironment(activeCollectionId, env.name)}
            onChange={(patch) => updateEnv(env.uid, patch)}
            onDelete={() => (env.isNew ? removeEnv(env.uid) : deletePersisted(env.uid))}
          />
        ))}
      </div>
      <div className="flex items-center gap-2 mt-3">
        <button
          type="button"
          onClick={addEnv}
          className="text-xs text-accent hover:underline"
        >
          + New environment
        </button>
        <div className="flex-1" />
        {saved && <span className="text-[11px] text-accent">Saved</span>}
        <button
          type="button"
          onClick={saveAll}
          className="bg-accent hover:bg-accent-hover text-accent-fg rounded-sm px-3 py-1 text-xs font-semibold"
        >
          Save changes
        </button>
      </div>
    </Overlay>
  );
}

function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/40 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="bg-panel text-panel-fg border border-border rounded-lg shadow-2xl w-[520px] max-w-[92vw] p-4"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
