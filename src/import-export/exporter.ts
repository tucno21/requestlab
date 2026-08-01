import * as fs from 'node:fs/promises';
import { brunoToPostman } from '../converters';
import type { RequestLabCollection } from '../store/schema';

export type ExportFormat = 'postman';

export interface ExportTarget {
  format: ExportFormat;
  filePath: string;
}

export interface ExportResult {
  path: string;
}

/**
 * Exports a RequestLab collection to an external format.
 *
 * Internally converts back to the Bruno collection shape that the converters
 * expect, then runs the Bruno→target translator.
 */
export async function exportCollection(
  collection: RequestLabCollection,
  target: ExportTarget
): Promise<ExportResult> {
  if (target.format !== 'postman') {
    throw new Error(`Unsupported export format: ${target.format}`);
  }

  const brunoCollection = toBruno(collection);
  let postmanCollection: unknown;
  try {
    postmanCollection = await brunoToPostman(brunoCollection);
  } catch (err) {
    throw new Error(
      `Failed to export to Postman: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const json = JSON.stringify(postmanCollection, null, 2);
  await fs.writeFile(target.filePath, json, 'utf8');
  return { path: target.filePath };
}

/**
 * Strips the RequestLab envelope back to the Bruno collection object the
 * converters operate on.
 */
function toBruno(collection: RequestLabCollection): any {
  return {
    name: collection.name,
    uid: collection.uid,
    items: stripInternal(collection.items),
    environments: collection.environments ?? []
  };
}

function stripInternal(items: any[]): any[] {
  return items.map((item) => {
    if (item.type === 'folder') {
      return {
        uid: item.uid,
        name: item.name,
        type: 'folder',
        items: stripInternal(item.items ?? [])
      };
    }
    const req = item.request;
    return {
      uid: item.uid,
      name: item.name,
      type: item.type,
      request: {
        method: req.method,
        url: req.url,
        headers: (req.headers ?? []).map(stripUid),
        params: (req.params ?? []).map(stripUid),
        body: req.body,
        auth: req.auth
      }
    };
  });
}

function stripUid(kv: any): any {
  const { uid: _uid, ...rest } = kv;
  void _uid;
  return rest;
}
