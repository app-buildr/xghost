import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { selectAccount, updateAccounts } from '@/features/accounts/repository';
import { eventId } from '@/domain/events/codec';
import { updateEvents } from '@/features/events/repository';
import { send } from '@/shared/messaging/client';
import type { FollowEvent, TrackedAccount } from '@/shared/types';
import '@/shared/ui/theme.css';
import '@/shared/ui/ui.css';
import { installFakeChrome } from '@/test/fake-chrome';
import { PopupApp } from './PopupApp';

vi.mock('@/shared/messaging/client', () => ({ send: vi.fn() }));

const NOW = Date.now();
const A = { id: '111', handle: 'alice', addedAt: 1, baselineAt: 1 } as TrackedAccount;
const B = { id: '222', handle: 'bob', addedAt: 2, baselineAt: 1 } as TrackedAccount;

/** Départs non vus, du plus récent au plus ancien (ids numériques, comme ceux de X). */
const departures = (prefix: string, count: number): FollowEvent[] =>
  Array.from({ length: count }, (_, i) => {
    const profileId = `${prefix}0${i}`;
    // Secondes entières : l'historique enregistre les dates à la seconde.
    const at = Math.floor(NOW / 1000) * 1000 - (i + 1) * 60_000;
    return {
      id: eventId('departure', profileId, at),
      type: 'departure',
      profileId,
      handle: `user${prefix}x${i}`,
      at,
      status: 'active',
      mutual: false,
      seen: false,
    };
  });

/** Service worker simulé : « vu » enregistré aussitôt (sauf `keepUnseen`), changement de compte. */
let keepUnseen = false;
let root: Root | undefined;
let host: HTMLElement | undefined;

beforeEach(() => {
  installFakeChrome();
  keepUnseen = false;
  vi.mocked(send).mockImplementation((async (type: string, payload: unknown) => {
    if (type === 'events:mark-seen' && !keepUnseen) {
      const { accountId, eventIds } = payload as { accountId: string; eventIds: string[] };
      await updateEvents(accountId, (events) => events.map((e) => (eventIds.includes(e.id) ? { ...e, seen: true } : e)));
    }
    if (type === 'account:select') await selectAccount((payload as { accountId: string }).accountId);
    return undefined;
  }) as typeof send);
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  vi.mocked(send).mockReset();
});

async function seed(accounts: TrackedAccount[], events: Record<string, FollowEvent[]>) {
  await updateAccounts(() => Object.fromEntries(accounts.map((a) => [a.id, a])));
  await selectAccount(accounts[0]!.id);
  for (const [accountId, list] of Object.entries(events)) await updateEvents(accountId, () => list);
}

function render() {
  host = document.createElement('div');
  host.style.width = '380px';
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(<PopupApp />));
}

const rows = () => [...document.querySelectorAll<HTMLElement>('.xg-popup__latest > li')];
const dots = () => document.querySelectorAll('.xg-popup__latest .xg-dot').length;
const alertBox = () => document.querySelector<HTMLElement>('.xg-popup__alert[role="status"]');
const alertCount = () => alertBox()?.querySelector('strong')?.textContent;
const alertOpen = () => !!alertBox() && !alertBox()!.closest('.xg-collapse')!.classList.contains('is-closing');

describe('popup : derniers départs', () => {
  it('affiche les 5 derniers départs ; les départs vus perdent leur point rouge', async () => {
    await seed([A], { [A.id]: departures('1', 7) });
    render();

    await vi.waitFor(() => expect(rows()).toHaveLength(5));
    // Trois lignes visibles sans défiler : elles sont vues, les deux suivantes non.
    await vi.waitFor(() => expect(dots()).toBe(2), { timeout: 3000 });
    // L'alerte compte les départs encore non vus (dont les deux qui ne sont pas affichés).
    expect(alertCount()).toBe('4');
    expect(alertOpen()).toBe(true);
  });

  it('replie l’alerte quand tous les départs ont été vus', async () => {
    await seed([A], { [A.id]: departures('1', 2) });
    render();

    await vi.waitFor(() => expect(rows()).toHaveLength(2));
    await vi.waitFor(() => expect(dots()).toBe(0), { timeout: 3000 });
    await vi.waitFor(() => expect(alertOpen()).toBe(false));
    // Pendant le repli, l'alerte garde son dernier chiffre au lieu d'afficher 0.
    if (alertBox()) expect(alertCount()).toBe('2');
  });

  it('montre l’alerte du compte affiché après un changement de compte', async () => {
    keepUnseen = true;
    const fromB = departures('2', 3);
    await seed([A, B], { [A.id]: departures('1', 2), [B.id]: fromB });
    render();

    await vi.waitFor(() => expect(alertCount()).toBe('2'));
    await act(async () => selectAccount(B.id));

    await vi.waitFor(() => expect(rows().map((r) => r.dataset.id)).toEqual(fromB.map((e) => e.id)));
    await vi.waitFor(() => expect(alertCount()).toBe('3'));
    expect(alertOpen()).toBe(true);
  });

  it('donne le pourcentage du scan incomplet d’après la dernière synchro courte', async () => {
    const account: TrackedAccount = {
      ...A,
      lastScan: { at: 1_000, detected: 100, scanned: 80, complete: false },
      lastQuick: { at: 2_000, arrivals: 10, missing: 0, overflow: false, total: 100, listed: 90 },
    };
    await seed([account], {});
    render();

    // Texte selon la langue du navigateur (anglais en CI) : seul le pourcentage est vérifié.
    const incomplete = () => document.querySelector('.xg-popup__alert--link b')?.textContent;
    await vi.waitFor(() => expect(incomplete()).toMatch(/\(90\s?%\)/));
  });
});
