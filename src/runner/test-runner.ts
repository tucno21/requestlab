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
 */
export async function runResponseScript(script: string, response: TestContext): Promise<TestSummary> {
  const results: TestResult[] = [];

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
    res: responseObj
  };
  vm.createContext(sandbox);

  try {
    vm.runInContext(`${helpers}\n${script}`, sandbox, { timeout: 5000 });
  } catch (err) {
    results.push({ name: 'script', passed: false, error: err instanceof Error ? err.message : String(err) });
  }

  return {
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    results
  };
}
