/**
 * Nachrichten zwischen Seite und Netz-Worker (B7). Bleibt im eigenen Browser, nichts davon geht
 * über das Netz zu Mitspielern.
 */

/** Gewichte des Spiel-Netzes: Datei unter `public/`, Prüfsumme und Kodierung, zu der sie passt. */
export const NETZ_DATEI = {
  pfad: 'netz/seed1-ende.int8.sknn',
  sha256: '3dba1f048a7883b590af6cdc48ed187aa287f06756d37902d8cd0b500c36fdb3',
  bytes: 2_964_336,
} as const;

export type NetzRequest =
  { op: 'load'; url: string; sha256: string } | { op: 'eval'; id: number; x: Float32Array };

export type NetzResponse =
  | { op: 'loaded'; ok: true; ms: number }
  | { op: 'loaded'; ok: false; error: string }
  | { op: 'result'; id: number; logits: Float32Array; aux: Float32Array | null; ms: number }
  | { op: 'result'; id: number; error: string };
