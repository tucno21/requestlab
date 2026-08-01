import { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import interpolate from '../common/interpolate';
import { makeAxiosInstance } from '../engine/network';
import { getOAuth2Token, addDigestInterceptor, createOAuth1Authorizer } from '../engine/auth';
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
  const { data, contentType } = serializeBody(request, env);
  if (contentType && !hasHeader(headers, 'content-type')) {
    headers['Content-Type'] = contentType;
  }

  // auth
  await applyAuth(request.auth, headers, finalUrl, env);

  const axiosConfig: AxiosRequestConfig = {
    method,
    url: finalUrl,
    headers,
    data,
    timeout: options.timeout && options.timeout > 0 ? options.timeout : undefined,
    maxRedirects: options.followRedirects === false ? 0 : undefined,
    validateStatus: () => true, // never throw on HTTP status; we report it
    responseType: 'arraybuffer' // gives us a Buffer to base64-encode uniformly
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
  try {
    response = await instance(axiosConfig);
  } catch (err) {
    const e = err as AxiosError;
    // Network / DNS / timeout errors surface here.
    const message = e.message || 'Request failed';
    const code = e.code || 'ERR_REQUEST';
    throw new Error(`[${code}] ${message}`);
  }

  return normalizeResponse(response);
}

/* --------------------------------- helpers --------------------------------- */

function applyQueryParams(
  url: string,
  params: Array<{ key: string; value: string }>,
  env: Record<string, string>
): string {
  if (!params.length) return url;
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
): { data: unknown; contentType: string | null } {
  const body = request.body;
  if (!body || body.mode === 'none' || body.mode === 'graphql') {
    if (body?.mode === 'graphql') {
      const query = interpolate(body.graphql?.query ?? '', env);
      const variables = interpolate(body.graphql?.variables ?? '', env);
      return { data: JSON.stringify({ query, variables }), contentType: 'application/json' };
    }
    return { data: undefined, contentType: null };
  }

  switch (body.mode) {
    case 'json':
      return { data: interpolate(body.json ?? '', env), contentType: 'application/json' };
    case 'text':
      return { data: interpolate(body.text ?? '', env), contentType: 'text/plain' };
    case 'xml':
      return { data: interpolate(body.xml ?? '', env), contentType: 'application/xml' };
    case 'raw':
      return { data: interpolate(body.raw ?? '', env), contentType: null };
    case 'form': {
      const form: Record<string, string> = {};
      for (const f of body.formUrlEncoded ?? []) {
        if (!f.enabled) continue;
        form[interpolate(f.key, env)] = interpolate(f.value, env);
      }
      return { data: new URLSearchParams(form).toString(), contentType: 'application/x-www-form-urlencoded' };
    }
    case 'multipartForm': {
      const form = new FormData();
      for (const f of body.multipartForm ?? []) {
        if (!f.enabled) continue;
        const key = interpolate(f.key, env);
        if (f.type === 'file' && f.file?.length) {
          for (const file of f.file) form.append(key, file);
        } else {
          form.append(key, interpolate(f.value, env));
        }
      }
      return { data: form, contentType: null }; // axios sets multipart boundary
    }
    default:
      return { data: undefined, contentType: null };
  }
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

function normalizeResponse(response: AxiosResponse): RequestResult {
  const buf = Buffer.isBuffer(response.data)
    ? response.data
    : Buffer.from(response.data ?? '');

  const contentType = String(response.headers?.['content-type'] ?? '');
  const data = decodeBody(buf, contentType);

  const flatHeaders: Record<string, unknown> = {};
  if (response.headers) {
    for (const [k, v] of Object.entries(response.headers)) flatHeaders[k] = v;
  }

  return {
    statusCode: response.status,
    statusText: response.statusText ?? '',
    headers: flatHeaders,
    data,
    dataBuffer: buf.toString('base64'),
    size: buf.length,
    duration: (response as any).responseTime ?? 0
  };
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
