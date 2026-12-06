import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLAY_DIM } from '../src/netz/encode';
import { loadModel, logits, logitsWithAux } from '../src/netz/sknn';

/*
 * B7 · Inferenz gegen PyTorch: Prüfzustände aus `p13_export.py zustaende` (Agent gegen 3× Heuristik),
 * Logits der auf int8 gerundeten Gewichte, erzeugt mit `scripts/netz/fixture.py`. Toleranz 10⁻⁴
 * (andere Summationsreihenfolge in fp32).
 */

const WEIGHTS = new URL('../../../apps/web/public/netz/seed1-ende.int8.sknn', import.meta.url);
const FIXTURE = new URL('./fixtures/netz-zustaende.json', import.meta.url);

interface FixtureSet {
  dim: number;
  states: { idx: number[]; val: string; mask: number[] }[];
  logits_int8: string;
  aux_int8?: string;
}

const f32 = (b64: string) => {
  const bytes = Buffer.from(b64, 'base64');
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
};

function input(state: FixtureSet['states'][number], dim: number): Float32Array {
  const x = new Float32Array(dim);
  const val = f32(state.val);
  state.idx.forEach((i, k) => (x[i] = val[k]!));
  return x;
}

describe.skipIf(!existsSync(WEIGHTS))('sknn – Netz in reinem TypeScript (B7)', () => {
  const model = loadModel(readFileSync(WEIGHTS));
  const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { sets: Record<string, FixtureSet> };

  it('liest den Kopf: Format, Kodierung, Abmessungen', () => {
    expect(model.meta.format).toBe('sknn/1');
    expect(model.meta.encoding_version).toBe(1);
    expect(model.meta.play_dim).toBe(PLAY_DIM);
    expect(model.meta.normalize).toBe(true);
    expect(model.play.inputs).toBe(1561);
    expect(model.bid.inputs).toBe(96);
    expect(model.play.aux).not.toBeNull();
  });

  it('Spiel-Netz: Logits und Hilfskopf wie PyTorch, gleiche Wahl', () => {
    const set = fixture.sets.play!;
    const ref = f32(set.logits_int8);
    const refAux = f32(set.aux_int8!);
    let maxDiff = 0;
    let maxAux = 0;
    set.states.forEach((s, i) => {
      const { logits: lg, aux } = logitsWithAux(model.play, input(s, set.dim));
      for (let a = 0; a < 64; a++) maxDiff = Math.max(maxDiff, Math.abs(lg[a]! - ref[i * 64 + a]!));
      for (let a = 0; a < 96; a++)
        maxAux = Math.max(maxAux, Math.abs(aux[a]! - refAux[i * 96 + a]!));
      const best = (v: ArrayLike<number>, off: number) =>
        s.mask.reduce((b, a) => (v[off + a]! > v[off + b]! ? a : b), s.mask[0]!);
      expect(best(lg, 0)).toBe(best(ref, i * 64));
    });
    expect(maxDiff).toBeLessThan(1e-4);
    expect(maxAux).toBeLessThan(1e-4);
  });

  it('Ansage-Netz: Logits wie PyTorch', () => {
    const set = fixture.sets.bid!;
    const ref = f32(set.logits_int8);
    let maxDiff = 0;
    set.states.forEach((s, i) => {
      const lg = logits(model.bid, input(s, set.dim));
      for (let a = 0; a < 64; a++) maxDiff = Math.max(maxDiff, Math.abs(lg[a]! - ref[i * 64 + a]!));
    });
    expect(maxDiff).toBeLessThan(1e-4);
  });
});
