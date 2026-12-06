import {
  type Card,
  type Contract,
  type HandState,
  type RuleSet,
  type Seat,
  DEFAULT_RULES,
  applyAction,
  createDeck,
  dealHand,
  handViewFor,
} from '@schafkopf/core';
import { describe, expect, it } from 'vitest';
import { createHeuristicBot } from '../src/heuristicBot';
import { NETZREGEL_IDS, NETZ_VERWORFEN, netzregelKontra } from '../src/netzregeln';

/**
 * Faustregeln aus dem Netz (P14) im Bot „Normal“: In der Lage der Regel spielt er ihre Wahl, ohne
 * Netzregeln (`netzregeln: false`, das alte „Normal“) etwas anderes.
 */

function lage(
  fixed: Partial<Record<Seat, Card[]>>,
  declarer: Seat,
  contract: Contract,
  cards: Card[],
  rules: RuleSet = DEFAULT_RULES,
  dealer: Seat = 3,
): HandState {
  const used = new Set(Object.values(fixed).flat());
  const rest = createDeck('lang').filter((c) => !used.has(c));
  const hands = [0, 1, 2, 3].map((s) => fixed[s as Seat] ?? rest.splice(0, 8));
  let s: HandState = {
    ...dealHand(rules, dealer, 1),
    hands,
    initialHands: hands.map((h) => [...h]),
  };
  const act = (seat: Seat, a: object) => {
    const r = applyAction(s, { ...a, seat } as never);
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  };
  for (let i = 0; i < 4; i++) {
    act(s.turn, { type: 'bid', call: { type: s.turn === declarer ? 'interest' : 'pass' } });
  }
  act(declarer, { type: 'bid', call: { type: 'declare', contract } });
  for (const c of cards) act(s.turn, { type: 'play', card: c });
  return s;
}

const SOLO: Contract = { kind: 'solo', suit: 'herz' };

function karte(state: HandState, netzregeln: boolean): Card {
  const bot = createHeuristicBot(7, { netzregeln });
  const a = bot.decide(handViewFor(state, state.turn), state.rules);
  if (a.type !== 'play') throw new Error(a.type);
  return a.card;
}

describe('Netzregeln im Bot „Normal“', () => {
  it('übernimmt sieben Regeln, K8v ist verworfen', () => {
    expect(NETZREGEL_IDS).toHaveLength(7);
    expect(NETZ_VERWORFEN).toEqual(['karte.partner.absichern.ohne.top']);
  });

  it('Solospieler wirft im leeren Stich einen Verlierer ab, statt zu stechen', () => {
    const s = lage(
      {
        0: ['G9', 'GA', 'G10', 'E8', 'E9', 'S8', 'H7', 'SA'],
        1: ['G8', 'GK', 'G7', 'E10', 'EK', 'S9', 'H8', 'SK'],
        2: ['EO', 'SO', 'EU', 'GU', 'HA', 'HK', 'S7', 'E7'],
      },
      2,
      SOLO,
      ['G9', 'G8'],
    );
    expect(karte(s, true)).toBe('S7');
    expect(karte(s, false)).not.toBe('S7');
  });

  it('Solo ohne Ober und Unter: mit dem kleinsten Trumpf ziehen', () => {
    const s = lage({ 0: ['HA', 'H10', 'HK', 'H9', 'H8', 'H7', 'EA', 'GA'] }, 0, SOLO, []);
    expect(karte(s, true)).toBe('H7');
    expect(karte(s, false)).toBe('HA');
  });

  it('Gegenspieler hebt den höchsten Trumpf für einen vollen Stich auf', () => {
    const s = lage(
      {
        0: ['GO', 'HO', 'SO', 'EU', 'H9', 'HA', 'GA', 'E7'],
        1: ['EO', 'H8', 'H7', 'SA', 'S10', 'G9', 'G8', 'E8'],
      },
      0,
      { kind: 'sauspiel', suit: 'eichel' },
      ['H9'],
    );
    expect(karte(s, true)).toBe('H7');
    expect(karte(s, false)).toBe('H8');
  });

  it('Kontra mit vier Trümpfen gegen ein Solo ab Kontra-Stärke −2', () => {
    expect(netzregelKontra(['EO', 'GO', 'EU', 'H9', 'EA', 'E7', 'G8', 'S7'], SOLO)).toBe(true);
    // Zwei Sauen: nein, auch wenn die Stärke reicht.
    expect(netzregelKontra(['EO', 'GO', 'EU', 'H9', 'EA', 'GA', 'G8', 'S7'], SOLO)).toBe(false);
    // Drei Trümpfe: nein.
    expect(netzregelKontra(['EO', 'GO', 'EU', 'E9', 'EA', 'E7', 'G8', 'S7'], SOLO)).toBe(false);
    // Gegen ein Sauspiel nie.
    expect(
      netzregelKontra(['EO', 'GO', 'EU', 'H9', 'EA', 'E7', 'G8', 'S7'], {
        kind: 'sauspiel',
        suit: 'gras',
      }),
    ).toBe(false);
    const rules = { ...DEFAULT_RULES, kontra: true };
    const s = lage({ 0: ['EO', 'GO', 'EU', 'H9', 'EA', 'E7', 'G8', 'S7'] }, 1, SOLO, [], rules);
    const view = handViewFor(s, 0);
    expect(createHeuristicBot(1).decide(view, rules)).toEqual({ type: 'double' });
    expect(createHeuristicBot(1, { netzregeln: false }).decide(view, rules).type).toBe('play');
  });
});
