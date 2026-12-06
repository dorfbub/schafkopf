import { describe, expect, it } from 'vitest';
import {
  type Action,
  type BidCall,
  type Card,
  type CompletedTrick,
  type Contract,
  type HandState,
  type RuleSet,
  type TableState,
  DEFAULT_RULES,
  TURNIER_RULES,
  allContracts,
  applyAction,
  applyPreset,
  applyTableAction,
  canDouble,
  createTable,
  dealHand,
  legalCalls,
  meldeMinimum,
  parseRuleOptions,
  presetOf,
  scoreHand,
  startHand,
} from '../src';

/**
 * Regelsatz „Turnier (SCB 2025)“ (REGELN.md, K8): jede Abweichung A1–A12 vom Standard einzeln.
 */

function act(state: HandState, action: Action): HandState {
  const result = applyAction(state, action);
  if (!result.ok) throw new Error(`${result.error}: ${JSON.stringify(action)}`);
  return result.state;
}

function withHands(rules: RuleSet, dealer: number, hands: Card[][]): HandState {
  return {
    ...dealHand(rules, dealer, 1),
    hands: hands.map((h) => [...h]),
    initialHands: hands.map((h) => [...h]),
  };
}

function bids(state: HandState, calls: BidCall[]): HandState {
  for (const call of calls) state = act(state, { type: 'bid', seat: state.turn, call });
  return state;
}

/** Fertiges Spiel mit gewünschtem Ergebnis; Gegenstiche gewinnt Sitz 1. */
function finished(options: {
  rules?: RuleSet;
  contract: Contract;
  partner?: number;
  partyPoints: number;
  partyTricks: number;
  initialHands?: Card[][];
  kontra?: number;
}): HandState {
  const rules = options.rules ?? TURNIER_RULES;
  const tricks: CompletedTrick[] = Array.from({ length: 8 }, (_, i) => {
    const forParty = i < options.partyTricks;
    const points = forParty
      ? i === 0
        ? options.partyPoints
        : 0
      : i === options.partyTricks
        ? 120 - options.partyPoints
        : 0;
    return { leader: 0, cards: [], winner: forParty ? 0 : 1, points };
  });
  const base = dealHand(rules, 3, 7);
  return {
    ...base,
    phase: 'finished',
    contract: options.contract,
    declarer: 0,
    partner: options.partner ?? null,
    initialHands: options.initialHands ?? base.initialHands,
    hands: [[], [], [], []],
    tricks,
    doubling: { kontra: options.kontra ?? null, re: null },
  };
}

const GRAS: Contract = { kind: 'sauspiel', suit: 'gras' };
const SOLO: Contract = { kind: 'solo', suit: 'eichel' };

/** Weder Spieler- noch Gegenpartei hat Laufende (Ober abwechselnd verteilt). */
const NEUTRAL: Card[][] = [
  ['EO', 'HO', 'EU', 'HU', 'EA', 'GA', 'HA', 'SA'],
  ['GO', 'SO', 'GU', 'SU', 'E10', 'G10', 'H10', 'S10'],
  ['EK', 'GK', 'HK', 'SK', 'E9', 'G9', 'H9', 'S9'],
  ['E8', 'G8', 'H8', 'S8', 'E7', 'G7', 'H7', 'S7'],
];
/** Sitz 0 hat alle Ober und Unter (Sie) – im Solo vier Laufende und mehr. */
const MIT_SIE: Card[][] = [
  ['EO', 'GO', 'HO', 'SO', 'EU', 'GU', 'HU', 'SU'],
  ['EA', 'GA', 'HA', 'SA', 'E10', 'G10', 'H10', 'S10'],
  ['EK', 'GK', 'HK', 'SK', 'E9', 'G9', 'H9', 'S9'],
  ['E8', 'G8', 'H8', 'S8', 'E7', 'G7', 'H7', 'S7'],
];

describe('Regelsatz „Turnier (SCB 2025)“', () => {
  it('ist gültig, der Standard bleibt Standard', () => {
    expect(parseRuleOptions(TURNIER_RULES)).not.toBeNull();
    expect(presetOf(DEFAULT_RULES)).toBe('standard');
    expect(presetOf(TURNIER_RULES)).toBe('turnier');
    expect(presetOf({ ...TURNIER_RULES, sie: true })).toBeNull();
  });

  it('applyPreset übernimmt die Spielregeln, Bot-Stärke und Kartenbild bleiben', () => {
    const own = { ...DEFAULT_RULES, botStrength: 'stark' as const, cardSet: 'franzoesisch' };
    const turnier = applyPreset(own, 'turnier');
    expect(presetOf(turnier)).toBe('turnier');
    expect(turnier.botStrength).toBe('stark');
    expect(turnier.cardSet).toBe('franzoesisch');
    expect(presetOf(applyPreset(turnier, 'standard'))).toBe('standard');
  });

  it('weist unpassende Werte der neuen Felder ab', () => {
    expect(parseRuleOptions({ ...TURNIER_RULES, toutFaktor: 4 })).toBeNull();
    expect(parseRuleOptions({ ...TURNIER_RULES, einheit: 'mark' })).toBeNull();
    expect(parseRuleOptions({ ...TURNIER_RULES, mindeststufen: 'ja' })).toBeNull();
    expect(
      parseRuleOptions({
        ...TURNIER_RULES,
        kontraRegeln: { ...TURNIER_RULES.kontraRegeln, bis: 3 },
      }),
    ).toBeNull();
  });
});

describe('A1 – nur Sauspiel, Farbwenz, Wenz, Solo', () => {
  it('kein Geier, kein Bettel, keine Hochzeit; Tout zu den Einzelspielen', () => {
    const kinds = new Set(allContracts(TURNIER_RULES).map((c) => c.kind));
    expect([...kinds].sort()).toEqual(['farbwenz', 'sauspiel', 'solo', 'wenz']);
    const touts = allContracts(TURNIER_RULES).filter((c) => c.tout);
    expect(new Set(touts.map((c) => c.kind))).toEqual(new Set(['farbwenz', 'wenz', 'solo']));
  });
});

describe('A2/A3 – Spielpunkte ohne Laufende, Tout dreifach', () => {
  const payments = (s: HandState) => scoreHand(s).payments;

  it('Sauspiel einfach / Schneider / Schwarz: je 1 / 2 / 3', () => {
    const base = { contract: GRAS, partner: 2, initialHands: NEUTRAL };
    expect(payments(finished({ ...base, partyPoints: 70, partyTricks: 5 }))).toEqual([
      1, -1, 1, -1,
    ]);
    expect(payments(finished({ ...base, partyPoints: 95, partyTricks: 6 }))).toEqual([
      2, -2, 2, -2,
    ]);
    expect(payments(finished({ ...base, partyPoints: 120, partyTricks: 8 }))).toEqual([
      3, -3, 3, -3,
    ]);
    // Verloren: Spielerpartei zahlt.
    expect(payments(finished({ ...base, partyPoints: 60, partyTricks: 4 }))).toEqual([
      -1, 1, -1, 1,
    ]);
  });

  it('Einzelspiel: je Gegner 2 / 3 / 4, der Spieler das Dreifache', () => {
    const base = { contract: SOLO, initialHands: NEUTRAL };
    expect(payments(finished({ ...base, partyPoints: 70, partyTricks: 5 }))).toEqual([
      6, -2, -2, -2,
    ]);
    expect(payments(finished({ ...base, partyPoints: 95, partyTricks: 6 }))).toEqual([
      9, -3, -3, -3,
    ]);
    expect(payments(finished({ ...base, partyPoints: 120, partyTricks: 8 }))).toEqual([
      12, -4, -4, -4,
    ]);
    expect(payments(finished({ ...base, partyPoints: 40, partyTricks: 2 }))).toEqual([-6, 2, 2, 2]);
  });

  it('Laufende zählen nicht (im Standard schon)', () => {
    const state = finished({
      contract: SOLO,
      partyPoints: 70,
      partyTricks: 5,
      initialHands: MIT_SIE,
    });
    const result = scoreHand(state);
    expect(result.outcome!.details).toMatchObject({ laufende: 0 });
    expect(result.payments).toEqual([6, -2, -2, -2]);
    const standard = scoreHand({ ...state, rules: { ...DEFAULT_RULES, sie: false } });
    expect(standard.outcome!.details).toMatchObject({ laufende: 8 });
  });

  it('Tout: je Gegner 6, Spieler 18; verloren genauso', () => {
    const tout = { ...SOLO, tout: true };
    expect(payments(finished({ contract: tout, partyPoints: 120, partyTricks: 8 }))).toEqual([
      18, -6, -6, -6,
    ]);
    expect(payments(finished({ contract: tout, partyPoints: 110, partyTricks: 7 }))).toEqual([
      -18, 6, 6, 6,
    ]);
  });

  it('Standard: Tout weiter doppelt', () => {
    const tout = { ...SOLO, tout: true };
    const state = finished({
      rules: { ...DEFAULT_RULES, sie: false },
      contract: tout,
      partyPoints: 120,
      partyTricks: 8,
      initialHands: NEUTRAL,
    });
    expect(scoreHand(state).outcome!.value).toBe(100);
  });
});

describe('A4 – kein Sie', () => {
  it('das Sie-Blatt spielt Solo-Tout und bekommt 18', () => {
    const state = finished({
      contract: { ...SOLO, tout: true },
      partyPoints: 120,
      partyTricks: 8,
      initialHands: MIT_SIE,
    });
    const result = scoreHand(state);
    expect(result.outcome!.details).toMatchObject({ sie: false });
    expect(result.payments).toEqual([18, -6, -6, -6]);
  });
});

// Sitz 0 sagt ein Gras-Sauspiel an, Sitz 2 hat die Gras-Sau. Sitz 1 hat Trümpfe, Sitz 3 keinen.
const SPRITZE_HANDS: Card[][] = [
  ['EO', 'GO', 'HO', 'SO', 'EU', 'GU', 'HA', 'G7'],
  ['SU', 'HU', 'H10', 'HK', 'H9', 'H8', 'H7', 'E7'],
  ['GA', 'G10', 'GK', 'G9', 'G8', 'EA', 'E10', 'EK'],
  ['SA', 'S10', 'SK', 'S9', 'S8', 'S7', 'E9', 'E8'],
];

function spritzeSpiel(hands = SPRITZE_HANDS, dealer = 3): HandState {
  let state = withHands(TURNIER_RULES, dealer, hands);
  while (state.phase === 'bidding' && state.auction.stage === 'interest') {
    const call: BidCall = state.turn === 0 ? { type: 'interest' } : { type: 'pass' };
    state = act(state, { type: 'bid', seat: state.turn, call });
  }
  return act(state, { type: 'bid', seat: 0, call: { type: 'declare', contract: GRAS } });
}

describe('A5–A8 – Spritze', () => {
  it('A5: standardmäßig an', () => {
    expect(TURNIER_RULES.kontra).toBe(true);
    expect(canDouble(spritzeSpiel(), 1)).toBe(true);
  });

  it('A6: bis vor der zweiten Karte – auch direkt nach der ersten', () => {
    const state = spritzeSpiel();
    const eins = act(state, { type: 'play', seat: 0, card: 'EO' });
    expect(canDouble(eins, 1)).toBe(true);
    const spritze = act(eins, { type: 'double', seat: 1 });
    expect(spritze.doubling).toEqual({ kontra: 1, re: null });
    const zwei = act(eins, { type: 'play', seat: 1, card: 'H7' });
    expect(canDouble(zwei, 1)).toBe(false);
    expect(applyAction(zwei, { type: 'double', seat: 1 })).toEqual({
      ok: false,
      error: 'illegal_double',
    });
  });

  it('A7: kein Re', () => {
    const spritze = act(spritzeSpiel(), { type: 'double', seat: 1 });
    for (const seat of [0, 1, 2, 3]) expect(canDouble(spritze, seat)).toBe(false);
    expect(applyAction(spritze, { type: 'double', seat: 0 })).toEqual({
      ok: false,
      error: 'illegal_double',
    });
  });

  it('A8: nur mit Trumpf auf der Hand', () => {
    const state = spritzeSpiel();
    expect([0, 1, 2, 3].map((s) => canDouble(state, s))).toEqual([false, true, false, false]);
    expect(applyAction(state, { type: 'double', seat: 3 })).toEqual({
      ok: false,
      error: 'illegal_double',
    });
    // Im Standard mit Kontra darf auch der Gegenspieler ohne Trumpf.
    const standard = { ...state, rules: { ...DEFAULT_RULES, kontra: true } };
    expect(canDouble(standard, 3)).toBe(true);
  });

  it('A8: wer seinen einzigen Trumpf gerade als erste Karte gespielt hat, darf noch', () => {
    // Sitz 3 kommt heraus (Geber 2) und hat nur den Herz-Siebener als Trumpf.
    const hands = SPRITZE_HANDS.map((h) => [...h]);
    hands[1] = ['SU', 'HU', 'H10', 'HK', 'H9', 'H8', 'S7', 'E7'];
    hands[3] = ['SA', 'S10', 'SK', 'S9', 'S8', 'H7', 'E9', 'E8'];
    const state = spritzeSpiel(hands, 2);
    expect(state.turn).toBe(3);
    const ohne = act(state, { type: 'play', seat: 3, card: 'H7' });
    expect(ohne.hands[3]!.some((c) => c.startsWith('H'))).toBe(false);
    expect(canDouble(ohne, 3)).toBe(true);
    // Mit einer Farbe ausgespielt behält er den Trumpf auf der Hand – auch erlaubt.
    expect(canDouble(act(state, { type: 'play', seat: 3, card: 'SA' }), 3)).toBe(true);
  });
});

describe('A9 – unberechtigte Spritze', () => {
  const spritze = (contract: Contract, partyPoints: number, partyTricks: number) =>
    scoreHand(
      finished({
        contract,
        partner: contract.kind === 'sauspiel' ? 2 : undefined,
        partyPoints,
        partyTricks,
        initialHands: NEUTRAL,
        kontra: 1,
      }),
    );

  it('Sauspiel Schneider: +4, −2, Spritzender −6', () => {
    const r = spritze(GRAS, 95, 7);
    expect(r.payments).toEqual([4, -6, 4, -2]);
    expect(r.unberechtigteSpritze).toBe(1);
  });

  it('Sauspiel Schwarz: +6, −3, Spritzender −9', () => {
    expect(spritze(GRAS, 120, 8).payments).toEqual([6, -9, 6, -3]);
  });

  it('Einzelspiel Schneider: +18, −3, Spritzender −12', () => {
    expect(spritze(SOLO, 95, 7).payments).toEqual([18, -12, -3, -3]);
  });

  it('Einzelspiel Schwarz: +24, −4, Spritzender −16', () => {
    expect(spritze(SOLO, 120, 8).payments).toEqual([24, -16, -4, -4]);
  });

  it('berechtigt mit zwei Stichen oder schneiderfrei: alle zahlen doppelt', () => {
    const zweiStiche = spritze(GRAS, 95, 6);
    expect(zweiStiche.payments).toEqual([4, -4, 4, -4]);
    expect(zweiStiche.unberechtigteSpritze).toBeUndefined();
    expect(spritze(SOLO, 89, 7).payments).toEqual([12, -4, -4, -4]);
  });

  it('nicht beim Tout', () => {
    const r = spritze({ ...SOLO, tout: true }, 120, 8);
    expect(r.payments).toEqual([36, -12, -12, -12]);
    expect(r.unberechtigteSpritze).toBeUndefined();
  });
});

// Jedes Blatt darf einen Farbwenz, Wenz oder ein Solo ansagen (keine Mindestanforderung an das
// Blatt). Die Mindeststufe sperrt also nur, wenn diese Spielarten am Tisch fehlen.
describe('A10 – Mindeststufen beim Melden', () => {
  it('meldeMinimum: frei, Farbwenz, Wenz, Solo', () => {
    const interest = (seat: number) => ({ seat, call: { type: 'interest' } as const });
    const pass = (seat: number) => ({ seat, call: { type: 'pass' } as const });
    expect(meldeMinimum(TURNIER_RULES, [])).toBeNull();
    expect(meldeMinimum(TURNIER_RULES, [pass(1)])).toBeNull();
    expect(meldeMinimum(TURNIER_RULES, [pass(1), interest(2)])).toEqual({ kind: 'farbwenz' });
    expect(meldeMinimum(TURNIER_RULES, [interest(1), interest(2)])).toEqual({ kind: 'wenz' });
    expect(meldeMinimum(TURNIER_RULES, [interest(1), interest(2), interest(3)])).toEqual({
      kind: 'solo',
    });
    expect(meldeMinimum(DEFAULT_RULES, [interest(1), interest(2)])).toBeNull();
  });

  it('wer hinter einem Melder nur ein Sauspiel hätte, muss „weiter“ sagen', () => {
    const rules: RuleSet = { ...TURNIER_RULES, contracts: ['sauspiel'] };
    let state = dealHand(rules, 3, 11);
    state = act(state, { type: 'bid', seat: 0, call: { type: 'interest' } });
    expect(legalCalls(state, 1)).toEqual([{ type: 'pass' }]);
    // Im Standard dürfte er „Ich würde“ sagen.
    const standard = dealHand({ ...rules, mindeststufen: false }, 3, 11);
    const after = act(standard, { type: 'bid', seat: 0, call: { type: 'interest' } });
    expect(legalCalls(after, 1).map((c) => c.type)).toContain('interest');
  });

  it('im Zweikampf wird kein Sauspiel genannt', () => {
    let state = dealHand(TURNIER_RULES, 3, 11);
    state = bids(state, [
      { type: 'interest' },
      { type: 'interest' },
      { type: 'pass' },
      { type: 'pass' },
    ]);
    expect(state.auction.stage).toBe('duel');
    expect(state.turn).toBe(1);
    const named = legalCalls(state, 1).flatMap((c) => (c.type === 'name' ? [c.level.kind] : []));
    expect(named).not.toContain('sauspiel');
    expect(named[0]).toBe('farbwenz');
  });
});

describe('A12 – nach Zusammenwerfen gibt derselbe Geber', () => {
  function table(rules: RuleSet): TableState {
    const t = createTable(rules);
    const seats = t.seats.map(() => ({ name: 'x', kind: 'bot' as const, connected: true }));
    return { ...t, seats };
  }

  function passAll(t: TableState): TableState {
    for (let i = 0; i < 4; i++) {
      const hand = t.hand!;
      const r = applyTableAction(t, { type: 'bid', seat: hand.turn, call: { type: 'pass' } });
      if (!r.ok) throw new Error(r.error);
      t = r.table;
    }
    return t;
  }

  function next(t: TableState, seed: number): TableState {
    const r = startHand(t, seed);
    if (!r.ok) throw new Error(r.error);
    return r.table;
  }

  it('Turnier: Geber bleibt, Spielnummer zählt weiter', () => {
    let t = next(table(TURNIER_RULES), 1);
    expect(t.dealer).toBe(0);
    t = passAll(t);
    expect(t.hand!.result!.kind).toBe('passed');
    t = next(t, 2);
    expect(t.dealer).toBe(0);
    expect(t.handNo).toBe(2);
  });

  it('Standard: der Nächste gibt', () => {
    let t = next(table(DEFAULT_RULES), 1);
    t = passAll(t);
    expect(next(t, 2).dealer).toBe(1);
  });

  it('mit Stock wandert der Geber trotz gleicherGeber', () => {
    let t = next(table({ ...TURNIER_RULES, allPassed: 'stock' }), 1);
    t = passAll(t);
    expect(next(t, 2).dealer).toBe(1);
  });
});
