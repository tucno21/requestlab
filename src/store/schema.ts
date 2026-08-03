/**
 * RequestLab collection schema.
 *
 * This is the JSON document format persisted to `.requestlab.json` files in
 * the workspace. The request/collection shape intentionally mirrors Bruno's
 * internal collection model so that the ported `@usebruno/converters`
 * (postmanToBruno, brunoToPostman, openApiToBruno, insomniaToBruno) can be
 * adapted with near 1:1 mapping.
 *
 * One collection == one JSON file (Postman-like).
 */

export const COLLECTION_FORMAT = 'requestlab-collection';
export const COLLECTION_VERSION = '1.0';

export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'HEAD'
  | 'OPTIONS'
  | 'CONNECT'
  | 'TRACE';

export type ItemType = 'folder' | 'http-request' | 'graphql-request' | 'grpc-request' | 'ws-request';

export interface KeyValue {
  uid: string;
  key: string;
  value: string;
  description?: string;
  enabled: boolean;
}

/** A query parameter or path variable entry. */
export type Param = KeyValue & { type?: 'query' | 'path' };

export type AuthMode =
  | 'none'
  | 'apikey'
  | 'bearer'
  | 'basic'
  | 'oauth1'
  | 'oauth2'
  | 'digest'
  | 'awsv4'
  | 'edgegrid';

export interface BasicAuth {
  username: string;
  password: string;
}
export interface BearerAuth {
  token: string;
  prefix?: string;
}
export interface ApiKeyAuth {
  key: string;
  value: string;
  addTo: 'header' | 'query';
}
export interface AwsV4Auth {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  service: string;
  region: string;
}
export interface DigestAuth extends BasicAuth {}
export interface OAuth1Auth {
  signatureMethod: 'HMAC-SHA1' | 'HMAC-SHA256' | 'PLAINTEXT' | 'RSA-SHA1';
  consumerKey: string;
  consumerSecret: string;
  accessToken: string;
  tokenSecret: string;
  timestamp?: string;
  nonce?: string;
  realm?: string;
  addParamsToHeader?: boolean;
  addEmptyParamsToSign?: boolean;
}
export interface OAuth2Auth {
  grantType: 'password' | 'authorization_code' | 'client_credentials' | 'implicit';
  callbackUrl?: string;
  authorizationUrl?: string;
  accessTokenUrl?: string;
  refreshTokenUrl?: string;
  clientId?: string;
  clientSecret?: string;
  scope?: string;
  username?: string;
  password?: string;
  accessToken?: string;
  refreshToken?: string;
  tokenPrefix?: string;
}

export interface Auth {
  mode: AuthMode;
  basic?: BasicAuth;
  bearer?: BearerAuth;
  apikey?: ApiKeyAuth;
  awsv4?: AwsV4Auth;
  digest?: DigestAuth;
  oauth1?: OAuth1Auth;
  oauth2?: OAuth2Auth;
}

export type BodyMode = 'none' | 'json' | 'text' | 'xml' | 'form' | 'multipartForm' | 'graphql' | 'raw';

export interface RequestBody {
  mode: BodyMode;
  json?: string;
  text?: string;
  xml?: string;
  raw?: string;
  graphql?: { query: string; variables: string };
  formUrlEncoded?: Array<KeyValue & { type?: 'text' | 'file'; file?: string }>;
  multipartForm?: Array<KeyValue & { type: 'text' | 'file'; file?: string[] }>;
}

export interface ScriptVar {
  uid: string;
  name: string;
  value: string;
  enabled: boolean;
}

export interface RequestSettings {
  encodeUrl?: boolean;
  followRedirects?: boolean;
  maxRedirects?: number;
  timeout?: number;
  forwardAuthorizationHeader?: boolean;
}

export interface TestAssertion {
  uid: string;
  name: string;
  value: string;
  enabled: boolean;
}

/** The HTTP request definition shared with the engine. */
export interface HttpRequestDef {
  method: HttpMethod | string;
  url: string;
  params: Param[];
  headers: KeyValue[];
  auth?: Auth;
  body: RequestBody;
  script?: {
    req?: string;
    res?: string;
  };
  vars?: {
    req?: ScriptVar[];
    res?: ScriptVar[];
  };
  assertions?: TestAssertion[];
  settings?: RequestSettings;
}

export type RequestItem = {
  uid: string;
  type: 'http-request' | 'graphql-request';
  name: string;
  seq?: number;
  filename?: string;
  request: HttpRequestDef;
};

export type FolderItem = {
  uid: string;
  type: 'folder';
  name: string;
  seq?: number;
  items: CollectionItem[];
};

export type CollectionItem = RequestItem | FolderItem;

export interface Environment {
  uid: string;
  name: string;
  variables: KeyValue[];
}

/** The collection document persisted to disk. */
export interface RequestLabCollection {
  format: typeof COLLECTION_FORMAT;
  version: typeof COLLECTION_VERSION;
  name: string;
  uid: string;
  items: CollectionItem[];
  environments?: Environment[];
  activeEnvironment?: string;
}

/** Convenience type guard helpers. */
export const isFolder = (item: CollectionItem): item is FolderItem => item?.type === 'folder';

export const isRequest = (
  item: CollectionItem
): item is RequestItem => item?.type === 'http-request' || item?.type === 'graphql-request';

export const createEmptyRequest = (name = 'New Request'): RequestItem => ({
  uid: cryptoRandom(),
  type: 'http-request',
  name,
  seq: Date.now(),
  request: {
    method: 'GET',
    url: '',
    params: [],
    headers: [],
    body: { mode: 'none' }
  }
});

export const createEmptyFolder = (name = 'New Folder'): FolderItem => ({
  uid: cryptoRandom(),
  type: 'folder',
  name,
  items: []
});

export const createEmptyCollection = (name = 'New Collection'): RequestLabCollection => ({
  format: COLLECTION_FORMAT,
  version: COLLECTION_VERSION,
  name,
  uid: cryptoRandom(),
  items: [],
  environments: [{ uid: cryptoRandom(), name: 'default', variables: [] }],
  activeEnvironment: 'default'
});

/** URL-safe random id (matches Bruno's nanoid alphabet for compatibility). */
export function cryptoRandom(): string {
  const alphabet = 'useandom26T198340PX75pxJACKVERYMINDBUSHWOLFGQZbfghjklqvwyzrict';
  const size = 21;
  const bytes = new Uint8Array(size);
  (globalThis.crypto ?? require('node:crypto')).getRandomValues?.(bytes);
  let id = '';
  for (let i = 0; i < size; i++) id += alphabet[bytes[i] % alphabet.length];
  return id;
}
