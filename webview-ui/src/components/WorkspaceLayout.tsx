import { useEffect, useRef, useState } from 'react';
import { Allotment } from 'allotment';
import 'allotment/dist/style.css';
import { useCollectionStore } from '../stores/collection-store';
import { RequestHeader } from './RequestHeader';
import { RequestEditor } from './RequestEditor';
import { ResponseViewer } from './ResponseViewer';
import { EnvironmentManager } from './EnvironmentManager';
import { paramsToUrl, urlToParams } from '../utils/url-sync';
import type { SerializedRequest } from '@shared/messages';

/**
 * Local mutable copy of the selected request, edited in the UI and auto-saved.
 * Owned here (not in the editor or header) so the full-width toolbar can share
 * the same draft state as the tab panel below it.
 */
function useRequestDraft() {
  const selectedRequest = useCollectionStore((s) => s.selectedRequest);
  const sendCurrentRequest = useCollectionStore((s) => s.sendCurrentRequest);
  const persist = useCollectionStore((s) => s.persistCurrentRequest);
  const activeCollectionId = useCollectionStore((s) => s.activeCollectionId);
  const environmentsList = useCollectionStore((s) => s.environmentsList);
  const activeEnvironment = useCollectionStore((s) => s.activeEnvironment);
  const setActiveEnvironment = useCollectionStore((s) => s.setActiveEnvironment);

  const [draft, setDraft] = useState<SerializedRequest | null>(selectedRequest);
  const [saving, setSaving] = useState(false);
  const [showEnv, setShowEnv] = useState(false);
  const saveTimer = useRef<number | undefined>(undefined);

  // Re-sync draft when the selected request changes.
  if (selectedRequest && draft?.uid !== selectedRequest.uid) {
    setDraft(selectedRequest);
  }

  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  const update = (patch: Partial<SerializedRequest>) => {
    if (!draft) return;
    let next = { ...draft, ...patch };

    // Keep the URL bar and the Params tab in sync:
    //  - editing the URL parses its query string into the params tab;
    //  - editing the params folds the enabled rows back into the URL.
    if (patch.url !== undefined && patch.params === undefined) {
      next = { ...next, params: urlToParams(patch.url) };
    } else if (patch.params !== undefined) {
      next = { ...next, url: paramsToUrl(next.url, next.params) };
    }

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
    if (!draft) return;
    useCollectionStore.setState({ selectedRequest: draft });
    persist();
    setSaving(false);
  };

  const send = () => {
    if (!draft) return;
    useCollectionStore.setState({ selectedRequest: draft });
    persist();
    void sendCurrentRequest();
  };

  return {
    draft,
    update,
    saving,
    saveNow,
    send,
    showEnv,
    setShowEnv,
    environmentsList,
    activeEnvironment,
    setActiveEnvironment,
    activeCollectionId
  };
}

/**
 * Panel workspace: full-width toolbar on top, then a resizable horizontal
 * split. Left pane edits the request, right pane shows the response.
 */
export function WorkspaceLayout() {
  const draftState = useRequestDraft();

  return (
    <div className="flex flex-col h-full w-full min-w-0">
      <RequestHeader {...draftState} onManageEnv={() => draftState.setShowEnv(true)} />

      <div className="flex-1 min-h-0">
        <Allotment defaultSizes={[56, 44]}>
          <Allotment.Pane minSize={340}>
            <div className="h-full overflow-hidden border-r border-border">
              <RequestEditor
                key={draftState.draft?.uid ?? 'empty'}
                draft={draftState.draft}
                update={draftState.update}
              />
            </div>
          </Allotment.Pane>
          <Allotment.Pane minSize={280}>
            <div className="h-full overflow-hidden">
              <ResponseViewer />
            </div>
          </Allotment.Pane>
        </Allotment>
      </div>

      {draftState.showEnv && <EnvironmentManager onClose={() => draftState.setShowEnv(false)} />}
    </div>
  );
}
