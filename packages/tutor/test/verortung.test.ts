import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  type Bot,
  type CompletedTrick,
  type HandState,
  type RuleSet,
  DEFAULT_RULES,
  applyAction,
  card,
  dealHand,
  handViewFor,
  orderFor,
} from '@schafkopf/core';
import { createHeuristicBot, createNetBot, loadModel, modelEvaluator } from '@schafkopf/bots';
import { type TutorInput, netChoices, questionsFor, verortung, verortungInput } from '../src';

/*
 * Kartenverortung für Max (T7): Rechnung auf dem Hilfskopf des Netzes (B7). Geprüft wird der ganze
 * Weg Sicht → Kodierung → Netz → Karten der App, unter anderem mit der Trefferquote beim
 * Rufsau-Besitzer in den Stichen 1–3 (P11: 74 %).
 */

const WEIGHTS = new URL('../../../apps/web/public/netz/seed1-ende.int8.sknn', import.meta.url);
const RULES: RuleSet = {
  ...DEFAULT_RULES,
  contracts: ['sauspiel', 'farbwenz', 'wenz', 'solo'],
  kontra: true,
};

describe.skipIf(!existsSync(WEIGHTS))('Kartenverortung aus dem Netz', () => {
  const net = modelEvaluator(loadModel(readFileSync(WEIGHTS)));
  const evaluate = (x: Float32Array) => {
    const out = net.evaluate(x);
    if (!out || out instanceof Promise) throw new Error('Netz rechnet nicht direkt');
    return out;
  };

  /** Spielt Partien mit Heuristik-Bots und ruft `visit` an jedem Kartenzug mit der Sicht des Ziehenden. */
  function walk(
    games: number,
    visit: (input: TutorInput, state: HandState) => void,
    bot: (seed: number) => Bot = createHeuristicBot,
  ) {
    for (let g = 0; g < games; g++) {
      const bots: Bot[] = [0, 1, 2, 3].map((s) => bot(31 * g + s));
      let state = dealHand(RULES, g % 4, 4000 + g);
      const history: CompletedTrick[] = [];
      while (state.phase !== 'finished') {
        const seat = state.turn;
        const view = handViewFor(state, seat);
        if (state.phase === 'playing')
          visit({ view, rules: RULES, seat, history: [...history] }, state);
        const action = bots[seat]!.decide(view, RULES);
        const r = applyAction(state, { ...action, seat });
        if (!r.ok) throw new Error(r.error);
        if (r.state.tricks.length > state.tricks.length) history.push(r.state.tricks.at(-1)!);
        state = r.state;
      }
    }
  }

  it('verteilt jede ungesehene Karte auf die drei anderen, Summe 1', { timeout: 60_000 }, () => {
    let checked = 0;
    walk(30, (input, state) => {
      const x = verortungInput(input);
      if (!x) return;
      const v = verortung(input, evaluate(x))!;
      const unseen = state.hands.flatMap((h, s) => (s === input.seat ? [] : h));
      expect(v.cards.map((c) => c.card).sort()).toEqual([...unseen].sort());
      for (const c of v.cards) {
        expect(c.seats.map((s) => s.seat)).not.toContain(input.seat);
        expect(c.seats.reduce((a, s) => a + s.p, 0)).toBeCloseTo(1, 5);
      }
      // Erwartete Trümpfe draußen = Zahl der ungesehenen Trümpfe.
      const trumpsOut = v.trumps.reduce((a, t) => a + t.expected, 0);
      const order = orderFor(state.contract!, 0);
      expect(trumpsOut).toBeCloseTo(unseen.filter((c) => order.trumps.includes(c)).length, 4);
      checked++;
    });
    expect(checked).toBeGreaterThan(100);
  });

  /** Trefferquote beim Rufsau-Besitzer in den Stichen 1–3, aus Sicht aller Nicht-Besitzer. */
  function rufsauRate(games: number, bot?: (seed: number) => Bot): { hits: number; total: number } {
    let hits = 0;
    let total = 0;
    walk(
      games,
      (input, state) => {
        if (state.contract?.kind !== 'sauspiel' || state.tricks.length > 2) return;
        const x = verortungInput(input);
        if (!x) return;
        const v = verortung(input, evaluate(x))!;
        if (!v.rufsau) return;
        const sau = card(state.contract.suit!, 'A');
        const owner = state.hands.findIndex((h) => h.includes(sau));
        if (owner === input.seat || owner < 0) return;
        total++;
        if (v.rufsau.seats[0]!.seat === owner) hits++;
      },
      bot,
    );
    return { hits, total };
  }

  // P11 (H2a): 74 % in den Stichen 1–3, gemessen mit dem Agenten als Besitzer der Rufsau – das Netz
  // liest dann sein eigenes Spiel. Mit Heuristik-Bots als Besitzern ist es weniger, aber deutlich
  // über der Logik der gefallenen Karten (55 %).
  it('findet den Rufsau-Besitzer in den Stichen 1–3 meist', { timeout: 300_000 }, () => {
    const heuristik = rufsauRate(400);
    const ki = rufsauRate(400, (seed) =>
      createNetBot(seed, { net, fallback: 'normal', rules: RULES }),
    );
    const pct = (r: { hits: number; total: number }) =>
      `${r.hits} von ${r.total} (${((100 * r.hits) / r.total).toFixed(1)} %)`;
    process.stderr.write(
      `Rufsau-Besitzer in Stich 1–3: Heuristik-Bots ${pct(heuristik)}, KI-Bots ${pct(ki)}\n`,
    );
    expect(heuristik.total).toBeGreaterThan(300);
    expect(heuristik.hits / heuristik.total).toBeGreaterThan(0.6);
    expect(ki.hits / ki.total).toBeGreaterThan(0.68);
  });

  it('zweite Meinung: die häufigste Karte ist die, die der Bot „KI“ spielt', () => {
    const ki = createNetBot(1, { net, fallback: 'normal', rules: RULES });
    let checked = 0;
    walk(10, (input) => {
      if (input.view.turn !== input.seat || input.view.legalCards.length < 2) return;
      const x = verortungInput(input);
      if (!x || input.view.canDouble) return;
      const choices = netChoices(input, evaluate(x));
      expect(choices.reduce((a, c) => a + c.share, 0)).toBeCloseTo(1, 5);
      // Der Bot schreibt den Verlauf selbst mit; hier bekommt er nur diese eine Sicht, also
      // frisch je Lage, mit dem Verlauf aus der Eingabe nachgespielt.
      const action = ki.decide(input.view, RULES);
      if (action.type === 'play' && input.history.length === 0) {
        expect(action.card).toBe(choices[0]!.card);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(5);
  });

  it('bietet die Frage nur an, wo das Netz das Spiel kennt', () => {
    let offered = 0;
    walk(10, (input) => {
      const ids = questionsFor(input).map((q) => q.id);
      const known = verortungInput(input) !== null;
      expect(ids.includes('frage.karte.wo')).toBe(known);
      if (known) offered++;
    });
    expect(offered).toBeGreaterThan(20);
    const ramsch: RuleSet = { ...RULES, allPassed: 'ramsch' };
    let state = dealHand(ramsch, 0, 1);
    for (let i = 0; i < 4; i++) {
      const r = applyAction(state, { seat: state.turn, type: 'bid', call: { type: 'pass' } });
      if (r.ok) state = r.state;
    }
    if (state.phase === 'playing') {
      const view = handViewFor(state, state.turn);
      const ids = questionsFor({ view, rules: ramsch, seat: state.turn, history: [] }).map(
        (q) => q.id,
      );
      expect(ids).not.toContain('frage.karte.wo');
    }
  });
});
