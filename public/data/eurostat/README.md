# Сурови данни от Евростат

Само наборите, от които идват сериите в `public/data/charts.json`. Файловете са непроменени, а приложението не ги чете.

## [`gov_10a_exp_jsonstat.json`](gov_10a_exp_jsonstat.json)

Годишни разходи на сектор „Държавно управление“ на България по функции (класификация COFOG), по мерни единици. От него са сериите за разходите за отбрана и за обществен ред и сигурност в графиката, в евро и като % от БВП.

- **Набор:** `GOV_10A_EXP`
- **Страница:** https://ec.europa.eu/eurostat/databrowser/view/GOV_10A_EXP/default/table?lang=en
- **Обновен от Евростат:** 2026-10-21
- **Периоди с данни:** 1990 – 2025 (за България: 1995 – 2024)
- **Адрес:** `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_exp?format=JSON&lang=EN&geo=BG&sector=S13&na_item=TE` (само сектор „Държавно управление“ и общо разходи: целият набор за България е 16 MB)

## [`gov_10a_main_jsonstat.json`](gov_10a_main_jsonstat.json)

Годишни приходи, разходи и основни агрегати на сектор „Държавно управление“ на България, по подсектори и мерни единици. От него са сериите за приходите и разходите на държавата, разходите за персонал, социалните плащания, държавните инвестиции и лихвите по дълга в графиката, като % от БВП, и вноската в бюджета на ЕС (собствени ресурси на база ДДС и БНД), в евро и като % от БВП.

- **Набор:** `GOV_10A_MAIN`
- **Страница:** https://ec.europa.eu/eurostat/databrowser/view/GOV_10A_MAIN/default/table?lang=en
- **Обновен от Евростат:** 2026-10-21
- **Периоди с данни:** 1975 – 2025 (за сектор „Държавно управление“: 1995 – 2025)
- **Адрес:** `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_main?format=JSON&lang=EN&geo=BG`

## [`gov_10dd_edpt1_jsonstat.json`](gov_10dd_edpt1_jsonstat.json)

Годишен държавен дефицит/излишък, дълг и свързани данни за 31 държави и групи държави. От него са и четирите серии в графиката: дефицит и дълг, в евро и като % от БВП.

- **Набор:** `GOV_10DD_EDPT1`
- **Страница:** https://ec.europa.eu/eurostat/databrowser/view/GOV_10DD_EDPT1/default/table?lang=en
- **Обновен от Евростат:** 2026-10-21
- **Периоди с данни:** 1995 – 2025
- **Произход:** експорт на целия набор от Евростат

## [`ilc_di12_jsonstat.json`](ilc_di12_jsonstat.json)

Коефициент на Джини на еквивалентния разполагаем доход по възраст, за 41 държави и групи държави. От него е серията за България в графиката, за цялото население.

- **Набор:** `ILC_DI12`
- **Страница:** https://ec.europa.eu/eurostat/databrowser/view/ILC_DI12/default/table?lang=en
- **Обновен от Евростат:** 2026-11-06
- **Периоди с данни:** 2003 – 2025
- **Адрес:** `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/ilc_di12?format=JSON&lang=EN`

## [`nama_10_gdp_jsonstat.json`](nama_10_gdp_jsonstat.json)

Годишен брутен вътрешен продукт на България и основните му компоненти (производство, разходи и доходи), по мерни единици. От него е серията за реалния растеж на БВП в графиката (верижно свързани обеми, % изменение спрямо предходната година).

- **Набор:** `NAMA_10_GDP`
- **Страница:** https://ec.europa.eu/eurostat/databrowser/view/NAMA_10_GDP/default/table?lang=en
- **Обновен от Евростат:** 2026-11-24
- **Периоди с данни:** 1975 – 2025 (за реалния растеж на БВП: 1996 – 2025)
- **Адрес:** `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nama_10_gdp?format=JSON&lang=EN&geo=BG`

## [`nama_10_fte_jsonstat.json`](nama_10_fte_jsonstat.json)

Годишна средна брутна заплата на нает в България, преизчислена за пълно работно време, от националните сметки, в евро и в национална валута. От него е серията „Средна брутна заплата“ в графиката, която се показва средно на месец.

- **Набор:** `NAMA_10_FTE`
- **Страница:** https://ec.europa.eu/eurostat/databrowser/view/NAMA_10_FTE/default/table?lang=en
- **Обновен от Евростат:** 2026-11-06
- **Периоди с данни:** 1995 – 2025 (за България: 2001 – 2025)
- **Адрес:** `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nama_10_fte?format=JSON&lang=EN&geo=BG`

## [`prc_hicp_minr_jsonstat.json`](prc_hicp_minr_jsonstat.json)

Хармонизиран индекс на потребителските цени (ХИПЦ) на България: месечни индекси и темпове на изменение по групи стоки и услуги. От него е серията за годишната инфлация в графиката.

- **Набор:** `PRC_HICP_MINR`
- **Страница:** https://ec.europa.eu/eurostat/databrowser/view/PRC_HICP_MINR/default/table?lang=en
- **Обновен от Евростат:** 2026-11-04
- **Периоди с данни:** 1996-01 – 2026-10
- **Адрес:** `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?format=JSON&lang=EN&geo=BG`
