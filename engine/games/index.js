// Registry of all games. Each game implements the interface from docs/SPIELE.md.
import { createRoulette, VARIANTS as ROULETTE_VARIANTS, RULES as ROULETTE_RULES } from './roulette.js';

export const GAMES = Object.freeze({
  roulette: Object.freeze({
    name: 'roulette',
    label: 'Roulette',
    variants: ROULETTE_VARIANTS,
    rules: ROULETTE_RULES,
    create: createRoulette,
  }),
});

export function createGame(name = 'roulette', options = {}) {
  const entry = GAMES[name];
  if (!entry) throw new Error(`Unbekanntes Spiel: ${name}`);
  return entry.create(options);
}
