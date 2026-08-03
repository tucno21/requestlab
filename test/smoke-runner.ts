import { runRequest } from '../src/runner/request-runner';
import type { SerializedRequest } from '../src/shared/messages';

async function main() {
  const request: SerializedRequest = {
    method: 'GET',
    url: 'https://httpbingo.org/get',
    headers: [{ key: 'Accept', value: 'application/json', enabled: true }],
    params: [{ key: 'foo', value: 'bar', enabled: true }],
    body: { mode: 'none' }
  };

  console.log('=== Runner smoke test (GET httpbingo.org/get?foo=bar) ===');
  try {
    const result = await runRequest(request, { timeout: 15000 });
    console.log('status   :', result.statusCode, result.statusText);
    console.log('duration :', result.duration, 'ms');
    console.log('size     :', result.size, 'bytes');
    console.log('content  :', String(result.headers['content-type'] ?? ''));
    const data = result.data as { url?: string; args?: unknown };
    console.log('url echoed   :', data?.url);
    console.log('args echoed  :', JSON.stringify(data?.args));
    const echoed = data?.args?.foo;
    const fooOk = echoed === 'bar' || (Array.isArray(echoed) && echoed[0] === 'bar');
    const ok = result.statusCode === 200 && fooOk;
    console.log(ok ? '\nPASS runner returned 200 with echoed query param' : '\nFAIL unexpected result');
    process.exit(ok ? 0 : 1);
  } catch (err) {
    console.error('RUNNER ERROR (likely no network in sandbox):', err instanceof Error ? err.message : err);
    process.exit(2);
  }
}

main();
