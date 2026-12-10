---
name: nsi-statistics
description: Add or refresh a line on the timeline from the National Statistical Institute (НСИ, nsi.bg) for figures Eurostat does not publish, starting with the average wage in the public and in the private sector — средна заплата в обществения / частния сектор, държавен и частен сектор, заплати по форма на собственост, Статистически годишник. Use when the user wants these lines updated with a new year, says one of their figures is wrong, or asks for another НСИ table on the chart that Eurostat lacks. Not for Eurostat data (eurostat-extract), budget laws (budget-chart) or the Ministry of Finance (minfin-statistics).
---

# НСИ statistics

Eurostat stays the primary source. Use НСИ only for a figure Eurostat does not publish, and say so to the user before adding it.

## Average wage by ownership

Two series in `public/data/charts.json`, stored in euro (the yearly amount, converted from leva at 1.95583) and drawn a month at a time beside the minimum wage and Eurostat's average salary (`meta.axis: monthly`, `wholeYear`, `perMonth`):

| id | column |
|---|---|
| `public-sector-salary-eur` | Обществен сектор |
| `private-sector-salary-eur` | Частен сектор |

Eurostat has only the Structure of Earnings Survey every four years, without public administration. НСИ prints the yearly figure in the table „Средна годишна заплата на наетите лица по трудово и служебно правоотношение по икономически дейности и форми на собственост“ of each Statistical Yearbook, chapter V „Пазар на труда“: the „Общо“ row, two years an edition. The newest year comes from НСИ's spreadsheet `Labour_2.2.1_BGN.xlsx` (https://www.nsi.bg/statistical-data/173/560) until a yearbook prints it.

### Sources

| Editions | Address |
|---|---|
| 2011–2023 | `https://www.nsi.bg/sites/default/files/files/publications/God<YYYY>.pdf` |
| 2024 | `https://www.nsi.bg/file/30263/God2024.pdf` |
| 2025 | `https://www.nsi.bg/file/35970/God2025.pdf` |

Find a newer edition's address on nsi.bg. Editions before 2011 are print-only, so the series starts in 2009. Infostat, old.nsi.bg and archive.org copies were all out of reach when the series was built (December 2026).

Each source is listed in `public/data/nsi/wages-by-ownership/index.json` with its title, address, kept file and, for a yearbook, the page number in the full PDF. Only the table's page is kept, as `God<YYYY>.pdf`: a whole yearbook is 10–30 MB, and its cover alone some megabytes. Don't shrink a page with Ghostscript: it rewrites the text layer, and `Общо` comes out as `общо`.

### Adding a year

1. Download the new yearbook to the scratchpad and cut out its table page:

   ```bash
   python3 .agents/skills/nsi-statistics/scripts/wages_by_ownership.py excerpt God2026 <full.pdf> \
     --url https://www.nsi.bg/file/<id>/God2026.pdf --title "Статистически годишник 2026"
   ```

   It finds the page by the English heading under the Bulgarian one, which some editions cut off, and skips the contents' entry.

2. For a year no yearbook prints yet, replace `Labour_2.2.1_BGN.xlsx` and set the entry's `sheet` to that year's sheet, such as `2026КИД2025`, by hand in `index.json`.

3. Check, then write:

   ```bash
   python3 .agents/skills/nsi-statistics/scripts/wages_by_ownership.py
   python3 .agents/skills/nsi-statistics/scripts/wages_by_ownership.py --write
   npx prettier --write public/data/charts.json public/data/nsi/wages-by-ownership/index.json
   python3 -m unittest discover -s .agents/skills/nsi-statistics/scripts -p '*_test.py'
   npx ng test --watch=false --include src/app/charts/timeline/timeline-lines.spec.ts
   ```

The script refuses to write if two sources print different figures for a year, a total does not lie between its two sectors, or a year is missing. Each year cites the newest source that prints it. A revision in a newer edition shows up as a disagreement: read both pages, and if the newer one revises the figure, say so to the user before changing the check.

From 2025 НСИ classifies activities by КИД-2025 instead of КИД-2008. The totals for 2024 are the same under both, so the line needs no break.

`sheets.py` from `minfin-statistics` reads the spreadsheet, and its `merge` and `symmetric_percent` build the series as the fiscal reserve's are built.
