// Table session: bankroll, table limits, forced results and settlement for one run.
// Used by the simulator (one session per run) and by the manual mode.
import { createForcedQueue } from './forced.js';
import { normalizeLimits, limitForPayout, smallestStake, minimumAlone, LIMIT_GROUPS } from './limits.js';

export function round2(x) {
  const r = Math.round(x * 100) / 100;
  return r === 0 ? 0 : r; // no -0
}

/**
 * @param {object} options
 * @param {object} options.game        game from engine/games
 * @param {object} options.rng         generator from engine/rng.js
 * @param {number} options.startBankroll
 * @param {{min: number, max: number, types?: object, total?: object}} options.limits  table limits
 *        (standard per bet, per payout group and for the total stake of a spin, see engine/limits.js)
 * @param {object} [options.forced]    queue from engine/forced.js
 */
export function createTableSession({ game, rng, startBankroll, limits, forced }) {
  if (!(startBankroll >= 0)) throw new Error('Startkapital muss 0 oder größer sein.');
  if (!(limits && limits.min > 0 && limits.max >= limits.min)) {
    throw new Error('Tischlimit ungültig: Minimum muss größer 0 und Maximum mindestens so groß wie das Minimum sein.');
  }
  limits = normalizeLimits(limits);
  const totalMin = limits.total.min;
  const totalMax = limits.total.max;
  const minStake = smallestStake(limits, game.variant);
  // Grenzen je Auszahlung einmal vorab (die Prüfung läuft in der Simulation für jeden Spin).
  const rangeByPayout = new Map(LIMIT_GROUPS.map((g) => [g.payout, limitForPayout(limits, g.payout)]));
  const rangeOf = (payout) => rangeByPayout.get(payout) ?? limitForPayout(limits, payout);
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
   * Bets are checked in order; a bet that does not fit any more is rejected. Limits per bet come from the
   * payout group of the bet (or the standard). The total of a spin must stay within limits.total: bets that
   * would exceed the maximum are rejected; if the accepted total stays below the minimum, all are rejected.
   * Each rejection has a `code`: invalid, below_min, above_max, total_max, total_min, funds.
   */
  function checkBets(rawBets) {
    if (!Array.isArray(rawBets)) {
      throw new TypeError('Wetten müssen als Array übergeben werden, z. B. [{ type: "rot", amount: 10 }].');
    }
    let accepted = [];
    const rejected = [];
    const free = available();
    let stake = 0;
    for (const raw of rawBets) {
      const checked = game.validateBet(raw);
      if (!checked.ok) {
        rejected.push({ bet: raw, reason: checked.error, code: 'invalid' });
        continue;
      }
      const amount = checked.bet.amount;
      const payout = checked.def.payout;
      const own = rangeOf(payout);
      if (amount < own.min - 1e-9) {
        rejected.push({ bet: checked.bet, reason: `Einsatz ${amount} liegt unter dem Tischminimum ${own.min} für ${checked.def.label} (${payout}:1).`, code: 'below_min', min: own.min });
      } else if (amount > own.max + 1e-9) {
        rejected.push({ bet: checked.bet, reason: `Einsatz ${amount} liegt über dem Tischmaximum ${own.max} für ${checked.def.label} (${payout}:1).`, code: 'above_max', max: own.max });
      } else if (totalMax !== null && stake + amount > totalMax + 1e-9) {
        rejected.push({ bet: checked.bet, reason: `Der Gesamteinsatz des Spins läge über dem Tischmaximum von ${totalMax} je Spin.`, code: 'total_max', max: totalMax });
      } else if (stake + amount > free + 1e-9) {
        rejected.push({ bet: checked.bet, reason: `Nicht genug Guthaben (verfügbar: ${round2(free - stake)}).`, code: 'funds' });
      } else {
        accepted.push(checked);
        stake += amount;
      }
    }
    if (totalMin !== null && accepted.length > 0 && stake < totalMin - 1e-9) {
      for (const c of accepted) {
        rejected.push({ bet: c.bet, reason: `Gesamteinsatz ${round2(stake)} liegt unter dem Mindest-Gesamteinsatz von ${totalMin} je Spin.`, code: 'total_min', min: totalMin });
      }
      accepted = [];
      stake = 0;
    }
    return { accepted, rejected, stake: round2(stake) };
  }

  /**
   * True if the bets were all rejected because the money left does not reach the minimum of any of them
   * (minimum of its payout group, at least the minimum total). The player wanted to bet but cannot: bust.
   * With standard limits only, this cannot happen before the usual bust rule (available < minimum) applies.
   */
  function cannotAfford(checked) {
    if (checked.accepted.length > 0 || checked.rejected.length === 0) return false;
    const free = available();
    return checked.rejected.every((r) => {
      if (r.code === 'invalid') return false;
      const def = game.validateBet(r.bet);
      if (!def.ok) return false;
      return minimumAlone(limits, def.def.payout) > free + 1e-9;
    });
  }

  /**
   * Plays one spin with the given bets. An empty array means: sit this spin out.
   * The generator is always advanced, also for forced results, so the random
   * sequence of later spins does not depend on forced values.
   */
  function play(rawBets) {
    return playChecked(checkBets(rawBets));
  }

  /** Plays one spin with bets already checked by checkBets (avoids checking twice). */
  function playChecked({ accepted, rejected, stake }) {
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
    cannotAfford,
    play,
    playChecked,
    available,
    /** Smallest stake that still allows any bet (bust below it), see engine/limits.js. */
    minStake,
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
