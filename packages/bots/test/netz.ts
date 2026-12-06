import { existsSync, readFileSync } from 'node:fs';
import { type HandState, type Seat, MODES, partyOf } from '@schafkopf/core';
import { type NetEvaluator, modelEvaluator } from '../src/netBot';
import { type Model, loadModel } from '../src/netz/sknn';

/** Gewichte des Netzes (B7); fehlen sie, überspringen die Tests, die rechnen. */
export const WEIGHTS = new URL(
  '../../../apps/web/public/netz/seed1-ende.int8.sknn',
  import.meta.url,
);
export const haveWeights = existsSync(WEIGHTS);

let model: Model | null = null;
/** Einmal geladenes Modell, direkt (synchron) gerechnet. */
export function netEvaluator(): NetEvaluator {
  model ??= loadModel(readFileSync(WEIGHTS));
  return modelEvaluator(model);
}

/**
 * Spielpunkte (SP) nach TO25 wie im Rust-Kern (`State::outcome`), damit sich die Messung in der App
 * mit P11 vergleichen lässt: Rufspiel 1, Einzelspiel 2 (Spieler ×3), je +1 für Schneider und
 * Schwarz, Tout 6, Spritze (= Kontra) ×2, unberechtigte Spritze trägt der Spritzende. Re kennt TO25
 * nicht; hier zählt es wie in der App ein weiteres ×2. Zusammengeworfen: 0.
 */
export function to25Points(state: HandState, seat: Seat): number {
  if (state.result?.kind !== 'played' || !state.contract || state.declarer === null) return 0;
  const party = partyOf(state);
  const inParty = (s: Seat) => party.includes(s);
  let pp = 0;
  let pt = 0;
  for (const t of state.tricks) {
    if (inParty(t.winner)) {
      pp += t.points;
      pt++;
    }
  }
  const tout = Boolean(state.contract.tout);
  const won = tout ? pt === 8 : pp >= 61;
  const loserTricks = won ? 8 - pt : pt;
  const schwarz = !tout && loserTricks === 0;
  const schneider = !tout && (won ? 120 - pp <= 29 : pp <= 30);
  const solo = MODES[state.contract.kind].parties === 'alone';
  const v = tout ? 6 : (solo ? 2 : 1) + Number(schneider) + Number(schwarz);
  const { kontra, re } = state.doubling;
  const factor = (kontra !== null ? 2 : 1) * (re !== null ? 2 : 1);
  const sp = (s: Seat) => (inParty(s) === won ? 1 : -1) * (solo && inParty(s) ? 3 : 1) * v * factor;
  const unberechtigt = kontra !== null && !tout && 120 - pp <= 29 && 8 - pt <= 1;
  if (!unberechtigt) return sp(seat);
  if (seat === kontra) {
    let rest = 0;
    for (let s = 0; s < 4; s++) if (s !== kontra) rest += inParty(s) ? sp(s) : -v;
    return -rest;
  }
  return inParty(seat) ? sp(seat) : -v;
}
