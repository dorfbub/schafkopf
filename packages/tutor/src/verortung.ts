import { type Card, type Seat, card, createDeck, orderFor, tricksPlayed } from '@schafkopf/core';
import {
  type NetOutput,
  type PlayInput,
  cardIndex,
  encodePlay,
  netKnowsContract,
  perm,
} from '@schafkopf/bots';
import type { TutorInput } from './types';

/*
 * Kartenverortung für Max (T6) aus dem Hilfskopf des Netzes (B7). Das Netz hat beim Training neben
 * der Kartenwahl gelernt, je ungesehener Karte zu schätzen, wer sie hält (links, gegenüber,
 * rechts). Laut P11 trifft es in den Stichen 1–3 den Besitzer der Rufsau zu 74 % (reine Logik der
 * gefallenen Karten: 55 %), und die Wahrscheinlichkeiten sind kalibriert: 80 % heißt ungefähr in
 * vier von fünf Fällen.
 *
 * Dazu die „zweite Meinung“: wie oft das Netz jede erlaubte Karte spielen würde (Softmax über die
 * erlaubten Karten).
 *
 * Hier steht nur die Rechnung auf Sicht und Netz-Ergebnis; das Netz selbst rechnet die Oberfläche
 * (Web Worker), Texte stehen in `apps/web/src/i18n/de.ts`.
 */

/** Wahrscheinlichkeit, dass ein Sitz eine Karte hält. */
export interface CardPlace {
  card: Card;
  /** Absolute Sitze der drei Mitspieler mit ihrer Wahrscheinlichkeit, wahrscheinlichster zuerst. */
  seats: { seat: Seat; p: number }[];
}

export interface Verortung {
  /** Alle Karten, die man noch nicht gesehen hat – Trümpfe hoch → niedrig, dann Farben. */
  cards: CardPlace[];
  /** Rufsau im Sauspiel, solange sie nicht gefallen ist und man den Partner nicht kennt. */
  rufsau: CardPlace | null;
  /** Die höchsten ungesehenen Trümpfe (höchstens zwei). */
  topTrumps: CardPlace[];
  /** Erwartete Zahl der Trümpfe je Mitspieler (absolute Sitze, ohne einen selbst). */
  trumps: { seat: Seat; expected: number }[];
}

/** Anteil, mit dem das Netz eine erlaubte Karte spielen würde. */
export interface NetChoice {
  card: Card;
  share: number;
}

/**
 * Kann das Netz die Lage einschätzen? Kartenspiel, eigener Zug, eine Spielart, die das Netz kennt,
 * zu viert mit langem Blatt und alle Stiche gesehen.
 */
export function netInputFor(input: TutorInput): PlayInput | null {
  const { view, rules, seat, history } = input;
  if (view.phase !== 'playing' || view.turn !== seat) return null;
  if (!netKnowsContract(view.contract) || view.declarer === null) return null;
  if (rules.players !== 4 || rules.deck !== 'lang' || view.handSizes.length !== 4) return null;
  if (history.length !== tricksPlayed(view)) return null;
  return {
    me: seat,
    dealer: view.dealer,
    hand: view.hand,
    contract: view.contract,
    declarer: view.declarer,
    bids: view.bids,
    tricks: history,
    current: view.currentTrick,
    kontra: view.doubling.kontra,
    kontraQuestion: false,
    davonlaufen: rules.davonlaufen,
  };
}

/** Kodierte Sicht für das Netz, `null`, wenn es die Lage nicht kennt. */
export function verortungInput(input: TutorInput): Float32Array | null {
  const playInput = netInputFor(input);
  return playInput ? encodePlay(playInput) : null;
}

const softmax = (xs: number[]): number[] => {
  const m = Math.max(...xs);
  const e = xs.map((x) => Math.exp(x - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
};

/** Verortung der ungesehenen Karten aus dem Hilfskopf. */
export function verortung(input: TutorInput, out: NetOutput): Verortung | null {
  const playInput = netInputFor(input);
  if (!playInput || !out.aux) return null;
  const { view, seat } = input;
  const contract = playInput.contract;
  const p = perm(contract);
  const seen = new Set<Card>([
    ...view.hand,
    ...input.history.flatMap((t) => t.cards),
    ...view.currentTrick.cards,
  ]);
  const order = orderFor(contract, 0);
  const rank = (c: Card) => {
    const t = order.trumps.indexOf(c);
    return t >= 0 ? t : 100 + cardIndex(c);
  };
  const cards: CardPlace[] = createDeck('lang')
    .filter((c) => !seen.has(c))
    .sort((a, b) => rank(a) - rank(b))
    .map((c) => {
      const k = p[cardIndex(c)]!;
      const probs = softmax([out.aux![3 * k]!, out.aux![3 * k + 1]!, out.aux![3 * k + 2]!]);
      return {
        card: c,
        seats: probs
          .map((pr, j) => ({ seat: (seat + j + 1) % 4, p: pr }))
          .sort((a, b) => b.p - a.p),
      };
    });
  let rufsau: CardPlace | null = null;
  if (contract.kind === 'sauspiel' && contract.suit && view.partner === null) {
    const sau = card(contract.suit, 'A');
    rufsau = cards.find((c) => c.card === sau) ?? null;
  }
  const trumpCards = cards.filter((c) => order.trumps.includes(c.card));
  const trumps = [1, 2, 3].map((j) => {
    const s = (seat + j) % 4;
    const expected = trumpCards.reduce((sum, c) => sum + c.seats.find((x) => x.seat === s)!.p, 0);
    return { seat: s, expected };
  });
  return { cards, rufsau, topTrumps: trumpCards.slice(0, 2), trumps };
}

/** Zweite Meinung: Anteile der erlaubten Karten (größter zuerst). */
export function netChoices(input: TutorInput, out: NetOutput): NetChoice[] {
  const playInput = netInputFor(input);
  if (!playInput) return [];
  const p = perm(playInput.contract);
  const legal = input.view.legalCards;
  const shares = softmax(legal.map((c) => out.logits[p[cardIndex(c)]!]!));
  return legal.map((c, i) => ({ card: c, share: shares[i]! })).sort((a, b) => b.share - a.share);
}
