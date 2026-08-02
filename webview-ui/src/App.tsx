import { useEffect } from 'react';
import { useCollectionStore } from './stores/collection-store';
import { CollectionTree } from './components/CollectionTree';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { send } from './messenger/client';

declare global {
  interface Window {
    __REQUESTLAB_TARGET?: 'sidebar' | 'panel';
  }
}

/**
 * One Vite bundle, two surfaces (Thunder Client model):
 *  - SIDEBAR (activity bar): the collection tree with toolbar + context menu.
 *  - PANEL (editor area): full-width request toolbar, then a horizontal split
 *    with the request editor on the left and the response on the right.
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

  return <WorkspaceLayout />;
}
