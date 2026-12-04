# eurostat-extract: this project

What the `eurostat-extract` skill needs to know about the-budget. The skill is the same in every project that has it; this file is not, and it wins where the two disagree.

Not for the Bulgarian budget laws: use `budget-chart` for those, and for a draft budget's planned figures.

## Countries

Start with Bulgaria, whatever the export holds. Extract only Bulgaria unless the user picks another country, in the request or in answer to the proposal. A country named in the request replaces `BG`. Ask every run whether they want another country, instead of Bulgaria or alongside it, unless the request already named the countries, and list the `geo` codes the export has. Bulgaria stays the answer if they don't pick one. If they pick another country, run `inspect` again with its `geo` and confirm the selection still exists there.

Fetch a dataset for Bulgaria with `&geo=BG` and no other filter. If the user picks another country, drop `geo=BG` and keep all countries in that one file, as long as the dataset is small.

## Ids and names

- `id`: the indicator and its unit, such as `government-deficit-and-surplus-eur` or `government-debt-percent`. Another country adds its code as a suffix: `government-deficit-and-surplus-eur-de`.
- `name`: the indicator in Bulgarian, such as „Държавен дефицит/излишък“. Another country is named in it.
- An `id` ending in `-bgn` should not end up holding euro.

## Units

`charts.json` takes `BGN`, `EUR`, `percent` and `coefficient`.

| Unit | Output | Use |
|---|---|---|
| `PC_GDP` | `percent`, on the chart's percent axis | Comparing years, since it removes the growth of the economy |
| `MIO_NAC` | `EUR` or `BGN`, detected | Default for Bulgarian amounts |
| `MIO_EUR` | `EUR` | Non-euro countries, wherever `MIO_NAC` is refused, and series reaching back to 1995 or 1996 |
| `GINI_HND` under `statinfo` | `coefficient`, on its own axis | A coefficient on a scale from 0 to 100 |
| `RCH_A` | `percent`, on its own axis | Yearly inflation |

For Bulgaria prefer `MIO_NAC`, because the app converts euro to leva at the fixed 1.95583. Eurostat now states Bulgaria's whole `MIO_NAC` history in euro at that same rate, so `MIO_NAC` × 1.95583 gives the leva figures back. `MIO_EUR` differs from it in 1997, 1998, 2001, 2002 and 2004, so those years would come out wrong in leva.

The exception is a money series reaching back to 1995 or 1996. `MIO_NAC` applies the fixed rate to those years too, and that rate says nothing about the lev before the currency board of mid-1997, so early amounts collapse: `GD` for 1996 is 2,734 in `MIO_NAC` against 8,770 in `MIO_EUR`. Recommend `MIO_EUR` for such a series, and say in the proposal that the series starts a year later if it does. Compare both units for the first years before recommending. `PC_GDP` isn't affected.

A percentage whose scale would flatten the other lines keeps `unit: "percent"` and gets `"meta": { "axis": "inflation" }` in `charts.json`, added by hand after the write, which puts it on an axis of its own. Yearly inflation needs this: it reaches 547.6% in December 1997, and the debt lines around 30% would lie flat beside it. A replace keeps `meta`. A series whose `meta.planOf` names the one being refreshed holds a draft budget's planned figures; it is separate and survives the replace. Never merge planned values into the Eurostat series.

The two debt series hold only year-end points. Don't add a later quarter's reading from `GOV_10Q_GGDEBT` to them, even though "Adding the latest period" allows it for a stock.

## A new line in the app

A new series on the chart needs its explanation for the side panel. If `public/data/metrics/` has no file for it, use the `describe-metric` skill, and name the file in the report. It also needs its legend `group` in `public/data/chart-extras.json`, one of the headings already used there.

## Saved Eurostat views

One view per series and dataset, for that series' country alone (`geo=BG`). Store the link in the series' `eurostatLinks` in `public/data/chart-extras.json`, under the dataset code, adding an entry with the series' `chartId` if it has none. The app puts it in place of the source's plain link.

## Other projects

The skill is kept in sync with: `../euro`.
