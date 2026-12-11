import type { ScanCoverage, TrackedAccount } from '@/shared/types';
import { percentOf } from '@/shared/utils/format';

/**
 * Chiffres du dernier passage, scan complet ou contrôle léger : le contrôle léger relit le total
 * de X et met la liste à jour (arrivées, départs récents). La complétude reste celle du dernier
 * scan complet, le seul à relire toute la liste.
 */
export function latestCoverage(account: Pick<TrackedAccount, 'lastScan' | 'lastQuick'>): ScanCoverage | undefined {
  const scan = account.lastScan;
  const quick = account.lastQuick;
  if (!scan || quick?.total === undefined || quick.listed === undefined || quick.at <= scan.at) return scan;
  return { at: quick.at, detected: quick.total, scanned: quick.listed, complete: scan.complete };
}

/** Couverture d'un scan (abonnés relus / annoncés par X), en %. Liste vide : 100 %. */
export const scanCoverage = (scan: { scanned: number; detected: number }) =>
  percentOf(scan.scanned, scan.detected, { emptyIsFull: true });

/** Maximum de la barre de progression d'un scan en cours (total X inconnu : barre presque pleine). */
export const progressMax = (p: { collected: number; expected: number }) => p.expected || p.collected + 1;
