// Table session: bankroll, table limits, forced results and settlement for one run.
// Used by the simulator (one session per run) and by the manual mode.
import { createForcedQueue } from './forced.js';

export function round2(x) {
  const r = Math.round(x * 100) / 100;
  return r === 0 ? 0 : r; // no -0
}

/**
 * @param {object} options
 * @param {object} options.game        game from engine/games
 * @param {object} options.rng         generator from engine/rng.js
 * @param {number} options.startBankroll
 * @param {{min: number, max: number}} options.limits  table limit per bet
 * @param {object} [options.forced]    queue from engine/forced.js
 */
export function createTableSession({ game, rng, startBankroll, limits, forced }) {
  if (!(startBankroll >= 0)) throw new Error('Startkapital muss 0 oder größer sein.');
  if (!(limits && limits.min > 0 && limits.max >= limits.min)) {
    throw new Error('Tischlimit ungültig: Minimum muss größer 0 und Maximum mindestens so groß wie das Minimum sein.');
  }
  const queue = forced ?? createForcedQueue();
  const gameState = game.createState();
  let bankroll = round2(startBankroll);
  let spin = 0;
  let peak = bankroll;
  let maxDrawdown = 0;
  let maxDrawdownRatio = 0; // largest decline as share of the peak before it (0–1)
  let forcedSpins = 0;

  function available() {
    return round2(bankroll - game.lockedAmount(gameState));
  }

  /**
   * Validates bets against game rules, table limits and available money.
   * Bets are checked in order; a bet that does not fit any more is rejected.
   */
  function checkBets(rawBets) {
    if (!Array.isArray(rawBets)) {
      throw new TypeError('Wetten müssen als Array übergeben werden, z. B. [{ type: "rot", amount: 10 }].');
    }
    const accepted = [];
    const rejected = [];
    const free = available();
    let stake = 0;
    for (const raw of rawBets) {
      const checked = game.validateBet(raw);
      if (!checked.ok) {
        rejected.push({ bet: raw, reason: checked.error });
        continue;
      }
      const amount = checked.bet.amount;
      if (amount < limits.min) {
        rejected.push({ bet: checked.bet, reason: `Einsatz ${amount} liegt unter dem Tischminimum ${limits.min}.` });
      } else if (amount > limits.max) {
        rejected.push({ bet: checked.bet, reason: `Einsatz ${amount} liegt über dem Tischmaximum ${limits.max}.` });
      } else if (stake + amount > free + 1e-9) {
        rejected.push({ bet: checked.bet, reason: `Nicht genug Guthaben (verfügbar: ${round2(free - stake)}).` });
      } else {
        accepted.push(checked);
        stake += amount;
      }
    }
    return { accepted, rejected, stake: round2(stake) };
  }

  /**
   * Plays one spin with the given bets. An empty array means: sit this spin out.
   * The generator is always advanced, also for forced results, so the random
   * sequence of later spins does not depend on forced values.
   */
  function play(rawBets) {
    const { accepted, rejected, stake } = checkBets(rawBets);
    const drawn = game.spin(rng);
    const forcedValue = queue.next();
    const isForced = forcedValue !== undefined;
    if (isForced && !game.isValidNumber(forcedValue)) {
      throw new Error(`Vorgegebenes Ergebnis ${forcedValue} gibt es an diesem Tisch nicht.`);
    }
    const result = isForced ? game.resultFor(forcedValue) : drawn;
    spin += 1;
    if (isForced) forcedSpins += 1;

    const { outcomes, total } = game.settle(accepted, result, gameState);
    bankroll = round2(bankroll + total);
    if (bankroll > peak) peak = bankroll;
    const drawdown = peak - bankroll;
    if (drawdown > maxDrawdown) maxDrawdown = round2(drawdown);
    if (peak > 0 && drawdown / peak > maxDrawdownRatio) maxDrawdownRatio = drawdown / peak;

    return {
      spin,
      number: result.number,
      color: result.color,
      forced: isForced,
      bets: outcomes,
      rejected,
      stake,
      payout: total,
      bankroll,
    };
  }

  return {
    game,
    limits,
    startBankroll: round2(startBankroll),
    forced: queue,
    checkBets,
    play,
    available,
    get bankroll() {
      return bankroll;
    },
    get spin() {
      return spin;
    },
    get peak() {
      return peak;
    },
    get maxDrawdown() {
      return maxDrawdown;
    },
    /** Largest decline from a peak, as a share of that peak (0–1). */
    get maxDrawdownRatio() {
      return maxDrawdownRatio;
    },
    get forcedSpins() {
      return forcedSpins;
    },
    /** Bets currently locked by En Prison. */
    imprisoned() {
      return gameState.prison.map((p) => ({ ...p.bet, fields: [...p.bet.fields] }));
    },
  };
}
