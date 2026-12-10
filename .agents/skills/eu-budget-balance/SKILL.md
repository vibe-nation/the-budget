---
name: eu-budget-balance
description: Add or refresh the line „Получено от ЕС“ — what Bulgaria receives from the EU budget, NextGenerationEU / Планът за възстановяване included — from the European Commission's table „EU spending and revenue“. Use when the user wants it updated with a new year, says one of its figures is wrong, or asks how much Bulgaria receives from the EU or how that compares with what it pays in (колко получава и колко внася България в бюджета на ЕС). Not for Eurostat data (eurostat-extract) or budget laws (budget-chart).
---

# What Bulgaria receives from the EU budget

Turns the European Commission's table of EU spending and revenue by member state into the series `eu-received-eur`, „Получено от ЕС“, of `public/data/charts.json`. It is meant to be read beside „Вноска в бюджета на ЕС“ (`eu-own-resources-*`), which comes from Eurostat (`GOV_10A_MAIN`, `D76PAY`).

Eurostat stays the primary source. It has no comparable figure for what Bulgaria receives: the EU institutions' balance of payments (`BOP_EUINS6_A`) records NextGenerationEU as the funded work is done and adds services and wages paid in Bulgaria, so set against the contribution it missed the net balance by up to 1.4 billion euro in a year. The Commission's rows, set against the same contribution, stay within about 70 million of it.

## The source

Page: https://commission.europa.eu/strategy-and-policy/eu-budget/long-term-eu-budget/2021-2027/spending-and-revenue_en, the download „EU spending and revenue – Data 2000-2025“: one sheet a year, in EUR million, a column per member state. The copy is kept in `public/data/ec/` and listed in its `README.md`. The page answers `curl -A research-client`; the Commission's other pages often answer 429. The page says the amounts are for presentation, and that formal references should be to the official budget documents and reports.

## The series

Each year is a sum of rows of that year's sheet, cited in the point's `reports` with `operation: add`; the card cites the sheet once, quoting the rows and their total as „row (amount) + row (amount) = total“, and the value is that sum, to the euro.

| Years | Rows |
|---|---|
| 2000–2020 | TOTAL EXPENDITURE (pre-accession aid until 2006) |
| 2021– | TOTAL EXPENDITURE + TOTAL NGEU |

- TOTAL EXPENDITURE is everything the EU budget spent in Bulgaria, administration included, without NextGenerationEU, which the sheet gives in a table of its own.
- TOTAL NGEU is mostly the Recovery and Resilience Facility, paid in a few large instalments (1.37 billion in 2022, 1.42 billion in 2025, about nothing in between); the rest are top-ups to the regional, social and rural development funds, Horizon and the Just Transition Fund.
- NextGenerationEU is paid out of EU borrowing, repaid from the EU budget by the end of 2058 (Council Decision 2020/2053, Art. 5(2)). The explanation says so.

The script refuses a year missing a row, and a TOTAL NGEU row before 2021.

## Building

```bash
python3 .agents/skills/eu-budget-balance/scripts/eu_budget.py           # read, check and print every year
python3 .agents/skills/eu-budget-balance/scripts/eu_budget.py --write   # replace the series
npx prettier --write public/data/charts.json
python3 -m unittest discover -s .agents/skills/eu-budget-balance/scripts -p '*_test.py'
```

For a new edition of the table, replace the file, update `COPY`, `FILE_URL`, `PUBLISHED` and `LAST_YEAR` in the script and the entry in `public/data/ec/README.md`, then run the above. If a sheet renames a row, the script stops on it: read the sheet, and change the label.

The explanation is `public/data/metrics/eu-received.md`.

## Tried and dropped

The user wants the plain pair of what Bulgaria pays and what it receives, from real figures. These were on the chart and were taken off:

- the net operating balance, calculated from the same table on the Commission's principles (expenditure without administration, plus NGEU, minus the national contribution without customs duties): it was a figure of our own making, and the pair shows the gap within about 70 million;
- NextGenerationEU and the expenditure without it as two lines;
- Eurostat's „Получено от ЕС“, „Внесено в ЕС“ and „Салдо на ЕС с България“ from `BOP_EUINS6_A`, for the reasons above, and because „Внесено“ counts customs duties, which the debate does not count as Bulgaria's money;
- the budget law's planned contribution (row IV of чл. 1, ал. 2): a plan, not what was paid.
