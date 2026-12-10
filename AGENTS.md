# AGENTS.md

This file provides guidance to coding agents working with code in this repository. `CLAUDE.md` imports it for Claude Code, so this is the one place to change. Keep it free of anything that only one agent understands.

## What this is

„Бюджетът“ is a static Angular 22 site (no backend) that charts Bulgaria's state budget since 1989. It shows the deficit, debt, inflation, Gini and budget-law figures next to office-holders, parliaments, elections and budget periods. Reader-facing text is in Bulgarian. Code, comments and commit messages are in English. The site is served from a sub-path, `vibenation.cc/the-budget/` (also built for GitHub Pages at `vibe-nation.github.io/the-budget/`). Links that readers share use `vibenation.cc`.

## Commands

```bash
npm start                      # dev server on http://localhost:4200/
npm run build                  # production build to dist/the-budget (baseHref /the-budget/)
npm test                       # all Vitest specs via `ng test` (jsdom)
npx ng test --watch=false --include src/app/charts/timeline/timeline-money.spec.ts   # one spec file
npx ng test --watch=false --filter '^assignLanes'                                    # by suite/test name regex
npx prettier --write public/data/charts.json                                         # after any script writes it

# Skill scripts have their own node:test suites
node --test .agents/skills/budget-chart/scripts/budget-series.test.mjs
node --test .agents/skills/budget-chart/scripts/plan-series.test.mjs
node --test .agents/skills/eurostat-extract/scripts/jsonstat.test.mjs
python3 -m unittest discover -s .agents/skills/minfin-statistics/scripts -p '*_test.py'
python3 -m unittest discover -s .agents/skills/eu-budget-balance/scripts -p '*_test.py'
python3 .agents/skills/budget-chart/scripts/pdftext.py public/budget/ZDBRB-2019.pdf --find "Прокуратура"   # PDF text, see budget-chart/references/reading-pdfs.md
```

The "HTMLCanvasElement's getContext() not implemented" lines in test output are jsdom noise from ECharts, not failures.

## Architecture

**Data-driven, everything fetched at runtime.** The app ships no data in its bundle. `TimelineChart` (`src/app/charts/timeline/timeline-chart.ts`) loads these files from `public/data/` with `forkJoin` and builds one ECharts option from them:

| File | Becomes |
|---|---|
| `roles.json` | Gantt rows of office-holders (`GanttGroup` → `GanttItem` bars, with optional `mandate` terms). A person's colour comes from `holderColors` (`timeline-colors.ts`): the `HOLDER_PALETTE` slot their name hashes to, moved n slots on by `colorShift: n` on every bar of the person, and nothing else, so adding people never recolours anyone. A test fails when two people next to each other in a row look alike; set them apart with a `colorShift`. A group's `lightStatuses` (no row uses it now) draws bars of those `status`es in a light shade of the holder's colour; its `badgeStatuses` (`["служебен"]` on Министър-председател, Министър на финансите and Заместник-министри на финансите) keeps their colour and puts a white badge with the status' first letter, „С“, at the bar's start |
| `budget-periods.json` | The synthetic „Бюджет в сила“ row (`budget-periods.ts`), own law vs. carried-over regimes |
| `elections.json` | Attached to Народно събрание bars by `assembly` number (`timeline-elections.ts`) |
| `events.json` | Bands and lines across both grids (`timeline-events.ts`) |
| `charts.json` | Line series (`ChartSeries`): Eurostat data and budget-law figures |
| `chart-extras.json` | Merged into series by `chartId`: the legend `group` the line is listed under (Държавни показатели, Съдебна власт, Силови структури, Бюджети на институции, Социални показатели, Здравеопазване, Образование и наука, Обществени медии, Европейски съюз, in that order, set by `GROUP_ORDER` in `legend-groups.ts`; an unlisted group follows them; a test fails for a line without one), horizontal reference lines, and `eurostatLinks`, Eurostat saved views with the series' options set, by dataset code. It is kept separate so regenerating `charts.json` leaves it alone |
| `persons.json` | Portraits beside the names the hypotheses quote (`src/app/persons/`) and in the office-holders' bar tooltips. `name` matches a hypothesis' or source's `author`, or a `roles.json` bar's `name`, exactly, never by surname: no face beats a namesake's. The image goes in `public/persons/` (3:4, 300×400 JPEG), with `photoSource` (the Commons file page) and `photoCredit` (author and licence, shown in the avatar's tooltip; `public domain` for a free one without a CC licence). Use only freely licensed images. A name without an entry shows initials. Optional: if the file fails to load, the names still show |
| `today.json` | Not read by the chart. The `/today` page's table for one year: an institution either names a `charts.json` series or carries its own `value` and `LawCitation`s, for those that have no line |
| `metrics/<name>.md` | The explanation shown when a line is clicked. `<name>` is the series `id` without a `-eur`/`-bgn`/`-percent` suffix. The app derives the URL from that name, so nothing else needs registering |

All types for these files live in `timeline.model.ts`. Read it before touching any data file.

**Chart construction is split into pure modules** that the component calls and the specs test directly, without rendering. `timeline-chart-option.ts` assembles the option. The Gantt is an ECharts `custom` series (`timeline-series.ts`, `timeline-lanes.ts`, `timeline-selection.ts`). Lines, legend and colours are in `timeline-lines.ts`, where `LINE_COLORS` needs a new entry per line (a `planOf` series takes its line's). Its `lineSource` puts an icon after a legend name from the series' `sources`: a ring of stars for Eurostat and a building for the budget acts (dataset ids `ZDBRB`, `ZBNZOK`, `ZBDOO*`). Any other source gets no icon. Value axes are in `timeline-value-axes.ts`.

Several value axes coexist: percent, money, coefficient, inflation and monthly. A series picks its axis from `unit` and `meta.axis` (`valueAxisOf`). Money is stored in the series' unit and converted for display by `timeline-money.ts`, using the reader's currency (EUR/BGN, fixed rate 1.95583) and magnitude. The magnitude actually drawn comes from `moneyInView` (`timeline-scale.ts`): `auto` takes the largest one the money lines on read at least 1 in, and a fixed one steps down, never up, when a single money line is on and would read „0“ in it; the toolbar then disables the magnitudes above it (`scaleOptions`). Series `meta` flags matter: `startsOff` hides a part-of-total line at first, `wholeYear` holds a yearly figure flat across its year, `perMonth` draws a yearly amount per person (the average salary) as its twelfth on the monthly axis while the data keeps the year's, and `planOf` makes a series the planned figures of another line (a draft budget's), which `attachPlans` hangs on it: dashed in its colour, on its axis, under its legend entry.

**Chart instance handling:** the `[options]` binding only creates the chart. After that the component updates the ECharts instance directly, because re-binding options would reset the reader's zoom. Selection repaints the cached `bars` without a rebuild. Reader preferences such as row order, hidden events, money view and labels persist in `localStorage` under `the-budget.*` keys. The lines switched on, currency, scale, shown events and the Настройки options also live in the address (`#/?lines=…&currency=…&scale=…&events=…&shape=…`, `timeline-url.ts`), which wins over `localStorage` on load, so a link reproduces the view.

**Shell:** `App` holds a navigation header. A page puts its toolbar into the header through the `NavSlot` service, a signal holding a `TemplateRef`. Routes use hash location (`withHashLocation`) because GitHub Pages returns 404 for unknown paths. `/` is the chart, and `/today` (one year's budgets per institution) and `/documentation` are lazy-loaded. The app is zoneless with OnPush components and signals throughout.

## Conventions and constraints

- **Keep URLs relative** (`data/charts.json`, not `/data/...`). The production `baseHref` is `/the-budget/`.
- **Add and refresh data through the project skills** in `.agents/skills/`, not by hand-editing `charts.json`. Each skill is a directory with a `SKILL.md` (when to use it and the steps), `scripts/` and `references/`. An agent that does not load skills by itself reads the `SKILL.md` first and follows it:
  - `eurostat-extract`: Eurostat JSON-stat export → series, always all years. Raw whole-dataset exports that series use live in `public/data/eurostat/` and are listed in its `README.md`.
  - `budget-chart`: figures from the budget-law PDFs in `public/budget/` (catalogued in `references/state-budget-acts.json`). Every value carries a `LawCitation`: title, ДВ issue, page, член, алинея, row and column. The build script refuses a value without one. Figures from a draft (законопроект, Проект на бюджетен план) go in through its `plan-series.mjs` as a `planOf` series instead.
  - `minfin-statistics`: figures from the Ministry of Finance's statistics pages that Eurostat lacks, so far the monthly fiscal reserve. The ministry's files are kept in `public/data/minfin/`, and each point cites its file in `report` (`ReportCitation`). The reserve's scope changes in January 2014; a line spanning it marks the first point with `breakBefore`, and the line stays open there.
  - `nsi-statistics`: figures from НСИ that Eurostat lacks, so far the average wage in the public and in the private sector, from the Statistical Yearbooks since 2009. The table's page of each edition is kept in `public/data/nsi/`, and each point cites it in `report`.
  - `eu-budget-balance`: „Получено от ЕС“, what Bulgaria receives from the EU budget, NextGenerationEU included, from the European Commission's table of EU spending and revenue kept in `public/data/ec/`; Eurostat has no comparable figure. Each point adds two rows of the table and cites both in `reports`.
  - `describe-metric`: writes `public/data/metrics/<name>.md`.
  - `verify-mandates`: adds and checks office-holders in `public/data/roles.json`. It holds `scripts/dv_gazette.py`, the Държавен вестник reader that `budget-chart` uses too, and notes on the parliament.bg API.
- **The project is self-contained.** Everything a skill needs (scripts, references, rules) lives in this repo. Don't refer to skills, files or data outside it; copy what is needed into the skill instead. External tools are `node`, `python3` (standard library) and poppler-utils (`pdftotext`, `pdfinfo`).
- **The repo is public.** Never write machine-specific paths, usernames, emails or other personal details into any committed file. Use repo-relative paths.
- **Trust in the figures comes first.**
  - Eurostat is the primary source for statistics. НСИ is used only for data Eurostat lacks.
  - A metric keeps the unit its source publishes. A coefficient such as Gini stays a coefficient, on its own axis if no existing axis fits.
  - Every value from a budget law carries its full citation.
- **Bulgarian first.** Reader-facing text is in Bulgarian, even when the request is in English; the site's name is „Бюджетът“. Technical ids (repo, package, storage keys) stay in English. Research starts in Bulgarian, preferring bta.bg, bnr.bg and bnt.bg / bntnews.bg, and links the Bulgarian version of a page.
- `.claude/skills` is a symlink to `.agents/skills`, for Claude Code. Change the skills in `.agents/skills`. Everything else in `.claude` is hidden by a global gitignore and stays local.
- Prettier: `printWidth` 100, single quotes. HTML uses the `angular` parser.
- `.mcp.json` provides the `angular-cli` and `eurostat` MCP servers, for agents that read it. Neither is required: the commands above and the skill scripts cover the same work.
