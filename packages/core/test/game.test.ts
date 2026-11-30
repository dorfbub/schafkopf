import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  type HandState,
  applyAction,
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
});
