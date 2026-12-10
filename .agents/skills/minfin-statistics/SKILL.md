---
name: minfin-statistics
description: Add or refresh a line on the timeline from the Ministry of Finance's statistics pages (minfin.bg/bg/statistics/…), starting with the fiscal reserve — фискален резерв, фискалния резерв по месеци, средства на ФР в БНБ, minfin.bg/bg/statistics/4. Use when the user wants the fiscal reserve on the chart, asks to update it with a new month, says a fiscal reserve figure is wrong, or points at another minfin.bg statistics page whose figures Eurostat does not publish. Not for budget laws (budget-chart) or Eurostat data (eurostat-extract).
---

# Ministry of Finance statistics

Turns the files the ministry publishes on its statistics pages into series of `public/data/charts.json`. Eurostat stays the primary source: use this only for figures Eurostat does not publish, such as the fiscal reserve, which is a Bulgarian measure.

## Fiscal reserve

Page: https://www.minfin.bg/bg/statistics/4. One file a month since January 2003: PDF until early 2015, then `.xls` for three months of 2015 and `.xlsx` since. Every file is one month's snapshot, not a table of months.

One series comes out of it, monthly in euro (the total and the BNB part were taken off the chart and kept in the repo's ignored `tmp/`; the script still reads and checks their rows):

| id | row |
|---|---|
| `fiscal-reserve-accounts-eur` | row I, „Средства на фискалния резерв по депозити“, since 2022 „по сметки в БНБ и банки“: the cash part, the figure politicians usually quote; from January 2014 only, as the IMF-scope files have no such row; `startsOff` |

**The definition changes in January 2014.** Until December 2013 the ministry reported the reserve as the IMF agreement defined it. From January 2014 it uses § 1, т. 41 of the ДР of the Закон за публичните финанси, which adds the receivables from EU funds. No month is published under both, so a line spanning both gives the first point under the new scope `breakBefore: true` and no change, and the app leaves the line open there (`buildLineSeries`). The accounts line starts in 2014 and needs none. The scope of each point is in `report.scope`, which the card shows under the source.

### Downloading

minfin.bg sits behind a Cloudflare check that `curl` and a web-fetch tool cannot pass. Open the page in a browser the agent drives (such as the Playwright MCP server), ask the user to solve the check, then fetch the files from inside the page by running script in it (`fetch(href)` → base64 → a file under `.playwright-mcp/`; Playwright MCP's `browser_evaluate`), and decode them into `public/data/minfin/fiscal-reserve/<YYYY-MM>.<ext>`. Fetch one at a time: parallel requests come back as HTTP 522 pages, which are HTML, not spreadsheets. Check that each file starts with `%PDF`, `PK` (xlsx) or `\xd0\xcf\x11\xe0` (xls).

Add each month to `public/data/minfin/fiscal-reserve/index.json` with its title from the page exactly as printed, the date it names, the full URL and the local file name. Some titles lack the space before „г.“; the date is what matters.

### Building

```bash
python3 .agents/skills/minfin-statistics/scripts/fiscal_reserve.py           # read and check every file
python3 .agents/skills/minfin-statistics/scripts/fiscal_reserve.py --write   # replace the series
npx prettier --write public/data/charts.json
python3 -m unittest discover -s .agents/skills/minfin-statistics/scripts -p '*_test.py'
```

The script refuses to write if a month is missing, a file has no total or BNB row (or no row I or II under the Public Finance Act), the unit is missing or doesn't fit the year (лев until 2025, euro from 2026), the date a file prints differs from its title, I + II differs from the total by more than 0.2, or the BNB part exceeds the total. A file that misprints its date or leaves out its unit, where its neighbours settle it, goes in `DATE_GIVEN` or `UNIT_GIVEN` with the reason, which ends up in the point's `comment`. Never add an entry there without reading the file.

`sheets.py` reads `.xlsx` and the legacy BIFF `.xls` with the standard library. PDFs go through `pdftotext -layout`.

After a refresh, run the app's specs too: `timeline-lines.spec.ts` checks every point's value against the amount its file prints.
