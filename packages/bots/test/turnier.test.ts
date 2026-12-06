import { describe, expect, it } from 'vitest';
import {
  type HandState,
  type RuleSet,
  TURNIER_RULES,
  applyAction,
  bidValue,
  dealHand,
  handViewFor,
} from '@schafkopf/core';
import {
  ANSAGE_SCHWELLE,
  ansageWert,
  candidateContracts,
  contractValue,
  createHeuristicBot,
} from '../src';

/** Bots mit dem Regelsatz „Turnier (SCB 2025)“ (K8, Annahme 87). */

/** Sitz 0 hat „Ich würde“ gesagt; jetzt ist Sitz 1 dran. */
function behindMelder(rules: RuleSet, seed: number): HandState {
  const r = applyAction(dealHand(rules, 3, seed), {
    type: 'bid',
    seat: 0,
    call: { type: 'interest' },
  });
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe('Ansage mit Mindeststufen', () => {
  it('hinter einem Melder sagt der Bot nur „Ich würde“, wenn ein Spiel ab Farbwenz lohnt', () => {
    const off: RuleSet = { ...TURNIER_RULES, mindeststufen: false };
    let blocked = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const turnier = behindMelder(TURNIER_RULES, seed);
      const view = handViewFor(turnier, 1);
      const call = createHeuristicBot(seed).decide(view, TURNIER_RULES);
      const best = Math.max(
        -Infinity,
        ...candidateContracts(view.hand, TURNIER_RULES, [])
          .filter((c) => bidValue(c) >= bidValue({ kind: 'farbwenz' }))
          .map((c) => contractValue(view, c, TURNIER_RULES)),
      );
      const min = ANSAGE_SCHWELLE * TURNIER_RULES.tariff.sauspiel;
      if (call.type === 'bid' && call.call.type === 'interest') expect(best).toBeGreaterThan(min);
      // Ohne Mindeststufe hätte er mit einem Sauspiel „Ich würde“ gesagt.
      const free = createHeuristicBot(seed).decide(handViewFor(behindMelder(off, seed), 1), off);
      const said = (a: typeof call) => a.type === 'bid' && a.call.type === 'interest';
      if (said(free) && !said(call)) blocked++;
    }
    expect(blocked).toBeGreaterThan(0);
  });
});

describe('Ansagewert in Spielpunkten', () => {
  it('ohne Laufende und mit dreifachem Tout', () => {
    // Sie-Blatt: Solo sicher gewonnen; Solo-Tout bringt 3 × 6 = 18 Punkte.
    const hand = ['EO', 'GO', 'HO', 'SO', 'EU', 'GU', 'HU', 'SU'] as const;
    const tout = ansageWert(
      [...hand],
      { kind: 'solo', suit: 'herz', tout: true },
      TURNIER_RULES,
      0,
    );
    expect(tout).toBe(18);
    // Solo ohne Tout: sicher schwarz gewonnen, 3 × 4 = 12, keine Laufenden.
    const solo = ansageWert([...hand], { kind: 'solo', suit: 'herz' }, TURNIER_RULES, 0);
    expect(solo).toBe(12);
  });
});
