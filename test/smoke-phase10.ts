/**
 * Phase 10 smoke test: verifies the test-script runner and the WebSocket
 * manager work at runtime. Compiled with esbuild and run with node.
 */
import { runResponseScript } from '../src/runner/test-runner';
import { WsManager } from '../src/ws/ws-manager';
import { WebSocketServer } from 'ws';

async function testRunner(): Promise<void> {
  const summary = await runResponseScript(
    `
    test("status is 200", () => { expect(response.status).toBe(200); });
    test("body has args", () => { expect(response.body).toHaveProperty("args"); });
    test("deliberate failure", () => { expect(1).toBe(2); });
    `,
    { statusCode: 200, statusText: 'OK', headers: {}, body: { args: {} }, duration: 10 }
  );
  const ok = summary.passed === 2 && summary.failed === 1;
  console.log('[test-runner]', JSON.stringify(summary));
  if (!ok) throw new Error('test-runner produced wrong counts');
}

function testWs(): Promise<void> {
  return new Promise((resolve, reject) => {
    const wss = new WebSocketServer({ port: 0 }, () => {
      const port = (wss.address() as { port: number }).port;
      const mgr = new WsManager();
      let opened = false;
      let gotEcho = false;
      const finish = (ok: boolean) => {
        mgr.close('t');
        wss.close();
        if (ok) resolve();
        else reject(new Error('ws manager failed'));
      };
      mgr.on('open', (id) => {
        opened = true;
        mgr.send(id, 'hello');
      });
      mgr.on('message', (_id, data) => {
        if (data === 'echo:hello') gotEcho = true;
      });
      wss.on('connection', (socket) => {
        socket.on('message', (d) => socket.send('echo:' + d.toString()));
      });
      mgr.connect('t', `ws://127.0.0.1:${port}`);
      setTimeout(() => {
        console.log('[ws-manager]', { opened, gotEcho });
        finish(opened && gotEcho);
      }, 500);
    });
  });
}

async function main(): Promise<void> {
  await testRunner();
  await testWs();
  console.log('SMOKE PASS');
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
