# How to read the workstation

[Back to setup](../README.md) · [Core calculations](../packages/core/src/) · [Regression tests](../packages/core/test/)

## A worked example

Suppose an insider buys on March 2 and files March 4. A member purchases the same stock on March 5 and reports March 20. The trade gap is **3 days**. The disclosure gap is **16 days**. The earliest joint disclosure date is **March 20**. A Dual study uses the next available close after March 20. Its 28-day exit target is April 17.

A trading decision on March 5 using both records would assume knowledge of a disclosure still to come. This is why the screen and the study use different clocks.

## Records and identity

- The radar requests recent D-REVEAL insider filings. It keeps code P acquisitions with positive shares where supplied. Classification follows the source. In US [Form 4 instructions](https://www.sec.gov/files/form4.pdf), P can cover private purchases as well as open-market purchases. Read the individual filing when the distinction matters.
- Each record retains its own list of role strings. A single role string may itself include several titles. An array of roles alone cannot establish the number of buyers.
- When shares or value are present, consolidation compares ticker, normalized insider name with CIK fallback, transaction day, classification, shares, price and value. It keeps the most complete record and breaks ties by latest filing. Otherwise the record ID is used. Identical economic lots can be indistinguishable. Distinct prices and quantities remain separate.
- Insider counts use CIK with name fallback. Member counts use the provider identity with a name fallback. Missing or inconsistent identifiers can merge or split identities.
- Member totals can include assets without tickers. Symbol analysis excludes those assets. Amount midpoints are estimates. An omitted amount contributes nothing to an aggregate and may understate it.

## Convergence

For each active symbol, match eligible congressional purchases against the insider lots that pass the filters. Rank by the smallest absolute distance in calendar days between transaction dates. Ties favor a later known joint disclosure. The chart shows the direction of the closest pair within 90 days.

| Gap                                   | Interpretation                                          |
| ------------------------------------- | ------------------------------------------------------- |
| 0–7, 8–14, 15–30, 31–60 or 61–90 days | Closest pair in that interval                           |
| Historical                            | Closest pair more than 90 days apart                    |
| Insider only                          | No matching purchase in retrieved congressional records |
| Unavailable                           | Congressional history could not be retrieved            |

Member counts cover the matching purchase history, even when only one pair falls in the displayed interval. Select **Stocks only** to limit instruments. A later sale is a subsequent sale disclosure by the same member on that ticker. The owner, quantity and instrument may differ. No holding balance is inferred.

## Prices and returns

The client requests the available D-REVEAL daily OHLCV series, up to about three years. A newer listing can have less. Calendar days are measured from the date portion of the source disclosure. The app never fills missing history with synthetic prices.

1. Require price coverage at or before disclosure. Use the first positive close strictly after disclosure as entry, at most seven calendar days later.
2. Find the first close on or after disclosure plus 7, 14, 28 or 90 calendar days. The close must follow entry and fall within seven days of the target. The study's end date caps price availability.
3. Compute `100 × (exit / entry − 1)`. A forming window or inadequate history has no return. A benchmark comparison requires closes on both exact dates. Excess is the stock return minus benchmark return in percentage points.
4. Count each ticker's identical entry/exit pair once per rule. The median averages the two middle observations for even samples. Positive rate counts returns strictly above zero. The benchmark sample can be smaller.

## Strategy lab

| Rule      | Event date                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Insider   | Date of a qualifying insider filing                                                                                                                       |
| Executive | Filing by a CEO or CFO, including expanded title matches                                                                                                  |
| Cluster   | Insider filing with at least two distinct disclosed insiders trading within two calendar days of the anchor purchase                                      |
| Congress  | Reported congressional stock purchase with a valid report date                                                                                            |
| Dual      | Later disclosure of an insider and a congressional stock purchase within the selected trade gap                                                           |
| Custom    | First date the anchor filing and the specified minimum distinct insider and member disclosures are all available, subject to role, value and date filters |

The default is a 28-day horizon, 30-day trade gap, SPY benchmark, 10 basis points round trip and overlapping windows excluded. Non-overlap keeps the earliest completed window and skips entries on or before its exit, independently per symbol and rule. The fixed round-trip cost is deducted once from the gross stock return and excess return. The audit table shows gross results.

The study is a retrospective event sample. It does not simulate position sizing, dividends, taxes, liquidity or portfolio compounding. It uses vendor closes as supplied. Verify corporate actions and price adjustments before interpretation. Historical revisions, today's choice of symbols, incomplete prices, missing reports and overlapping exposures can bias comparisons. A saved run freezes the settings, included windows and result at run time. It cannot reconstruct every version of a historical disclosure.

## Investigator

The server computes the statistics first. The evidence index contains up to 24 insider records including the selected lot when available, up to 24 congressional records, price statistics and optional profile and search context. The second search uses themes from the first search to seek counter-evidence. Follow-ups include the prior question and up to 5,000 characters of the prior report.

References use `INS`, `CON`, `PX`, `CO` and `WEB` IDs scoped to a single report. The application flags missing or unknown identifiers. An existing identifier does not prove that a claim is supported. Inspect the record and its source before sharing a conclusion.
