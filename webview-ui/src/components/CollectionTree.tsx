import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Folder, FolderOpen, Layers, MoreVertical, Pencil, Plus, Upload, X } from 'lucide-react';
import type { CollectionItem, RequestLabCollection } from '@shared/store/schema';
import { useCollectionStore } from '../stores/collection-store';
import { methodColor } from './common';
import { NewCollectionModal } from './NewCollectionModal';
import { ImportCollectionModal } from './ImportCollectionModal';
import * as messenger from '../messenger/client';

function FolderIcon({ open }: { open: boolean }) {
  const Icon = open ? FolderOpen : Folder;
  return <Icon size={13} className="mr-1 text-fg-muted shrink-0" strokeWidth={1.8} />;
}

function NodeIcon({ node, expanded }: { node: CollectionItem; expanded?: boolean }) {
  if (node.type === 'folder') {
    return <FolderIcon open={!!expanded} />;
  }
  return (
    <span className={`mr-1 text-[10px] font-mono font-semibold ${methodColor(node.request.method)}`}>
      {node.request.method.slice(0, 4)}
    </span>
  );
}

interface MenuTarget {
  x: number;
  y: number;
  kind: 'request' | 'folder' | 'collection';
  collectionId: string;
  node?: CollectionItem;
}

/** Clamp the floating menu inside the webview viewport. */
function clampPosition(x: number, y: number): { x: number; y: number } {
  const w = Math.max(180, window.innerWidth);
  const h = Math.max(140, window.innerHeight);
  return {
    x: Math.max(8, Math.min(x, w - 180)),
    y: Math.max(8, Math.min(y, h - 140))
  };
}

function ContextMenu({ target, onRename, onClose }: { target: MenuTarget; onRename: () => void; onClose: () => void }) {
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
    };
  }, [onClose]);

  const items: Array<{ label: string; danger?: boolean; run: () => void }> = [];

  if (target.kind === 'request') {
    items.push({ label: 'Rename', run: () => onRename() });
    items.push({ label: 'Delete', danger: true, run: () => messenger.deleteNode(target.collectionId, target.node!.uid) });
  } else if (target.kind === 'folder') {
    items.push({ label: 'New Request', run: () => messenger.newRequest(target.collectionId, target.node!.uid) });
    items.push({ label: 'New Folder', run: () => messenger.newFolder(target.collectionId, target.node!.uid) });
    items.push({ label: 'Rename', run: () => onRename() });
    items.push({ label: 'Delete', danger: true, run: () => messenger.deleteNode(target.collectionId, target.node!.uid) });
  } else {
    items.push({ label: 'New Request', run: () => messenger.newRequest(target.collectionId) });
    items.push({ label: 'New Folder', run: () => messenger.newFolder(target.collectionId) });
    items.push({ label: 'Rename', run: () => onRename() });
    items.push({ label: 'Export to Postman', run: () => messenger.openExportDialog(target.collectionId) });
    items.push({ label: 'Close (keep file)', run: () => messenger.hideCollection(target.collectionId) });
    items.push({ label: 'Delete Collection', danger: true, run: () => messenger.deleteCollection(target.collectionId) });
  }

  return (
    <div
      className="fixed z-[9999] min-w-[180px] py-1 bg-panel border border-border rounded-md shadow-lg"
      style={{ left: target.x, top: target.y, zIndex: 9999 }}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
            item.run();
          }}
          className={`w-full text-left px-3 py-1.5 text-[13px] hover:bg-bg-hover ${
            item.danger ? 'text-red-400' : 'text-panel-fg'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

interface EditingState {
  collectionId: string;
  nodeId: string | null; // null => collection name
  value: string;
}

function RenameInput({
  initial,
  onCommit,
  onCancel
}: {
  initial: string;
  onCommit: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <input
      autoFocus
      type="text"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onCommit(value.trim());
        else if (e.key === 'Escape') onCancel();
      }}
      onBlur={() => onCommit(value.trim())}
      className="flex-1 min-w-0 bg-input-bg text-input-fg border border-focus rounded-sm px-1 py-0 text-[13px] font-mono outline-none"
    />
  );
}

function TreeItem({
  node,
  collectionId,
  depth,
  selectedId,
  editing,
  openMenu,
  startEdit,
  expanded,
  toggleExpand
}: {
  node: CollectionItem;
  collectionId: string;
  depth: number;
  selectedId: string | null;
  editing: EditingState | null;
  openMenu: (e: React.MouseEvent, target: Omit<MenuTarget, 'x' | 'y'>) => void;
  startEdit: (collectionId: string, nodeId: string) => void;
  expanded: Set<string>;
  toggleExpand: (uid: string) => void;
}) {
  const selectNode = useCollectionStore((s) => s.selectNode);
  const isSelected = node.uid === selectedId;
  const isRequest = node.type === 'http-request' || node.type === 'graphql-request';
  const isFolder = node.type === 'folder';
  const isExpanded = expanded.has(node.uid);
  const isEditing = editing !== null && editing.collectionId === collectionId && editing.nodeId === node.uid;

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (isEditing) return;
          if (isFolder) {
            toggleExpand(node.uid);
            return;
          }
          selectNode(collectionId, node.uid);
          messenger.openRequest(collectionId, node.uid);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          openMenu(e, { kind: isRequest ? 'request' : 'folder', collectionId, node });
        }}
        className={`group w-full text-left flex items-center px-2 py-[3px] rounded-sm cursor-pointer ${
          isSelected ? 'bg-bg-active text-list-active' : 'hover:bg-bg-hover'
        }`}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        title={node.name}
      >
        {isEditing ? (
          <RenameInput
            initial={node.name}
            onCommit={(name) => {
              if (name && name !== node.name) messenger.renameNodeInline(collectionId, node.uid, name);
              startEdit(collectionId, node.uid);
            }}
            onCancel={() => startEdit(collectionId, node.uid)}
          />
        ) : (
          <>
            {isFolder && (
              <ChevronRight
                size={12}
                className="mr-0.5 text-fg-muted shrink-0 transition-transform"
                style={{ transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}
              />
            )}
            <NodeIcon node={node} expanded={isExpanded} />
            <span className="truncate-fade text-[13px] flex-1">{node.name}</span>
            <div className="hidden group-hover:flex items-center gap-1">
              {isFolder && (
                <button
                  type="button"
                  title="New request in this folder"
                  onClick={(e) => {
                    e.stopPropagation();
                    messenger.newRequest(collectionId, node.uid);
                  }}
                  className="text-fg-subtle hover:text-accent text-sm leading-none"
                >
                  +
                </button>
              )}
              {isRequest && (
                <button
                  type="button"
                  title="Rename"
                  onClick={(e) => {
                    e.stopPropagation();
                    startEdit(collectionId, node.uid);
                  }}
                  className="text-fg-subtle hover:text-accent flex items-center"
                >
                  <Pencil size={12} />
                </button>
              )}
              <button
                type="button"
                title="Delete"
                onClick={(e) => {
                  e.stopPropagation();
                  messenger.deleteNode(collectionId, node.uid);
                }}
                className="text-fg-subtle hover:text-red-400 flex items-center"
              >
                <X size={13} />
              </button>
            </div>
          </>
        )}
      </div>
      {isFolder && isExpanded && node.items.length > 0 && (
        <div>
          {node.items.map((child) => (
            <TreeItem
              key={child.uid}
              node={child}
              collectionId={collectionId}
              depth={depth + 1}
              selectedId={selectedId}
              editing={editing}
              openMenu={openMenu}
              startEdit={startEdit}
              expanded={expanded}
              toggleExpand={toggleExpand}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ToolbarButton({ onClick, title, children }: { onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="flex items-center gap-1 px-2 py-1 text-[11px] rounded-sm border border-border-subtle hover:bg-bg-hover hover:border-border text-fg-muted hover:text-fg"
    >
      {children}
    </button>
  );
}

export function CollectionTree() {
  const collections = useCollectionStore((s) => s.collections);
  const selectedId = useCollectionStore((s) => s.selectedNodeId);
  const pendingRename = useCollectionStore((s) => s.pendingRename);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [showNewCollection, setShowNewCollection] = useState(false);
  const [showImportCollection, setShowImportCollection] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggleExpand = (uid: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  // When the host creates a folder (or any node) with startRename, focus an
  // inline rename input on it immediately.
  useEffect(() => {
    if (pendingRename) {
      setEditing({ collectionId: pendingRename.collectionId, nodeId: pendingRename.nodeId, value: '' });
      useCollectionStore.setState({ pendingRename: null });
    }
  }, [pendingRename]);

  const openMenu = (e: React.MouseEvent, target: Omit<MenuTarget, 'x' | 'y'>) => {
    setMenu({ ...clampPosition(e.clientX, e.clientY), ...target });
  };

  const openMenuAt = (x: number, y: number, target: Omit<MenuTarget, 'x' | 'y'>) => {
    setMenu({ ...clampPosition(x, y), ...target });
  };

  const startEdit = (collectionId: string, nodeId: string | null) => {
    setMenu(null);
    if (editing && editing.collectionId === collectionId && editing.nodeId === nodeId) {
      setEditing(null); // toggle off (cancel)
    } else {
      setEditing({ collectionId, nodeId, value: '' });
    }
  };

  const commitCollectionEdit = (name: string) => {
    if (!editing) return;
    if (name && name.trim()) messenger.renameCollectionInline(editing.collectionId, name.trim());
    setEditing(null);
  };

  const grouped = useMemo(() => collections, [collections]);

  return (
    <div className="flex flex-col h-full overflow-hidden relative">
      {/* Global toolbar */}
      <div className="flex items-center gap-1 px-2 py-2 border-b border-border bg-bg-secondary">
        <ToolbarButton onClick={() => setShowNewCollection(true)} title="New collection">
          <span className="text-accent">+</span> Collection
        </ToolbarButton>
        <ToolbarButton onClick={() => setShowImportCollection(true)} title="Import (Postman, OpenAPI, Insomnia)">
          Import
        </ToolbarButton>
      </div>

      <div className="px-3 py-1 text-[11px] uppercase tracking-wide text-fg-muted border-b border-border-subtle">
        Collections
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {!grouped.length ? (
          <div className="p-3 text-fg-muted text-xs leading-relaxed">
            No collections yet. Use the buttons above to create or import one.
          </div>
        ) : (
          grouped.map((collection: RequestLabCollection) => {
            const isExpanded = expanded.has(collection.uid);
            return (
              <div key={collection.uid} className="mb-1">
                <div
                  className="group flex items-center px-2 py-1 rounded-sm cursor-pointer hover:bg-bg-hover"
                  onClick={() => toggleExpand(collection.uid)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openMenu(e, { kind: 'collection', collectionId: collection.uid });
                  }}
                >
                  <ChevronRight
                    size={12}
                    className="text-fg-muted mr-1 shrink-0 transition-transform"
                    style={{ transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}
                  />
                  <Layers size={13} className="text-fg-muted mr-1 shrink-0" />
                  {editing && editing.collectionId === collection.uid && editing.nodeId === null ? (
                    <RenameInput
                      initial={collection.name}
                      onCommit={commitCollectionEdit}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <span className="truncate-fade text-[13px] font-semibold text-fg flex-1">{collection.name}</span>
                  )}
                  <div className="hidden group-hover:flex items-center gap-0.5">
                    <button
                      type="button"
                      title="New request"
                      onClick={(e) => {
                        e.stopPropagation();
                        messenger.newRequest(collection.uid);
                      }}
                      className="px-1 text-fg-subtle hover:text-accent flex items-center"
                    >
                      <Plus size={13} />
                    </button>
                    <button
                      type="button"
                      title="Export to Postman"
                      onClick={(e) => {
                        e.stopPropagation();
                        messenger.openExportDialog(collection.uid);
                      }}
                      className="px-1 text-fg-subtle hover:text-accent flex items-center"
                    >
                      <Upload size={13} />
                    </button>
                  </div>
                  <button
                    type="button"
                    title="More actions"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                      openMenuAt(rect.left, rect.bottom + 4, { kind: 'collection', collectionId: collection.uid });
                    }}
                    className="px-1 text-fg-subtle hover:text-accent flex items-center"
                  >
                    <MoreVertical size={14} />
                  </button>
                </div>
                {isExpanded &&
                  collection.items.map((node) => (
                    <TreeItem
                      key={node.uid}
                      node={node}
                      collectionId={collection.uid}
                      depth={1}
                      selectedId={selectedId}
                      editing={editing}
                      openMenu={openMenu}
                      startEdit={startEdit}
                      expanded={expanded}
                      toggleExpand={toggleExpand}
                    />
                  ))}
              </div>
            );
          })
        )}
      </div>

      {menu &&
        createPortal(
          <ContextMenu
            target={menu}
            onRename={() => startEdit(menu.collectionId, menu.node?.uid ?? null)}
            onClose={() => setMenu(null)}
          />,
          document.body
        )}

      {showNewCollection && <NewCollectionModal onClose={() => setShowNewCollection(false)} />}
      {showImportCollection && <ImportCollectionModal onClose={() => setShowImportCollection(false)} />}
    </div>
  );
}
