import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  type HandState,
  type TableState,
  applyAction,
  changeRules,
  createTable,
  dealHand,
  fallbackAction,
  handViewFor,
  holdsBotWindow,
  parseAction,
  pendingSeats,
} from '../src';

describe('Spielschnittstelle für den Host', () => {
  it('parseAction übernimmt nur die bekannten Felder', () => {
    expect(parseAction({ type: 'play', card: 'EO', seat: 3, extra: 1 })).toEqual({
      type: 'play',
      card: 'EO',
    });
    expect(parseAction({ type: 'double', seat: 3 })).toEqual({ type: 'double' });
    expect(parseAction({ type: 'bid', call: { type: 'pass', extra: 1 } })).toEqual({
      type: 'bid',
      call: { type: 'pass' },
    });
    expect(
      parseAction({
        type: 'bid',
        call: { type: 'declare', contract: { kind: 'wenz', tout: false, extra: 1 } },
      }),
    ).toEqual({ type: 'bid', call: { type: 'declare', contract: { kind: 'wenz' } } });
    expect(
      parseAction({ type: 'bid', call: { type: 'name', level: { kind: 'solo', tout: true } } }),
    ).toEqual({ type: 'bid', call: { type: 'name', level: { kind: 'solo', tout: true } } });
    expect(parseAction({ type: 'prelude', move: { type: 'accept', cards: ['EO'] } })).toEqual({
      type: 'prelude',
      move: { type: 'accept' },
    });
  });

  it('parseAction liefert ein frisches Objekt', () => {
    const raw = { type: 'prelude', move: { type: 'give', cards: ['EO'] } };
    const parsed = parseAction(raw);
    expect(parsed).toEqual(raw);
    expect(parsed).not.toBe(raw);
    raw.move.cards.push('GO');
    expect(parsed).toEqual({ type: 'prelude', move: { type: 'give', cards: ['EO'] } });
  });

  it('parseAction weist falsche Formen ab', () => {
    const broken: unknown[] = [
      null,
      undefined,
      'play',
      {},
      { type: 'quatsch' },
      { type: 'play' },
      { type: 'play', card: 'XX' },
      { type: 'bid' },
      { type: 'bid', call: { type: 'quatsch' } },
      { type: 'bid', call: { type: 'name', level: null } },
      { type: 'bid', call: { type: 'declare', contract: {} } },
      { type: 'prelude' },
      { type: 'prelude', move: { type: 'give', cards: ['XX'] } },
      { type: 'prelude', move: { type: 'give', cards: Array.from({ length: 9 }, () => 'EO') } },
    ];
    for (const raw of broken) expect(parseAction(raw)).toBeNull();
  });

  it('pendingSeats nennt den Sitz am Zug, nach Spielende keinen', () => {
    const state = dealHand(DEFAULT_RULES, 0, 1);
    expect(pendingSeats(state)).toEqual([state.turn]);
    expect(pendingSeats({ ...state, phase: 'finished' })).toEqual([]);
  });

  it('fallbackAction liefert in jeder Phase einen erlaubten Zug', () => {
    let state: HandState = dealHand(DEFAULT_RULES, 0, 1);
    for (let step = 0; step < 100 && state.phase !== 'finished'; step++) {
      const seat = pendingSeats(state)[0]!;
      const result = applyAction(state, { ...fallbackAction(handViewFor(state, seat)), seat });
      if (!result.ok) throw new Error(result.error);
      state = result.state;
    }
    expect(state.phase).toBe('finished');
  });

  it('holdsBotWindow gilt, solange ein Sitz Kontra sagen darf', () => {
    const dealt = dealHand({ ...DEFAULT_RULES, kontra: true }, 0, 1);
    const playing: HandState = {
      ...dealt,
      phase: 'playing',
      contract: { kind: 'wenz' },
      declarer: 1,
    };
    expect([0, 1, 2, 3].map((seat) => holdsBotWindow(playing, seat))).toEqual([
      true,
      false,
      true,
      true,
    ]);
    expect(holdsBotWindow(dealt, 0)).toBe(false);
  });

  const seated = (...taken: number[]): TableState => ({
    ...createTable(DEFAULT_RULES),
    seats: [0, 1, 2, 3].map((i) =>
      taken.includes(i) ? { name: `S${i}`, kind: 'human', connected: true } : null,
    ),
    dealer: 3,
  });
  const dreier = { ...DEFAULT_RULES, players: 3, deck: 'kurz' };

  it('changeRules setzt Spieler von wegfallenden Plätzen auf den ersten freien', () => {
    const table = seated(0, 3);
    const change = changeRules(table, dreier)!;
    expect(change.moves).toEqual([{ from: 3, to: 1 }]);
    expect(change.table.seats.map((s) => s?.name ?? null)).toEqual(['S0', 'S3', null]);
    expect(change.table.balances).toEqual([0, 0, 0]);
    expect(change.table.dealer).toBe(0);
    expect(change.table.rules.players).toBe(3);
    expect(table.seats).toHaveLength(4);
  });

  it('changeRules lässt Plätze, Stände und Geber bei gleicher Spielerzahl', () => {
    const table = seated(3);
    const change = changeRules(table, { ...DEFAULT_RULES, kontra: true })!;
    expect(change.moves).toEqual([]);
    expect(change.table).toEqual({ ...table, rules: { ...table.rules, kontra: true } });
  });

  it('changeRules weist unpassende Werte und zu viele Spieler ab', () => {
    expect(changeRules(seated(), null)).toBeNull();
    expect(changeRules(seated(), { ...DEFAULT_RULES, players: 5 })).toBeNull();
    expect(changeRules(seated(0, 1, 2, 3), dreier)).toBeNull();
  });
});
