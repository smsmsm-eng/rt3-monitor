# RT3-150 v4 (2026-12-14)

This public repository contains market data, generic strategy logic and an estimate-only monitor. Personal balances and contribution plans must remain on the user's device. No automatic trades.

## Strategy

- Formation: 60% 3x NASDAQ-100 / 40% S&P 500 target; first full recovery 40:60.
- Preservation: 60% 2x NASDAQ-100 / 40% S&P 500, irreversible at age 40 or after-tax total assets of JPY 150m. No separate first-recovery allocation. Switch products and trim overweight leverage; no reverse rebalancing.
- SPX price index 200SMA: SELL at <= -5%, BUY at >= +2.5%, otherwise retain. DFF SELL >3%, BUY <1%. Both SELL for 10 US sessions or SPX <= -7% for 21 sessions triggers full retreat; SPX >= +2.5% releases.
- NDX 15-session annualized sample log-return volatility >30% and 200SMA deviation < -2.5%: formation 75% retreat, preservation 100%. Release vol <25% or NDX deviation >= +2.5%. Emergency vol >60%, release <55%. DMA > emergency > vol > normal. No equity buying during preservation full retreat; initial or subsequent formation full-to-partial recovery buys 25% of each claim.
- Bond signal: IEI adjusted close 200SMA deviation >=+1% hedged Treasury ETF 382A, <=-1% JPY cash, middle retains.
- Profit/dip: formation TQQQ adjusted 50SMA +15%/-7.5%; preservation QLD adjusted 50SMA +10%/-5%. Profit sell 40% of profitable existing units; rearm below threshold, consume suppressed triggers. Dip reinvest only below last profit-sale fund price, subject to allocation cap. Reset reference on product change; no fresh profit sale on switch day.
- Monthly one-way trim above target +10 percentage points; NISA held, new S&P500 only. Retain existing local contribution plan. Confirm orders and settlement before recalculation; never infer actual holdings.
- This monitor estimates orders; it is not the backtest ledger and does not execute trades.
