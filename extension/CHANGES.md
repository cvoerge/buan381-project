# Corrections to the NVO pitch model and deck (December 2026)

The pitch (Carter Voerge with JR Cifone, April to May 2026) is kept as pitched. These are the errors fixed for Part 10. Every corrected model cell carries a cell comment.

## Model (`NVO_Financial_Model_v2.xlsx`)
| Where | Was | Now | Why |
|---|---|---|---|
| Historical_Inputs row 10 | `=B6+B8` (net sales + CER growth) | `=B6+B9` | Gross profit returned net sales |
| Comps F5 (NVO EBITDA) | gross profit (USD 34.2bn) | `Income_Statement!G32` (USD 20.3bn) | Wrong line linked; NVO EV/EBITDA showed 4.8x instead of 10.8x |
| Comps D17 | `=I5/D16-1` | `=D5/D16-1` | Compared P/E with EV |
| Comps C5, D5 | hardcoded 136.3 / 164.2 | price × shares; + net debt | Inconsistent with the DCF share count |
| Comps Lilly | market cap 1,246.5, EV 985.4, P/E 43.0 | 821.8 / 857.1 / 27.2 | EV was below market cap; figures were a later date. Yahoo Finance, 31 Mar 2026 |
| Comps Merck P/E | 140.7 | 15.1 | Guidance EPS ex one-time Cidara charge |
| Comps GSK 2026E revenue | 1.8 | 45.2 | GBP 32.7bn 2025 turnover, +3% to +5% guidance |
| Comps tickers, peer C and I columns | Excel live stock data (`_FV`), `#VALUE!` | text / cached values | Do not work outside Excel 365 |
| DCF B59 price | 46.72 | 45.76 | Match the deck cover |
| DCF row 98 | `#VALUE!` | current price 39.61 (16 Dec 2026), 52-week range, consensus target | Stray stock-data cell |
| Variance_Bridge | hardcoded; 2030E revenue 78.9 vs 52.6 in the model | rebuilt with formulas; reconciles to 0 | Did not tie to the model |
| New sheet `Dec2026_Update` | | guidance revisions, Q3 2026 results, prices | Recent data, pitch assumptions untouched |
| Revenue_Build chart | | recreated | openpyxl drops charts on save |

Result: weighted target USD 61.64 → **USD 61.01** (EV/Sales comp USD 53.78 → 47.56 after fixing GSK).

## Deck (`NVO_Pitch_Deck_v2.pptx`)
Target 61.64 → 61.01; implied return 33.6% → 33.3%; revenue growth "+22% YoY" → "+10% at CER"; operating margin 44.7% → 41.4% (reported 2025A); "USD 17.5bn FCF" → USD 17.4bn operating cash flow (FCF USD 4.1bn); R&D intensity ~14% → ~16.8%; market cap ~USD 157bn → ~USD 204bn at the pitch price; US share 60% → 56%; revenue-mix doughnut 50/40/10 → 67/27/6; multiples 14.5x/17x vs Lilly 25x/45x → 10.8x/15x vs 20.5x/27x and "60% discount" → "~50%"; Gordon/exit range USD 45–72 at WACC 8.7% → USD 57–76 at 7.6%; 2025A→2030E EBIT margin 44.7%→47.5% → 41.4%→45.8%; EPS 3.23→5.75 → 3.36→4.32; FCF 8.8→15.9 → 8.6→16.7; segment CAGRs +10% / +10.7% / +3.5% → +12.3% / +4.4% / +3.1%; 2026E margin trough 43.2% → 39.1%; semaglutide shortage resolution date → Feb 2025; slide 12 valuation tables patched; slide 10 charts re-fed from the model.
Not changed: the appendix slides (17 to 22) are screenshots of the original model.
