// BTC race 24h bot: slow EMA trend follower on CBBTC/USDC.
//
// How it works, in plain terms. The harness sends a hello message once,
// then one batch per minute, each batch carrying the bar that just closed
// plus the fills and account from the orders of the previous batch. This
// bot answers every batch with exactly one reply echoing its seq, and the
// orders in that reply are decided from the closes seen so far.
//
// The trading rule is deliberately slow. BTC on this dev window whipsaws
// fast signals (a fast EMA cross lost money in testing), while the slow
// EMA family, fast 60 bars against slow 180 bars, stayed positive across
// a wide range of nearby settings. So the bot only goes long when the
// 60-bar EMA of closes sits above the 180-bar EMA, and only after 180
// bars of history exist so both averages are settled. While long it keeps
// a trailing stop 1.2 percent below the highest close since entry, so a
// sharp reversal exits before the drawdown can grow. It never shorts,
// never uses leverage, and holds at most one position, in full size,
// because the round trip cost is only about 26 bps while the trends it
// rides move 1 to 2 percent. Every value is derived from the bar closes
// and the hello seed only, so the run is deterministic: no clock, no
// randomness, and the same batches always produce the same orders.

import { runBars } from "./vendor/makefun-bars.ts";
import type { BarsState, Batch } from "./vendor/makefun-bars.ts";

const SYMBOL = "CBBTC";
const FAST_LEN = 60;
const SLOW_LEN = 180;
const MIN_HISTORY = 180;
const TRAIL_STOP_BPS = 120;
const MAX_SLIPPAGE_BPS = 100;

// One bar of memory the strategy needs: the two averages, how many
// closes have been seen, whether we are long, and the peak close since
// the current entry (for the trailing stop).
let fastEma: number | null = null;
let slowEma: number | null = null;
let closesSeen = 0;
let peakSinceEntry = 0;

// Update both averages with one new close, in price units (USDC per
// CBBTC). The first close seeds each average, which keeps the maths
// simple and deterministic.
function updateAverages(closePrice: number): void {
  const fastK = 2 / (FAST_LEN + 1);
  const slowK = 2 / (SLOW_LEN + 1);
  if (fastEma === null) {
    fastEma = closePrice;
  } else {
    fastEma = closePrice * fastK + fastEma * (1 - fastK);
  }
  if (slowEma === null) {
    slowEma = closePrice;
  } else {
    slowEma = closePrice * slowK + slowEma * (1 - slowK);
  }
  closesSeen += 1;
}

// Decide the orders for one batch. The state already holds the latest
// bar, the fills of the previous reply, and the current account, so this
// function only reads state and returns orders (or nothing).
function decideOrders(state: BarsState, batch: Batch) {
  // Never trade on a warm-up batch: the harness rejects those orders.
  if (state.warmingUp) {
    return [];
  }
  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  if (bar === undefined) {
    return [];
  }
  // Prices arrive scaled (price_scale 5), so divide back to USDC.
  const closePrice = Number(bar.c) / 100000;
  updateAverages(closePrice);

  const held = state.positions.get(SYMBOL);
  const holdingQty = held === undefined ? 0n : held.qty;
  const inPosition = holdingQty > 0n;

  // Not enough history yet: the slow average is still settling, so stay
  // flat and let the averages build.
  if (closesSeen < MIN_HISTORY || fastEma === null || slowEma === null) {
    return [];
  }

  const trendUp = fastEma > slowEma;

  if (inPosition) {
    // Track the peak close since entry for the trailing stop.
    if (closePrice > peakSinceEntry) {
      peakSinceEntry = closePrice;
    }
    const stopPrice = (peakSinceEntry * (10000 - TRAIL_STOP_BPS)) / 10000;
    const stopHit = closePrice < stopPrice;
    if (!trendUp || stopHit) {
      // Exit the whole position in one sell order at the next open.
      return [
        {
          side: "sell" as const,
          symbol: SYMBOL,
          qty: holdingQty,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        },
      ];
    }
    return [];
  }

  // Flat and the slow trend is up: buy with all available cash. The buy
  // is capped by cash on hand, and the harness fills it at the next
  // bar's open, so the entry lags the signal by one minute.
  if (trendUp) {
    if (state.cash <= 0n) {
      return [];
    }
    peakSinceEntry = closePrice;
    return [
      {
        side: "buy" as const,
        symbol: SYMBOL,
        notional_quote_units: state.cash,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      },
    ];
  }
  return [];
}

// Wire the strategy into the protocol loop. onHello resets the averages
// so a fresh run starts clean, and onBatch answers each batch with the
// orders decided above. Nothing here reads the clock or any randomness,
// so two runs over the same batches produce identical action logs.
await runBars({
  onHello() {
    fastEma = null;
    slowEma = null;
    closesSeen = 0;
    peakSinceEntry = 0;
  },
  onBatch(state, batch) {
    return decideOrders(state, batch);
  },
});
