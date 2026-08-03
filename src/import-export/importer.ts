import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as yaml from 'js-yaml';
import { postmanToBruno, openApiToBruno, swagger2ToBruno, insomniaToBruno } from '../converters';
import {
  COLLECTION_FORMAT,
  COLLECTION_VERSION,
  cryptoRandom,
  type RequestLabCollection
} from '../store/schema';

export type ImportFormat = 'postman' | 'openapi' | 'insomnia' | 'requestlab';

export interface ImportSource {
  format: ImportFormat;
  filePath: string;
  name?: string;
}

export interface ImportResult {
  collection: RequestLabCollection;
  warnings: string[];
}

/**
 * Reads an external collection file and converts it into a RequestLab
 * collection (JSON native). Internally goes through the Bruno converters,
 * then maps the Bruno collection object onto our schema (near 1:1).
 */
export async function importCollection(source: ImportSource): Promise<ImportResult> {
  const raw = await fs.readFile(source.filePath, 'utf8');
  const warnings: string[] = [];

  let brunoCollection: any;
  try {
    switch (source.format) {
      case 'postman': {
        const parsed = parseLooseJson(raw);
        const out = await postmanToBruno(parsed);
        brunoCollection = unwrapCollection(out);
        break;
      }
      case 'openapi': {
        const parsed = parseJsonOrYaml(raw);
        // Swagger 2.x vs OpenAPI 3.x detection.
        if (parsed?.swagger && String(parsed.swagger).startsWith('2')) {
          brunoCollection = unwrapCollection(await swagger2ToBruno(parsed));
        } else {
          brunoCollection = unwrapCollection(await openApiToBruno(parsed));
        }
        break;
      }
      case 'insomnia': {
        // Insomnia exports are either a single JSON object or NDJSON.
        brunoCollection = unwrapCollection(await insomniaToBruno(raw));
        break;
      }
      case 'requestlab': {
        // Native RequestLab collection: read and validate directly (no conversion).
        const parsed = parseLooseJson(raw);
        if (parsed?.format !== COLLECTION_FORMAT) {
          throw new Error(
            `Not a RequestLab collection. Expected "format": "${COLLECTION_FORMAT}", found: ${JSON.stringify(parsed?.format ?? 'missing')}`
          );
        }
        brunoCollection = parsed;
        break;
      }
    }
  } catch (err) {
    throw new Error(
      `Failed to import ${source.format} file: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!brunoCollection) {
    throw new Error(`The ${source.format} importer produced no output.`);
  }

  const collection = toRequestLab(brunoCollection, source.name);
  return { collection, warnings };
}

/**
 * Converters return either the collection directly or wrapped as
 * `{ collection, issues }` / `{ collection, ... }`. Normalise to the collection.
 */
function unwrapCollection(out: any): any {
  if (out && typeof out === 'object' && out.collection && typeof out.collection === 'object') {
    return out.collection;
  }
  return out;
}

/**
 * Maps a Bruno collection object (as emitted by the converters) onto the
 * RequestLab collection schema. Shapes are intentionally aligned so this is
 * mostly an envelope + id guarantee.
 */
export function toRequestLab(brunoCollection: any, overrideName?: string): RequestLabCollection {
  const collection: RequestLabCollection = {
    format: COLLECTION_FORMAT,
    version: COLLECTION_VERSION,
    name: overrideName || brunoCollection?.name || 'Imported Collection',
    uid: brunoCollection?.uid || cryptoRandom(),
    items: normalizeItems(brunoCollection?.items ?? []),
    environments: normalizeEnvironments(brunoCollection?.environments)
  };
  return collection;
}

function normalizeItems(items: any[]): any[] {
  return items.map((item) => {
    if (!item.uid) item.uid = cryptoRandom();
    if (item.type === 'folder') {
      return { ...item, items: normalizeItems(item.items ?? []) };
    }
    // request item: ensure minimal shape
    if (item.request) {
      item.request.headers ??= [];
      item.request.params ??= [];
      item.request.body ??= { mode: 'none' };
      item.request.headers.forEach((h: any) => (h.uid ||= cryptoRandom()));
      item.request.params.forEach((p: any) => (p.uid ||= cryptoRandom()));
    }
    return item;
  });
}

function normalizeEnvironments(envs: any): any[] {
  if (!Array.isArray(envs) || !envs.length) {
    return [{ uid: cryptoRandom(), name: 'default', variables: [] }];
  }
  return envs.map((e) => ({
    uid: e.uid || cryptoRandom(),
    name: e.name || 'default',
    variables: (e.variables ?? []).map((v: any) => ({ ...v, uid: v.uid || cryptoRandom() }))
  }));
}

function parseLooseJson(raw: string): any {
  try {
    return JSON.parse(raw);
  } catch {
    // Postman sometimes exports with trailing data; try to extract first JSON object.
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('File is not valid JSON');
  }
}

function parseJsonOrYaml(raw: string): any {
  const trimmed = raw.trim();
  // JSON detection (object or array).
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return JSON.parse(trimmed);
  }
  return yaml.load(raw);
}
