// B7 · Differentialtest der Netz-Kodierung, App-Seite. Liest die Partien von `netzdiff` (Rust-Kern,
// offizielle Ansage, Spritze nur durch den Ausspieler vor der ersten Karte), spielt sie im App-Kern
// nach und vergleicht bei jedem Kartenzug und jeder Spritzenfrage die Kodierung des Spiel-Netzes
// bitgenau – auf dem Weg, den auch der Bot nimmt: Sicht des Sitzes am Zug (`handViewFor`),
// Gedächtnis nur aus den eigenen Zügen (`updateNetMemory`), Eingabe aus `netPlayInput`.
// Dazu die legale Maske im normalisierten Kartenraum.
// Aufruf: netzdiff 1000 1 | node --import ./hooks.mjs check.ts
import { createInterface } from 'node:readline';
import * as core from '@schafkopf/core';
import { createNetMemory, netPlayInput, updateNetMemory } from '../../../src/netBot';
import * as enc from '../../../src/netz/encode';

const RULES: core.RuleSet = {
  ...core.DEFAULT_RULES,
  contracts: ['sauspiel', 'farbwenz', 'wenz', 'solo'],
  allowTout: true,
  sie: false,
  kontra: true,
  allPassed: 'zusammenwerfen',
};

const SUITS = core.SUITS;
const A_WEITER = 32,
  A_SPIELE = 33,
  A_STAGE = 34,
  A_HOLD = 39,
  A_YIELD = 40,
  A_CONTRACT = 41;
const CONTRACTS: core.Contract[] = [];
for (const s of [0, 1, 3]) CONTRACTS.push({ kind: 'sauspiel', suit: SUITS[s] });
for (let s = 0; s < 4; s++) CONTRACTS.push({ kind: 'solo', suit: SUITS[s] });
CONTRACTS.push({ kind: 'wenz' });
for (let s = 0; s < 4; s++) CONTRACTS.push({ kind: 'farbwenz', suit: SUITS[s] });
for (let s = 0; s < 4; s++) CONTRACTS.push({ kind: 'solo', suit: SUITS[s], tout: true });
CONTRACTS.push({ kind: 'wenz', tout: true });
for (let s = 0; s < 4; s++) CONTRACTS.push({ kind: 'farbwenz', suit: SUITS[s], tout: true });
// Steigerstufe 1–5 → App-Spielart (wie `check_official.ts`).
const STAGES: (core.BidLevel | null)[] = [
  null,
  { kind: 'farbwenz' },
  { kind: 'wenz' },
  { kind: 'solo' },
  { kind: 'farbwenz', tout: true },
  { kind: 'solo', tout: true },
];

function toCall(a: number): core.BidCall {
  if (a === A_WEITER) return { type: 'pass' };
  if (a === A_SPIELE) return { type: 'interest' };
  if (a >= A_STAGE && a < A_STAGE + 5) return { type: 'name', level: STAGES[a - A_STAGE + 1]! };
  if (a === A_HOLD) return { type: 'hold' };
  if (a === A_YIELD) return { type: 'yield' };
  if (a >= A_CONTRACT && a < A_CONTRACT + 21)
    return { type: 'declare', contract: CONTRACTS[a - A_CONTRACT]! };
  throw new Error('unbekannte Aktion ' + a);
}

const SECTIONS: [string, number][] = Object.entries(enc)
  .filter(([k, v]) => /^P_/.test(k) && typeof v === 'number')
  .map(([k, v]) => [k, v as number] as [string, number])
  .sort((a, b) => a[1] - b[1]);
const section = (i: number) => {
  let name = '?';
  let base = 0;
  for (const [k, v] of SECTIONS) if (v <= i) [name, base] = [k, v];
  return `${name}+${i - base}`;
};

const stats = {
  games: 0,
  vectors: 0,
  kontraVectors: 0,
  masks: 0,
  failures: 0,
  kinds: [0, 0, 0, 0],
  spritze: 0,
};
function fail(line: number, msg: string) {
  stats.failures++;
  if (stats.failures <= 20) console.error(`Zeile ${line}: ${msg}`);
}

function compare(line: number, what: string, rust: [number, number][], x: Float32Array): boolean {
  const ref = new Float32Array(enc.PLAY_DIM);
  for (const [i, v] of rust) ref[i] = v;
  const diffs: string[] = [];
  for (let i = 0; i < enc.PLAY_DIM; i++) {
    if (ref[i] !== x[i]) diffs.push(`${section(i)}: Rust ${ref[i]} TS ${x[i]}`);
  }
  if (diffs.length)
    fail(line, `${what}: ${diffs.slice(0, 6).join('; ')}${diffs.length > 6 ? ' …' : ''}`);
  return diffs.length === 0;
}

const bitsOf = (cards: readonly core.Card[]) =>
  cards.reduce((m, c) => (m | (1 << enc.cardIndex(c))) >>> 0, 0);

const rl = createInterface({ input: process.stdin });
let lineNo = 0;
for await (const line of rl) {
  lineNo++;
  if (!line) continue;
  const g = JSON.parse(line);
  stats.games++;
  stats.kinds[g.contract[0]] = stats.kinds[g.contract[0]]! + 1;
  if (g.spritze !== 4) stats.spritze++;
  let s = core.dealHand(RULES, g.dealer, g.seed);
  if (s.hands.some((h, i) => bitsOf(h) !== g.hands[i] >>> 0)) {
    fail(lineNo, 'Hände verschieden');
    continue;
  }
  const memory = [0, 1, 2, 3].map(() => createNetMemory());
  let ok = true;
  for (let k = 0; k < g.steps.length && ok; k++) {
    const [a, seat, , nmask, rust] = g.steps[k] as [
      number,
      number,
      number,
      number?,
      [number, number][]?,
    ];
    const apply = (action: core.PlayerAction) => {
      const r = core.applyAction(s, { ...action, seat } as core.Action);
      if (!r.ok) {
        fail(lineNo, `Schritt ${k}: App lehnt ${JSON.stringify(action)} ab: ${r.error}`);
        ok = false;
        return;
      }
      s = r.state;
    };
    if (a >= 32 && a < 62) {
      apply({ type: 'bid', call: toCall(a) });
      continue;
    }
    if (!rust) continue; // Spritzenfrage an andere als den Ausspieler: in der App kein Zug
    if (s.turn !== seat) {
      fail(lineNo, `Schritt ${k}: App erwartet Sitz ${s.turn}, Rust ${seat}`);
      break;
    }
    const view = core.handViewFor(s, seat);
    updateNetMemory(memory[seat]!, view);
    const kontraQuestion = a >= 62;
    const input = netPlayInput(view, memory[seat]!, RULES, kontraQuestion);
    if (!input) {
      fail(lineNo, `Schritt ${k}: keine Netz-Eingabe`);
      break;
    }
    if (kontraQuestion && !view.canDouble) fail(lineNo, `Schritt ${k}: App erlaubt kein Kontra`);
    ok = compare(
      lineNo,
      `Schritt ${k} (${kontraQuestion ? 'Spritze' : 'Karte'})`,
      rust,
      enc.encodePlay(input),
    );
    if (kontraQuestion) {
      stats.kontraVectors++;
      if (a === 62) apply({ type: 'double' });
      continue;
    }
    stats.vectors++;
    const m = enc.cardMask(view.legalCards, input.contract);
    let bits = 0;
    m.forEach((v, i) => (bits |= v ? 1 << i : 0));
    stats.masks++;
    if (bits >>> 0 !== nmask! >>> 0) {
      fail(
        lineNo,
        `Schritt ${k}: Maske App ${(bits >>> 0).toString(16)} Rust ${nmask!.toString(16)}`,
      );
      ok = false;
    }
    apply({ type: 'play', card: enc.indexCard(a) });
  }
  if (ok && s.phase !== 'finished') fail(lineNo, 'App-Spiel nicht zu Ende');
}
console.log(JSON.stringify(stats));
process.exit(stats.failures ? 1 : 0);
