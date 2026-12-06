import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { describe, it } from 'vitest';
import { NETZ_KANDIDATEN, type NetzregelId } from '../src/netzregeln';
import {
  gepaart,
  messeGesamt,
  messeRegeln,
  messeStark,
  zusammenfassen,
} from '../scripts/netzregeln-messen';

/**
 * Faustregeln aus dem Netz (P14) nachmessen – nur mit Umgebungsvariable, nie in CI. Anleitung in
 * docs/STRATEGIEN.md („Faustregeln aus dem Netz“). Die Arbeit wird über Spielbereiche verteilt:
 *
 *   NETZ_MESSEN=regeln|gesamt|gesamt-kontra|stark NETZ_TEIL=i/n NETZ_SPIELE=20000 \
 *     npx vitest run packages/bots/test/netzregelnMessen.test.ts
 *   NETZ_ZUSAMMEN=1 npx vitest run packages/bots/test/netzregelnMessen.test.ts
 *
 * Teil i von n misst die Spiele i·N/n+1 … (i+1)·N/n; Lagen je Regel höchstens NETZ_LAGEN/n je Teil.
 * Rohdaten landen in NETZ_DIR (Standard: packages/bots/messungen/netzregeln/).
 */
const DIR = process.env.NETZ_DIR
  ? pathToFileURL(process.env.NETZ_DIR.replace(/\/?$/, '/'))
  : new URL('../messungen/netzregeln/', import.meta.url);

const env = process.env;

describe.skipIf(!env.NETZ_MESSEN)('Netzregeln messen', () => {
  it('misst einen Teil und schreibt die Rohdaten', { timeout: 7_200_000 }, () => {
    const art = env.NETZ_MESSEN!;
    const spiele = Number(env.NETZ_SPIELE ?? 2000);
    const lagen = Number(env.NETZ_LAGEN ?? 1500);
    const [i, n] = (env.NETZ_TEIL ?? '0/1').split('/').map(Number) as [number, number];
    const von = Math.floor((i * spiele) / n) + 1;
    const bis = Math.floor(((i + 1) * spiele) / n);
    mkdirSync(DIR, { recursive: true });
    const datei = (name: string) => new URL(`${name}-${i}-${n}.json`, DIR);
    if (art === 'regeln') {
      const ids = (env.NETZ_REGELN?.split(',') as NetzregelId[] | undefined) ?? [
        ...NETZ_KANDIDATEN,
      ];
      const out: Record<string, unknown> = {};
      for (const set of ['standard', 'kontra'] as const) {
        const group = ids.filter(
          (id) => (id === 'kontra.einzel.vier.truempfe') === (set === 'kontra'),
        );
        if (group.length === 0) continue;
        const roh = messeRegeln(group, set, von, bis, Math.ceil(lagen / n));
        for (const [id, r] of roh) out[id] = { set, ...r };
      }
      writeFileSync(datei('regeln'), JSON.stringify({ von, bis, out }));
    } else if (art === 'gesamt' || art === 'gesamt-kontra') {
      const diffs = messeGesamt(art === 'gesamt' ? 'standard' : 'kontra', von, bis);
      writeFileSync(datei(art), JSON.stringify({ von, bis, diffs }));
    } else if (art === 'stark') {
      writeFileSync(
        datei('stark'),
        JSON.stringify({ von, bis, diffs: messeStark('standard', von, bis) }),
      );
    }
  });
});

describe.skipIf(!env.NETZ_ZUSAMMEN)('Netzregeln: Messungen zusammenführen', () => {
  it('schreibt ergebnis.json', () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'ergebnis.json');
    const read = (f: string) => JSON.parse(readFileSync(new URL(f, DIR), 'utf8'));
    const ergebnis: Record<string, unknown> = {};
    // Regeln
    const regel = new Map<
      string,
      { set: 'standard' | 'kontra'; vorkommen: number; abweichend: number; diffs: number[] }
    >();
    let spieleRegeln = 0;
    for (const f of files.filter((f) => f.startsWith('regeln-'))) {
      const d = read(f);
      spieleRegeln += d.bis - d.von + 1;
      for (const [id, r] of Object.entries(d.out) as [
        string,
        { set: 'standard' | 'kontra'; vorkommen: number; abweichend: number; diffs: number[] },
      ][]) {
        const c = regel.get(id) ?? { set: r.set, vorkommen: 0, abweichend: 0, diffs: [] };
        c.vorkommen += r.vorkommen;
        c.abweichend += r.abweichend;
        c.diffs.push(...r.diffs);
        regel.set(id, c);
      }
    }
    ergebnis.regeln = [...regel].map(([id, r]) =>
      zusammenfassen(id as NetzregelId, r.set, spieleRegeln, r),
    );
    for (const art of ['gesamt', 'gesamt-kontra', 'stark']) {
      const own = files.filter(
        (f) => f.startsWith(`${art}-`) && /^\d/.test(f.slice(art.length + 1)),
      );
      if (own.length === 0) continue;
      let n = 0;
      const diffs: number[] = [];
      for (const f of own) {
        const d = read(f);
        n += d.bis - d.von + 1;
        diffs.push(...d.diffs);
      }
      ergebnis[art] = gepaart(n, diffs);
    }
    writeFileSync(new URL('ergebnis.json', DIR), JSON.stringify(ergebnis, null, 2) + '\n');
    console.log(JSON.stringify(ergebnis, null, 2));
  });
});
