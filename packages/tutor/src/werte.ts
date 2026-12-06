import type { RuleId } from './rules';
import type { RuleValue } from './types';

/** Ergebnis der Messung einer Faustregel (siehe `packages/tutor/scripts/messen.ts`). */
export interface Messung extends RuleValue {
  /** Wie oft die Lage je Spiel am Tisch vorkommt (alle Sitze zusammen). */
  haeufigkeit: number;
}

/**
 * Gemessene Werte der Faustregeln. Diese Datei erzeugt das Messskript; nicht von Hand ändern.
 * Fehlt eine Regel, war ihre Lage zu selten (oder sie ist noch nicht gemessen).
 */
export const REGELWERTE: Partial<Record<RuleId, Messung>> = {
  'ansage.zu.schwach': { cents: -0.34, fehler: 0.36, lagen: 1500, haeufigkeit: 2.147 },
  'ansage.sauspiel.grundblatt': { cents: 33.33, fehler: 2.49, lagen: 1500, haeufigkeit: 1.276 },
  'ansage.solo.trumpflaenge': { cents: 59.48, fehler: 3.16, lagen: 1500, haeufigkeit: 1.152 },
  'ansage.wenz.unter.und.farben': { cents: 76.16, fehler: 3.11, lagen: 1500, haeufigkeit: 0.281 },
  'ansage.bettel.nur.sicher': { cents: 26.01, fehler: 2.12, lagen: 1500, haeufigkeit: 0.22 },
  'ansage.tout.nur.sicher': { cents: 55.66, fehler: 4.13, lagen: 1500, haeufigkeit: 0.593 },
  'zweikampf.eigener.wert': { cents: 14.97, fehler: 2.55, lagen: 1500, haeufigkeit: 2.416 },
  'hochzeit.zwei.sauen': { cents: 7.84, fehler: 1.04, lagen: 1113, haeufigkeit: 0.135 },
  'hochzeit.ablehnen.schwach': { cents: 5.61, fehler: 0.89, lagen: 1217, haeufigkeit: 0.061 },
  'hochzeit.zurueckgeben.farbe.frei': { cents: 1.86, fehler: 0.49, lagen: 1121, haeufigkeit: 0.056 },
  'hochzeit.zurueckgeben.klein': { cents: 1.61, fehler: 0.45, lagen: 1287, haeufigkeit: 0.064 },
  'kontra.gegen.partnerspiel': { cents: 13.4, fehler: 0.56, lagen: 1500, haeufigkeit: 0.189 },
  'kontra.gegen.einzelspiel': { cents: 34.29, fehler: 1.34, lagen: 1500, haeufigkeit: 0.326 },
  'spieler.einzel.verlierer.abwerfen': { cents: 34.42, fehler: 3.9, lagen: 1500, haeufigkeit: 0.083 },
  'spieler.ruf.verlierer.abwerfen': { cents: 3.38, fehler: 0.55, lagen: 782, haeufigkeit: 0.041 },
  'spieler.einzel.klein.ohne.hohe': { cents: 13.19, fehler: 3.37, lagen: 1060, haeufigkeit: 0.059 },
  'spieler.solo.von.oben': { cents: 8.54, fehler: 2.85, lagen: 1500, haeufigkeit: 0.715 },
  'spieler.letzter.trumpf.einzeln': { cents: 32.45, fehler: 3.03, lagen: 1162, haeufigkeit: 0.08 },
  'spieler.trumpf.ziehen': { cents: 8.25, fehler: 2.1, lagen: 1500, haeufigkeit: 2.61 },
  'spieler.rufsau.nicht.selbst.suchen': { cents: 1.31, fehler: 0.41, lagen: 1500, haeufigkeit: 0.523 },
  'spieler.farbe.nach.trumpf': { cents: 11.49, fehler: 2.36, lagen: 1500, haeufigkeit: 0.556 },
  'mitspieler.trumpf.spielen': { cents: 0.29, fehler: 0.42, lagen: 1500, haeufigkeit: 0.276 },
  'gegner.einzel.vorschmieren.leer': { cents: 4.76, fehler: 1.32, lagen: 741, haeufigkeit: 0.038 },
  'gegner.hoechsten.trumpf.halten': { cents: 0.7, fehler: 0.37, lagen: 1500, haeufigkeit: 0.216 },
  'gegner.rufsau.suchen': { cents: 0.52, fehler: 0.39, lagen: 1500, haeufigkeit: 0.394 },
  'gegner.sau.frisch': { cents: 1.77, fehler: 0.89, lagen: 1500, haeufigkeit: 0.795 },
  'gegner.kurzer.weg.lange.farbe': { cents: 1.04, fehler: 1.15, lagen: 1500, haeufigkeit: 0.574 },
  'gegner.kein.trumpf.anspielen': { cents: 4.62, fehler: 0.89, lagen: 1500, haeufigkeit: 1.65 },
  'karte.schmieren': { cents: 3.51, fehler: 0.65, lagen: 1500, haeufigkeit: 1.411 },
  'karte.nicht.vorschnell.schmieren': { cents: 1.29, fehler: 0.7, lagen: 1500, haeufigkeit: 0.868 },
  'karte.hinten.billig.stechen': { cents: 1.41, fehler: 1.34, lagen: 1500, haeufigkeit: 0.173 },
  'karte.stechen.lohnt': { cents: 27.76, fehler: 2.5, lagen: 1500, haeufigkeit: 0.841 },
  'karte.farbe.freimachen': { cents: -1.32, fehler: 1.32, lagen: 1500, haeufigkeit: 1.651 },
  'karte.abspatzen': { cents: 2.06, fehler: 0.77, lagen: 1500, haeufigkeit: 4.127 },
  'karte.abspatzen.trumpf': { cents: 0.57, fehler: 0.48, lagen: 1500, haeufigkeit: 2.331 },
  'bettel.spieler.drunter': { cents: 19.65, fehler: 4.66, lagen: 626, haeufigkeit: 0.16 },
  'bettel.gegner.klein': { cents: 3.53, fehler: 0.75, lagen: 1500, haeufigkeit: 0.36 },
  'ramsch.hoch.drunter': { cents: 3.08, fehler: 0.86, lagen: 785, haeufigkeit: 0.115 },
};

/** Wie viele Standardfehler der Wert über null liegen muss, damit Max ihn nennt oder danach ordnet. */
export const WERT_SICHER = 2;

/** Der Wert einer Regel, wenn er gemessen und sicher positiv ist – sonst `null`. */
export function ruleValue(id: RuleId): RuleValue | null {
  const m = REGELWERTE[id];
  if (!m || m.cents <= WERT_SICHER * m.fehler || m.cents <= 0) return null;
  return { cents: m.cents, fehler: m.fehler, lagen: m.lagen };
}
