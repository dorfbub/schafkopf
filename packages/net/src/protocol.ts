/**
 * Nachrichten zwischen Host und Mitspielern. Alles ist schlichtes JSON.
 * Bei inkompatiblen Änderungen `PROTOCOL_VERSION` erhöhen.
 */

import type { PlayerAction, RuleError, Seat, TableView } from '@schafkopf/core';

/** 4: ausgefallene Mitspieler (N3): `absent` in der `state`-Nachricht. */
/** 5: Spielprotokoll (K7): `TableView.history` mit Zusammenfassungen fertiger Spiele. */
/**
 * 6: Umbau für Sonderspiele (K3a): `HandResult` in Stufen (`outcome`, `factors`, `potDelta`),
 * `TableView.pot`.
 */
/** 7: Ramsch (K3b): Spielart `ramsch` ohne Ansager, `RamschDetails`, `RuleSet.allPassed`/`ramsch`. */
/** 8: Stock (K3c): `tariff.stock`, `allPassed: 'stock'`, Pott in `TableView.pot` gefüllt. */
/** 9: Muss (K3d): `Auction.forced` in der Sicht, `allPassed: 'muss'`. */
/** 10: Kontra und Re (K4): Aktion `double`, `HandView.doubling`/`canDouble`, `RuleSet.kontra`. */
/** 11: Spielverlauf: `HandView.tricks` mit allen Stichen, erst nach Spielende. */
/**
 * 12: Hochzeit (K5): Phase `prelude`, Aktion `prelude`, `HandView.prelude`/`legalMoves`,
 * `Auction.yielded`/`failed`, `RuleSet.laufende.hochzeit`, Fehler `illegal_move`.
 */
/** 13: Eisenbahner (H1): Spielart `eisenbahner`, `RuleSet.laufende.eisenbahner`. */
/** 14: Arabische Hochzeit (H3): Spielart `arabischeHochzeit`, `RuleSet.laufende.arabischeHochzeit`. */
/** 15: Hawaii-Habicht (H2): Spielart `hawaii`, `Contract.suit2`, `RuleSet.laufende.hawaii`. */
/**
 * 16: Kurze Karte und Dreier (K6): `RuleSet.players`/`deck` einstellbar, Sichten mit drei Plätzen,
 * Davonlaufen mit kurzer Karte ab drei Karten.
 */
/** 17: Spielstärken (B2): `RuleSet.botStrength`. */
/**
 * 18: Neue Mitspieler bestätigen (N6): Nachrichten `waiting` und `rejected`, Fehler `not_admitted`,
 * `LobbyInfo.requireApproval`.
 */
/** 19: Mehrere Kartensets (U9): `RuleSet.cardSet`. */
/**
 * 20: Regelsatz „Turnier (SCB 2025)“ (K8): neue Felder in `RuleSet` (`kontraRegeln`,
 * `laufendeZaehlen`, `toutFaktor`, `einheit`, `mindeststufen`, `gleicherGeber`),
 * `HandResult.unberechtigteSpritze`; Kontra bis zur zweiten Karte.
 */
/** 21: Bot-Stufe „KI“ (B7): `RuleSet.botStrength` kennt `ki`. */
export const PROTOCOL_VERSION = 21;

export type ClientMessage =
  | {
      t: 'hello';
      v: number;
      /** Bleibt über Verbindungsabbrüche gleich; darüber findet man seinen Sitz wieder. */
      clientId: string;
      name: string;
    }
  | { t: 'action'; action: PlayerAction }
  /** Platz wählen oder tauschen (nur in der Lobby, nur ein freier Platz); `null` = zuschauen. */
  | { t: 'seat'; seat: Seat | null }
  /** Eigenen Namen ändern. */
  | { t: 'rename'; name: string };

export type HostErrorCode =
  | 'version_mismatch'
  | 'not_seated'
  | 'bad_message'
  | 'no_hand'
  | 'seat_taken'
  /** Der Gastgeber hat den Beitritt noch nicht zugelassen (oder ihn abgewiesen). */
  | 'not_admitted'
  /** Der Kern lehnt die Aktion ab (auch `wrong_phase` für Platzwahl im laufenden Spiel). */
  | RuleError;

/** Was die Lobby über die Sicht hinaus braucht: Zuschauer und Beitrittsregel. */
export interface LobbyInfo {
  /** Namen der verbundenen Zuschauer. */
  watchers: string[];
  /** Der Gastgeber lässt den Tisch für Zuschauer offen (Vermittlung ruht nie). */
  spectatorsWelcome: boolean;
  /** Der Gastgeber lässt Unbekannte erst nach einer Zusage an den Tisch (N6). */
  requireApproval: boolean;
}

/**
 * Ein Platz, dessen Spieler im laufenden Spiel die Verbindung verloren hat. Der
 * Platz bleibt ihm; nach einer Frist (oder auf Wunsch des Gastgebers sofort)
 * zieht ein Bot für ihn, bis er zurück ist.
 */
export interface AbsentSeat {
  seat: Seat;
  /** Ein Bot vertritt den Spieler gerade. */
  standIn: boolean;
  /**
   * Restzeit bis zur Vertretung in Millisekunden, gemessen beim Absenden;
   * `null`, wenn der Bot schon vertritt. Eine Restzeit statt eines Zeitpunkts,
   * weil die Uhren der Geräte nicht übereinstimmen.
   */
  standInInMs: number | null;
}

export type HostMessage =
  | { t: 'welcome'; v: number; seat: Seat | null }
  | { t: 'state'; view: TableView; lobby: LobbyInfo; absent: AbsentSeat[] }
  /**
   * Beitritt angefragt (N6): Der Gastgeber muss erst zustimmen. `host` ist sein Name, leer, wenn
   * er nicht bekannt ist. Bis zur Zusage kommt keine Sicht.
   */
  | { t: 'waiting'; host: string }
  /** Der Gastgeber hat den Beitritt abgewiesen (N6). */
  | { t: 'rejected' }
  | { t: 'error'; code: HostErrorCode };

/**
 * Transport aus Sicht des Hosts: viele Gegenstellen, jede mit einer `peerId`.
 * Implementierungen: `createLoopbackPair` (im selben Prozess) und Trystero/WebRTC.
 */
export interface HostTransport {
  onMessage: ((peerId: string, message: ClientMessage) => void) | null;
  onLeave: ((peerId: string) => void) | null;
  /** Beginnt, Verbindungen anzunehmen. Erst aufrufen, wenn die Handler gesetzt sind. */
  listen(): void;
  send(peerId: string, message: HostMessage): void;
  close(): void;
  /**
   * Optional: Ob neue Gegenstellen den Host noch finden müssen. Der Host meldet
   * `false`, sobald alle Plätze verbunden sind, und `true`, sobald ein Platz frei
   * wird oder ein Spieler die Verbindung verliert. WebRTC-Transporte lassen dann
   * die Vermittlung über öffentliche Relays ruhen.
   */
  setDiscoverable?(discoverable: boolean): void;
}

/** Transport aus Sicht eines Mitspielers: genau eine Gegenstelle, der Host. */
export interface ClientTransport {
  /** Verbindung zum Host steht (auch nach einem Wiederverbinden). */
  onOpen: (() => void) | null;
  onMessage: ((message: HostMessage) => void) | null;
  onClose: (() => void) | null;
  /** Beginnt den Verbindungsaufbau. Erst aufrufen, wenn die Handler gesetzt sind. */
  connect(): void;
  send(message: ClientMessage): void;
  close(): void;
}
