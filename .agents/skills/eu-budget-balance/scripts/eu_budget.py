"""What Bulgaria receives from the EU budget, from the European Commission's table „EU spending and
revenue – Data 2000-2025“, into public/data/charts.json as the series `eu-received-eur`.

Each year is the row TOTAL EXPENDITURE, what the EU budget spent in Bulgaria (pre-accession aid
until 2006), plus from 2021 the row TOTAL NGEU, which the table gives apart: NextGenerationEU,
paid through the EU budget out of borrowing. Both rows are cited in the point's `reports`, each
with `operation: add`, and the value is their sum.

Usage:
  python3 eu_budget.py            # read, check and print every year
  python3 eu_budget.py --write    # replace the series in public/data/charts.json
"""

import json
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
CHARTS = os.path.join(ROOT, 'public', 'data', 'charts.json')

COPY = 'data/ec/eu_budget_spending_and_revenue_2000-2025.xlsx'
FILE = os.path.join(ROOT, 'public', COPY)
FILE_URL = (
    'https://commission.europa.eu/document/download/9f334bee-d097-4b68-8f93-2225eabeb631_en'
    '?filename=eu_budget_spending_and_revenue_2000-2025.xlsx'
)
PAGE_URL = (
    'https://commission.europa.eu/strategy-and-policy/eu-budget/long-term-eu-budget/2021-2027/'
    'spending-and-revenue_en'
)
TITLE = 'EU spending and revenue – Data 2000-2025'
PUBLISHED = '2026-09-29'
PUBLISHER = 'Европейска комисия'
UNIT = 'млн. евро'

SERIES_ID = 'eu-received-eur'
NAME = 'Получено от ЕС'
COUNTRY = 'BG'
FIRST_YEAR = 2000  # the first sheet; until 2006 the expenditure is pre-accession aid
FIRST_NGEU = 2021
LAST_YEAR = 2025

EXPENDITURE = 'TOTAL EXPENDITURE'
NGEU = 'TOTAL NGEU'

_NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
_REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'


def read_sheets(path):
    """Every worksheet of an .xlsx as {name: [{column_letter: value}]}, with the standard library."""
    with zipfile.ZipFile(path) as book:
        strings = [
            ''.join(t.text or '' for t in item.iter(f'{{{_NS["m"]}}}t'))
            for item in ET.fromstring(book.read('xl/sharedStrings.xml')).findall('m:si', _NS)
        ]
        rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(book.read('xl/_rels/workbook.xml.rels'))}
        sheets = {}
        for sheet in ET.fromstring(book.read('xl/workbook.xml')).find('m:sheets', _NS):
            target = rels[sheet.get(_REL)].lstrip('/')
            target = target if target.startswith('xl/') else 'xl/' + target
            rows = []
            for row in ET.fromstring(book.read(target)).iter(f'{{{_NS["m"]}}}row'):
                cells = {}
                for cell in row.findall('m:c', _NS):
                    value = cell.find('m:v', _NS)
                    if value is None:
                        continue
                    column = re.match(r'[A-Z]+', cell.get('r')).group()
                    cells[column] = strings[int(value.text)] if cell.get('t') == 's' else float(value.text)
                rows.append(cells)
            sheets[sheet.get('name')] = rows
    return sheets


def label_of(cells):
    """The row's label: its text cells joined, with the line breaks the sheet wraps them in."""
    return ' '.join(' '.join(v.split()) for v in cells.values() if isinstance(v, str)).strip()


def country_rows(rows, country=COUNTRY):
    """{label: amount} for the country's column, read below the header row that names it."""
    column = None
    found = {}
    for cells in rows:
        if column is None:
            column = next((c for c, v in cells.items() if isinstance(v, str) and v.strip() == country), None)
            continue
        amount = cells.get(column)
        if isinstance(amount, float):
            found.setdefault(label_of(cells), amount)
    if column is None:
        raise ValueError(f'no column {country}')
    return found


def find(found, wanted):
    """The amount of the first row whose label, without the item code before it, starts with `wanted`."""
    hits = [amount for label, amount in found.items() if re.sub(r'^[\d.]+\s+', '', label).startswith(wanted)]
    return hits[0] if hits else None


def year_rows(found, year):
    """The rows the year adds up, as (label, amount); refuses a missing one."""
    wanted = [EXPENDITURE] + ([NGEU] if year >= FIRST_NGEU else [])
    rows = []
    for label in wanted:
        amount = find(found, label)
        if amount is None:
            raise ValueError(f'{year}: no row „{label}“')
        rows.append((label, amount))
    if year < FIRST_NGEU and find(found, NGEU):
        raise ValueError(f'{year}: a row „{NGEU}“ before {FIRST_NGEU}; move FIRST_NGEU')
    return rows


def citation(year, label, amount):
    """A row of the year's sheet as a `ReportCitation` that the value adds."""
    return {
        'title': f'{TITLE}, лист „{year}“',
        'publisher': PUBLISHER,
        'date': f'{year}-12-31',
        'amount': round(amount, 3),
        'amountUnit': UNIT,
        'row': label,
        'operation': 'add',
        'fileUrl': FILE_URL,
        'copy': COPY,
    }


def symmetric_percent(previous, value):
    scale = (abs(previous) + abs(value)) / 2
    return round((value - previous) / scale * 100, 2) if scale else 0


def build_points(sheets):
    """One point a year. The value is the sum of the amounts as the card prints them, to the euro."""
    points = []
    for year in range(FIRST_YEAR, LAST_YEAR + 1):
        reports = [citation(year, *row) for row in year_rows(country_rows(sheets[str(year)]), year)]
        value = round(sum(r['amount'] for r in reports) * 1_000_000)
        previous = points[-1]['value'] if points else None
        points.append({
            'date': f'{year}-12-31',
            'value': value,
            'change': value - previous if previous is not None else 0,
            'change_percent': symmetric_percent(previous, value) if previous is not None else 0,
            'reports': reports,
        })
    return points


def series(points):
    return {
        'id': SERIES_ID,
        'name': NAME,
        'sources': [
            {
                'name': {
                    'en': f'European Commission: {TITLE}',
                    'bg': 'Европейска комисия: разходи и приходи на бюджета на ЕС по държави, данни 2000–2025',
                },
                'dataset_id': 'EC_EU_SPENDING_REVENUE',
                'url': [PAGE_URL],
            }
        ],
        'dataset': {
            'id': 'EC_EU_SPENDING_REVENUE',
            'label': {'en': TITLE, 'bg': 'Разходи и приходи на бюджета на ЕС по държави'},
            'updated': PUBLISHED,
            'selection': {
                'indicator': {
                    'code': 'TOTAL_EXPENDITURE_NGEU',
                    'label': {
                        'en': 'TOTAL EXPENDITURE + TOTAL NGEU',
                        'bg': 'Общо разходи на ЕС в държавата, заедно с NextGenerationEU',
                    },
                },
                'geo': {'code': COUNTRY, 'label': {'en': 'Bulgaria', 'bg': 'България'}},
                'freq': {'code': 'A', 'label': {'en': 'Annual', 'bg': 'Годишно'}},
            },
        },
        'unit': 'EUR',
        'data': points,
    }


def merge(charts, new):
    """Replace the series in place, keeping its `meta` and `shortName`, or add it at the end."""
    for i, chart in enumerate(charts):
        if chart['id'] == new['id']:
            kept = {k: chart[k] for k in ('shortName', 'meta') if k in chart}
            charts[i] = {**new, **kept}
            return charts
    return charts + [new]


def js_numbers(value):
    """`value` with every whole float made an int, so a number reads as the JS scripts write it: 8117, never 8117.0."""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, dict):
        return {key: js_numbers(item) for key, item in value.items()}
    if isinstance(value, list):
        return [js_numbers(item) for item in value]
    return value


def to_json(charts, indent=None):
    """charts.json's text, in the number format every other script that writes it uses."""
    return json.dumps(js_numbers(charts), ensure_ascii=False, indent=indent)


def main(argv):
    points = build_points(read_sheets(FILE))
    for p in points:
        parts = ' + '.join(f"{r['amount']:.1f}" for r in p['reports'])
        print(f"{p['date'][:4]}  {p['value'] / 1e6:9.1f} млн. €  = {parts}")
    if '--write' not in argv:
        print('Nothing written; add --write to replace the series in charts.json.')
        return 0
    with open(CHARTS, encoding='utf-8') as handle:
        charts = json.load(handle)
    with open(CHARTS, 'w', encoding='utf-8') as handle:
        handle.write(to_json(merge(charts, series(points)), indent=2))
        handle.write('\n')
    print(f'Wrote {SERIES_ID} to public/data/charts.json. Run: npx prettier --write public/data/charts.json')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
