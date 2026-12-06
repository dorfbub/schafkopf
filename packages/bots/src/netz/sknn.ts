/**
 * Schlanke Inferenz der Schafkopf-Netze aus dem Forschungsprojekt (B7), in reinem TypeScript.
 * Übernommen aus `Schafkopf_ML/web/sknn.mjs` (P13).
 *
 * Liest das Format `sknn/1` (`scripts/p13_export.py`): 4 Byte „SKNN“, u32 Länge des JSON-Kopfs
 * (little endian), JSON-Kopf, Nullen bis zur nächsten 16er-Grenze, dann die Tensoren (jeder an einer
 * 16er-Grenze). Gewichtsmatrizen fp32, fp16 oder int8 (symmetrisch je Ausgabeneuron, Skala
 * `<name>.scale`); Biases und LayerNorm immer fp32. Die Eingabeschicht liegt transponiert vor
 * (`trunk.inp.weightT`, Form [Eingänge, Breite]), weil die Eingabe fast nur aus 0/1 besteht und dünn
 * besetzt ist (≈ 80 von 1561 Einträgen ≠ 0): Sie wird spaltenweise addiert.
 *
 * Rechnung wie `training/nets.py`:
 *   h = W_in·x + b;  3× { h += fc2(relu(fc1(LayerNorm(h)))) };  h = relu(LayerNorm(h));
 *   logits = W_pol·h + b  (64 Aktionen); Hilfskopf: 96 = 32 Karten × links/gegenüber/rechts.
 *
 * Läuft im Browser (auch im Web Worker) und in Node; kein DOM, kein Netz.
 */

const ALIGN = 16;

type WeightArray = Float32Array | Int8Array;

interface TensorEntry {
  name: string;
  dtype: string;
  shape: number[];
  offset: number;
}

/** Kopf einer `sknn`-Datei (nur die Felder, die die App liest). */
export interface SknnMeta {
  format: string;
  dtype: string;
  encoding_version: number;
  play_dim: number;
  bid_dim: number;
  n_actions: number;
  normalize: boolean;
  layer_norm_eps?: number;
  quelle?: string;
  run_id?: string;
  update?: number;
  games?: number;
  tensors: TensorEntry[];
}

interface Linear {
  w: WeightArray;
  b: Float32Array;
  scale: Float32Array | null;
  out: number;
  in: number;
}

interface Block {
  g: Float32Array;
  beta: Float32Array;
  fc1: Linear;
  fc2: Linear;
}

/** Ein Netz (Spiel- oder Ansage-Netz) mit eigenem Arbeitsspeicher. */
export interface Net {
  inputs: number;
  width: number;
  inp: { wT: WeightArray; b: Float32Array; scale: Float32Array | null };
  blocks: Block[];
  outG: Float32Array;
  outB: Float32Array;
  policy: Linear;
  aux: Linear | null;
  eps: number;
  h: Float32Array;
  n: Float32Array;
  u: Float32Array;
}

export interface Model {
  meta: SknnMeta;
  play: Net;
  bid: Net;
}

/** fp16 (Uint16) → fp32. */
function halfToFloat(src: Uint16Array): Float32Array {
  const out = new Float32Array(src.length);
  const u32 = new Uint32Array(out.buffer);
  for (let i = 0; i < src.length; i++) {
    const h = src[i]!;
    const s = (h & 0x8000) << 16;
    const e = (h >> 10) & 0x1f;
    const m = h & 0x3ff;
    if (e === 0) out[i] = (s ? -1 : 1) * m * 5.960464477539063e-8;
    else if (e === 31) u32[i] = s | 0x7f800000 | (m << 13);
    else u32[i] = s | ((e + 112) << 23) | (m << 13);
  }
  return out;
}

/** Liest nur den Kopf (für Prüfungen vor dem Laden). */
export function readMeta(bytes: ArrayBuffer | Uint8Array): SknnMeta {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8.length < 8 || String.fromCharCode(u8[0]!, u8[1]!, u8[2]!, u8[3]!) !== 'SKNN') {
    throw new Error('keine sknn-Datei');
  }
  const headLen = new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + headLen))) as SknnMeta;
  if (meta.format !== 'sknn/1') throw new Error(`unbekanntes Format ${meta.format}`);
  return meta;
}

/** Datei → Modell. fp16 wird nach fp32 umgerechnet, int8 bleibt int8, fp32 wird nicht kopiert. */
export function loadModel(bytes: ArrayBuffer | Uint8Array): Model {
  let u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const meta = readMeta(u8);
  const headLen = new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(4, true);
  const start = Math.ceil((8 + headLen) / ALIGN) * ALIGN;
  // Für Typed-Array-Sichten muss der Puffer passend ausgerichtet sein.
  if (u8.byteOffset % ALIGN !== 0) u8 = u8.slice();
  const t = new Map<string, { data: WeightArray; shape: number[] }>();
  for (const e of meta.tensors) {
    const n = e.shape.reduce((a, b) => a * b, 1);
    const off = u8.byteOffset + start + e.offset;
    let data: WeightArray;
    if (e.dtype === 'float32') data = new Float32Array(u8.buffer, off, n);
    else if (e.dtype === 'float16') data = halfToFloat(new Uint16Array(u8.buffer, off, n));
    else if (e.dtype === 'int8') data = new Int8Array(u8.buffer, off, n);
    else throw new Error(`Datentyp ${e.dtype}`);
    t.set(e.name, { data, shape: e.shape });
  }
  const get = (name: string) => {
    const x = t.get(name);
    if (!x) throw new Error(`Tensor ${name} fehlt`);
    return x;
  };
  const f32 = (name: string) => get(name).data as Float32Array;
  const scaleOf = (name: string) => (t.get(name)?.data as Float32Array | undefined) ?? null;
  const lin = (name: string): Linear => {
    const w = get(`${name}.weight`);
    return {
      w: w.data,
      b: f32(`${name}.bias`),
      scale: scaleOf(`${name}.weight.scale`),
      out: w.shape[0]!,
      in: w.shape[1]!,
    };
  };
  const net = (p: string, withAux: boolean): Net => {
    const inp = get(`${p}.trunk.inp.weightT`);
    const blocks: Block[] = [];
    for (let i = 0; t.has(`${p}.trunk.blocks.${i}.fc1.weight`); i++) {
      const q = `${p}.trunk.blocks.${i}`;
      blocks.push({
        g: f32(`${q}.norm.weight`),
        beta: f32(`${q}.norm.bias`),
        fc1: lin(`${q}.fc1`),
        fc2: lin(`${q}.fc2`),
      });
    }
    const width = inp.shape[1]!;
    return {
      inputs: inp.shape[0]!,
      width,
      inp: {
        wT: inp.data,
        b: f32(`${p}.trunk.inp.bias`),
        scale: scaleOf(`${p}.trunk.inp.weightT.scale`),
      },
      blocks,
      outG: f32(`${p}.trunk.out_norm.weight`),
      outB: f32(`${p}.trunk.out_norm.bias`),
      policy: lin(`${p}.policy`),
      aux: withAux && t.has(`${p}.aux.weight`) ? lin(`${p}.aux`) : null,
      eps: meta.layer_norm_eps ?? 1e-5,
      h: new Float32Array(width),
      n: new Float32Array(width),
      u: new Float32Array(width),
    };
  };
  return { meta, play: net('play', true), bid: net('bid', false) };
}

function linear(L: Linear, x: Float32Array, out: Float32Array, accumulate: boolean): void {
  const { w, b, scale } = L;
  const nIn = L.in;
  for (let o = 0; o < L.out; o++) {
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    const r = o * nIn;
    let i = 0;
    for (; i + 3 < nIn; i += 4) {
      s0 += w[r + i]! * x[i]!;
      s1 += w[r + i + 1]! * x[i + 1]!;
      s2 += w[r + i + 2]! * x[i + 2]!;
      s3 += w[r + i + 3]! * x[i + 3]!;
    }
    for (; i < nIn; i++) s0 += w[r + i]! * x[i]!;
    let s = s0 + s1 + s2 + s3;
    if (scale) s *= scale[o]!;
    s += b[o]!;
    out[o] = accumulate ? out[o]! + s : s;
  }
}

function layerNorm(
  x: Float32Array,
  g: Float32Array,
  beta: Float32Array,
  eps: number,
  out: Float32Array,
): void {
  const n = x.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[i]!;
  mean /= n;
  let v = 0;
  for (let i = 0; i < n; i++) {
    const d = x[i]! - mean;
    v += d * d;
  }
  const inv = 1 / Math.sqrt(v / n + eps);
  for (let i = 0; i < n; i++) out[i] = (x[i]! - mean) * inv * g[i]! + beta[i]!;
}

/** Rumpf: Eingabe → Merkmale (in `net.n`). */
function trunk(net: Net, x: Float32Array): Float32Array {
  const { width, h, n, u } = net;
  const { wT, b, scale } = net.inp;
  if (x.length !== net.inputs) throw new Error(`Eingabe ${x.length} statt ${net.inputs}`);
  h.fill(0);
  for (let i = 0; i < net.inputs; i++) {
    const xi = x[i]!;
    if (xi === 0) continue;
    const r = i * width;
    if (xi === 1) for (let o = 0; o < width; o++) h[o]! += wT[r + o]!;
    else for (let o = 0; o < width; o++) h[o]! += wT[r + o]! * xi;
  }
  for (let o = 0; o < width; o++) h[o] = (scale ? h[o]! * scale[o]! : h[o]!) + b[o]!;
  for (const blk of net.blocks) {
    layerNorm(h, blk.g, blk.beta, net.eps, n);
    linear(blk.fc1, n, u, false);
    for (let o = 0; o < width; o++) if (u[o]! < 0) u[o] = 0;
    linear(blk.fc2, u, h, true);
  }
  layerNorm(h, net.outG, net.outB, net.eps, n);
  for (let o = 0; o < width; o++) if (n[o]! < 0) n[o] = 0;
  return n;
}

/** Logits [64] für eine Beobachtung (Länge `net.inputs`). */
export function logits(net: Net, x: Float32Array): Float32Array {
  const out = new Float32Array(net.policy.out);
  linear(net.policy, trunk(net, x), out, false);
  return out;
}

/**
 * Logits und Hilfskopf (Spiel-Netz): `aux[3·Karte + j]` = Logit „Karte (normalisiert) liegt
 * links (j = 0), gegenüber (1), rechts (2)“.
 */
export function logitsWithAux(
  net: Net,
  x: Float32Array,
): { logits: Float32Array; aux: Float32Array } {
  if (!net.aux) throw new Error('Netz ohne Hilfskopf');
  const f = trunk(net, x);
  const pol = new Float32Array(net.policy.out);
  const aux = new Float32Array(net.aux.out);
  linear(net.policy, f, pol, false);
  linear(net.aux, f, aux, false);
  return { logits: pol, aux };
}
