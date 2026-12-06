import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type Bot, type HandView, type RuleSet, DEFAULT_RULES } from '@schafkopf/core';
import { createHeuristicBot, createNetBot, createStrongBot } from '../src';
import { haveWeights, netEvaluator, to25Points } from './netz';
import { playHand } from './simulate';

/**
 * Spielstärke des Bots „KI“ (B7), gepaart: Auf jeder Verteilung spielt die KI auf einem Platz gegen
 * drei Referenz-Bots, und dieselbe Verteilung wird ein zweites Mal nur mit Referenz-Bots gespielt
 * (Platz wandert, Geber alle vier Spiele). Gezählt werden Spielpunkte nach TO25 (wie P11 im
 * Forschungsprojekt) und Cent nach den Tischregeln. Regeln wie im Training (Stufe 1): Sauspiel,
 * Farbwenz, Wenz, Solo, Tout, Kontra, Zusammenwerfen.
 *
 * Erwartung aus P11 (Rust-Kern, offizielle Ansage): ≈ +0,33 SP je Spiel gegen „Normal“, ≈ +0,19
 * gegen „Stark“. In der App sagt die KI an wie „Stark“ (Tabellen aus B4), deshalb ist ein etwas
 * anderer Wert zu erwarten.
 *
 * Kleiner Lauf immer (gegen „Normal“, 400 Spiele, feste Seeds); großer Lauf in Teilen:
 *
 *   for i in $(seq 0 15); do NETZ_GEGNER=normal NETZ_TEIL=$i/16 npx vitest run packages/bots/test/strengthNetz.test.ts & done; wait
 *   NETZ_GEGNER=normal NETZ_ZUSAMMEN=1 npx vitest run packages/bots/test/strengthNetz.test.ts
 *
 * `NETZ_GEGNER` (`normal` | `stark`), `NETZ_SPIELE` (Standard 20 000) und `NETZ_PRUEFLING`
 * (`ki`, Standard, oder `normal` als Bezug: Normal auf dem Prüfplatz, wie in P11) bei beiden Befehlen gleich
 * setzen; Teilergebnisse in `NETZ_ORDNER` (Standard `messungen/netz` im Paket, nicht eingecheckt).
 */
const TEIL = process.env.NETZ_TEIL;
const ZUSAMMEN = Boolean(process.env.NETZ_ZUSAMMEN);
const GEGNER = process.env.NETZ_GEGNER === 'stark' ? 'stark' : 'normal';
const PRUEFLING = process.env.NETZ_PRUEFLING === 'normal' ? 'normal' : 'ki';
const SPIELE = Number(process.env.NETZ_SPIELE ?? 20000);
const ORDNER =
  process.env.NETZ_ORDNER ?? fileURLToPath(new URL('../messungen/netz', import.meta.url));

export const NETZ_RULES: RuleSet = {
  ...DEFAULT_RULES,
  contracts: ['sauspiel', 'farbwenz', 'wenz', 'solo'],
  allowTout: true,
  kontra: true,
  sie: false,
  allPassed: 'zusammenwerfen',
};

interface Teil {
  games: number;
  sp: number;
  spSq: number;
  ct: number;
  ctSq: number;
  differing: number;
  ms: number;
  decisions: number;
  maxMs: number;
}

function measure(
  games: number,
  reference: (seed: number) => Bot,
  part = { index: 0, of: 1 },
  pruefling: 'ki' | 'normal' = 'ki',
  rules = NETZ_RULES,
): Teil {
  const net = netEvaluator();
  const r: Teil = {
    games: 0,
    sp: 0,
    spSq: 0,
    ct: 0,
    ctSq: 0,
    differing: 0,
    ms: 0,
    decisions: 0,
    maxMs: 0,
  };
  for (let i = part.index; i < games; i += part.of) {
    const seat = i % 4;
    const dealer = Math.floor(i / 4) % 4;
    const ki: Bot =
      pruefling === 'normal'
        ? createHeuristicBot(1000 + i)
        : createNetBot(1000 + i, { net, rules });
    const timed: Bot = {
      decide(view: HandView, rr?: RuleSet) {
        const start = performance.now();
        const action = ki.decide(view, rr);
        const ms = performance.now() - start;
        if (view.phase === 'playing') {
          r.ms += ms;
          r.decisions++;
          r.maxMs = Math.max(r.maxMs, ms);
        }
        return action;
      },
    };
    const others = (s: number) => reference(2000 + 4 * i + s);
    const mixed = [0, 1, 2, 3].map((s) => (s === seat ? timed : others(s)));
    const plain = [0, 1, 2, 3].map((s) => others(s));
    const a = playHand(mixed, 1 + i, dealer, rules);
    const b = playHand(plain, 1 + i, dealer, rules);
    const dSp = to25Points(a, seat) - to25Points(b, seat);
    const dCt = a.result!.payments[seat]! - b.result!.payments[seat]!;
    r.games++;
    r.sp += dSp;
    r.spSq += dSp * dSp;
    r.ct += dCt;
    r.ctSq += dCt * dCt;
    if (dSp !== 0 || dCt !== 0) r.differing++;
  }
  return r;
}

const reference = (seed: number): Bot =>
  GEGNER === 'stark' ? createStrongBot(seed, { rules: NETZ_RULES }) : createHeuristicBot(seed);

function summary(r: Teil): { sp: number; spSe: number; ct: number; ctSe: number } {
  const se = (sum: number, sq: number) => {
    const m = sum / r.games;
    return Math.sqrt(Math.max(0, sq / r.games - m * m) / r.games);
  };
  return { sp: r.sp / r.games, spSe: se(r.sp, r.spSq), ct: r.ct / r.games, ctSe: se(r.ct, r.ctSq) };
}

const dir = () => join(ORDNER, `${PRUEFLING === 'ki' ? '' : `${PRUEFLING}-`}${GEGNER}-${SPIELE}`);

describe.skipIf(!haveWeights)('Spielstärke „KI“ (B7)', () => {
  // In den Teilläufen der großen Messung nicht noch einmal.
  it.skipIf(Boolean(TEIL) || ZUSAMMEN)(
    'schlägt „Normal“ schon im kleinen Lauf',
    { timeout: 300_000 },
    () => {
      const r = measure(400, createHeuristicBot);
      const s = summary(r);
      process.stderr.write(
        `KI gegen 3× Normal (400 Spiele): ${s.sp.toFixed(3)} ± ${s.spSe.toFixed(3)} SP, ${s.ct.toFixed(1)} ± ${s.ctSe.toFixed(1)} ct je Spiel, ${(r.ms / r.decisions).toFixed(2)} ms je Kartenzug\n`,
      );
      expect(s.sp).toBeGreaterThan(0);
    },
  );

  it.skipIf(!TEIL)('Teil messen', { timeout: 14_400_000 }, () => {
    const [index, of] = TEIL!.split('/').map(Number) as [number, number];
    const r = measure(SPIELE, reference, { index, of }, PRUEFLING);
    mkdirSync(dir(), { recursive: true });
    writeFileSync(join(dir(), `${index}-${of}.json`), JSON.stringify(r));
  });

  it.skipIf(!ZUSAMMEN)('Teile zusammenrechnen', () => {
    const t: Teil = {
      games: 0,
      sp: 0,
      spSq: 0,
      ct: 0,
      ctSq: 0,
      differing: 0,
      ms: 0,
      decisions: 0,
      maxMs: 0,
    };
    for (const f of readdirSync(dir())) {
      const r = JSON.parse(readFileSync(join(dir(), f), 'utf8')) as Teil;
      for (const k of Object.keys(t) as (keyof Teil)[]) {
        t[k] = k === 'maxMs' ? Math.max(t[k], r[k]) : t[k] + r[k];
      }
    }
    const s = summary(t);
    const line = `${PRUEFLING === 'ki' ? 'KI' : 'Normal'} gegen 3× ${GEGNER} (${t.games} Spiele, ${t.differing} verschieden): ${s.sp.toFixed(3)} ± ${s.spSe.toFixed(3)} SP, ${s.ct.toFixed(2)} ± ${s.ctSe.toFixed(2)} ct je Spiel; Kartenzug ${(t.ms / t.decisions).toFixed(2)} ms im Schnitt, höchstens ${t.maxMs.toFixed(1)} ms`;
    console.log(line);
    process.stderr.write(line + '\n');
    expect(t.games).toBe(SPIELE);
  });
});
