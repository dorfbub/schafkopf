import {
  type Bot,
  type CompletedTrick,
  type HandView,
  type PlayerAction,
  type RuleSet,
  tricksPlayed,
} from '@schafkopf/core';
import { createHeuristicBot } from './heuristicBot';
import {
  A_NO_SPRITZE,
  A_SPRITZE,
  type PlayInput,
  actionCard,
  cardMask,
  encodePlay,
  greedy,
  hasTrump,
  netKnowsContract,
} from './netz/encode';
import { type Model, logitsWithAux } from './netz/sknn';
import { type StrongBotOptions, createStrongBot } from './strongBot';

/**
 * Bot „KI“ (B7): Im Kartenspiel entscheidet das Netz, das das Forschungsprojekt per Selbstspiel
 * gelernt hat (`Schafkopf_ML`, P10). Es spielt Karten und sagt Kontra (= Spritze; nur mit Trumpf)
 * in den Spielen, die es kennt: Sauspiel, Solo, Wenz, Farbwenz, auch Tout, langes Blatt, zu viert.
 *
 * Alles andere übernimmt der Rückfall-Bot („Stark“, wahlweise „Normal“): Ansage (die App versteigert
 * anders als das Training, und die gelernte Ansage bringt kaum mehr als die Tabellen aus B4), Re
 * (kennt das Netz nicht), Vorspiel, Ramsch, Bettel, Geier, Hausregeln, kurzes Blatt. Ebenso, solange
 * die Gewichte laden, wenn das Laden scheitert oder dem Bot ein Stich fehlt (Tisch neu geladen).
 *
 * Gerechnet wird über einen `NetEvaluator`: in Tests und Messungen direkt (synchron), im Browser im
 * Web Worker. Dann rechnet der Bot in `prepare` vor (der Host wartet darauf) und entscheidet in
 * `decide` mit dem fertigen Ergebnis.
 */

/** Ausgabe des Spiel-Netzes: Logits der 64 Aktionen und Hilfskopf (96 = 32 Karten × 3 Sitze). */
export interface NetOutput {
  logits: Float32Array;
  aux: Float32Array | null;
}

/** Rechnet das Spiel-Netz für eine kodierte Sicht. */
export interface NetEvaluator {
  /**
   * Sofort ein Ergebnis (direkt gerechnet), ein Versprechen (Web Worker) oder `null`, wenn das Netz
   * (noch) nicht bereitsteht. Ein Versprechen, das mit `null` endet, heißt ebenfalls: kein Netz.
   */
  evaluate(x: Float32Array): NetOutput | Promise<NetOutput | null> | null;
}

/** Rechnet direkt mit einem geladenen Modell (Node, Tests, Worker-Inneres). */
export function modelEvaluator(model: Model): NetEvaluator {
  return { evaluate: (x) => logitsWithAux(model.play, x) };
}

export interface NetBotOptions extends StrongBotOptions {
  net: NetEvaluator;
  /** Rückfall für alles, was das Netz nicht entscheidet (Standard „Stark“). */
  fallback?: 'stark' | 'normal';
}

// ---------------------------------------------------------------------------
// Gedächtnis: Die Sicht zeigt nur den letzten und den laufenden Stich.

export interface NetMemory {
  tricks: CompletedTrick[];
  /** false, wenn ein Stich fehlt (etwa nach dem Wiederherstellen eines Tisches). */
  complete: boolean;
}

export function createNetMemory(): NetMemory {
  return { tricks: [], complete: true };
}

/**
 * Schreibt den Stichverlauf aus der eigenen Sicht mit. Zwischen zwei Aufrufen endet höchstens ein
 * Stich (der Bot wird bei jedem eigenen Zug gefragt).
 */
export function updateNetMemory(memory: NetMemory, view: HandView): void {
  const completed = tricksPlayed(view);
  if (view.phase === 'bidding' || view.phase === 'prelude' || completed < memory.tricks.length) {
    memory.tricks = [];
    memory.complete = true;
    if (view.phase !== 'playing') return;
  }
  if (completed === memory.tricks.length + 1 && view.lastTrick) {
    memory.tricks.push(view.lastTrick);
  } else if (completed !== memory.tricks.length) {
    memory.complete = false;
  }
}

/**
 * Eingabe für das Netz aus Sicht und Gedächtnis; `null`, wenn das Netz diese Lage nicht kennt
 * (andere Spielart, kurzes Blatt, nicht zu viert, Stich fehlt, kein Kartenspiel).
 */
export function netPlayInput(
  view: HandView,
  memory: NetMemory,
  rules: RuleSet | undefined,
  kontraQuestion: boolean,
): PlayInput | null {
  if (view.phase !== 'playing' || !memory.complete) return null;
  if (!netKnowsContract(view.contract) || view.declarer === null) return null;
  if (view.handSizes.length !== 4 || (rules && (rules.players !== 4 || rules.deck !== 'lang'))) {
    return null;
  }
  const cards = view.handSizes.reduce((a, b) => a + b, 0) + memory.tricks.length * 4;
  if (cards + view.currentTrick.cards.length !== 32) return null;
  return {
    me: view.turn,
    dealer: view.dealer,
    hand: view.hand,
    contract: view.contract,
    declarer: view.declarer,
    bids: view.bids,
    tricks: memory.tricks,
    current: view.currentTrick,
    kontra: view.doubling.kontra,
    kontraQuestion,
    davonlaufen: rules?.davonlaufen ?? true,
  };
}

/** Was das Netz für diese Sicht rechnen muss: Kontra-Frage und/oder Kartenwahl. */
interface Queries {
  kontra: Float32Array | null;
  play: Float32Array | null;
}

function netQueries(view: HandView, memory: NetMemory, rules?: RuleSet): Queries | null {
  const input = netPlayInput(view, memory, rules, false);
  if (!input) return null;
  // Kontra fragt die App nur den Gegenspieler am Zug vor der ersten Karte; das Netz darf nur mit
  // Trumpf spritzen (A8). Re kennt das Netz nicht (Heuristik).
  const kontra =
    view.canDouble && view.doubling.kontra === null && hasTrump(view.hand, input.contract)
      ? encodePlay({ ...input, kontraQuestion: true })
      : null;
  const play = view.legalCards.length > 1 ? encodePlay(input) : null;
  return { kontra, play };
}

function sameInput(a: Float32Array, b: Float32Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function createNetBot(seed: number, options: NetBotOptions): Bot {
  const { net, fallback: fallbackKind, ...strongOptions } = options;
  const fallback =
    fallbackKind === 'normal' ? createHeuristicBot(seed) : createStrongBot(seed, strongOptions);
  const memory = createNetMemory();
  // Zuletzt gerechnete Eingaben mit Ergebnis (aus `prepare` oder direkt).
  const cache: { x: Float32Array; out: NetOutput | null }[] = [];

  const remember = (x: Float32Array, out: NetOutput | null) => {
    cache.push({ x, out });
    if (cache.length > 4) cache.shift();
  };
  const cached = (x: Float32Array) => cache.find((e) => sameInput(e.x, x));
  /** Ergebnis des Netzes jetzt, sonst `null` (dann entscheidet der Rückfall). */
  const resultFor = (x: Float32Array): NetOutput | null => {
    const hit = cached(x);
    if (hit) return hit.out;
    const out = net.evaluate(x);
    if (out === null || out instanceof Promise) return null;
    remember(x, out);
    return out;
  };

  return {
    prepare(view: HandView, rules?: RuleSet): Promise<void> | null {
      updateNetMemory(memory, view);
      const queries = netQueries(view, memory, rules ?? options.rules);
      if (!queries) return null;
      const pending: Promise<void>[] = [];
      for (const x of [queries.kontra, queries.play]) {
        if (!x || cached(x)) continue;
        const out = net.evaluate(x);
        if (out instanceof Promise) pending.push(out.then((o) => remember(x, o)));
        else if (out) remember(x, out);
      }
      return pending.length ? Promise.all(pending).then(() => undefined) : null;
    },

    decide(view: HandView, rules?: RuleSet): PlayerAction {
      updateNetMemory(memory, view);
      const table = rules ?? options.rules;
      const queries = netQueries(view, memory, table);
      if (!queries) return fallback.decide(view, table);
      // Pflichtkarten und Re entscheidet der Rückfall; so bleibt auch sein Gedächtnis möglichst
      // vollständig, falls das Netz ausfällt.
      if (!queries.play && !queries.kontra) return fallback.decide(view, table);
      if (view.canDouble && view.doubling.kontra !== null) {
        const re = fallback.decide(view, table);
        if (re.type === 'double' || !queries.play) return re;
      }
      if (queries.kontra) {
        const out = resultFor(queries.kontra);
        if (!out) return fallback.decide(view, table);
        if (out.logits[A_SPRITZE]! > out.logits[A_NO_SPRITZE]!) return { type: 'double' };
      }
      if (!queries.play) return fallback.decide(view, table);
      const out = resultFor(queries.play);
      if (!out) return fallback.decide(view, table);
      const contract = view.contract!;
      const action = greedy(out.logits, cardMask(view.legalCards, contract));
      if (action < 0) return fallback.decide(view, table);
      return { type: 'play', card: actionCard(action, contract) };
    },
  };
}
