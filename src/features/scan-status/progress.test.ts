import { describe, expect, it } from 'vitest';
import { latestCoverage } from './progress';

const scan = { at: 1_000, detected: 1_663, scanned: 1_660, complete: true, stoppedAt: 400 };

describe('latestCoverage', () => {
  it('prend les chiffres du contrôle léger plus récent que le dernier scan', () => {
    const quick = { at: 2_000, arrivals: 3, missing: 0, overflow: false, total: 1_666, listed: 1_663 };
    expect(latestCoverage({ lastScan: scan, lastQuick: quick })).toEqual({
      at: 2_000,
      detected: 1_666,
      scanned: 1_663,
      complete: true,
    });
  });

  it('garde le dernier scan quand le contrôle léger est plus ancien', () => {
    const quick = { at: 500, arrivals: 0, missing: 0, overflow: false, total: 1_600, listed: 1_600 };
    expect(latestCoverage({ lastScan: scan, lastQuick: quick })).toBe(scan);
  });

  it('garde le dernier scan pour un contrôle léger enregistré sans la taille de la liste', () => {
    const quick = { at: 2_000, arrivals: 0, missing: 0, overflow: false, total: 1_666 };
    expect(latestCoverage({ lastScan: scan, lastQuick: quick })).toBe(scan);
  });

  it("n'invente rien sans scan complet", () => {
    const quick = { at: 2_000, arrivals: 0, missing: 0, overflow: false, total: 10, listed: 10 };
    expect(latestCoverage({ lastQuick: quick })).toBeUndefined();
  });

  it('garde la complétude du dernier scan complet', () => {
    const quick = { at: 2_000, arrivals: 1, missing: 0, overflow: false, total: 1_666, listed: 1_500 };
    expect(latestCoverage({ lastScan: { ...scan, complete: false }, lastQuick: quick })?.complete).toBe(false);
  });
});
