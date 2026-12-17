/** A release that ships many work items reports every one: ten keys a signed request. */
import { describe, expect, it } from 'vitest';
import { BridgeRefused } from '../../github/src/bridge.mjs';
import { readInputs } from '../../github/src/context.mjs';
import { MAX_KEYS } from '../../github/src/keys.mjs';
import { keyBatches } from '../../github/src/report.mjs';
import { runMode } from '../../github/src/modes.mjs';

const keys = (count: number) => Array.from({ length: count }, (_, index) => `FERN-${index + 1}`);

function deps(sent: Array<{ keys: string[] }>, log: string[], refuseSecond = false) {
  return {
    inputs: readInputs({
      'INPUT_BRIDGE-URL': 'https://bridge.test/x',
      'INPUT_BRIDGE-SECRET': 's'.repeat(64),
      INPUT_MODE: 'deployment',
      INPUT_KEYS: keys(23).join(', '),
    }),
    run: {
      repository: 'acme/app',
      sha: 'abcdef1',
      serverUrl: 'https://github.com',
      workflow: 'Deploy',
      runId: 77,
      runNumber: 7,
    },
    event: {},
    gh: {},
    bridge: async (request: { keys: string[] }) => {
      sent.push(request);
      if (refuseSecond && sent.length === 2) throw new BridgeRefused('The bridge refused it.');
      return {
        kind: 'deployment',
        followUps: request.keys.length,
        recorded: request.keys.length,
        already: 0,
        refused: 0,
        changed: 1,
        notes: [],
      };
    },
    log: {
      info: (text: string) => log.push(text),
      notice: (text: string) => log.push(`notice: ${text}`),
      warning: (text: string) => log.push(`warning: ${text}`),
      error: (text: string) => log.push(`error: ${text}`),
    },
    setOutput: () => undefined,
    summary: () => undefined,
    now: () => 0,
    sleep: async () => undefined,
  } as never;
}

describe('a deployment that names more than ten work items', () => {
  it('splits the keys into batches the bridge reads whole', () => {
    expect(keyBatches(keys(23)).map((batch) => batch.length)).toEqual([10, 10, 3]);
    expect(keyBatches(keys(10))).toEqual([keys(10)]);
    expect(MAX_KEYS).toBe(10);
  });

  it('sends every key, a batch a request, and says the total once', async () => {
    const sent: Array<{ keys: string[] }> = [];
    const log: string[] = [];
    expect(await runMode(deps(sent, log))).toBe(0);
    expect(sent.map((request) => request.keys.length)).toEqual([10, 10, 3]);
    expect(sent.flatMap((request) => request.keys)).toEqual(keys(23));
    expect(log).toContain('Sore Spot: 23 work items sent in 3 requests.');
    expect(log.some((line) => line.includes('23 of 23 follow-ups recorded from this run'))).toBe(
      true,
    );
    expect(log.some((line) => line.includes('Only the first'))).toBe(false);
  });

  it('a batch the bridge could not take is a warning; the others are still sent', async () => {
    const sent: Array<{ keys: string[] }> = [];
    const log: string[] = [];
    expect(await runMode(deps(sent, log, true))).toBe(0);
    expect(sent).toHaveLength(3);
    expect(log.some((line) => line.startsWith('warning: '))).toBe(true);
    expect(log.some((line) => line.includes('13 of 13 follow-ups recorded'))).toBe(true);
  });
});
