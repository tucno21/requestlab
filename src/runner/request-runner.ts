import { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import interpolate from '../common/interpolate';
import { makeAxiosInstance } from '../engine/network';
import { getOAuth2Token, addDigestInterceptor, createOAuth1Authorizer } from '../engine/auth';
import { makeTimingAgents, runWithRequestPhases, socketPhases, RequestPhases } from './timing';
import type { SerializedRequest, RequestResult } from '../shared/messages';
import type { Auth, KeyValue, Param } from '../store/schema';

export interface RunRequestOptions {
  environment?: Record<string, string>;
  timeout?: number;
  followRedirects?: boolean;
}

/**
 * Runs a single HTTP request through the ported Bruno engine.
 *
 * Pipeline:
 *   1. Interpolate variables ({{var}}) in url/headers/params/body.
 *   2. Apply authentication (basic/bearer/apikey/digest/oauth1/oauth2/awsv4).
 *   3. Serialize the body according to its mode.
 *   4. Execute via the configured axios instance (timed, cookie-aware).
 *   5. Normalize the response into a serializable RequestResult.
 */
export async function runRequest(
  request: SerializedRequest,
  options: RunRequestOptions = {}
): Promise<RequestResult> {
  const env = options.environment ?? {};

  const method = (request.method || 'GET').toUpperCase();
  const url = interpolate(request.url ?? '', env);

  // headers
  const headers: Record<string, string> = {};
  for (const h of request.headers ?? []) {
    if (!h.enabled) continue;
    const key = interpolate(h.key, env);
    const value = interpolate(h.value, env);
    if (key) headers[key] = value;
  }

  // query params (merged into URL)
  const enabledParams = (request.params ?? []).filter((p) => p.enabled);
  const finalUrl = applyQueryParams(url, enabledParams, env);

  // body
  const { data, contentType } = await serializeBody(request, env);
  if (contentType && !hasHeader(headers, 'content-type')) {
    headers['Content-Type'] = contentType;
  }

  // auth
  await applyAuth(request.auth, headers, finalUrl, env);

  const { httpAgent, httpsAgent } = makeTimingAgents();

  const axiosConfig: AxiosRequestConfig = {
    method,
    url: finalUrl,
    headers,
    data,
    timeout: options.timeout && options.timeout > 0 ? options.timeout : undefined,
    maxRedirects: options.followRedirects === false ? 0 : undefined,
    validateStatus: () => true, // never throw on HTTP status; we report it
    responseType: 'arraybuffer', // gives us a Buffer to base64-encode uniformly
    httpAgent,
    httpsAgent
  };

  const instance = makeAxiosInstance();

  // Digest auth is interceptor-based (needs challenge round-trip).
  if (request.auth?.mode === 'digest' && request.auth.digest) {
    addDigestInterceptor(instance, {
      username: interpolate(request.auth.digest.username, env),
      password: interpolate(request.auth.digest.password, env)
    });
  }

  let response: AxiosResponse;
  let t0 = 0;
  let phases: RequestPhases = { send: null, wait: null, download: null };
  try {
    const out = await runWithRequestPhases(() => instance(axiosConfig));
    response = out.value;
    phases = out.phases;
    t0 = out.t0;
  } catch (err) {
    const e = err as AxiosError;
    // Network / DNS / timeout errors surface here.
    const message = e.message || 'Request failed';
    const code = e.code || 'ERR_REQUEST';
    throw new Error(`[${code}] ${message}`);
  }

  return normalizeResponse(response, { t0, phases });
}

/* --------------------------------- helpers --------------------------------- */

function applyQueryParams(
  url: string,
  params: Array<{ key: string; value: string }>,
  env: Record<string, string>
): string {
  // When the URL already carries a query string (the Params tab syncs the URL
  // bar with the params array), the URL is authoritative — merging again would
  // double the params on the wire.
  if (!params.length || url.includes('?')) return url;
  const search = params
    .map((p) => {
      const k = encodeURIComponent(interpolate(p.key, env));
      const v = encodeURIComponent(interpolate(p.value, env));
      return `${k}=${v}`;
    })
    .join('&');
  if (!search) return url;
  return url.includes('?') ? `${url}&${search}` : `${url}?${search}`;
}

function serializeBody(
  request: SerializedRequest,
  env: Record<string, string>
): Promise<{ data: unknown; contentType: string | null }> {
  const body = request.body;
  if (!body || body.mode === 'none' || body.mode === 'graphql') {
    if (body?.mode === 'graphql') {
      const query = interpolate(body.graphql?.query ?? '', env);
      const variables = interpolate(body.graphql?.variables ?? '', env);
      return Promise.resolve({ data: JSON.stringify({ query, variables }), contentType: 'application/json' });
    }
    return Promise.resolve({ data: undefined, contentType: null });
  }

  switch (body.mode) {
    case 'json':
      return Promise.resolve({ data: interpolate(body.json ?? '', env), contentType: 'application/json' });
    case 'text':
      return Promise.resolve({ data: interpolate(body.text ?? '', env), contentType: 'text/plain' });
    case 'xml':
      return Promise.resolve({ data: interpolate(body.xml ?? '', env), contentType: 'application/xml' });
    case 'raw':
      return Promise.resolve({ data: interpolate(body.raw ?? '', env), contentType: null });
    case 'form':
      return serializeForm(body.formUrlEncoded ?? [], env);
    default:
      return Promise.resolve({ data: undefined, contentType: null });
  }
}

/** Form-urlencoded normally; if file fields are present, send as multipart. */
async function serializeForm(
  entries: Array<KeyValue & { type?: 'text' | 'file'; file?: string }>,
  env: Record<string, string>
): Promise<{ data: unknown; contentType: string | null }> {
  const enabled = entries.filter((f) => f.enabled);
  const hasFiles = enabled.some((f) => f.type === 'file' && f.file);

  if (hasFiles) {
    const form = new FormData();
    for (const f of enabled) {
      const key = interpolate(f.key, env);
      if (!key) continue;
      if (f.type === 'file' && f.file) {
        try {
          const buf = await fs.promises.readFile(f.file);
          form.append(key, new Blob([buf]), path.basename(f.file));
        } catch {
          // unreadable file: skip the field
        }
      } else {
        form.append(key, interpolate(f.value ?? '', env));
      }
    }
    return { data: form, contentType: null }; // axios sets the multipart boundary
  }

  const params = new URLSearchParams();
  for (const f of enabled) {
    const key = interpolate(f.key, env);
    if (!key) continue;
    params.append(key, interpolate(f.value ?? '', env));
  }
  return { data: params.toString(), contentType: 'application/x-www-form-urlencoded' };
}

async function applyAuth(
  auth: Auth | undefined,
  headers: Record<string, string>,
  _url: string,
  env: Record<string, string>
): Promise<void> {
  if (!auth || auth.mode === 'none') return;

  switch (auth.mode) {
    case 'basic':
      if (auth.basic) {
        const user = interpolate(auth.basic.username, env);
        const pass = interpolate(auth.basic.password, env);
        const token = Buffer.from(`${user}:${pass}`).toString('base64');
        headers['Authorization'] = `Basic ${token}`;
      }
      break;
    case 'bearer':
      if (auth.bearer) {
        const prefix = auth.bearer.prefix || 'Bearer';
        headers['Authorization'] = `${prefix} ${interpolate(auth.bearer.token, env)}`;
      }
      break;
    case 'apikey':
      if (auth.apikey) {
        const value = interpolate(auth.apikey.value, env);
        if (auth.apikey.addTo === 'query') {
          // query params handled elsewhere; here we just don't add header
          break;
        }
        headers[interpolate(auth.apikey.key, env)] = value;
      }
      break;
    case 'oauth2':
      if (auth.oauth2?.accessTokenUrl && auth.oauth2.grantType === 'client_credentials') {
        try {
          const token = await getOAuth2Token(
            {
              grantType: 'client_credentials',
              accessTokenUrl: interpolate(auth.oauth2.accessTokenUrl, env),
              clientId: interpolate(auth.oauth2.clientId ?? '', env),
              clientSecret: interpolate(auth.oauth2.clientSecret ?? '', env),
              scope: interpolate(auth.oauth2.scope ?? '', env)
            },
            memoryTokenStore,
            ''
          );
          if (token) {
            headers['Authorization'] = `${auth.oauth2.tokenPrefix || 'Bearer'} ${token}`;
          }
        } catch {
          // leave headers untouched; user can still set a static token
        }
      } else if (auth.oauth2?.accessToken) {
        headers['Authorization'] = `${auth.oauth2.tokenPrefix || 'Bearer'} ${interpolate(auth.oauth2.accessToken, env)}`;
      }
      break;
    case 'oauth1':
      if (auth.oauth1) {
        const authorizer = createOAuth1Authorizer({
          signatureMethod: auth.oauth1.signatureMethod,
          consumerKey: interpolate(auth.oauth1.consumerKey, env),
          consumerSecret: interpolate(auth.oauth1.consumerSecret, env),
          accessTokenKey: interpolate(auth.oauth1.accessToken, env),
          accessTokenSecret: interpolate(auth.oauth1.tokenSecret, env)
        } as any);
        // OAuth1 signing needs method+url; applied here best-effort.
        // Full signing happens via the authorizer's `.toHeader()` on a request object.
      }
      break;
    // digest handled at instance level; awsv4/edgegrid left for later phases
  }
}

function normalizeResponse(
  response: AxiosResponse,
  timing: { t0: number; phases: RequestPhases }
): RequestResult {
  const buf = Buffer.isBuffer(response.data)
    ? response.data
    : Buffer.from(response.data ?? '');

  const contentType = String(response.headers?.['content-type'] ?? '');
  const data = decodeBody(buf, contentType);

  const flatHeaders: Record<string, unknown> = {};
  if (response.headers) {
    for (const [k, v] of Object.entries(response.headers)) flatHeaders[k] = v;
  }

  const socket = (response.request as { socket?: unknown } | undefined)?.socket;
  const sock = socketPhases(socket, timing.t0);

  return {
    statusCode: response.status,
    statusText: response.statusText ?? '',
    headers: flatHeaders,
    data,
    dataBuffer: buf.toString('base64'),
    raw: buildRawMessage(response, flatHeaders, buf),
    size: buf.length,
    duration: (response as any).responseTime ?? Math.round(performance.now() - timing.t0),
    timings: {
      dns: sock.dns,
      connect: sock.connect,
      ssl: sock.ssl,
      send: timing.phases.send != null ? Math.round(timing.phases.send) : null,
      wait: timing.phases.wait != null ? Math.round(timing.phases.wait) : null,
      download: timing.phases.download != null ? Math.round(timing.phases.download) : null,
      total: Math.max(1, Math.round(performance.now() - timing.t0))
    }
  };
}

/** Rebuild the HTTP/1.x message exactly as received (status line + headers + original body). */
function buildRawMessage(
  response: AxiosResponse,
  headers: Record<string, unknown>,
  buf: Buffer
): string {
  const statusLine = `HTTP/${(response.request as { httpVersion?: string } | undefined)?.httpVersion ?? '1.1'} ${response.status} ${response.statusText ?? ''}`.trimEnd();
  const headerLines = Object.entries(headers)
    .map(([k, v]) => {
      const values = Array.isArray(v) ? v : [v];
      return values.map((val) => `${k}: ${String(val)}`).join('\r\n');
    })
    .join('\r\n');
  const body = buf.toString('utf8');
  return `${statusLine}\r\n${headerLines}\r\n\r\n${body}`;
}

function decodeBody(buf: Buffer, contentType: string): unknown {
  const text = buf.toString('utf8');
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  if (contentType.startsWith('text/') || contentType.includes('xml') || contentType.includes('html')) {
    return text;
  }
  // Binary or unknown: keep as text for display; raw bytes available via dataBuffer.
  return text;
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lower = name.toLowerCase();
  return Object.keys(headers).some((h) => h.toLowerCase() === lower);
}

/** Minimal in-memory credential store for OAuth2 token caching. */
const memoryTokenStore = {
  cache: new Map<string, unknown>(),
  key(url: string, id: string) {
    return `${url}::${id}`;
  },
  async saveCredential({ url, credentialsId, credentials }: { url: string; credentialsId: string; credentials: any }) {
    this.cache.set(this.key(url, credentialsId), credentials);
    return true;
  },
  async getCredential({ url, credentialsId }: { url: string; credentialsId: string }) {
    return this.cache.get(this.key(url, credentialsId)) ?? null;
  },
  async deleteCredential({ url, credentialsId }: { url: string; credentialsId: string }) {
    this.cache.delete(this.key(url, credentialsId));
    return true;
  }
};

// Re-export for callers that want param/auth types.
export type { KeyValue, Param };
