import type { NetEvaluator, NetOutput } from '@schafkopf/bots';
import { NETZ_DATEI, type NetzRequest, type NetzResponse } from './protocol';

/**
 * Netz des Bots „KI“ (B7) und der Kartenverortung von Max (T7), im Web Worker. Die Gewichte
 * (≈ 3 MB) lädt der Worker erst auf `load()`; bis dahin und wenn das Laden scheitert, liefert
 * `evaluate` `null`, und der Bot spielt wie „Stark“. Ein Worker für alle Bots und den Trainer.
 */

/** So lange darf eine Rechnung dauern, sonst entscheidet der Bot ohne Netz. */
const EVAL_TIMEOUT_MS = 3000;

export type NetzStatus = 'aus' | 'laedt' | 'bereit' | 'fehler';

export interface NetzClient extends NetEvaluator {
  status(): NetzStatus;
  /** Startet Worker und Download (einmal); löst auf, sobald geladen (true) oder gescheitert. */
  load(): Promise<boolean>;
  /** Rechenzeiten im Worker (ms), für die Messung im Browser. */
  timings: number[];
}

let client: NetzClient | null = null;

/** Gemeinsamer Netz-Rechner (lädt noch nichts). */
export function netzEvaluator(): NetzClient {
  client ??= createClient();
  return client;
}

function createClient(): NetzClient {
  let status: NetzStatus = 'aus';
  let worker: Worker | null = null;
  let ready: Promise<boolean> | null = null;
  let nextId = 1;
  const pending = new Map<number, (out: NetOutput | null) => void>();
  const timings: number[] = [];

  const start = (): Promise<boolean> =>
    new Promise<boolean>((resolve) => {
      try {
        worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      } catch {
        status = 'fehler';
        resolve(false);
        return;
      }
      status = 'laedt';
      worker.onmessage = (e: MessageEvent<NetzResponse>) => {
        const msg = e.data;
        if (msg.op === 'loaded') {
          status = msg.ok ? 'bereit' : 'fehler';
          if (!msg.ok) console.warn('Netz für den Bot „KI“ nicht geladen:', msg.error);
          resolve(msg.ok);
          return;
        }
        const done = pending.get(msg.id);
        if (!done) return;
        pending.delete(msg.id);
        if ('error' in msg) return done(null);
        timings.push(msg.ms);
        if (timings.length > 1000) timings.shift();
        done({ logits: msg.logits, aux: msg.aux });
      };
      worker.onerror = () => {
        status = 'fehler';
        resolve(false);
        for (const done of pending.values()) done(null);
        pending.clear();
      };
      const url = new URL(NETZ_DATEI.pfad, document.baseURI).href;
      worker.postMessage({ op: 'load', url, sha256: NETZ_DATEI.sha256 } satisfies NetzRequest);
    });

  return {
    status: () => status,
    timings,
    load() {
      ready ??= start();
      return ready;
    },
    evaluate(x: Float32Array) {
      const w = worker;
      if (status !== 'bereit' || !w) return null;
      return new Promise<NetOutput | null>((resolve) => {
        const id = nextId++;
        const timer = setTimeout(() => {
          pending.delete(id);
          resolve(null);
        }, EVAL_TIMEOUT_MS);
        pending.set(id, (out) => {
          clearTimeout(timer);
          resolve(out);
        });
        w.postMessage({ op: 'eval', id, x } satisfies NetzRequest);
      });
    },
  };
}
