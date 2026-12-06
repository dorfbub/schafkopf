import {
  type Action,
  type Bot,
  type HandState,
  type PlayerAction,
  type RuleSet,
  type Seat,
  DEFAULT_RULES,
  applyAction,
  dealHand,
  handViewFor,
} from '@schafkopf/core';
import {
  createHeuristicBot,
  createMemory,
  netzKontraFuer,
  netzLageFuer,
  updateMemory,
} from '../src/heuristicBot';
import { NETZ_KANDIDATEN, type NetzregelId, netzregelKarte } from '../src/netzregeln';
import { createStrongBot } from '../src/strongBot';

/**
 * Faustregeln aus dem Netz (P14) in der App nachmessen. Verfahren wie im Forschungsprojekt
 * (`skbots::netzregeln`, „Abwandlung gegen Heuristik“) auf den Seeds der T4-Messung
 * (docs/STRATEGIEN.md, „Messung der Faustregeln“):
 *
 *  - Alle Sitze spielen das alte „Normal“ (Heuristik ohne Netzregeln). Spiel i: Seed i, Geber
 *    i mod 4, Bots Seed 2000 + 4i + Sitz.
 *  - Je Regel, Sitz und Spiel zählt das erste Vorkommen, an dem die Wahl der Regel von der Wahl
 *    der Heuristik abweicht. Dann wird das Spiel noch einmal gespielt, nur an dieser Stelle mit der
 *    Wahl der Regel; danach spielt wieder die alte Heuristik. Wert = Zahlung des Sitzes (Cent)
 *    mit Regel minus ohne, gemittelt; Fehler = Standardfehler.
 *  - Gesamteffekt (Duplikat): Ein Sitz spielt das neue „Normal“ (alle Regeln), die anderen das
 *    alte; Vergleich mit derselben Verteilung nur mit altem „Normal“. Jedes Spiel einmal je Sitz.
 *  - Stark: Ein Sitz spielt „Stark“ mit bzw. ohne Netzregeln (eigene Heuristik und Probespiele),
 *    die anderen drei das neue „Normal“.
 */

export interface RegelMessung {
  regel: NetzregelId;
  regelsatz: 'standard' | 'kontra';
  spiele: number;
  /** Entscheidungen, an denen die Regel greift (alle Sitze), und davon abweichend von der Heuristik. */
  vorkommen: number;
  abweichend: number;
  lagen: number;
  cents: number;
  fehler: number;
}

export interface Gepaart {
  spiele: number;
  /** Vergleiche (Spiele × Sitze). */
  paare: number;
  cents: number;
  fehler: number;
  verschieden: number;
}

export const rulesFor = (set: 'standard' | 'kontra'): RuleSet =>
  set === 'kontra' ? { ...DEFAULT_RULES, kontra: true } : DEFAULT_RULES;

const botSeed = (game: number, seat: Seat) => 2000 + 4 * game + seat;
const alt = (game: number, seat: Seat) =>
  createHeuristicBot(botSeed(game, seat), { netzregeln: false });

interface Eingriff {
  step: number;
  action: PlayerAction;
}

function spiele(
  game: number,
  rules: RuleSet,
  bots: readonly Bot[],
  eingriff: Eingriff | null,
  beobachter?: (state: HandState, seat: Seat, action: PlayerAction, step: number) => void,
): HandState {
  let state = dealHand(rules, game % 4, game);
  for (let step = 0; state.phase !== 'finished'; step++) {
    if (step > 200) throw new Error(`Spiel ${game} endet nicht`);
    const seat = state.turn;
    let action = bots[seat]!.decide(handViewFor(state, seat), rules);
    beobachter?.(state, seat, action, step);
    if (eingriff && eingriff.step === step) action = eingriff.action;
    const result = applyAction(state, { ...action, seat } as Action);
    if (!result.ok) throw new Error(`Unerlaubte Aktion (Spiel ${game}): ${result.error}`);
    state = result.state;
  }
  return state;
}

const altBots = (game: number) => [0, 1, 2, 3].map((s) => alt(game, s));

const stat = (xs: readonly number[]) => {
  const n = xs.length;
  const m = n > 0 ? xs.reduce((a, b) => a + b, 0) / n : 0;
  const v = n > 1 ? xs.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1) : 0;
  return { mean: m, se: Math.sqrt(v / Math.max(1, n)) };
};

/** Abwandlung gegen Heuristik für die Regeln `ids` (Spiele `von..bis`). Rohdaten je Regel. */
export function messeRegeln(
  ids: readonly NetzregelId[],
  set: 'standard' | 'kontra',
  von: number,
  bis: number,
  lagen: number,
): Map<NetzregelId, { vorkommen: number; abweichend: number; diffs: number[] }> {
  const rules = rulesFor(set);
  const z = new Map(ids.map((id) => [id, { vorkommen: 0, abweichend: 0, diffs: [] as number[] }]));
  for (let game = von; game <= bis; game++) {
    const memories = [0, 1, 2, 3].map(() => createMemory());
    const first = new Set<string>();
    const experimente: { id: NetzregelId; seat: Seat; step: number; action: PlayerAction }[] = [];
    const base = spiele(game, rules, altBots(game), null, (state, seat, action, step) => {
      const view = handViewFor(state, seat);
      updateMemory(memories[seat]!, view);
      for (const id of ids) {
        let forced: PlayerAction | null = null;
        if (id === 'kontra.einzel.vier.truempfe') {
          if (view.phase !== 'playing' || !netzKontraFuer(view)) continue;
          if (action.type !== 'double') forced = { type: 'double' };
        } else {
          if (view.phase !== 'playing' || view.legalCards.length < 2) continue;
          const lage = netzLageFuer(view, memories[seat]!, rules);
          const t = lage && netzregelKarte(lage, id);
          if (!t) continue;
          if (action.type === 'play' && action.card !== t.pick) {
            forced = { type: 'play', card: t.pick };
          }
        }
        const c = z.get(id)!;
        c.vorkommen++;
        if (!forced) continue;
        c.abweichend++;
        const key = `${id}/${seat}`;
        if (first.has(key)) continue;
        first.add(key);
        const pending = experimente.filter((e) => e.id === id).length;
        if (c.diffs.length + pending < lagen) experimente.push({ id, seat, step, action: forced });
      }
    });
    for (const e of experimente) {
      const arm = spiele(game, rules, altBots(game), { step: e.step, action: e.action });
      z.get(e.id)!.diffs.push(arm.result!.payments[e.seat]! - base.result!.payments[e.seat]!);
    }
  }
  return z;
}

export function zusammenfassen(
  id: NetzregelId,
  set: 'standard' | 'kontra',
  spieleGesamt: number,
  roh: { vorkommen: number; abweichend: number; diffs: number[] },
): RegelMessung {
  const s = stat(roh.diffs);
  return {
    regel: id,
    regelsatz: set,
    spiele: spieleGesamt,
    vorkommen: roh.vorkommen,
    abweichend: roh.abweichend,
    lagen: roh.diffs.length,
    cents: s.mean,
    fehler: s.se,
  };
}

/** Gesamteffekt: neues „Normal“ auf einem Sitz gegen altes (Spiele `von..bis`, jeder Sitz). */
export function messeGesamt(set: 'standard' | 'kontra', von: number, bis: number): number[] {
  const rules = rulesFor(set);
  const diffs: number[] = [];
  for (let game = von; game <= bis; game++) {
    const base = spiele(game, rules, altBots(game), null).result!.payments;
    for (let seat = 0; seat < 4; seat++) {
      const bots = [0, 1, 2, 3].map((s) =>
        s === seat ? createHeuristicBot(botSeed(game, s)) : alt(game, s),
      );
      diffs.push(spiele(game, rules, bots, null).result!.payments[seat]! - base[seat]!);
    }
  }
  return diffs;
}

/** Stark mit gegen ohne Netzregeln, je Spiel ein Sitz (wandert), Mitspieler neues „Normal“. */
export function messeStark(set: 'standard' | 'kontra', von: number, bis: number): number[] {
  const rules = rulesFor(set);
  const diffs: number[] = [];
  for (let game = von; game <= bis; game++) {
    const seat = game % 4;
    const mit = (netzregeln: boolean) =>
      [0, 1, 2, 3].map((s) =>
        s === seat
          ? createStrongBot(botSeed(game, s), { rules, netzregeln })
          : createHeuristicBot(botSeed(game, s)),
      );
    const a = spiele(game, rules, mit(true), null).result!.payments[seat]!;
    const b = spiele(game, rules, mit(false), null).result!.payments[seat]!;
    diffs.push(a - b);
  }
  return diffs;
}

export function gepaart(spieleGesamt: number, diffs: readonly number[]): Gepaart {
  const s = stat(diffs);
  return {
    spiele: spieleGesamt,
    paare: diffs.length,
    cents: s.mean,
    fehler: s.se,
    verschieden: diffs.filter((d) => d !== 0).length,
  };
}

export const ALLE_NETZREGELN = NETZ_KANDIDATEN;
