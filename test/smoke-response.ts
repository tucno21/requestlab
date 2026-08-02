/** Smoke test: response enrichment (raw body, phase timings, set-cookie). */
import http from 'node:http';
import { runRequest } from '../src/runner/request-runner';

const server = http.createServer((req, res) => {
  if (req.url === '/cookie') {
    res.setHeader('set-cookie', [
      'a=1; Path=/; HttpOnly',
      'b=2; Domain=example.com; Secure; SameSite=Lax; Max-Age=3600'
    ]);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ ok: true }));
  } else {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ hello: 'world' }));
  }
});

server.listen(0, async () => {
  const port = (server.address() as { port: number }).port;
  try {
    const req = {
      method: 'GET',
      url: `http://127.0.0.1:${port}/cookie`,
      headers: [],
      params: [],
      body: { mode: 'none' }
    } as any;
    const r = await runRequest(req, {});
    console.log('status:', r.statusCode);
    console.log('timings:', JSON.stringify(r.timings));
    console.log('set-cookie:', JSON.stringify(r.headers['set-cookie']));
    console.log('raw head:', JSON.stringify(r.raw?.slice(0, 90)));

    const ok =
      !!r.timings &&
      r.timings.total > 0 &&
      r.timings.send !== null &&
      r.timings.wait !== null &&
      r.timings.download !== null &&
      Array.isArray(r.headers['set-cookie']) &&
      !!r.raw &&
      r.raw.includes('HTTP/') &&
      r.raw.includes('"ok":true');
    server.close();
    console.log(ok ? 'SMOKE PASS' : 'SMOKE FAIL');
    process.exit(ok ? 0 : 1);
  } catch (e) {
    console.error(e);
    server.close();
    process.exit(1);
  }
});
