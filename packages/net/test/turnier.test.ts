import { describe, expect, it } from 'vitest';
import { createBotOfStrength } from '@schafkopf/bots';
import {
  type Bot,
  type BotStrength,
  BOT_STRENGTHS,
  DEFAULT_RULES,
  TURNIER_RULES,
  presetOf,
} from '@schafkopf/core';
import { ClientSession, HostSession, createLoopbackPair, parseHostSnapshot } from '../src';

/** Regelsatz „Turnier (SCB 2025)“ über den Host (K8, REGELN.md „Turnier (SCB 2025)“). */

const cheap = { playBudget: 1, minSamples: 1, bidBudget: 1, minBidSamples: 1 };

function createHost(seed: number, bot: (seed: number) => Bot) {
  const queue: (() => void)[] = [];
  let next = seed;
  const host = new HostSession({
    rules: DEFAULT_RULES,
    createBot: (seat) => bot(seed * 10 + seat),
    seed: () => next++,
    schedule: (fn) => void queue.push(fn),
  });
  const flush = () => {
    while (queue.length > 0) queue.shift()!();
  };
  return { host, flush };
}

function join(host: HostSession, name: string) {
  const pair = createLoopbackPair();
  host.addTransport(pair.host);
  return new ClientSession(pair.client, { name, clientId: name });
}

describe('Regelsatz „Turnier (SCB 2025)“ in der Lobby', () => {
  it('der Gastgeber wählt ihn, alle sehen ihn; zurück zum Standard geht auch', () => {
    const { host } = createHost(1, (s) => createBotOfStrength('normal', s));
    const anna = join(host, 'Anna');
    expect(host.setRules(structuredClone(TURNIER_RULES))).toBe(true);
    expect(presetOf(anna.getSnapshot().view!.rules)).toBe('turnier');
    expect(host.setRules(structuredClone(DEFAULT_RULES))).toBe(true);
    expect(presetOf(anna.getSnapshot().view!.rules)).toBe('standard');
  });
});

describe('Turnier-Partien über den Host mit Bots', () => {
  it.each(BOT_STRENGTHS)(
    'Stufe %s: viele Spiele regelkonform, Nullsumme in Punkten',
    { timeout: 120_000 },
    (s) => {
      const strength = s as BotStrength;
      const { host, flush } = createHost(21, (seed) =>
        createBotOfStrength(strength, seed, TURNIER_RULES, cheap),
      );
      expect(host.setRules(structuredClone(TURNIER_RULES))).toBe(true);
      expect(host.start()).toBe(true);
      let played = 0;
      let passed = 0;
      for (let n = 0; n < 40; n++) {
        flush();
        const table = host.getTable();
        const hand = table.hand!;
        expect(hand.phase, `Spiel ${n + 1}`).toBe('finished');
        expect(table.balances.reduce((a, b) => a + b, 0)).toBe(0);
        const result = hand.result!;
        if (result.kind === 'played') {
          played++;
          expect(['sauspiel', 'farbwenz', 'wenz', 'solo']).toContain(hand.contract!.kind);
          expect(hand.doubling.re).toBeNull();
          // Spielpunkte: ganze Zahlen, höchstens Tout mit Spritze (36).
          for (const p of result.payments) {
            expect(Number.isInteger(p)).toBe(true);
            expect(Math.abs(p)).toBeLessThanOrEqual(36);
          }
        } else {
          passed++;
        }
        const dealer = table.dealer;
        expect(host.nextHand()).toBe(true);
        // Nach Zusammenwerfen gibt derselbe (A12).
        const expected = result.kind === 'passed' ? dealer : (dealer + 1) % 4;
        expect(host.getTable().dealer).toBe(expected);
      }
      expect(played).toBeGreaterThan(10);
      expect(played + passed).toBe(40);
    },
  );

  it('der Speicherstand behält den Regelsatz', () => {
    const { host, flush } = createHost(3, (s) => createBotOfStrength('normal', s));
    join(host, 'Anna');
    expect(host.setRules(structuredClone(TURNIER_RULES))).toBe(true);
    host.start();
    flush();
    const saved = parseHostSnapshot(JSON.parse(JSON.stringify(host.exportSnapshot())));
    expect(saved).not.toBeNull();
    expect(presetOf(saved!.table.rules)).toBe('turnier');
  });
});
