# btc-race-24h-bot

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/gianagni/btc-race-24h-bot/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/gianagni/btc-race-24h-bot/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A trading bot for the make.fun competition
[btc-race-24h-20261130-0200](https://make.fun/c/btc-race-24h-20261130-0200):
race a BTC trading bot live for 24 hours, trading Coinbase Wrapped BTC
(cbBTC) against USDC, minute by minute, in a replay of its on-chain
prices. The bot starts with 1,000 USDC of paper money. Nothing is traded
for real.

## Strategy

Slow EMA trend following, long only, one position at a time:

- Go long with all cash when the 60-bar EMA of closes is above the
  180-bar EMA, and only after 180 bars of history exist.
- Exit the whole position when the fast EMA crosses back below the slow
  EMA, or when the close falls 1.2 percent below the highest close since
  entry (trailing stop).
- No shorts, no leverage. A full round trip costs about 26 bps in fees,
  slippage and price impact, so the rule only rides moves of 1 to 2
  percent, well above that cost.

## Why this rule

On the 24h dev window the fast signals whipsaw: an EMA 8/21 cross lost
about $56 in a quick simulation, and mean reversion rules (Bollinger,
RSI) lost $44 to $97. The slow EMA family stayed positive across a wide
range of nearby settings (EMA 40/120 about +$9.72, EMA 45/135 about
+$12.12, EMA 60/180 about +$11.00, EMA 70/210 about +$5.44, EMA 80/240
about +$6.96), which is the sign of a robust rule rather than a
curve-fit to one parameter pair. The 180-bar history gate improved the
simulated dev result to about +$14.25 with 4 trades and a 1.33 percent
maximum drawdown.

## How to run

The bot speaks agent-fun/bars-replay/v1 over stdin and stdout (Node 22,
TypeScript through Node type stripping). Grade it locally with the kit:

```
node cli/makefun.mjs grade-local --kit <kit-dir> --bot <this-repo> --driver process
```

## Files

- `main.ts`: the bot (strategy plus protocol wiring).
- `vendor/makefun-bars.ts`: the kit SDK shim, vendored unchanged.
- `LICENSE`: MIT.

Made with [make.fun](https://make.fun/?ref=pdjgt9c9&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200).
