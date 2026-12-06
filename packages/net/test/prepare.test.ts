import { describe, expect, it } from 'vitest';
import { createHeuristicBot } from '@schafkopf/bots';
import { type Bot, DEFAULT_RULES } from '@schafkopf/core';
import { ClientSession, HostSession, createLoopbackPair } from '../src';

/*
 * Bots mit Vorarbeit (`Bot.prepare`, B7: Netz im Web Worker): Der Host wartet auf das Versprechen
 * und fragt erst dann `decide`; ändert sich das Spiel inzwischen, plant er neu.
 */

interface Gate {
  bots: Bot[];
  calls: { prepare: number; decide: number };
  release: () => void;
}

/** Heuristik-Bots, deren Vorarbeit erst auf `release()` fertig wird. */
function gatedBots(): Gate {
  const calls = { prepare: 0, decide: 0 };
  let waiting: (() => void)[] = [];
  const bots = [0, 1, 2, 3].map((seat): Bot => {
    const inner = createHeuristicBot(seat + 1);
    return {
      prepare() {
        calls.prepare++;
        return new Promise<void>((resolve) => waiting.push(resolve));
      },
      decide(view, rules) {
        calls.decide++;
        return inner.decide(view, rules);
      },
    };
  });
  const release = () => {
    const now = waiting;
    waiting = [];
    for (const r of now) r();
  };
  return { bots, calls, release };
}

function setup(gate: Gate) {
  const queue: (() => void)[] = [];
  let seed = 3;
  const host = new HostSession({
    rules: DEFAULT_RULES,
    createBot: (seat) => gate.bots[seat]!,
    seed: () => seed++,
    schedule: (fn) => void queue.push(fn),
  });
  const pair = createLoopbackPair();
  host.addTransport(pair.host);
  const anna = new ClientSession(pair.client, { name: 'Anna', clientId: 'anna' });
  const flush = () => {
    while (queue.length > 0) queue.shift()!();
  };
  return { host, anna, flush };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Bots mit Vorarbeit (prepare)', () => {
  it('der Host fragt decide erst, wenn die Vorarbeit fertig ist', async () => {
    const gate = gatedBots();
    const { host, anna, flush } = setup(gate);
    host.start();
    // Geber 0: Sitz 1 ist zuerst dran (Bot).
    flush();
    expect(gate.calls.prepare).toBe(1);
    expect(gate.calls.decide).toBe(0);
    expect(anna.getSnapshot().view!.hand!.bids).toHaveLength(0);
    gate.release();
    await tick();
    expect(gate.calls.decide).toBe(1);
    expect(anna.getSnapshot().view!.hand!.bids).toHaveLength(1);
  });

  it('ganze Spiele laufen mit Vorarbeit durch, je Entscheidung genau eine Vorarbeit', async () => {
    const gate = gatedBots();
    const { host, anna, flush } = setup(gate);
    host.start();
    for (let handNo = 0; handNo < 4; handNo++) {
      for (let step = 0; step < 300; step++) {
        flush();
        gate.release();
        await tick();
        const hand = anna.getSnapshot().view!.hand!;
        if (hand.phase === 'finished') break;
        if (hand.turn === 0) {
          if (hand.phase === 'bidding') anna.bid(hand.legalCalls.at(-1)!);
          else if (hand.phase === 'playing') anna.play(hand.legalCards[0]!);
        }
      }
      expect(anna.getSnapshot().view!.hand!.phase).toBe('finished');
      host.nextHand();
    }
    expect(gate.calls.decide).toBeGreaterThan(40);
    expect(gate.calls.prepare).toBe(gate.calls.decide);
  });
});
