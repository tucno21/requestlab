import { runResponseScript } from '../src/runner/test-runner';

async function main() {
  console.log('=== Scripts smoke test (rl.setVar / rl.getVar / test / expect) ===');
  try {
    const summary = await runResponseScript(
      `
        rl.setVar('access_token', res.body.token);
        rl.setVar('usuario_id', res.body.user?.id);
        rl.setVar('respuesta_json', { ok: true });
        const token = rl.getVar('access_token');
        test('token saved', () => expect(token).toBe('abc123'));
        test('status ok', () => expect(res.status).toBe(200));
        test('deep value', () => expect(rl.getVar('respuesta_json')).toEqual('{"ok":true}'));
      `,
      { statusCode: 200, statusText: 'OK', headers: {}, body: { token: 'abc123', user: { id: 7 } }, duration: 12 },
      { pre: 'value' }
    );

    const ok =
      summary.passed === 3 &&
      summary.failed === 0 &&
      summary.envVars?.['access_token'] === 'abc123' &&
      summary.envVars?.['usuario_id'] === '7' &&
      summary.envVars?.['respuesta_json'] === '{"ok":true}' &&
      summary.envVars?.['pre'] === undefined;
    console.log('results  :', JSON.stringify(summary));
    console.log(ok ? '\nPASS rl.setVar/getVar persisted only written vars' : '\nFAIL unexpected script result');
    process.exit(ok ? 0 : 1);
  } catch (err) {
    console.error('SCRIPT ERROR:', err instanceof Error ? err.message : err);
    process.exit(2);
  }
}

main();
