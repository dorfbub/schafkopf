import {
  type Card,
  type Contract,
  type ContractKind,
  type EffectiveSuit,
  type Seat,
  MODES,
  orderFor,
  pointsOf,
  rankOf,
} from '@schafkopf/core';
import { kontraStrength } from './doubling';

/**
 * Faustregeln aus dem Netz (Paket P14, docs/STRATEGIEN.md): acht Abwandlungen der Heuristik, die
 * das Forschungsprojekt aus den Abweichungen eines selbst trainierten Netzes abgeleitet und im
 * Rust-Nachbau der Heuristik gemessen hat. Hier stehen sie einmal für beide Nutzer:
 *  - der Heuristik-Bot („Normal“) spielt sie (`netzregelKarte`, `netzregelKontra`),
 *  - der Tutor erkennt mit denselben Funktionen die Lage (`packages/tutor/src/rules.ts`).
 *
 * Jede Kartenregel ist eine Bedingung über die Lage, eine Menge bevorzugter Karten und eine feste
 * Wahl darin. Sie greift nur, wenn sie nicht alle erlaubten Karten bevorzugt. Gelten mehrere,
 * entscheidet die erste in `NETZREGEL_IDS`.
 *
 * Übernommen sind nur Regeln, die in der App nachgemessen mehr als zwei Standardfehler über null
 * liegen (`NETZREGEL_IDS`). `karte.partner.absichern.ohne.top` (K8v) blieb darunter und ist
 * verworfen; ihre Erkennung bleibt hier, damit die Messung wiederholbar ist (`NETZ_KANDIDATEN`).
 *
 * Bereich: nur die Spielarten, in denen P14 gemessen hat (Sauspiel, Solo, Wenz, Farbwenz, auch
 * als Tout). In Geier, Eisenbahner, Hawaii-Habicht und den Hochzeiten bleibt die Heuristik, wie
 * sie ist (Annahme, P14 im App-Repo).
 */
export const NETZ_KANDIDATEN = [
  'kontra.einzel.vier.truempfe',
  'spieler.einzel.verlierer.abwerfen',
  'spieler.ruf.verlierer.abwerfen',
  'spieler.einzel.klein.ohne.hohe',
  'spieler.letzter.trumpf.einzeln',
  'gegner.einzel.vorschmieren.leer',
  'gegner.hoechsten.trumpf.halten',
  'karte.partner.absichern.ohne.top',
] as const;
export type NetzregelId = (typeof NETZ_KANDIDATEN)[number];

/** In der App gemessen verworfen (nicht über zwei Standardfehler, docs/STRATEGIEN.md). */
export const NETZ_VERWORFEN: readonly NetzregelId[] = ['karte.partner.absichern.ohne.top'];

/** Die übernommenen Regeln, in Prioritätsreihenfolge (Bot und Tutor). */
export const NETZREGEL_IDS: readonly NetzregelId[] = NETZ_KANDIDATEN.filter(
  (id) => !NETZ_VERWORFEN.includes(id),
);

/** Die übernommenen Kartenregeln (alle außer der Kontra-Regel), in Prioritätsreihenfolge. */
export const NETZ_KARTENREGELN: readonly NetzregelId[] = NETZREGEL_IDS.filter(
  (id) => id !== 'kontra.einzel.vier.truempfe',
);

const NETZ_KINDS: readonly ContractKind[] = ['sauspiel', 'solo', 'wenz', 'farbwenz'];

/** Gilt die Regelgruppe in diesem Spiel? */
export function netzregelnGelten(contract: Contract | null): boolean {
  return contract !== null && NETZ_KINDS.includes(contract.kind);
}

type Side = 'friend' | 'foe' | 'unknown';

/**
 * Was die Regeln über die Lage wissen müssen – nur aus Sicht des Sitzes am Zug. Der Bot baut sie
 * aus seinem Gedächtnis, der Tutor aus seiner `Lage`.
 */
export interface NetzLage {
  hand: readonly Card[];
  legal: readonly Card[];
  contract: Contract;
  me: Seat;
  declarer: Seat;
  /** Man gehört (aus eigener Sicht) zur Spielerpartei – auch der gerufene Partner selbst. */
  declarerSide: boolean;
  trickCards: readonly Card[];
  leadSuit: EffectiveSuit | null;
  winnerSeat: Seat | null;
  winningCard: Card | null;
  trickPoints: number;
  /** Sitze, die in diesem Stich nach einem noch spielen. */
  laterSeats: readonly Seat[];
  /** Karten, die man weder hat noch hat fallen sehen. */
  unseen: readonly Card[];
  sideOf(seat: Seat): Side;
  isTrump(c: Card): boolean;
  eff(c: Card): EffectiveSuit;
  str(c: Card): number;
  isTopOfSuit(c: Card): boolean;
  wins(c: Card): boolean;
  safeAgainstLater(best: Card): boolean;
}

export interface NetzTreffer {
  /** Karten, für die die Regel spricht (Teilmenge der erlaubten). */
  favored: Card[];
  /** Die feste Wahl der Regel darin. */
  pick: Card;
}

// ---------------------------------------------------------------------------
// Bausteine

const minBy = <T>(items: readonly T[], f: (t: T) => number[]): T | undefined => {
  let best: T | undefined;
  let key: number[] = [];
  for (const t of items) {
    const k = f(t);
    if (best === undefined || lexLess(k, key)) {
      best = t;
      key = k;
    }
  }
  return best;
};
const lexLess = (a: readonly number[], b: readonly number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return false;
};

const alone = (l: NetzLage) => MODES[l.contract.kind].parties === 'alone';
/** Hoher Trumpf: Ober oder Unter, der Trumpf ist (im Wenz und Farbwenz nur die Unter). */
const highTrump = (l: NetzLage, c: Card) =>
  l.isTrump(c) && (rankOf(c) === 'O' || rankOf(c) === 'U');
const lowest = (l: NetzLage, cards: readonly Card[]) => minBy(cards, (c) => [l.str(c)]);
const highest = (l: NetzLage, cards: readonly Card[]) => minBy(cards, (c) => [-l.str(c)]);

/** Billigste Farbkarte: wenig Augen, dann aus der kürzesten Farbe, dann die niedrigste. */
function cheapestSide(l: NetzLage, cards: readonly Card[]): Card | undefined {
  return minBy(cards, (c) => [
    pointsOf(c),
    l.hand.filter((h) => l.eff(h) === l.eff(c)).length,
    l.str(c),
  ]);
}

/** Verlierer: Farbkarten, die nicht die höchste ihrer Farbe sind. */
const losers = (l: NetzLage, cards: readonly Card[]) =>
  cards.filter((c) => !l.isTrump(c) && !l.isTopOfSuit(c));

/** Ist der eigene höchste Trumpf der höchste noch im Spiel? */
export function holdsTopTrump(l: NetzLage): boolean {
  const top = highest(
    l,
    l.hand.filter((c) => l.isTrump(c)),
  );
  if (top === undefined) return false;
  return l.unseen.every((u) => !l.isTrump(u) || l.str(u) < l.str(top));
}

const cannotFollow = (l: NetzLage) =>
  l.leadSuit !== null && !l.legal.some((c) => l.eff(c) === l.leadSuit);
const foeAhead = (l: NetzLage) => l.winnerSeat !== null && l.sideOf(l.winnerSeat) !== 'friend';
const unseenTrumps = (l: NetzLage) => l.unseen.filter((c) => l.isTrump(c));

// ---------------------------------------------------------------------------
// Die Kartenregeln (Bedingungen wie im Rust-Nachbau, `skbots::netzregeln::card_rule`)

/** Gemeinsamer Kern von K1v und K2v: Spieler, nicht bedienen können, billiger Stich. */
function abwerfenBasis(l: NetzLage, einzel: boolean): boolean {
  const trumps = l.legal.filter((c) => l.isTrump(c));
  const side = l.legal.filter((c) => !l.isTrump(c));
  return (
    l.me === l.declarer &&
    alone(l) === einzel &&
    cannotFollow(l) &&
    l.leadSuit !== 'trump' &&
    foeAhead(l) &&
    l.trickPoints <= 10 &&
    side.length > 0 &&
    trumps.length > 0
  );
}

function rohTreffer(l: NetzLage, id: NetzregelId): NetzTreffer | null {
  const trumps = l.legal.filter((c) => l.isTrump(c));
  const side = l.legal.filter((c) => !l.isTrump(c));
  const leading = l.trickCards.length === 0;
  const hit = (favored: Card[], pick: Card | undefined) =>
    pick === undefined ? null : { favored, pick };

  switch (id) {
    case 'spieler.einzel.verlierer.abwerfen':
    case 'spieler.ruf.verlierer.abwerfen': {
      const einzel = id === 'spieler.einzel.verlierer.abwerfen';
      if (!abwerfenBasis(l, einzel)) return null;
      const lose = losers(l, side);
      if (lose.length === 0) return null;
      if (einzel && (l.trickCards.length < 2 || l.trickPoints > 9)) return null;
      if (!einzel && (!holdsTopTrump(l) || l.trickPoints > 8)) return null;
      return hit(lose, cheapestSide(l, lose));
    }
    case 'spieler.einzel.klein.ohne.hohe': {
      if (l.me !== l.declarer || !alone(l) || !leading || trumps.length < 2) return null;
      if (trumps.some((c) => highTrump(l, c))) return null;
      const top = highest(l, trumps)!;
      const out = unseenTrumps(l);
      if (out.length === 0 || out.every((u) => l.str(u) < l.str(top))) return null;
      const lower = trumps.filter((c) => c !== top);
      return hit(lower, lowest(l, lower));
    }
    case 'spieler.letzter.trumpf.einzeln': {
      if (!l.declarerSide || !leading || trumps.length !== 1 || side.length === 0) return null;
      const out = unseenTrumps(l);
      if (out.length !== 1 || l.str(trumps[0]!) > l.str(out[0]!)) return null;
      const sure = side.filter((c) => l.isTopOfSuit(c));
      const pick = minBy(sure, (c) => [-pointsOf(c), -l.str(c)]) ?? cheapestSide(l, side);
      return hit(side, pick);
    }
    case 'gegner.einzel.vorschmieren.leer': {
      if (l.declarerSide || !alone(l)) return null;
      if (l.trickCards.length !== 1 || l.trickPoints > 0 || unseenTrumps(l).length <= 1) {
        return null;
      }
      if (!foeAhead(l) || !cannotFollow(l) || l.legal.some((c) => l.wins(c))) return null;
      if (!l.laterSeats.some((s) => l.sideOf(s) === 'friend')) return null;
      const rich = side.filter((c) => pointsOf(c) >= 10);
      return hit(
        rich,
        minBy(rich, (c) => [-pointsOf(c), -l.str(c)]),
      );
    }
    case 'gegner.hoechsten.trumpf.halten': {
      if (l.declarerSide || alone(l) || l.leadSuit !== 'trump' || !foeAhead(l)) return null;
      const own = l.hand.filter((c) => l.isTrump(c)).length;
      if (!holdsTopTrump(l) || l.trickPoints > 11 || own > unseenTrumps(l).length) return null;
      const under = trumps.filter((c) => !l.wins(c));
      if (under.length === 0 || !l.legal.some((c) => l.wins(c))) return null;
      return hit(under, lowest(l, under));
    }
    case 'karte.partner.absichern.ohne.top': {
      const w = l.winnerSeat;
      if (w === null || w === l.me || l.sideOf(w) !== 'friend' || l.winningCard === null) {
        return null;
      }
      if (l.leadSuit === 'trump' || !cannotFollow(l) || l.laterSeats.length === 0) return null;
      if (l.safeAgainstLater(l.winningCard) || holdsTopTrump(l)) return null;
      const winT = trumps.filter((c) => l.wins(c));
      if (winT.length === 0) return null;
      const safe = winT.filter((c) => l.safeAgainstLater(c));
      return hit(winT, lowest(l, safe.length > 0 ? safe : winT));
    }
    case 'kontra.einzel.vier.truempfe':
      return null;
  }
}

/**
 * Greift die Kartenregel `id` in der Lage? Dann die bevorzugten Karten und die Wahl der Regel;
 * `null`, wenn nicht, wenn es keine Wahl gibt oder wenn sie alle erlaubten Karten bevorzugt.
 */
export function netzregelKarte(l: NetzLage, id: NetzregelId): NetzTreffer | null {
  if (l.legal.length < 2 || !netzregelnGelten(l.contract)) return null;
  const t = rohTreffer(l, id);
  if (!t) return null;
  const favored = t.favored.filter((c) => l.legal.includes(c));
  if (favored.length === 0 || favored.length === l.legal.length || !favored.includes(t.pick)) {
    return null;
  }
  return { favored, pick: t.pick };
}

/** Die erste greifende Kartenregel (Reihenfolge `NETZ_KARTENREGELN`) oder `null`. */
export function netzregelnKarte(l: NetzLage): (NetzTreffer & { id: NetzregelId }) | null {
  for (const id of NETZ_KARTENREGELN) {
    const t = netzregelKarte(l, id);
    if (t) return { ...t, id };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Kontra (K9v)

/** Ab dieser Kontra-Stärke gibt K9v Kontra (die Heuristik sonst ab 0). */
export const NETZ_KONTRA_GRENZE = -2;

/**
 * `kontra.einzel.vier.truempfe`: Gegen ein Einzelspiel mit mindestens vier Trümpfen, höchstens
 * einer Farbsau und einer Kontra-Stärke von mindestens −2 Kontra geben. Nur die Lage – ob man
 * Kontra geben darf, prüft der Aufrufer (`canDouble`, Gegenpartei).
 */
export function netzregelKontra(hand: readonly Card[], contract: Contract): boolean {
  if (!netzregelnGelten(contract) || MODES[contract.kind].parties !== 'alone') return false;
  const order = orderFor(contract, 0);
  const trumps = hand.filter((c) => order.trumps.includes(c)).length;
  const aces = hand.filter((c) => rankOf(c) === 'A' && !order.trumps.includes(c)).length;
  return trumps >= 4 && aces <= 1 && kontraStrength(hand, contract) >= NETZ_KONTRA_GRENZE;
}
