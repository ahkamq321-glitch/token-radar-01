# Token Radar

[![Token Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/ahkamq321-glitch/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/ahkamq321-glitch/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for the make.fun bounty
[token-radar-01](https://make.fun/bounty/token-radar-01): it reads a sealed
snapshot of every protocol DefiLlama tracks, finds the ones that record no
token and are not a wrapped or staked product of one that trades, and ranks
them by what a launch would be worth.

## The board

226 protocols ranked by implied value: the 40 on the watchlist plus 186
early finds, each with a six-step farm plan. A further 116 no-token
protocols are set aside with their reason, and 24 live-token protocols
are listed for comparison.

## The model (radar-2)

Implied value is TVL times the benchmark multiple (the median market-cap
to TVL of the 128 protocols that already trade: 0.2138), times growth
(seven-day TVL change, clamped to -60..120, half weight), maturity (0.6
to 1.0 over three years, unknown age counts as one year) and breadth
(1 + 0.02 per chain, capped at five chains).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

## Dashboard

`dashboard/` is a static page with no network: open the built output and
it renders the board, a detail view per protocol and a filter. Screenshots
of the board, a detail view and a filtered view are in `screenshots/`.

## Referral

Built with referral code `3qxkam06`.
