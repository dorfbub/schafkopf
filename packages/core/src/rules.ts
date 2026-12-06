/**
 * Tischregeln. Alles, was sich Runden beim Eröffnen des Tisches aussuchen
 * können sollen, gehört hier hinein – nicht als Konstante in die Spiellogik.
 */

import type { DeckKind } from './cards';
import { BID_ORDER, CLASSIC_CONTRACTS, type ContractKind, MODES, kindFitsPlayers } from './modes';

/**
 * Was passiert, wenn alle "weiter" sagen. Umgesetzt in der Registry `ALL_PASSED`
 * (`allPassed.ts`), die für jeden Eintrag hier einen Schritt kennt.
 */
export const ALL_PASSED_RULES = ['zusammenwerfen', 'ramsch', 'stock', 'muss'] as const;
export type AllPassedRule = (typeof ALL_PASSED_RULES)[number];

export interface Tariff {
  /** Grundtarif Sauspiel (in Cent). */
  sauspiel: number;
  /** Grundtarif für alle Einzelspiele (Solo, Wenz, Geier, Farbwenz, Bettel). */
  solo: number;
  /** Aufschlag je Schneider, Schwarz und Laufendem. */
  extra: number;
  /** Ramsch: zahlt der Verlierer an jeden der anderen (Durchmarsch: bekommt der Sieger). */
  ramsch: number;
  /** Stock: zahlt jeder in den Pott, wenn alle „weiter“ sagen. */
  stock: number;
}

/** Unteroptionen für Ramsch (gelten nur bei `allPassed: 'ramsch'`). */
export interface RamschOptions {
  /** Wer 91 oder mehr Augen hat, gewinnt stattdessen. */
  durchmarsch: boolean;
  /** Jeder Spieler ohne Stich verdoppelt, was der Verlierer zahlt. */
  jungfrau: boolean;
}

/** Spielarten mit Laufenden (Bettel und Ramsch haben keine). */
export type LaufendeKind = Exclude<ContractKind, 'bettel' | 'ramsch'>;
export const LAUFENDE_KINDS: readonly LaufendeKind[] = [
  'sauspiel',
  'solo',
  'wenz',
  'geier',
  'farbwenz',
  'hochzeit',
  'arabischeHochzeit',
  'eisenbahner',
  'hawaii',
];

/**
 * Spielstärke der Bots am Tisch (B2; „KI“ seit B7). Keine Spielregel, aber eine Einstellung des Gastgebers,
 * die mit den Regeln in Sicht und Speicherstand reist; der Kern selbst wertet sie nicht aus.
 */
export const BOT_STRENGTHS = ['anfaenger', 'normal', 'stark', 'ki'] as const;
export type BotStrength = (typeof BOT_STRENGTHS)[number];

/**
 * Kennung des Kartenbilds (U9), z. B. `bayerisch`. Wie `botStrength` keine Spielregel, sondern
 * eine Einstellung des Gastgebers für alle am Tisch. Der Kern kennt die Sätze nicht: Er prüft nur
 * die Form der Kennung; welche Sätze es gibt, weiß die Oberfläche (Registry in `cardTheme.tsx`),
 * die bei unbekannter Kennung auf das bayerische Bild zurückfällt.
 */
export type CardSetId = string;
export const DEFAULT_CARD_SET: CardSetId = 'bayerisch';
const CARD_SET_ID = /^[a-z][a-z0-9-]{0,31}$/;

/** Hat die Kennung eines Kartenbilds die erlaubte Form (Kleinbuchstaben, Ziffern, Bindestrich)? */
export function isCardSetId(value: unknown): value is CardSetId {
  return typeof value === 'string' && CARD_SET_ID.test(value);
}

/** Bis wann Kontra gesagt werden darf (Turnier A6). */
export const KONTRA_BIS = ['ersteKarte', 'zweiteKarte'] as const;
export type KontraBis = (typeof KONTRA_BIS)[number];

/** Spielregeln für Kontra/Re bzw. die Spritze des Turniers (A6–A9); gelten nur bei `kontra`. */
export interface KontraRegeln {
  /** Kontra bis vor der ersten (Standard) oder bis vor der zweiten Karte (Turnier). */
  bis: KontraBis;
  /** Re auf Kontra erlaubt. */
  re: boolean;
  /** Kontra nur, wer in diesem Moment einen Trumpf hat oder ihn gerade ausgespielt hat. */
  nurMitTrumpf: boolean;
  /** Unberechtigte Spritze: Der Spritzende trägt die Verdopplung allein (TO25). */
  unberechtigt: boolean;
}

/** Anzeige der Beträge: Cent (als Euro) oder Spielpunkte (Turnier A2). */
export const EINHEITEN = ['cent', 'punkte'] as const;
export type Einheit = (typeof EINHEITEN)[number];

export interface RuleSet {
  /** Anzahl Spieler: 4 oder 3 (Dreier, nur mit kurzer Karte; siehe `TABLE_SETUPS`). */
  players: number;
  deck: DeckKind;
  /**
   * Erlaubte Spielarten (nur ansagbare, in der Reihenfolge von `BID_ORDER`). Zu dritt bleiben die
   * Partnerspiele gespeichert, sind aber nicht ansagbar (`availableKinds`).
   */
  contracts: ContractKind[];
  allowTout: boolean;
  allPassed: AllPassedRule;
  tariff: Tariff;
  ramsch: RamschOptions;
  /** Ab wie vielen Laufenden gezahlt wird, je Spielart (1–8). */
  laufende: Record<LaufendeKind, number>;
  /** „Sie“ (alle Ober und Unter im Solo) wird erkannt und bezahlt. */
  sie: boolean;
  /** Davonlaufen mit vier Karten der Ruffarbe erlaubt. */
  davonlaufen: boolean;
  /** Kontra und Re erlaubt (K4). */
  kontra: boolean;
  /** Einzelheiten zu Kontra/Re bzw. Spritze (K8). */
  kontraRegeln: KontraRegeln;
  /** Laufende werden bezahlt (Turnier: nein, A2). */
  laufendeZaehlen: boolean;
  /** Tout = (Grundtarif + Laufende) × Faktor; Standard 2, Turnier 3 (A3). */
  toutFaktor: number;
  /** Anzeige der Beträge (A2). Rechnet nichts um; der Tarif ist in dieser Einheit. */
  einheit: Einheit;
  /** Mindeststufen beim Melden: 2. „Ich würde“ ≥ Farbwenz, 3. ≥ Wenz, 4. ≥ Solo (A10). */
  mindeststufen: boolean;
  /** Nach Zusammenwerfen gibt derselbe Geber neu (A12). */
  gleicherGeber: boolean;
  /** Spielstärke aller Bots am Tisch (B2). */
  botStrength: BotStrength;
  /** Kartenbild für alle am Tisch (U9); siehe `CardSetId`. */
  cardSet: CardSetId;
}

export const DEFAULT_RULES: RuleSet = {
  players: 4,
  deck: 'lang',
  // Ausdrücklich aufgezählt (nicht alle aus `CONTRACT_KINDS`): Spielarten, die später
  // hinzukommen (Hausregeln), sind standardmäßig aus.
  contracts: [...CLASSIC_CONTRACTS],
  allowTout: true,
  allPassed: 'zusammenwerfen',
  tariff: { sauspiel: 10, solo: 50, extra: 10, ramsch: 10, stock: 10 },
  ramsch: { durchmarsch: true, jungfrau: true },
  laufende: {
    sauspiel: 3,
    solo: 3,
    wenz: 2,
    geier: 2,
    farbwenz: 3,
    hochzeit: 3,
    arabischeHochzeit: 3,
    eisenbahner: 2,
    hawaii: 2,
  },
  sie: true,
  davonlaufen: true,
  kontra: false,
  kontraRegeln: { bis: 'ersteKarte', re: true, nurMitTrumpf: false, unberechtigt: false },
  laufendeZaehlen: true,
  toutFaktor: 2,
  einheit: 'cent',
  mindeststufen: false,
  gleicherGeber: false,
  botStrength: 'normal',
  cardSet: DEFAULT_CARD_SET,
};

/**
 * Regelsatz „Turnier (SCB 2025)“ (REGELN.md, K8): Turnierordnung des SCB, Oktober 2025, bei
 * Lücken Schafkopfschule 2024. Setzt nur Tischregeln zusammen, die es auch einzeln gibt.
 * Spielstärke der Bots und Kartenbild sind keine Spielregeln und bleiben, wie sie sind.
 */
export const TURNIER_RULES: RuleSet = {
  ...DEFAULT_RULES,
  players: 4,
  deck: 'lang',
  contracts: ['sauspiel', 'farbwenz', 'wenz', 'solo'], // A1
  allowTout: true,
  allPassed: 'zusammenwerfen',
  tariff: { ...DEFAULT_RULES.tariff, sauspiel: 1, solo: 2, extra: 1 }, // A2
  laufendeZaehlen: false, // A2
  einheit: 'punkte', // A2
  toutFaktor: 3, // A3
  sie: false, // A4
  davonlaufen: true,
  kontra: true, // A5
  kontraRegeln: { bis: 'zweiteKarte', re: false, nurMitTrumpf: true, unberechtigt: true }, // A6–A9
  mindeststufen: true, // A10
  gleicherGeber: true, // A12
};

/** Wählbare Regelsätze der Lobby. */
export const RULE_PRESETS = { standard: DEFAULT_RULES, turnier: TURNIER_RULES } as const;
export type RulePreset = keyof typeof RULE_PRESETS;

/** Felder, die ein Regelsatz festlegt (alles außer Bot-Stärke und Kartenbild). */
const PRESET_KEYS = [
  'players',
  'deck',
  'contracts',
  'allowTout',
  'allPassed',
  'tariff',
  'ramsch',
  'laufende',
  'sie',
  'davonlaufen',
  'kontra',
  'kontraRegeln',
  'laufendeZaehlen',
  'toutFaktor',
  'einheit',
  'mindeststufen',
  'gleicherGeber',
] as const satisfies readonly (keyof RuleSet)[];

/** Welchem Regelsatz entsprechen die Regeln? `null` = eigene Regeln. */
export function presetOf(rules: Pick<RuleSet, (typeof PRESET_KEYS)[number]>): RulePreset | null {
  for (const [name, preset] of Object.entries(RULE_PRESETS) as [RulePreset, RuleSet][]) {
    if (PRESET_KEYS.every((k) => JSON.stringify(rules[k]) === JSON.stringify(preset[k]))) {
      return name;
    }
  }
  return null;
}

/** Übernimmt einen Regelsatz; Bot-Stärke und Kartenbild bleiben. */
export function applyPreset<T extends RuleOptions>(rules: T, preset: RulePreset): T {
  const source = RULE_PRESETS[preset];
  const out = { ...rules };
  for (const k of PRESET_KEYS) (out as Record<string, unknown>)[k] = structuredClone(source[k]);
  return out;
}

/** Erlaubte Besetzungen: Spielerzahl und Blatt (REGELN.md, „Kurze Karte und Dreier“). */
export const TABLE_SETUPS: readonly { players: number; deck: DeckKind }[] = [
  { players: 4, deck: 'lang' },
  { players: 4, deck: 'kurz' },
  { players: 3, deck: 'kurz' },
];

/** Kartenzahl je Blatt (wie `createDeck(deck).length`, ohne das Blatt zu bauen). */
const DECK_SIZE: Record<DeckKind, number> = { lang: 32, kurz: 24 };

/** Karten je Spieler: lang zu viert 8, kurz zu viert 6, kurz zu dritt 8. */
export function cardsPerPlayer(rules: Pick<RuleSet, 'players' | 'deck'>): number {
  return DECK_SIZE[rules.deck] / rules.players;
}

/**
 * Spielarten, die an diesem Tisch angesagt werden können: eingeschaltet, passend zur
 * Spielerzahl (zu dritt keine Partnerspiele) und zur Kartenzahl (`ModeDefinition.handSize`).
 */
export function availableKinds(
  rules: Pick<RuleSet, 'contracts' | 'players' | 'deck'>,
): ContractKind[] {
  const size = cardsPerPlayer(rules);
  return BID_ORDER.filter(
    (k) =>
      rules.contracts.includes(k) &&
      kindFitsPlayers(k, rules.players) &&
      (MODES[k].handSize === undefined || MODES[k].handSize === size),
  );
}

/** Was der Gastgeber ändern darf – seit K6 auch Spielerzahl und Blatt. */
export type RuleOptions = Pick<
  RuleSet,
  | 'players'
  | 'deck'
  | 'contracts'
  | 'allowTout'
  | 'allPassed'
  | 'tariff'
  | 'ramsch'
  | 'laufende'
  | 'sie'
  | 'davonlaufen'
  | 'kontra'
  | 'kontraRegeln'
  | 'laufendeZaehlen'
  | 'toutFaktor'
  | 'einheit'
  | 'mindeststufen'
  | 'gleicherGeber'
  | 'botStrength'
  | 'cardSet'
>;

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isInt(v: unknown, min: number, max: number): v is number {
  return Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
}

/**
 * Prüft Einstellungen aus unsicherer Quelle (Netz, Speicherstand) und gibt sie
 * als frisches Objekt zurück – oder `null`, wenn irgendetwas nicht passt.
 */
export function parseRuleOptions(raw: unknown): RuleOptions | null {
  if (!isObj(raw)) return null;
  const { players, deck } = raw;
  const { contracts, allowTout, allPassed, tariff, ramsch, laufende, sie, davonlaufen, kontra } =
    raw;
  const { botStrength, cardSet } = raw;
  const { kontraRegeln, laufendeZaehlen, toutFaktor, einheit, mindeststufen, gleicherGeber } = raw;
  if (!isObj(kontraRegeln) || !KONTRA_BIS.includes(kontraRegeln.bis as KontraBis)) return null;
  const { re, nurMitTrumpf, unberechtigt } = kontraRegeln;
  if (typeof re !== 'boolean' || typeof nurMitTrumpf !== 'boolean') return null;
  if (typeof unberechtigt !== 'boolean') return null;
  if (typeof laufendeZaehlen !== 'boolean' || !isInt(toutFaktor, 2, 3)) return null;
  if (!EINHEITEN.includes(einheit as Einheit)) return null;
  if (typeof mindeststufen !== 'boolean' || typeof gleicherGeber !== 'boolean') return null;
  const setup = TABLE_SETUPS.find((s) => s.players === players && s.deck === deck);
  if (!setup) return null;
  if (!Array.isArray(contracts) || !contracts.every((k) => BID_ORDER.includes(k))) return null;
  const kinds = new Set(contracts as ContractKind[]);
  if (!kinds.has('sauspiel')) return null;
  if (typeof allowTout !== 'boolean' || typeof sie !== 'boolean') return null;
  if (typeof davonlaufen !== 'boolean' || typeof kontra !== 'boolean') return null;
  if (!ALL_PASSED_RULES.includes(allPassed as AllPassedRule)) return null;
  // Zu dritt: kein Muss (ohne Sauspiel kein Pflichtspiel) und mindestens ein Einzelspiel.
  if (setup.players < 4 && allPassed === 'muss') return null;
  if (availableKinds({ ...setup, contracts: [...kinds] }).length === 0) return null;
  if (!BOT_STRENGTHS.includes(botStrength as BotStrength)) return null;
  if (!isCardSetId(cardSet)) return null;
  if (!isObj(tariff) || !isObj(laufende) || !isObj(ramsch)) return null;
  const MAX_TARIFF = 100_000;
  if (!isInt(tariff.sauspiel, 0, MAX_TARIFF)) return null;
  if (!isInt(tariff.solo, 0, MAX_TARIFF) || !isInt(tariff.extra, 0, MAX_TARIFF)) return null;
  if (!isInt(tariff.ramsch, 0, MAX_TARIFF) || !isInt(tariff.stock, 0, MAX_TARIFF)) return null;
  if (typeof ramsch.durchmarsch !== 'boolean' || typeof ramsch.jungfrau !== 'boolean') return null;
  const run = {} as Record<LaufendeKind, number>;
  for (const kind of LAUFENDE_KINDS) {
    const n = laufende[kind];
    if (!isInt(n, 1, 8)) return null;
    run[kind] = n;
  }
  return {
    players: setup.players,
    deck: setup.deck,
    contracts: BID_ORDER.filter((k) => kinds.has(k)),
    allowTout,
    allPassed: allPassed as AllPassedRule,
    tariff: {
      sauspiel: tariff.sauspiel,
      solo: tariff.solo,
      extra: tariff.extra,
      ramsch: tariff.ramsch,
      stock: tariff.stock,
    },
    ramsch: { durchmarsch: ramsch.durchmarsch, jungfrau: ramsch.jungfrau },
    laufende: run,
    sie,
    davonlaufen,
    kontra,
    kontraRegeln: { bis: kontraRegeln.bis as KontraBis, re, nurMitTrumpf, unberechtigt },
    laufendeZaehlen,
    toutFaktor,
    einheit: einheit as Einheit,
    mindeststufen,
    gleicherGeber,
    botStrength: botStrength as BotStrength,
    cardSet,
  };
}

/** Übernimmt geprüfte Einstellungen in ein `RuleSet`. */
export function withRuleOptions(rules: RuleSet, options: RuleOptions): RuleSet {
  return { ...rules, ...options };
}
