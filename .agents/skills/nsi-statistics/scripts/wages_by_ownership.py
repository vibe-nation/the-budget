"""The average annual wage in the public and in the private sector, from the National Statistical
Institute (НСИ), as two series of public/data/charts.json.

Eurostat has no yearly split of wages by ownership, only the Structure of Earnings Survey every four
years. НСИ prints it in each Statistical Yearbook, two years an edition, in the table „Средна
годишна заплата на наетите лица по трудово и служебно правоотношение по икономически дейности и
форми на собственост“. The newest year comes from its spreadsheet Labour_2.2.1 before a yearbook
prints it.

    wages_by_ownership.py excerpt KEY FULL.pdf --url URL --title TITLE
        Keep the page that opens the table as public/data/nsi/wages-by-ownership/KEY.pdf and list
        it in index.json with its number in the full yearbook.
    wages_by_ownership.py            read every source, check them and print the series
    wages_by_ownership.py --write    replace the two series in charts.json
"""

import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, '.agents', 'skills', 'minfin-statistics', 'scripts'))

import sheets  # noqa: E402
from fiscal_reserve import js_numbers, merge, symmetric_percent  # noqa: E402

FILES = os.path.join(ROOT, 'public', 'data', 'nsi', 'wages-by-ownership')
INDEX = os.path.join(FILES, 'index.json')
CHARTS = os.path.join(ROOT, 'public', 'data', 'charts.json')
COPY_BASE = 'data/nsi/wages-by-ownership/'
EUR_TO_BGN = 1.95583
PUBLISHER = 'Национален статистически институт'
UNIT = 'лв.'
TABLE = (
    'Средна годишна заплата на наетите лица по трудово и служебно правоотношение '
    'по икономически дейности и форми на собственост'
)

PUBLIC_ID = 'public-sector-salary-eur'
PRIVATE_ID = 'private-sector-salary-eur'

# The Bulgarian heading is cut off at the page's edge in some editions and leaves out „лица“ in 2011;
# the English one under it is printed whole.
HEADING = re.compile(
    r'Average\s+annual\s+wages\s+and\s+salaries\s+of\s+the\s+employees\s+under\s+labour\s+contract'
    r'\s+by\s+economic\s+activity\s+groupings\s+and\s+kind\s+of\s+ownership'
)
YEARS = re.compile(r'^\s*((?:19|20)\d{2})\s+((?:19|20)\d{2})\s*$', re.M)
TOTAL_ROW = re.compile(r'^\s*Общо\s+' + r'\s+'.join([r'(\d+)'] * 6) + r'\s+Total\s*$', re.M)


def page_texts(path):
    """The text of each page, by `pdftotext -layout`, which ends every page with a form feed."""
    text = subprocess.run(
        ['pdftotext', '-layout', path, '-'], capture_output=True, text=True, check=True
    ).stdout  # stderr is captured too: some yearbooks warn about every page
    return text.split('\f')[:-1] if text.endswith('\f') else text.split('\f')


def is_table_page(text):
    """The page that opens the table: its heading and its „Общо“ row, not the contents' entry."""
    return bool(HEADING.search(text)) and bool(TOTAL_ROW.search(text)) and '.....' not in text


def parse_page(text):
    """{year: (total, public, private)} from the page that opens the table."""
    total = TOTAL_ROW.search(text)
    if not total:
        raise ValueError('no „Общо“ row with six figures')
    years = [m for m in YEARS.finditer(text[: total.start()])]
    if not years:
        raise ValueError('no line with the table’s two years above the „Общо“ row')
    first, second = (int(y) for y in years[-1].groups())
    if second != first + 1:
        raise ValueError(f'the years {first} and {second} are not consecutive')
    n = [int(v) for v in total.groups()]
    return {first: tuple(n[:3]), second: tuple(n[3:])}


def parse_sheet(rows):
    """{year: (total, public, private)} from the sheet of one year, by its header row of the three
    columns and the first „Общо“ row below it."""
    year = None
    for _, cells in rows:
        for value in cells.values():
            found = isinstance(value, str) and re.search(r'((?:19|20)\d{2})\s+година', value)
            if found and year is None:
                year = int(found.group(1))
    header = next(
        (
            (n, cells)
            for n, cells in rows
            if [str(cells.get(c, '')).strip() for c in 'BCD']
            == ['Общо', 'Обществен сектор', 'Частен сектор']
        ),
        None,
    )
    if year is None or header is None:
        raise ValueError('no year or no header row „Общо | Обществен сектор | Частен сектор“')
    total = next(
        (cells for n, cells in rows if n > header[0] and str(cells.get('A', '')).strip() == 'Общо'),
        None,
    )
    if total is None:
        raise ValueError('no „Общо“ row')
    return {year: tuple(int(total[c]) for c in 'BCD')}


def read_source(key, entry):
    path = os.path.join(FILES, entry['file'])
    if entry['file'].lower().endswith('.pdf'):
        texts = page_texts(path)
        at = next((i for i, text in enumerate(texts) if is_table_page(text)), None)
        if at is None:
            raise ValueError(f'{key}: the table is not in {entry["file"]}')
        return parse_page(texts[at]), entry['pages'][at]
    return parse_sheet(sheets.read_xlsx(path, entry['sheet'])), None


def read_all(index):
    """Every source's years, in the order index.json lists them: oldest edition first."""
    return [(key, entry, *read_source(key, entry)) for key, entry in index.items()]


def check(sources):
    """Problems that keep the series from being written: two sources that differ on a year, a total
    outside its two sectors, a year missing."""
    problems, seen = [], {}
    for key, _, years, _ in sources:
        for year, figures in years.items():
            total, public, private = figures
            if not min(public, private) <= total <= max(public, private):
                problems.append(f'{key} {year}: the total {total} is not between {public} and {private}')
            if year in seen and seen[year][1] != figures:
                problems.append(f'{year}: {seen[year][0]} prints {seen[year][1]}, {key} prints {figures}')
            seen.setdefault(year, (key, figures))
    years = sorted(seen)
    problems += [f'no source for {y}' for y in range(years[0], years[-1] + 1) if y not in seen]
    return problems


def newest(sources):
    """Each year with the newest source that prints it: the last one index.json lists."""
    cited = {}
    for key, entry, years, page in sources:
        for year, figures in years.items():
            cited[year] = (key, entry, figures, page)
    return dict(sorted(cited.items()))


def report(year, key, entry, amount, column, page):
    where = f'{entry["title"]}: {TABLE}' if page else entry['title']
    return {
        'title': where,
        'publisher': PUBLISHER,
        'date': f'{year}-12-31',
        'amount': amount,
        'amountUnit': UNIT,
        'row': f'Общо, {column}, {year} г.',
        'fileUrl': entry['url'],
        'copy': COPY_BASE + entry['file'],
        **({'filePage': page} if page else {}),
    }


def points(cited, index, column):
    out, previous = [], None
    for year, (key, entry, figures, page) in cited.items():
        amount = figures[index]
        value = round(amount / EUR_TO_BGN, 2)
        out.append(
            {
                'date': f'{year}-12-31',
                'value': value,
                'change': round(value - previous, 2) if previous is not None else 0,
                'change_percent': symmetric_percent(previous, value) if previous is not None else 0,
                'report': report(year, key, entry, amount, column, page),
            }
        )
        previous = value
    return out


SOURCE = {
    'name': {
        'en': 'National Statistical Institute: Average annual wages and salaries by kind of ownership',
        'bg': 'Национален статистически институт: Средна годишна заплата по форми на собственост',
    },
    'dataset_id': 'NSI_WAGES_OWNERSHIP',
    'url': ['https://www.nsi.bg/statistical-data/173/560'],
}


def series(cited):
    def one(id_, name, index, column, code, label):
        return {
            'id': id_,
            'name': name,
            'sources': [SOURCE],
            'dataset': {
                'id': 'NSI_WAGES_OWNERSHIP',
                'label': {
                    'en': 'Average annual wages and salaries of the employees under labour contract by kind of ownership',
                    'bg': 'Средна годишна заплата на наетите лица по трудово и служебно правоотношение по форми на собственост',
                },
                'selection': {
                    'sector': {'code': code, 'label': label},
                    'freq': {'code': 'A', 'label': {'en': 'Annual', 'bg': 'Годишно'}},
                },
            },
            'unit': 'EUR',
            'meta': {'axis': 'monthly', 'wholeYear': True, 'perMonth': True},
            'data': points(cited, index, column),
        }

    return [
        one(
            PUBLIC_ID,
            'Средна заплата в обществения сектор',
            1,
            'обществен сектор',
            'PUBLIC',
            {'en': 'Public sector', 'bg': 'Обществен сектор'},
        ),
        one(
            PRIVATE_ID,
            'Средна заплата в частния сектор',
            2,
            'частен сектор',
            'PRIVATE',
            {'en': 'Private sector', 'bg': 'Частен сектор'},
        ),
    ]


def load_index():
    with open(INDEX, encoding='utf-8') as handle:
        return json.load(handle)


def save_index(index):
    with open(INDEX, 'w', encoding='utf-8') as handle:
        json.dump(index, handle, ensure_ascii=False, indent=2)
        handle.write('\n')


def excerpt(key, full, url, title):
    """The page that opens the table, as a PDF of its own: the figure, with the edition in its running
    head, without keeping a whole yearbook of 700 pages in the repo. The cover is left out, as its
    picture alone weighs megabytes."""
    texts = page_texts(full)
    at = next((i for i, text in enumerate(texts) if is_table_page(text)), None)
    if at is None:
        raise SystemExit(f'the table is not in {full}')
    page = at + 1
    os.makedirs(FILES, exist_ok=True)
    subprocess.run(
        ['pdfseparate', '-f', str(page), '-l', str(page), full, os.path.join(FILES, f'{key}.pdf')],
        check=True,
        stderr=subprocess.DEVNULL,
    )
    index = load_index() if os.path.exists(INDEX) else {}
    index[key] = {'title': title, 'url': url, 'file': f'{key}.pdf', 'pages': [page]}
    save_index(dict(sorted(index.items(), key=lambda item: order(item[0]))))
    print(f'{key}: page {page}, {parse_page(texts[at])}')


def order(key):
    """Yearbooks by edition, a spreadsheet after them all, as it carries the newest year."""
    edition = re.search(r'(\d{4})', key)
    return (0, int(edition.group(1))) if key.startswith('God') and edition else (1, 0)


def main(argv):
    if argv[:1] == ['excerpt']:
        key, full = argv[1], argv[2]
        options: dict[str, str] = dict(zip(argv[3::2], argv[4::2]))
        excerpt(key, full, options['--url'], options['--title'])
        return 0
    sources = read_all(load_index())
    for key, _, years, page in sources:
        for year, (total, public, private) in sorted(years.items()):
            print(f'{key:14} {year}  {total:6} {public:6} {private:6}  {"p. " + str(page) if page else ""}')
    problems = check(sources)
    if problems:
        print('\n'.join(['', 'Not written:', *problems]), file=sys.stderr)
        return 1
    cited = newest(sources)
    years = list(cited)
    print(f'\n{len(years)} years, {years[0]}–{years[-1]}, every source agrees.')
    if '--write' not in argv:
        print('Nothing written; add --write to replace the two series in charts.json.')
        return 0
    with open(CHARTS, encoding='utf-8') as handle:
        charts = json.load(handle)
    with open(CHARTS, 'w', encoding='utf-8') as handle:
        handle.write(json.dumps(js_numbers(merge(charts, series(cited))), ensure_ascii=False, indent=2))
        handle.write('\n')
    print('Wrote both series. Run: npx prettier --write public/data/charts.json')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
