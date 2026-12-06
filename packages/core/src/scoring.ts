/**
 * Abrechnung eines fertig gespielten Spiels, in drei Stufen
 * (siehe docs/entwurf-sonderspiele.md, §6):
 *
 *  1. `Outcome` – wer hat gewonnen, was ist das Spiel wert (ohne Faktoren). Hängt als
 *     einzige Stufe an der Spielart: `MODES[kind].outcome` oder `partyOutcome`.
 *  2. `Factor`s – Verdopplungen: Jungfrau im Ramsch, Kontra/Re (K4), Bock vom Tisch (noch nicht
 *     gespielt).
 *  3. Zahlungen und Pott – für alle Spielarten dieselbe Formel.
 *
 * Tarif (siehe RuleSet.tariff): Grundtarif + Schneider + Schwarz + Laufende.
 * Tout: (Grundtarif + Laufende) × `toutFaktor` (Standard 2), ohne Schneider/Schwarz.
 * Sie: Grundtarif × 4. Laufende nur mit `laufendeZaehlen`.
 * Bettel: nur Grundtarif.
 */

import { type Card, createDeck } from './cards';
import type { HandState, Seat } from './hand';
import { type Contract, MODES, laufendeTrumpsFor } from './modes';
import type { LaufendeKind } from './rules';

/** Bestandteile des Spielwerts, für die Anzeige (U4). */
export type ValuePart = 'grundtarif' | 'schneider' | 'schwarz' | 'laufende' | 'tout' | 'sie';

/** Einzelheiten eines Spiels „Spielerpartei gegen Rest“. */
export interface PartyDetails {
  type: 'party';
  contract: Contract;
  declarer: Seat;
  /** Spielerpartei (Ansager, im Sauspiel plus Mitspieler). */
  party: Seat[];
  partyPoints: number;
  partyTricks: number;
  /** Hat die Spielerpartei gewonnen? */
  won: boolean;
  schneider: boolean;
  schwarz: boolean;
  laufende: number;
  sie: boolean;
}

/** Einzelheiten eines Ramschs (jeder für sich). Alle Listen nach Sitz. */
export interface RamschDetails {
  type: 'ramsch';
  /** Augen je Sitz. */
  points: number[];
  /** Gewonnene Stiche je Sitz. */
  tricks: number[];
  /** Wer verliert; `null` beim Durchmarsch. */
  loser: Seat | null;
  /** Wer mit Durchmarsch gewinnt; sonst `null`. */
  durchmarsch: Seat | null;
  /** Spieler ohne Stich, die verdoppeln (leer, wenn abgeschaltet oder beim Durchmarsch). */
  jungfrauen: Seat[];
}

/** Stufe 1 – wer hat gewonnen und was ist das Spiel wert (ohne Faktoren). */
export interface Outcome {
  winners: Seat[];
  losers: Seat[];
  /**
   * Spielwert: Jeder auf der größeren Seite zahlt bzw. bekommt diesen Betrag, die kleinere
   * Seite teilt sich die Gegensumme (2:2 je `value`, 1:3 dreifach für den Einzelnen).
   */
  value: number;
  /** `value` aufgeschlüsselt; die Beträge ergeben zusammen `value`. */
  parts: { label: ValuePart; amount: number }[];
  /** Hat die Spielerpartei gewonnen? `null`, wenn es keine gibt (Ramsch). */
  declarerWon: boolean | null;
  details: PartyDetails | RamschDetails;
}

/** Stufe 2 – ein Faktor auf den Spielwert. Die Reihenfolge ist egal. */
export interface Factor {
  reason: 'kontra' | 're' | 'jungfrau' | 'bock';
  factor: number;
}

/** Stufe 3 – Ergebnis eines Spiels mit Zahlungen und Pott. */
export interface HandResult {
  /** 'passed' = alle haben „weiter“ gesagt und es wurde nicht gespielt. */
  kind: 'passed' | 'played';
  /** `null` bei 'passed'. */
  outcome: Outcome | null;
  factors: Factor[];
  /** Saldo je Sitz. */
  payments: number[];
  /** Änderung des Potts (Stock). Immer gilt: Summe(payments) + potDelta = 0. */
  potDelta: number;
  /**
   * Unberechtigte Spritze (Turnier A9): wer gespritzt hat und die Verdopplung allein trägt.
   * Fehlt sonst.
   */
  unberechtigteSpritze?: Seat;
}

/** Ergebnis ohne Spiel und ohne Zahlungen (Zusammenwerfen). */
export function passedResult(players: number): HandResult {
  return {
    kind: 'passed',
    outcome: null,
    factors: [],
    payments: Array.from({ length: players }, () => 0),
    potDelta: 0,
  };
}

export function partyOf(state: Pick<HandState, 'declarer' | 'partner'>): Seat[] {
  if (state.declarer === null) return [];
  return state.partner === null || state.partner === state.declarer
    ? [state.declarer]
    : [state.declarer, state.partner];
}

/**
 * Laufende: Anzahl der höchsten Trümpfe in ununterbrochener Folge, die eine
 * Partei komplett hält – egal ob Spieler- oder Gegenpartei.
 */
export function countLaufende(
  trumps: readonly Card[],
  initialHands: readonly (readonly Card[])[],
  party: readonly Seat[],
): number {
  const inParty = (c: Card) => party.some((seat) => initialHands[seat]!.includes(c));
  if (trumps.length === 0) return 0;
  const side = inParty(trumps[0]!);
  let count = 0;
  for (const trump of trumps) {
    if (inParty(trump) !== side) break;
    count++;
  }
  return count;
}

/** Stufe 1 für alle Spiele „Spielerpartei gegen Rest“. */
export function partyOutcome(state: HandState): Outcome {
  const { contract, declarer, rules } = state;
  if (!contract || declarer === null) throw new Error('Abrechnung ohne Ansage');
  const mode = MODES[contract.kind];
  const players = rules.players;
  const party = partyOf(state);
  const inParty = (seat: Seat) => party.includes(seat);

  const partyTricks = state.tricks.filter((t) => inParty(t.winner));
  const partyPoints = partyTricks.reduce((sum, t) => sum + t.points, 0);
  const totalTricks = state.tricks.length;

  const deck = createDeck(rules.deck);
  const trumps = laufendeTrumpsFor(contract).filter((c) => deck.includes(c));
  const ober = deck.filter((c) => c.endsWith('O'));
  const unter = deck.filter((c) => c.endsWith('U'));
  const sie =
    rules.sie &&
    contract.kind === 'solo' &&
    state.initialHands[declarer]!.length === ober.length + unter.length &&
    [...ober, ...unter].every((c) => state.initialHands[declarer]!.includes(c));

  let won: boolean;
  let schneider = false;
  let schwarz = false;
  let laufende = 0;
  const base = rules.tariff[mode.tariff];
  const extra = rules.tariff.extra;
  let parts: Outcome['parts'] = [{ label: 'grundtarif', amount: base }];

  if (mode.goal === 'noTricks') {
    won = partyTricks.length === 0;
  } else {
    const run = countLaufende(trumps, state.initialHands, party);
    const threshold = mode.hasLaufende ? rules.laufende[contract.kind as LaufendeKind] : null;
    if (rules.laufendeZaehlen && threshold !== null && run >= threshold) laufende = run;

    if (sie) {
      won = true;
      laufende = 0;
      parts.push({ label: 'sie', amount: base * 3 });
    } else if (contract.tout) {
      won = partyTricks.length === totalTricks;
      if (laufende > 0) parts.push({ label: 'laufende', amount: laufende * extra });
      // Tout = (Grundtarif + Laufende) × Faktor (Standard 2, Turnier 3).
      const single = parts.reduce((sum, p) => sum + p.amount, 0);
      parts.push({ label: 'tout', amount: single * (rules.toutFaktor - 1) });
    } else {
      won = partyPoints >= 61;
      const loserTricks = won ? totalTricks - partyTricks.length : partyTricks.length;
      schwarz = loserTricks === 0;
      // Schneider frei: Gegner ab 30 Augen, Spielerpartei ab 31.
      schneider = schwarz || (won ? 120 - partyPoints < 30 : partyPoints < 31);
      if (schneider) parts.push({ label: 'schneider', amount: extra });
      if (schwarz) parts.push({ label: 'schwarz', amount: extra });
      if (laufende > 0) parts.push({ label: 'laufende', amount: laufende * extra });
    }
  }
  parts = parts.filter((p) => p.amount !== 0 || p.label === 'grundtarif');

  const opponents = Array.from({ length: players }, (_, s) => s).filter((s) => !inParty(s));
  return {
    winners: won ? party : opponents,
    losers: won ? opponents : party,
    value: parts.reduce((sum, p) => sum + p.amount, 0),
    parts,
    declarerWon: won,
    details: {
      type: 'party',
      contract,
      declarer,
      party,
      partyPoints,
      partyTricks: partyTricks.length,
      won,
      schneider,
      schwarz,
      laufende,
      sie,
    },
  };
}

/** Stufe 1: die Auswertung der Spielart, sonst die Partei-Abrechnung. */
export function outcomeOf(state: HandState): Outcome {
  if (!state.contract) throw new Error('Abrechnung ohne Ansage');
  return MODES[state.contract.kind].outcome?.(state) ?? partyOutcome(state);
}

/**
 * Stufe 2: Faktoren. Jede Jungfrau im Ramsch verdoppelt, Kontra und Re je ×2 (K4), dazu der
 * Übertrag vom Tisch (Bock, sonst 1). Sie wirken auf den Spielwert, nicht auf den Pott (Annahme 12).
 */
export function factorsFor(state: HandState, outcome: Outcome): Factor[] {
  const factors: Factor[] = [];
  if (outcome.details.type === 'ramsch') {
    factors.push(
      ...outcome.details.jungfrauen.map(() => ({ reason: 'jungfrau' as const, factor: 2 })),
    );
  }
  if (state.doubling.kontra !== null) factors.push({ reason: 'kontra', factor: 2 });
  if (state.doubling.re !== null) factors.push({ reason: 're', factor: 2 });
  if (state.carry.factor !== 1) factors.push({ reason: 'bock', factor: state.carry.factor });
  return factors;
}

/**
 * Stufe 3: Zahlungen. Jeder auf der größeren Seite zahlt bzw. bekommt `value × Faktoren`,
 * die kleinere Seite teilt sich die Gegensumme – bei 2:2, 1:3 und 3:1 dieselbe Formel.
 * Gewinnt die Spielerpartei, bekommt sie den Pott zu gleichen Teilen (Rest bleibt stehen).
 */
export function settleOutcome(
  outcome: Outcome,
  factors: readonly Factor[],
  players: number,
  pot: number,
): Pick<HandResult, 'payments' | 'potDelta'> {
  const { winners, losers } = outcome;
  const amount = factors.reduce((v, f) => v * f.factor, outcome.value);
  const larger = Math.max(winners.length, losers.length);
  const total = amount * larger;
  // Jeder Gewinner bekommt den gleichen ganzen Betrag; ein Rest bleibt im Pott (Annahme 21).
  const potShare = outcome.declarerWon === true && pot > 0 ? Math.floor(pot / winners.length) : 0;
  const potWon = potShare * winners.length;
  const payments = Array.from({ length: players }, (_, s) => {
    // `|| 0` macht aus −0 (Spielwert 0) eine schlichte 0.
    if (winners.includes(s)) return (total + potWon) / winners.length || 0;
    if (losers.includes(s)) return -total / losers.length || 0;
    return 0;
  });
  return { payments, potDelta: potWon > 0 ? -potWon : 0 };
}

/**
 * Unberechtigte Spritze (REGELN.md, „Turnier (SCB 2025)“, A9; Annahme 84): Kontra ohne Re, die
 * Gegenpartei bleibt Schneider und macht höchstens einen Stich, kein Tout. Gibt den Spritzenden
 * zurück, sonst `null`.
 */
export function unberechtigteSpritze(state: HandState, outcome: Outcome): Seat | null {
  const { kontra, re } = state.doubling;
  if (!state.rules.kontra || !state.rules.kontraRegeln.unberechtigt) return null;
  if (kontra === null || re !== null || outcome.details.type !== 'party') return null;
  const d = outcome.details;
  if (d.contract.tout) return null;
  const opponentTricks = state.tricks.length - d.partyTricks;
  return 120 - d.partyPoints <= 29 && opponentTricks <= 1 ? kontra : null;
}

/** Rechnet ein fertig gespieltes Spiel ab: alle drei Stufen. */
export function scoreHand(state: HandState): HandResult {
  const outcome = outcomeOf(state);
  const factors = factorsFor(state, outcome);
  const settled = settleOutcome(outcome, factors, state.rules.players, state.carry.pot);
  const spritzer = unberechtigteSpritze(state, outcome);
  if (spritzer !== null) {
    // Die übrigen Verlierer zahlen den Wert ohne die Spritze, der Spritzende den Rest.
    const single = settleOutcome(
      outcome,
      factors.filter((f) => f.reason !== 'kontra'),
      state.rules.players,
      state.carry.pot,
    );
    const payments = settled.payments.map((p, seat) =>
      outcome.losers.includes(seat) && seat !== spritzer ? single.payments[seat]! : p,
    );
    const others = payments.reduce((sum, p, seat) => (seat === spritzer ? sum : sum + p), 0);
    payments[spritzer] = -(others + settled.potDelta) || 0;
    return {
      kind: 'played',
      outcome,
      factors,
      payments,
      potDelta: settled.potDelta,
      unberechtigteSpritze: spritzer,
    };
  }
  return { kind: 'played', outcome, factors, ...settled };
}
