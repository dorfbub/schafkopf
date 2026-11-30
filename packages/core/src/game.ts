/**
 * Spielschnittstelle für den Host (packages/net): alles, was er über das Spiel wissen muss, über
 * den Spielablauf am Tisch (`table.ts`) und die Sichten (`view.ts`) hinaus. Ein anderes Spiel auf
 * demselben Netz (Watten) liefert eigene Funktionen gleichen Namens; `host.ts` bleibt dann
 * unverändert.
 */

import { isCard } from './cards';
import {
  type BidCall,
  type HandState,
  type PlayerAction,
  type Seat,
  canDouble,
  cleanCall,
  cleanMove,
} from './hand';
import type { PreludeMove } from './prelude';
import { parseRuleOptions, withRuleOptions } from './rules';
import type { PlayerInfo, TableState } from './table';
import type { HandView } from './view';

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

const hasKind = (x: unknown): boolean => isObject(x) && typeof x.kind === 'string';

/** Nur die Form – ob der Ruf erlaubt ist, entscheidet `applyAction`. */
function isCall(call: unknown): call is BidCall {
  if (!isObject(call)) return false;
  switch (call.type) {
    case 'pass':
    case 'interest':
    case 'hold':
    case 'yield':
      return true;
    case 'name':
      return hasKind(call.level);
    case 'declare':
      return hasKind(call.contract);
    default:
      return false;
  }
}

/** Nur die Form eines Vorspiel-Zugs – ob er erlaubt ist, entscheidet `applyAction`. */
function isMove(move: unknown): move is PreludeMove {
  if (!isObject(move)) return false;
  if (move.type === 'accept' || move.type === 'decline') return true;
  const { cards } = move;
  return move.type === 'give' && Array.isArray(cards) && cards.length <= 8 && cards.every(isCard);
}

/**
 * Prüft die Form einer Aktion (etwa aus dem Netz) und liefert sie als frisches Objekt mit nur den
 * bekannten Feldern; `null`, wenn die Form nicht passt. Ein `seat` wird nicht übernommen – wer
 * zieht, bestimmt der Aufrufer.
 */
export function parseAction(raw: unknown): PlayerAction | null {
  if (!isObject(raw)) return null;
  switch (raw.type) {
    case 'bid':
      return isCall(raw.call) ? { type: 'bid', call: cleanCall(raw.call) } : null;
    case 'prelude':
      return isMove(raw.move) ? { type: 'prelude', move: cleanMove(raw.move) } : null;
    case 'play':
      return isCard(raw.card) ? { type: 'play', card: raw.card } : null;
    case 'double':
      return { type: 'double' };
    default:
      return null;
  }
}

/** Sitze, die jetzt handeln müssen, damit es weitergeht (leer nach Spielende). */
export function pendingSeats(state: HandState): Seat[] {
  return state.phase === 'finished' ? [] : [state.turn];
}

/**
 * Notfallzug, wenn ein Bot etwas Unerlaubtes liefert: der erste erlaubte Zug der Phase. Nur für
 * die Sicht eines Sitzes aus `pendingSeats`.
 */
export function fallbackAction(view: HandView): PlayerAction {
  switch (view.phase) {
    case 'bidding':
      return { type: 'bid', call: view.legalCalls[0]! };
    case 'prelude':
      return { type: 'prelude', move: view.legalMoves[0]! };
    default:
      return { type: 'play', card: view.legalCards[0]! };
  }
}

/** Darf ein Mensch auf `seat` gerade etwas tun, worauf Bots kurz warten sollen (Kontra, Re)? */
export function holdsBotWindow(state: HandState, seat: Seat): boolean {
  return canDouble(state, seat);
}

/** Ergebnis einer Regeländerung in der Lobby. */
export interface RuleChange {
  table: TableState;
  /** Spieler, deren Platz wegfällt, mit ihrem neuen Platz. */
  moves: { from: Seat; to: Seat }[];
}

/**
 * Neue Tischregeln in der Lobby, vor dem ersten Spiel; `options` kommt ungeprüft. `null`, wenn die
 * Werte nicht passen oder mehr Spieler sitzen, als Plätze bleiben.
 *
 * Bei neuer Spielerzahl (K6, Annahme 50) rückt, wer auf einem wegfallenden Platz sitzt, auf den
 * ersten freien. Vor dem ersten Spiel sind alle Stände 0 – sie werden nur in der Länge angepasst.
 */
export function changeRules(table: TableState, options: unknown): RuleChange | null {
  const parsed = parseRuleOptions(options);
  if (!parsed) return null;
  const rules = withRuleOptions(table.rules, parsed);
  const { players } = parsed;
  const old = table.seats;
  if (players === old.length) return { table: { ...table, rules }, moves: [] };
  if (old.filter((s) => s !== null).length > players) return null;
  const seats = Array.from({ length: players }, (_, i): PlayerInfo | null => old[i] ?? null);
  const moves: RuleChange['moves'] = [];
  for (let from = players; from < old.length; from++) {
    const player = old[from];
    if (!player) continue;
    const to = seats.indexOf(null);
    seats[to] = player;
    moves.push({ from, to });
  }
  const balances = Array.from({ length: players }, () => 0);
  return {
    table: { ...table, rules, seats, balances, dealer: table.dealer % players },
    moves,
  };
}
