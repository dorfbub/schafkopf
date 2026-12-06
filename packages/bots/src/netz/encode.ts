import {
  type Bid,
  type BidLevel,
  type Card,
  type CompletedTrick,
  type Contract,
  type Seat,
  type Trick,
  RANKS,
  SUITS,
  createDeck,
} from '@schafkopf/core';

/**
 * Kodierung der eigenen Sicht für das Spiel-Netz (B7), nachgebaut aus
 * `Schafkopf_ML/crates/skcore/src/encode.rs` (`ENCODING_VERSION` 1). Jede Abweichung lässt das Netz
 * still schlechter spielen; deshalb prüft der Differentialtest (`packages/bots/scripts/netz/`) die
 * Vektoren bitgenau gegen den Rust-Kern.
 *
 * Alles relativ zum Beobachter (0 ich, 1 links, 2 gegenüber, 3 rechts). Karten als Index
 * Farbe × 8 + Rang (Eichel, Gras, Herz, Schellen; A 10 K O U 9 8 7), wie `createDeck('lang')`.
 * Nach der Ansage farbnormalisiert: Ruffarbe → Eichel, Trumpffarbe → Herz (`perm`).
 *
 * Das Netz kennt nur Stufe 1 des Regelwerks: Sauspiel (Rufspiel), Solo, Wenz, Farbwenz, jeweils
 * auch Tout, langes Blatt, vier Spieler, Spritze (= Kontra der App) vor der ersten Karte.
 */

export const ENCODING_VERSION = 1;

// Spiel-Netz (Abschnitte wie in `encode.rs`)
export const P_HAND = 0;
export const P_UNSEEN = P_HAND + 32;
export const P_PLAYED = P_UNSEEN + 32; // 4 × 32
export const P_HISTORY = P_PLAYED + 128; // 8 Stiche × 4 × (32 + 4)
export const P_TRICK = P_HISTORY + 8 * 4 * 36; // 3 × (32 + 4)
export const P_CONTRACT = P_TRICK + 3 * 36; // Spielart 4, Tout 1, Spieler 4
export const P_AUCTION = P_CONTRACT + 9; // 4 × 10
export const P_SPRITZE = P_AUCTION + 40; // Sitz 4, Fenster 2
export const P_TRICK_NO = P_SPRITZE + 6; // 8
export const P_POSITION = P_TRICK_NO + 8; // 4
export const P_SAU_FALLEN = P_POSITION + 4; // 1
export const P_PARTNER = P_SAU_FALLEN + 1; // Sitz 4 + unbekannt 1
export const P_VOID = P_PARTNER + 5; // 4 Sitze × (Trumpf + 4 Farben)
export const P_SCORE = P_VOID + 20; // Augen/120 je Sitz 4, Stiche/8 je Sitz 4
export const P_DAVONLAUFEN = P_SCORE + 8; // 1
export const P_PHASE = P_DAVONLAUFEN + 1; // Spritze vor / nach 1. Karte / Kartenspiel
export const P_DEALER = P_PHASE + 3; // 4
export const PLAY_DIM = P_DEALER + 4; // 1561

/** Aktionen des Netzes: Karten 0–31, Spritze 62, keine Spritze 63. */
export const N_ACTIONS = 64;
export const A_SPRITZE = 62;
export const A_NO_SPRITZE = 63;

/** Spielarten wie `Kind` im Rust-Kern. */
const KINDS = ['sauspiel', 'solo', 'wenz', 'farbwenz'] as const;
type NetKind = (typeof KINDS)[number];

const EICHEL = 0;
const GRAS = 1;
const HERZ = 2;
const SCHELLEN = 3;
const R_A = 0;
const R_O = 3;
const R_U = 4;
const TRUMP = 4;

const DECK: readonly Card[] = createDeck('lang');
const INDEX = new Map<Card, number>(DECK.map((c, i) => [c, i]));

/** Kartenindex 0–31 (Farbe × 8 + Rang). */
export function cardIndex(c: Card): number {
  const i = INDEX.get(c);
  if (i === undefined) throw new Error(`unbekannte Karte ${c}`);
  return i;
}

/** Karte zum Index 0–31. */
export function indexCard(i: number): Card {
  return DECK[i]!;
}

if (DECK.length !== 32 || SUITS[HERZ] !== 'herz' || RANKS[R_O] !== 'O' || RANKS[R_U] !== 'U') {
  throw new Error('Kartenreihenfolge passt nicht zur Kodierung des Netzes');
}

const suitOfIndex = (c: number) => c >> 3;
const rankOfIndex = (c: number) => c & 7;
const cardOf = (suit: number, rank: number) => suit * 8 + rank;

/** Spielt das Netz diese Ansage? (Stufe 1: Sauspiel, Solo, Wenz, Farbwenz, auch Tout.) */
export function netKnowsContract(contract: Contract | null): contract is Contract {
  return (
    contract !== null &&
    (KINDS as readonly string[]).includes(contract.kind) &&
    contract.suit2 === undefined &&
    (contract.kind === 'wenz' || contract.suit !== undefined)
  );
}

interface NetContract {
  kind: number; // Index in KINDS
  suit: number; // Ruf- bzw. Trumpffarbe, beim Wenz 0
  tout: boolean;
}

function netContract(contract: Contract): NetContract {
  const kind = KINDS.indexOf(contract.kind as NetKind);
  if (kind < 0) throw new Error(`Spielart ${contract.kind} kennt das Netz nicht`);
  const suit = contract.kind === 'wenz' ? 0 : SUITS.indexOf(contract.suit!);
  return { kind, suit, tout: Boolean(contract.tout) };
}

/** Trumpfmenge als 32-Bit-Maske (Rufspiel = Herz-Solo). */
function trumpMask(c: NetContract): number {
  let m = 0;
  for (let i = 0; i < 32; i++) {
    const r = rankOfIndex(i);
    const s = suitOfIndex(i);
    let trump: boolean;
    switch (KINDS[c.kind]) {
      case 'sauspiel':
        trump = r === R_O || r === R_U || s === HERZ;
        break;
      case 'solo':
        trump = r === R_O || r === R_U || s === c.suit;
        break;
      case 'wenz':
        trump = r === R_U;
        break;
      default: // farbwenz
        trump = r === R_U || s === c.suit;
    }
    if (trump) m |= 1 << i;
  }
  return m >>> 0;
}

/** Effektive Farbe: 0–3 Farbe, 4 Trumpf. */
function effOf(i: number, trumps: number): number {
  return (trumps >>> i) & 1 ? TRUMP : suitOfIndex(i);
}

/** Kartenpermutation der Farbnormalisierung (Original → normalisiert); Identität ohne Ansage. */
export function perm(contract: Contract | null): number[] {
  const p = Array.from({ length: 32 }, (_, i) => i);
  if (!contract) return p;
  const c = netContract(contract);
  const to = [0, 1, 2, 3];
  const kind = KINDS[c.kind];
  if (kind === 'wenz') return p;
  if (kind === 'sauspiel') {
    const rest = [EICHEL, GRAS, SCHELLEN].filter((s) => s !== c.suit);
    to[c.suit] = EICHEL;
    to[rest[0]!] = GRAS;
    to[rest[1]!] = SCHELLEN;
  } else {
    const rest = [0, 1, 2, 3].filter((s) => s !== c.suit);
    to[c.suit] = HERZ;
    to[rest[0]!] = EICHEL;
    to[rest[1]!] = GRAS;
    to[rest[2]!] = SCHELLEN;
  }
  const movesOber = kind === 'farbwenz';
  for (let i = 0; i < 32; i++) {
    const r = rankOfIndex(i);
    if (r === R_U || (r === R_O && !movesOber)) continue;
    p[i] = cardOf(to[suitOfIndex(i)]!, r);
  }
  return p;
}

/** Umkehrung einer Permutation. */
export function inverse(p: readonly number[]): number[] {
  const q = new Array<number>(32);
  p.forEach((x, i) => (q[x] = i));
  return q;
}

/** Steigerstufe einer genannten Spielart nach TO25 (0 Rufspiel … 5 Solo-Tout). */
function stageOf(level: BidLevel): number {
  // Spielarten, die das offizielle Regelwerk nicht kennt (Hausregeln), werden angenähert.
  const base: Record<string, number> = { sauspiel: 0, farbwenz: 1, wenz: 2, solo: 3 };
  const s = base[level.kind] ?? 2;
  if (!level.tout) return s;
  return level.kind === 'solo' ? 5 : 4;
}

/**
 * Ansageverlauf in der Form des Rust-Kerns: je Sitz Meldung (0 keine, 1 weiter, 2 spiele) und
 * höchste behauptete Steigerstufe + 1 (0 keine). Die App versteigert anders (A10, A11); die Rufe
 * werden so abgebildet, dass eine offizielle Versteigerung, in der App nachgespielt, genau die Werte
 * des Rust-Kerns ergibt: „Ich würde“ = spiele (behauptet die Mindeststufe nach Zahl der Melder davor),
 * „weiter“ = weiter, genannte Spielart = Stufe, „ich auch“ = die laufende Stufe.
 */
export function auctionFeatures(
  bids: readonly Bid[],
  players: number,
): { meldung: number[]; claimed: number[] } {
  const meldung = new Array<number>(players).fill(0);
  const claimed = new Array<number>(players).fill(0);
  let melders = 0;
  let stage = 0;
  for (const { seat, call } of bids) {
    switch (call.type) {
      case 'pass':
        meldung[seat] = 1;
        break;
      case 'interest':
        meldung[seat] = 2;
        claimed[seat] = Math.min(melders, 3) + 1;
        melders++;
        break;
      case 'name':
        stage = stageOf(call.level);
        claimed[seat] = stage + 1;
        break;
      case 'hold':
        claimed[seat] = stage + 1;
        break;
      default: // yield, declare
        break;
    }
  }
  return { meldung, claimed };
}

/** Was die Kodierung des Spiel-Netzes braucht – alles aus der eigenen Sicht und dem Gedächtnis. */
export interface PlayInput {
  me: Seat;
  dealer: Seat;
  /** Eigene Karten jetzt. */
  hand: readonly Card[];
  contract: Contract;
  declarer: Seat;
  bids: readonly Bid[];
  /** Alle fertigen Stiche in Reihenfolge. */
  tricks: readonly CompletedTrick[];
  current: Trick;
  /** Wer Kontra gesagt hat (= Spritze, in der App nur vor der ersten Karte möglich). */
  kontra: Seat | null;
  /** Frage nach Kontra (Spritze, Fenster vor der ersten Karte) statt Kartenwahl. */
  kontraQuestion: boolean;
  /** Davonlaufen am Tisch erlaubt (Standard: ja, wie im Regelwerk). */
  davonlaufen?: boolean;
}

/** Alle gespielten Karten in Reihenfolge mit Sitz. */
function playsOf(input: PlayInput): { card: number; seat: Seat }[] {
  const out: { card: number; seat: Seat }[] = [];
  for (const t of [...input.tricks, input.current]) {
    t.cards.forEach((c, k) => out.push({ card: cardIndex(c), seat: (t.leader + k) % 4 }));
  }
  return out;
}

/** Eingabe des Spiel-Netzes (Spritze und Karten), Länge `PLAY_DIM`. */
export function encodePlay(input: PlayInput): Float32Array {
  const out = new Float32Array(PLAY_DIM);
  const { me } = input;
  const rel = (s: Seat) => (s - me + 4) % 4;
  const p = perm(input.contract);
  const nc = netContract(input.contract);
  const trumps = trumpMask(nc);
  const hand = input.hand.map(cardIndex);
  const plays = playsOf(input);
  const handSet = new Set(hand);
  const playedSet = new Set(plays.map((x) => x.card));
  for (const c of hand) out[P_HAND + p[c]!] = 1;
  for (let c = 0; c < 32; c++) {
    if (!handSet.has(c) && !playedSet.has(c)) out[P_UNSEEN + p[c]!] = 1;
  }
  const n = plays.length;
  const complete = n & ~3;
  plays.forEach(({ card, seat }, i) => {
    const c = p[card]!;
    const r = rel(seat);
    out[P_PLAYED + r * 32 + c] = 1;
    const b = i < complete ? P_HISTORY + i * 36 : P_TRICK + (i - complete) * 36;
    out[b + c] = 1;
    out[b + 32 + r] = 1;
  });
  const { meldung, claimed } = auctionFeatures(input.bids, 4);
  for (let s = 0; s < 4; s++) {
    const b = P_AUCTION + rel(s) * 10;
    out[b + meldung[s]!] = 1;
    out[b + 3 + claimed[s]!] = 1;
  }
  out[P_DEALER + rel(input.dealer)] = 1;

  out[P_CONTRACT + nc.kind] = 1;
  out[P_CONTRACT + 4] = nc.tout ? 1 : 0;
  out[P_CONTRACT + 5 + rel(input.declarer)] = 1;
  if (input.kontra !== null) {
    out[P_SPRITZE + rel(input.kontra)] = 1;
    out[P_SPRITZE + 4 + 0] = 1; // Fenster: in der App immer vor der ersten Karte
  }
  out[P_TRICK_NO + Math.min(n >> 2, 7)] = 1;
  out[P_POSITION + (n % 4)] = 1;

  // Ruffarbe in einem fertigen Stich angespielt (gesucht oder davongelaufen)?
  let calledFree = false;
  if (KINDS[nc.kind] === 'sauspiel') {
    const sau = cardOf(nc.suit, R_A);
    if (playedSet.has(sau)) out[P_SAU_FALLEN] = 1;
    for (let t = 0; t < complete; t += 4) {
      if (effOf(plays[t]!.card, trumps) === nc.suit) calledFree = true;
    }
    // Partner öffentlich bekannt: selbst (Rufsau auf der Hand oder selbst gespielt) oder wer sie spielte.
    let partner: Seat | null = handSet.has(sau) ? me : null;
    if (partner === null) partner = plays.find((x) => x.card === sau)?.seat ?? null;
    if (partner !== null) out[P_PARTNER + rel(partner)] = 1;
    else out[P_PARTNER + 4] = 1;
    if (handSet.has(sau) && !calledFree && input.davonlaufen !== false) {
      const calledCards = hand.filter((c) => effOf(c, trumps) === nc.suit).length;
      if (calledCards >= 4) out[P_DAVONLAUFEN] = 1;
    }
  }

  // Fehlfarben: Spalte 0 Trumpf, 1–4 Farben (normalisiert, abgelesen an den Sauen).
  const voids = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const start = i & ~3;
    if (i === start) continue;
    const lead = effOf(plays[start]!.card, trumps);
    const seat = plays[i]!.seat;
    if (effOf(plays[i]!.card, trumps) !== lead) voids[seat] = voids[seat]! | (1 << lead);
  }
  const suitTo = [0, 1, 2, 3].map((s) => suitOfIndex(p[cardOf(s, R_A)]!));
  const points = [0, 0, 0, 0];
  const won = [0, 0, 0, 0];
  for (const t of input.tricks) {
    points[t.winner] = points[t.winner]! + t.points;
    won[t.winner] = won[t.winner]! + 1;
  }
  for (let s = 0; s < 4; s++) {
    const v = voids[s]!;
    const b = P_VOID + rel(s) * 5;
    if (v & (1 << TRUMP)) out[b] = 1;
    for (let e = 0; e < 4; e++) if (v & (1 << e)) out[b + 1 + suitTo[e]!] = 1;
    out[P_SCORE + rel(s)] = points[s]! / 120;
    out[P_SCORE + 4 + rel(s)] = won[s]! / 8;
  }
  out[P_PHASE + (input.kontraQuestion ? (n === 0 ? 0 : 1) : 2)] = 1;
  return out;
}

/** Bildet erlaubte Karten in den normalisierten Raum ab: Maske über die 64 Aktionen. */
export function cardMask(legal: readonly Card[], contract: Contract): Uint8Array {
  const p = perm(contract);
  const m = new Uint8Array(N_ACTIONS);
  for (const c of legal) m[p[cardIndex(c)]!] = 1;
  return m;
}

/** Hat das Blatt einen Trumpf? (Spritze nur mit Trumpf, A8.) */
export function hasTrump(hand: readonly Card[], contract: Contract): boolean {
  const trumps = trumpMask(netContract(contract));
  return hand.some((c) => (trumps >>> cardIndex(c)) & 1);
}

/** Gierige Wahl: erlaubte Aktion mit dem größten Logit, −1 ohne erlaubte Aktion. */
export function greedy(lg: Float32Array, mask: Uint8Array): number {
  let best = -1;
  let v = -Infinity;
  for (let a = 0; a < lg.length; a++) {
    if (mask[a] && lg[a]! > v) {
      v = lg[a]!;
      best = a;
    }
  }
  return best;
}

/** Normalisierte Kartenaktion → Karte der App. */
export function actionCard(action: number, contract: Contract): Card {
  return indexCard(inverse(perm(contract))[action]!);
}
