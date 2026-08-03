import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { existsSync } from 'node:fs';
import * as vscode from 'vscode';
import {
  COLLECTION_FORMAT,
  createEmptyCollection,
  cryptoRandom,
  isFolder,
  isRequest,
  type CollectionItem,
  type Environment,
  type FolderItem,
  type HttpRequestDef,
  type RequestLabCollection
} from './schema';

/**
 * Persists collections to `.requestlab.json` files.
 *
 * Storage root resolution order:
 *   1. `requestlab.storagePath` setting (if set and absolute)
 *   2. `<workspace>/.requestlab/` if a workspace folder is open
 *   3. `context.globalStorageUri` fallback (so the extension still works with
 *      no workspace open)
 */
export class CollectionStore {
  private collections = new Map<string, RequestLabCollection>();
  private filePaths = new Map<string, string>();
  /** Collections saved to a user-chosen directory (outside the storage root). */
  private customPaths = new Map<string, string>();
  /** Absolute paths of collection files that are hidden (unloaded but kept on disk). */
  private hiddenPaths = new Set<string>();
  private storageRoot: string;
  private loaded = false;

  constructor(private readonly context: vscode.ExtensionContext) {
    this.storageRoot = this.resolveStorageRoot();
  }

  /** Lazily loads all `.requestlab.json` files from the storage root (plus any custom-path collections). */
  async load(): Promise<RequestLabCollection[]> {
    this.loaded = true;
    this.collections.clear();
    this.filePaths.clear();
    this.customPaths.clear();
    this.hiddenPaths.clear();
    await this.readHiddenPaths();

    await fs.mkdir(this.storageRoot, { recursive: true });
    const files = new Set<string>(await this.readDirDeep(this.storageRoot));
    for (const f of await this.readCustomPaths()) files.add(f);

    for (const file of files) {
      if (this.hiddenPaths.has(file)) continue;
      try {
        const raw = await fs.readFile(file, 'utf8');
        const parsed = JSON.parse(raw) as RequestLabCollection;
        if (parsed?.format !== COLLECTION_FORMAT) continue;
        this.normalize(parsed);
        const id = parsed.uid;
        this.collections.set(id, parsed);
        this.filePaths.set(id, file);
      } catch (err) {
        console.error(`[RequestLab] failed to parse ${file}:`, err);
      }
    }
    return this.list();
  }

  list(): RequestLabCollection[] {
    return Array.from(this.collections.values());
  }

  get(id: string): RequestLabCollection | undefined {
    return this.collections.get(id);
  }

  async create(name: string, dirPath?: string): Promise<RequestLabCollection> {
    const collection = createEmptyCollection(name);
    const dir = dirPath && dirPath.trim() ? dirPath.trim() : '';
    const fileName = `${slug(name)}.${cryptoRandom().slice(0, 6)}.requestlab.json`;
    const file = dir ? path.join(dir, fileName) : path.join(this.storageRoot, fileName);
    this.collections.set(collection.uid, collection);
    this.filePaths.set(collection.uid, file);
    if (dir) {
      this.customPaths.set(collection.uid, file);
      await this.saveCustomPaths();
    }
    await this.persist(collection.uid);
    return collection;
  }

  async save(collection: RequestLabCollection): Promise<void> {
    this.normalize(collection);
    this.collections.set(collection.uid, collection);
    await this.persist(collection.uid);
  }

  /** Deep insert/replace a node inside a collection tree. */
  upsertNode(collectionId: string, parentId: string | null, node: CollectionItem): RequestLabCollection | null {
    const collection = this.collections.get(collectionId);
    if (!collection) return null;

    if (parentId == null) {
      collection.items.push(node);
    } else {
      const parent = this.findNode(collection, parentId);
      if (parent && isFolder(parent)) {
        parent.items.push(node);
      } else {
        collection.items.push(node);
      }
    }
    void this.persist(collectionId);
    return collection;
  }

  updateNode(collectionId: string, nodeId: string, patch: Partial<CollectionItem>): RequestLabCollection | null {
    const collection = this.collections.get(collectionId);
    if (!collection) return null;
    const node = this.findNode(collection, nodeId);
    if (!node) return null;
    const { request, ...rest } = patch as Partial<CollectionItem> & { request?: Partial<HttpRequestDef> };
    Object.assign(node, rest);
    // Deep-merge the request definition so fields the webview does not edit
    // (vars, assertions, …) survive a save.
    if (request && isRequest(node)) {
      Object.assign(node.request, request);
    }
    void this.persist(collectionId);
    return collection;
  }

  deleteNode(collectionId: string, nodeId: string): RequestLabCollection | null {
    const collection = this.collections.get(collectionId);
    if (!collection) return null;
    this.removeFromTree(collection.items, nodeId);
    void this.persist(collectionId);
    return collection;
  }

  duplicateNode(collectionId: string, nodeId: string): CollectionItem | null {
    const collection = this.collections.get(collectionId);
    if (!collection) return null;
    const node = this.findNode(collection, nodeId);
    if (!node) return null;
    const clone = this.deepCloneNode(node);
    const parent = this.findParent(collection, nodeId);
    const siblings = parent ? parent.items : collection.items;
    const idx = siblings.findIndex((n) => n.uid === nodeId);
    siblings.splice(idx + 1, 0, clone);
    void this.persist(collectionId);
    return clone;
  }

  async createEnvironment(collectionId: string, name: string): Promise<Environment | null> {
    const collection = this.collections.get(collectionId);
    if (!collection) return null;
    collection.environments = collection.environments ?? [];
    const env: Environment = { uid: cryptoRandom(), name, variables: [] };
    collection.environments.push(env);
    await this.persist(collectionId);
    return env;
  }

  async updateEnvironment(
    collectionId: string,
    environmentUid: string,
    patch: Partial<Pick<Environment, 'name' | 'variables'>>
  ): Promise<void> {
    const collection = this.collections.get(collectionId);
    const env = collection?.environments?.find((e) => e.uid === environmentUid);
    if (!collection || !env) return;
    Object.assign(env, patch);
    await this.persist(collectionId);
  }

  async deleteEnvironment(collectionId: string, environmentUid: string): Promise<void> {
    const collection = this.collections.get(collectionId);
    if (!collection) return;
    const env = collection.environments?.find((e) => e.uid === environmentUid);
    collection.environments = (collection.environments ?? []).filter((e) => e.uid !== environmentUid);
    if (env && collection.activeEnvironment === env.name) {
      collection.activeEnvironment = collection.environments[0]?.name;
    }
    await this.persist(collectionId);
  }

  /** Merge variables written by scripts (`rl.setVar`) into an environment. */
  async upsertEnvironmentVariables(
    collectionId: string,
    environmentUid: string,
    vars: Record<string, string>
  ): Promise<void> {
    const collection = this.collections.get(collectionId);
    const env = collection?.environments?.find((e) => e.uid === environmentUid);
    if (!collection || !env) return;
    for (const [key, value] of Object.entries(vars)) {
      const existing = env.variables.find((v) => v.key === key);
      if (existing) {
        existing.value = value;
      } else {
        env.variables.push({ uid: cryptoRandom(), key, value, enabled: true });
      }
    }
    await this.persist(collectionId);
  }

  /** Delete a collection (removes the persisted file too). */
  async deleteCollection(collectionId: string): Promise<void> {
    const file = this.filePaths.get(collectionId);
    this.collections.delete(collectionId);
    this.filePaths.delete(collectionId);
    const wasCustom = this.customPaths.delete(collectionId);
    if (file) await fs.rm(file, { force: true });
    if (wasCustom) await this.saveCustomPaths();
  }

  /**
   * Hide a collection: unloads it from the sidebar but KEEPS the file on disk.
   * The file path is remembered so it is not listed again on reload. The user
   * must import the file again to bring the collection back.
   */
  async hideCollection(collectionId: string): Promise<void> {
    const file = this.filePaths.get(collectionId);
    this.collections.delete(collectionId);
    this.filePaths.delete(collectionId);
    this.customPaths.delete(collectionId);
    if (file) {
      this.hiddenPaths.add(file);
      await this.saveHiddenPaths();
    }
  }

  /** Rename a collection in place (keeps its persisted file). */
  async renameCollection(collectionId: string, name: string): Promise<void> {
    const collection = this.collections.get(collectionId);
    if (!collection) return;
    collection.name = name;
    await this.persist(collectionId);
  }

  /** Import an already-built collection object into storage. */
  async importCollection(collection: RequestLabCollection, name?: string, dirPath?: string): Promise<RequestLabCollection> {    this.normalize(collection);
    if (name) collection.name = name;
    const dir = dirPath && dirPath.trim() ? dirPath.trim() : '';
    const fileName = `${slug(collection.name)}.${cryptoRandom().slice(0, 6)}.requestlab.json`;
    const file = dir ? path.join(dir, fileName) : path.join(this.storageRoot, fileName);
    this.collections.set(collection.uid, collection);
    this.filePaths.set(collection.uid, file);
    if (dir) {
      this.customPaths.set(collection.uid, file);
      await this.saveCustomPaths();
    }
    await this.persist(collection.uid);
    return collection;
  }

  getStorageRoot(): string {
    return this.storageRoot;
  }

  getFilePath(id: string): string | undefined {
    return this.filePaths.get(id);
  }

  /* --------------------------------- internals --------------------------------- */

  private resolveStorageRoot(): string {
    const cfg = vscode.workspace.getConfiguration('requestlab').get<string>('storagePath', '');
    if (cfg && path.isAbsolute(cfg)) return cfg;

    const ws = vscode.workspace.workspaceFolders?.[0];
    if (ws) return path.join(ws.uri.fsPath, '.requestlab');

    const global = this.context.globalStorageUri.fsPath;
    return global;
  }

  private async persist(id: string): Promise<void> {
    const collection = this.collections.get(id);
    const file = this.filePaths.get(id);
    if (!collection || !file) return;
    const dir = path.dirname(file);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, JSON.stringify(collection, null, 2), 'utf8');
  }

  private async readDirDeep(dir: string): Promise<string[]> {
    if (!existsSync(dir)) return [];
    const out: string[] = [];
    const stack = [dir];
    while (stack.length) {
      const cur = stack.pop()!;
      let entries: import('node:fs').Dirent[];
      try {
        entries = await fs.readdir(cur, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        const full = path.join(cur, e.name);
        if (e.isDirectory()) stack.push(full);
        else if (e.isFile() && e.name.endsWith('.requestlab.json')) out.push(full);
      }
    }
    return out;
  }

  /* ----- custom-path manifest: collections saved to a user-chosen directory ----- */

  private get customPathsManifest(): string {
    return path.join(this.storageRoot, '.requestlab.paths.json');
  }

  /** Read the manifest and return the absolute files of custom-path collections. */
  private async readCustomPaths(): Promise<string[]> {
    try {
      const raw = await fs.readFile(this.customPathsManifest, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, string>;
      for (const [uid, file] of Object.entries(parsed)) this.customPaths.set(uid, file);
      return Object.values(parsed).filter((f) => typeof f === 'string');
    } catch {
      return [];
    }
  }

  private async saveCustomPaths(): Promise<void> {
    if (!this.customPaths.size) {
      await fs.rm(this.customPathsManifest, { force: true });
      return;
    }
    const obj: Record<string, string> = {};
    for (const [uid, file] of this.customPaths) obj[uid] = file;
    await fs.mkdir(this.storageRoot, { recursive: true });
    await fs.writeFile(this.customPathsManifest, JSON.stringify(obj, null, 2), 'utf8');
  }

  /* ----- hidden manifest: collections unloaded but kept on disk ----- */

  private get hiddenPathsManifest(): string {
    return path.join(this.storageRoot, '.requestlab.hidden.json');
  }

  private async readHiddenPaths(): Promise<void> {
    try {
      const raw = await fs.readFile(this.hiddenPathsManifest, 'utf8');
      const parsed = JSON.parse(raw) as string[];
      if (Array.isArray(parsed)) {
        for (const f of parsed) if (typeof f === 'string') this.hiddenPaths.add(f);
      }
    } catch {
      /* no manifest yet */
    }
  }

  private async saveHiddenPaths(): Promise<void> {
    if (!this.hiddenPaths.size) {
      await fs.rm(this.hiddenPathsManifest, { force: true });
      return;
    }
    await fs.mkdir(this.storageRoot, { recursive: true });
    await fs.writeFile(this.hiddenPathsManifest, JSON.stringify(Array.from(this.hiddenPaths), null, 2), 'utf8');
  }

  private normalize(c: RequestLabCollection): void {
    if (!c.uid) c.uid = cryptoRandom();
    if (!c.format) c.format = COLLECTION_FORMAT;
    if (!c.items) c.items = [];
    if (!c.environments || !c.environments.length) {
      c.environments = [{ uid: cryptoRandom(), name: 'default', variables: [] }];
    }
    this.assignUids(c.items);
  }

  private assignUids(items: CollectionItem[]): void {
    for (const item of items) {
      if (!item.uid) item.uid = cryptoRandom();
      if (isFolder(item)) this.assignUids(item.items);
      else if (isRequest(item)) {
        item.request.headers?.forEach((h) => (h.uid ||= cryptoRandom()));
        item.request.params?.forEach((p) => (p.uid ||= cryptoRandom()));
      }
    }
  }

  private findNode(collection: RequestLabCollection, nodeId: string): CollectionItem | null {
    return this.searchTree(collection.items, nodeId);
  }

  private findParent(collection: RequestLabCollection, nodeId: string): FolderItem | null {
    const search = (items: CollectionItem[]): FolderItem | null => {
      for (const item of items) {
        if (isFolder(item)) {
          if (item.items.some((c) => c.uid === nodeId)) return item;
          const deeper = search(item.items);
          if (deeper) return deeper;
        }
      }
      return null;
    };
    return search(collection.items);
  }

  private searchTree(items: CollectionItem[], nodeId: string): CollectionItem | null {
    for (const item of items) {
      if (item.uid === nodeId) return item;
      if (isFolder(item)) {
        const found = this.searchTree(item.items, nodeId);
        if (found) return found;
      }
    }
    return null;
  }

  private removeFromTree(items: CollectionItem[], nodeId: string): boolean {
    const idx = items.findIndex((i) => i.uid === nodeId);
    if (idx >= 0) {
      items.splice(idx, 1);
      return true;
    }
    for (const item of items) {
      if (isFolder(item) && this.removeFromTree(item.items, nodeId)) return true;
    }
    return false;
  }

  private deepCloneNode(node: CollectionItem): CollectionItem {
    const clone = structuredClone(node) as CollectionItem;
    const reId = (n: CollectionItem) => {
      n.uid = cryptoRandom();
      n.name = `${n.name} copy`;
      if (isFolder(n)) n.items.forEach(reId);
    };
    reId(clone);
    return clone;
  }
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'collection'
  );
}
