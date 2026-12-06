import { describe, expect, it } from 'vitest';
import {
  type Bot,
  type HandView,
  type RuleSet,
  CLASSIC_CONTRACTS,
  DEFAULT_RULES,
  TURNIER_RULES,
  applyAction,
  dealHand,
  handViewFor,
  orderFor,
} from '@schafkopf/core';
import { type NetEvaluator, type NetOutput, createNetBot, createStrongBot } from '../src';
import { haveWeights, netEvaluator } from './netz';
import { playHand } from './simulate';

/*
 * Bot „KI“ (B7): Regeltreue, Rückfall, Rechnen über `prepare` (wie im Web Worker) und Kontra nur
 * mit Trumpf. Die Kodierung selbst prüft der Differentialtest gegen den Rust-Kern
 * (`scripts/netz/difftest`), die Inferenz `netzSknn.test.ts`.
 */

const ki = (net: NetEvaluator) => (seed: number) => createNetBot(seed, { net, fallback: 'normal' });

describe.skipIf(!haveWeights)('Bot „KI“ mit Netz', () => {
  const net = netEvaluator();

  it(
    'spielt nur erlaubte Züge – mit allen Spielarten, Kontra, Ramsch, Hausregeln und Turnierregeln',
    { timeout: 120_000 },
    () => {
      const rules: RuleSet[] = [
        { ...DEFAULT_RULES, kontra: true },
        {
          ...DEFAULT_RULES,
          kontra: true,
          allPassed: 'ramsch',
          contracts: [...CLASSIC_CONTRACTS, 'hochzeit', 'eisenbahner', 'hawaii'],
        },
        { ...DEFAULT_RULES, deck: 'kurz' },
        // Regelsatz „Turnier (SCB 2025)“ (K8): Mindeststufen, Spritze bis zur zweiten Karte.
        TURNIER_RULES,
      ];
      for (const r of rules) {
        for (let i = 0; i < 40; i++) {
          const bots = [0, 1, 2, 3].map((s) => ki(net)(100 * i + s));
          expect(playHand(bots, 500 + i, i % 4, r).phase).toBe('finished');
        }
      }
    },
  );

  it('sagt Kontra nur mit Trumpf (Spritze, A8)', { timeout: 60_000 }, () => {
    const rules = { ...DEFAULT_RULES, kontra: true };
    let kontras = 0;
    for (let i = 0; i < 200; i++) {
      const bots = [0, 1, 2, 3].map((s) => ki(net)(7 * i + s));
      playHand(bots, 900 + i, i % 4, rules, (seat, action, state) => {
        if (action.type !== 'double' || state.doubling.kontra !== null) return;
        kontras++;
        const order = orderFor(state.contract!, 0);
        expect(state.hands[seat]!.some((c) => order.trumps.includes(c))).toBe(true);
      });
    }
    expect(kontras).toBeGreaterThan(0);
  });

  it(
    'rechnet über `prepare` asynchron und entscheidet dann wie direkt',
    { timeout: 60_000 },
    async () => {
      const asyncNet: NetEvaluator = {
        evaluate: (x) => Promise.resolve(net.evaluate(x) as NetOutput),
      };
      const rules = { ...DEFAULT_RULES, kontra: true };
      let prepared = 0;
      for (let i = 0; i < 12; i++) {
        const direct = [0, 1, 2, 3].map((s) => ki(net)(40 + s));
        const viaWorker = [0, 1, 2, 3].map((s) => ki(asyncNet)(40 + s));
        let state = dealHand(rules, i % 4, 70 + i);
        while (state.phase !== 'finished') {
          const seat = state.turn;
          const view = handViewFor(state, seat);
          const pending = viaWorker[seat]!.prepare!(view, rules);
          if (pending) {
            prepared++;
            await pending;
          }
          const action = viaWorker[seat]!.decide(view, rules);
          expect(action).toEqual(direct[seat]!.decide(view, rules));
          const r = applyAction(state, { ...action, seat });
          expect(r.ok).toBe(true);
          if (r.ok) state = r.state;
        }
      }
      expect(prepared).toBeGreaterThan(50);
    },
  );
});

describe('Bot „KI“ ohne Netz', () => {
  it('spielt wie der Rückfall, solange keine Gewichte da sind', { timeout: 60_000 }, () => {
    const none: NetEvaluator = { evaluate: () => null };
    const rules = { ...DEFAULT_RULES, kontra: true };
    for (let i = 0; i < 6; i++) {
      const strong = (s: number) => createStrongBot(s, { rules, playBudget: 300 });
      const kiBots: Bot[] = [0, 1, 2, 3].map((s) =>
        createNetBot(10 * i + s, { net: none, rules, playBudget: 300 }),
      );
      const ref: Bot[] = [0, 1, 2, 3].map((s) => strong(10 * i + s));
      const seen: HandView[] = [];
      const a = playHand(kiBots, 30 + i, i % 4, rules, (_s, _a, st) =>
        seen.push(handViewFor(st, st.turn)),
      );
      const b = playHand(ref, 30 + i, i % 4, rules);
      expect(a.result!.payments).toEqual(b.result!.payments);
      expect(seen.length).toBeGreaterThan(0);
    }
  });
});
