import { parseQueryParams, safeDecodeURIComponent } from '@shared/common/utils/url';
import type { SerializedRequest } from '@shared/messages';

/**
 * URL bar ⇄ query-params sync.
 *
 * `request.url` is treated as the canonical full URL the user types/edits, and
 * the params tab is a live view of its query string. Editing the params tab
 * folds the enabled rows back into the URL bar, so both surfaces never drift.
 */

/**
 * Parse the query string of `url` into enabled key/value rows (decoded).
 * Returns [] when the URL has no query string.
 */
export function urlToParams(url: string): SerializedRequest['params'] {
  const qIndex = url.indexOf('?');
  if (qIndex === -1) return [];
  const raw = parseQueryParams(url.slice(qIndex + 1), { decode: false, stripFragment: true });
  return raw
    .filter((p) => typeof p.name === 'string')
    .map((p) => ({
      key: safeDecodeURIComponent(p.name),
      value: safeDecodeURIComponent(p.value ?? ''),
      enabled: true
    }));
}

/**
 * Rebuild `url` from the given base + enabled params. Any existing query string
 * is stripped first, then enabled rows are appended URL-encoded. Mirrors the
 * runner's `applyQueryParams` so the URL bar shows exactly what is sent.
 */
export function paramsToUrl(base: string, params: SerializedRequest['params']): string {
  const qIndex = base.indexOf('?');
  const clean = qIndex === -1 ? base : base.slice(0, qIndex);
  const enabled = params.filter((p) => p.enabled);
  if (!enabled.length) return clean;
  const search = enabled.map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`).join('&');
  return `${clean}?${search}`;
}
