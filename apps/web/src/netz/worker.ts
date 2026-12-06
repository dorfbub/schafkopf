/// <reference lib="webworker" />
/**
 * Web Worker des Netz-Bots (B7): lädt die Gewichte einmal, prüft Prüfsumme und Kodierung und
 * rechnet dann je Anfrage das Spiel-Netz für eine kodierte Sicht. Bekommt nur Merkmalsvektoren,
 * nie den Zustand des Tisches.
 */
import { ENCODING_VERSION, type Model, PLAY_DIM, loadModel, logitsWithAux } from '@schafkopf/bots';
import type { NetzRequest, NetzResponse } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
let model: Model | null = null;

async function sha256(bytes: ArrayBuffer): Promise<string | null> {
  if (!crypto?.subtle) return null; // ohne sicheren Kontext (http im LAN) nicht prüfbar
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function load(url: string, expected: string): Promise<NetzResponse> {
  const start = performance.now();
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    const hash = await sha256(bytes);
    if (hash !== null && hash !== expected) throw new Error('Prüfsumme der Gewichte passt nicht');
    const m = loadModel(bytes);
    if (m.meta.encoding_version !== ENCODING_VERSION || m.play.inputs !== PLAY_DIM) {
      throw new Error(
        `Gewichte für Kodierung ${m.meta.encoding_version}, App kodiert ${ENCODING_VERSION}`,
      );
    }
    model = m;
    return { op: 'loaded', ok: true, ms: performance.now() - start };
  } catch (error) {
    return { op: 'loaded', ok: false, error: String(error) };
  }
}

scope.onmessage = async (e: MessageEvent<NetzRequest>) => {
  const req = e.data;
  if (req.op === 'load') {
    scope.postMessage(await load(req.url, req.sha256));
    return;
  }
  if (!model) {
    scope.postMessage({ op: 'result', id: req.id, error: 'nicht geladen' } satisfies NetzResponse);
    return;
  }
  try {
    const start = performance.now();
    const { logits, aux } = logitsWithAux(model.play, req.x);
    const response: NetzResponse = {
      op: 'result',
      id: req.id,
      logits,
      aux,
      ms: performance.now() - start,
    };
    scope.postMessage(response, [logits.buffer, aux.buffer]);
  } catch (error) {
    scope.postMessage({ op: 'result', id: req.id, error: String(error) } satisfies NetzResponse);
  }
};
