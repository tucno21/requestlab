import * as vm from 'node:vm';
import type { RequestResult } from '../shared/messages';

export interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

export interface TestSummary {
  passed: number;
  failed: number;
  results: TestResult[];
  envVars?: Record<string, string>;
}

export interface TestContext {
  statusCode: number;
  statusText: string;
  headers: Record<string, unknown>;
  body: unknown;
  duration: number;
}

/**
 * Runs a post-response test script in a sandboxed `node:vm` context.
 *
 * The script gets Bruno-like globals:
 *   - `test(name, fn)`      register a test case (failures are captured)
 *   - `expect(actual)`      chai-like matchers (toBe, toEqual, …)
 *   - `response` / `res`    the normalized response object
 *   - `rl.setVar(k, v)`     set/overwrite an environment variable (see seed)
 *   - `rl.getVar(k)`        read an environment variable
 *
 * `seedVars` provides the starting environment values; variables written
 * with `rl.setVar` are returned on `summary.envVars` so the caller can
 * persist them back to the collection environment.
 */
export async function runResponseScript(
  script: string,
  response: TestContext,
  seedVars?: Record<string, string>
): Promise<TestSummary> {
  const results: TestResult[] = [];
  const seed = seedVars ?? {};
  const envVars: Record<string, string> = { ...seed };
  const written = new Set<string>();
  const rl = {
    setVar: (key: unknown, value: unknown) => {
      const k = String(key);
      if (!k) return;
      envVars[k] = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
      written.add(k);
    },
    getVar: (key: unknown): string | undefined => envVars[String(key)]
  };

  const helpers = `
    function test(name, fn) {
      try {
        fn();
        results.push({ name: name, passed: true });
      } catch (err) {
        results.push({ name: name, passed: false, error: String((err && err.message) || err) });
      }
    }
    function expect(actual) {
      return {
        toBe(expected) {
          if (actual !== expected) throw new Error('expected ' + JSON.stringify(expected) + ' but got ' + JSON.stringify(actual));
        },
        toEqual(expected) {
          if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('expected deep equal ' + JSON.stringify(expected) + ' but got ' + JSON.stringify(actual));
        },
        toBeTruthy() { if (!actual) throw new Error('expected truthy, got ' + JSON.stringify(actual)); },
        toBeFalsy() { if (actual) throw new Error('expected falsy, got ' + JSON.stringify(actual)); },
        toContain(item) {
          if (!actual || !actual.includes || !actual.includes(item)) throw new Error('expected to contain ' + JSON.stringify(item));
        },
        toHaveProperty(prop) {
          if (!actual || !(prop in actual)) throw new Error('expected property ' + JSON.stringify(prop));
        },
        toBeGreaterThan(n) { if (!(actual > n)) throw new Error('expected > ' + n + ' but got ' + JSON.stringify(actual)); },
        toBeLessThan(n) { if (!(actual < n)) throw new Error('expected < ' + n + ' but got ' + JSON.stringify(actual)); },
        toMatch(re) { if (!(new RegExp(re).test(String(actual)))) throw new Error('expected to match ' + re); }
      };
    }
  `;

  const responseObj = {
    status: response.statusCode,
    statusText: response.statusText,
    headers: response.headers ?? {},
    body: response.body,
    duration: response.duration
  };

  const sandbox: Record<string, unknown> = {
    results,
    response: responseObj,
    res: responseObj,
    rl
  };
  vm.createContext(sandbox);

  try {
    vm.runInContext(`${helpers}\n${script}`, sandbox, { timeout: 5000 });
  } catch (err) {
    results.push({ name: 'script', passed: false, error: err instanceof Error ? err.message : String(err) });
  }

  const persisted: Record<string, string> = {};
  for (const k of written) persisted[k] = envVars[k];

  return {
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    results,
    envVars: persisted
  };
}
