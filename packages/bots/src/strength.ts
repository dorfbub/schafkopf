import { type Bot, type BotStrength, type RuleSet } from '@schafkopf/core';
import { createBeginnerBot } from './beginnerBot';
import { createHeuristicBot } from './heuristicBot';
import { type NetEvaluator, createNetBot } from './netBot';
import { type StrongBotOptions, createStrongBot } from './strongBot';

/** Was der Gastgeber zusätzlich mitgeben kann („Stark“: Uhr und Budget; „KI“: das Netz). */
export type BotFactoryOptions = Omit<StrongBotOptions, 'rules'> & { net?: NetEvaluator };

/**
 * Bot der gewählten Stärke (B2): „Anfänger“, „Normal“ (Heuristik-Bot aus B1), „Stark“
 * (Monte-Carlo-Suche) oder „KI“ (gelerntes Netz, B7; ohne `net` spielt er wie „Stark“).
 * `rules` sind die öffentlichen Tischregeln.
 */
export function createBotOfStrength(
  strength: BotStrength,
  seed: number,
  rules?: RuleSet,
  options: BotFactoryOptions = {},
): Bot {
  const { net, ...strong } = options;
  const strongOptions = { ...strong, ...(rules ? { rules } : {}) };
  switch (strength) {
    case 'anfaenger':
      return createBeginnerBot(seed);
    case 'normal':
      return createHeuristicBot(seed);
    case 'stark':
      return createStrongBot(seed, strongOptions);
    case 'ki':
      return net
        ? createNetBot(seed, { ...strongOptions, net })
        : createStrongBot(seed, strongOptions);
  }
}
