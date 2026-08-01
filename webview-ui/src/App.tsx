import { useEffect } from 'react';
import { Allotment } from 'allotment';
import 'allotment/dist/style.css';
import { useCollectionStore } from './stores/collection-store';
import { CollectionTree } from './components/CollectionTree';
import { RequestEditor } from './components/RequestEditor';
import { ResponseViewer } from './components/ResponseViewer';
import { send } from './messenger/client';

declare global {
  interface Window {
    __REQUESTLAB_TARGET?: 'sidebar' | 'panel';
  }
}

/**
 * One Vite bundle, two surfaces (Thunder Client model):
 *  - SIDEBAR (activity bar): the collection tree with toolbar + context menu.
 *  - PANEL (editor area): request editor on top, response below.
 * The host injects `window.__REQUESTLAB_TARGET` before the bundle loads.
 */
export default function App() {
  const init = useCollectionStore((s) => s.init);

  useEffect(() => {
    init();
    // Tell the host the panel finished mounting so buffered pushes (e.g. the
    // first `loadRequest`) can be delivered instead of dropped.
    if (window.__REQUESTLAB_TARGET === 'panel') {
      send({ type: 'panel:ready' });
    }
  }, [init]);

  const target = window.__REQUESTLAB_TARGET === 'sidebar' ? 'sidebar' : 'panel';

  if (target === 'sidebar') {
    return (
      <div className="flex flex-col h-full w-full">
        <CollectionTree />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full">
      <Allotment vertical>
        <Allotment.Pane preferredSize="55%" minSize={200}>
          <div className="h-full overflow-hidden">
            <RequestEditor />
          </div>
        </Allotment.Pane>
        <Allotment.Pane preferredSize="45%" minSize={120}>
          <div className="h-full overflow-hidden border-t border-border">
            <ResponseViewer />
          </div>
        </Allotment.Pane>
      </Allotment>
    </div>
  );
}
