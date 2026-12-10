#!/usr/bin/env python3
"""The fiscal reserve, month by month, from the Ministry of Finance's files into public/data/charts.json.

    python3 .agents/skills/minfin-statistics/scripts/fiscal_reserve.py            # read and check every file
    python3 .agents/skills/minfin-statistics/scripts/fiscal_reserve.py --write    # and replace the two series

The files and their index are in public/data/minfin/fiscal-reserve/ (see its README.md). Each file
holds one month. Until December 2013 the ministry reported the reserve as the IMF agreement defined
it; from January 2014 as §1, item 41 of the Public Finance Act defines it, which adds the receivables
from EU funds. No month is published under both, so the line breaks there instead of joining them.
"""

import calendar
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheets import read_sheet  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
FILES = os.path.join(ROOT, 'public', 'data', 'minfin', 'fiscal-reserve')
CHARTS = os.path.join(ROOT, 'public', 'data', 'charts.json')
PAGE_URL = 'https://www.minfin.bg/bg/statistics/4'
COPY_BASE = 'data/minfin/fiscal-reserve/'
EUR_TO_BGN = 1.95583
IN_EUR = {'млн. лв.': 1_000_000 / EUR_TO_BGN, 'млн. евро': 1_000_000}

IMF, PFA = 'imf', 'pfa'
SCOPE = {
    IMF: 'Обхват по споразумението с МВФ: наличностите на бюджетните сметки и депозитите (без общините) и други високоликвидни външни активи на централното правителство.',
    PFA: 'Обхват по § 1, т. 41 от ДР на Закона за публичните финанси: средствата по сметки на бюджетните организации (без общините) и вземанията от фондовете на ЕС.',
}

TOTAL_ID, ACCOUNTS_ID, BNB_ID = 'fiscal-reserve-eur', 'fiscal-reserve-accounts-eur', 'fiscal-reserve-bnb-eur'

# A date a file misprints, against its title on the ministry's page and the calendar.
DATE_GIVEN = {
    '2008-02': ('2008-02-28', 'Файлът е озаглавен „към 28.02.2008 год.“, но 2008 г. е високосна: месецът и заглавието на страницата завършват на 29.02.2008 г.'),
    '2018-10': ('2018-10-30', 'Файлът е озаглавен „към 30.10.2018 г.“, а заглавието на страницата е „към 31.10.2018 г.“, последния ден на месеца.'),
}

# What a file leaves out and was settled by reading it beside its neighbours. Each needs its reason.
UNIT_GIVEN = {
    '2026-06': (
        'млн. евро',
        'Файлът за юни 2026 г. не посочва нито дата, нито мерна единица. Сумите са в евро: от януари 2026 г. всички файлове са в млн. евро, а 6 881,6 стои между 6 316,9 за май и 8 525,7 за юли.',
    ),
}

# „4 897.8“ and „5835.3“ alike: the files group thousands with a space, or not at all.
NUMBER = r'(-?\d+(?:[  ]\d{3})*(?:[.,]\d+)?)'


def parse_number(value):
    """A cell's amount, whether the sheet stores a number or the text „7 939.9“."""
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).replace(' ', '').replace(' ', '').replace(',', '.')
    return float(text)


def squash(text):
    return re.sub(r'\s+', ' ', str(text)).strip()


def unit_of(text):
    text = text.replace('млн.', 'млн. ').replace('  ', ' ')
    if re.search(r'млн\.?\s*евро', text):
        return 'млн. евро'
    if re.search(r'млн\.?\s*лв', text):
        return 'млн. лв.'
    return None


def stated_date(text):
    match = re.search(r'към\s+(\d\d)\.(\d\d)\.(\d{4})', text or '')
    return f'{match[3]}-{match[2]}-{match[1]}' if match else None


# Rows as the files print them. A file of either format is matched by the start of a row's label.
SHEET_ROWS = {
    'total': re.compile(r'^Общ размер на фискалния резерв'),
    'deposits': re.compile(r'^[IІ]\.\s+Средства на фискалния резерв'),
    'bnb': re.compile(r'(Средства на ФР по (депозити|сметки) в Българска народна банка)'),
    'eu': re.compile(r'^(ІІ|II)\.\s+Вземания от фондове'),
}


def read_table(path):
    """A sheet's figures, by row: the label as printed and the amount, with the unit and stated date."""
    out, unit, date = {}, None, None
    for _, cells in read_sheet(path):
        label = squash(cells.get('A', ''))
        amount = cells.get('B')
        # The unit stands alone in brackets, „(млн. лв.)“, in either column.
        for text in (label, squash(amount) if isinstance(amount, str) else ''):
            if not unit and text.startswith('('):
                unit = unit_of(text)
        date = date or stated_date(label)
        if amount is None or label == '':
            continue
        for key, pattern in SHEET_ROWS.items():
            if key not in out and pattern.search(label):
                out[key] = (label, parse_number(amount))
    return {'rows': out, 'unit': unit, 'date': date, 'definition': PFA, 'page': 1}


PDF_ROWS = {
    IMF: {
        'total': re.compile(r'(Общ баланс на ФР)\s+' + NUMBER),
        'bnb': re.compile(r'(Средства на ФР по депозити в Б\s?Н\s?Б)\s+' + NUMBER),
    },
    PFA: {
        'total': re.compile(r'(ІІІ\. Фискален резерв\*? ?\(І\+ІІ\))\s+' + NUMBER),
        'deposits': re.compile(r'(І\. Средства на фискалния резерв \(ФР\) по депозити\*+)\s+' + NUMBER),
        'bnb': re.compile(r'(Средства на ФР по депозити в Българска народна банка)\s+' + NUMBER),
        'eu': re.compile(r'(ІІ\. Вземания от фондове на Европейския съюз за\s+сертифицирани разходи, аванси и други)\s+' + NUMBER),
    },
}


def pdf_pages(path):
    text = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, text=True, check=True).stdout
    return text.split('\f')


def read_pdf(path):
    pages = pdf_pages(path)
    text = '\f'.join(pages)
    definition = IMF if 'Общ баланс на ФР' in text else PFA
    out, page = {}, None
    for key, pattern in PDF_ROWS[definition].items():
        for number, content in enumerate(pages, start=1):
            match = pattern.search(content)
            if match:
                out[key] = (squash(match[1]), parse_number(match[2]))
                page = page or number
                break
    total = PDF_ROWS[definition]['total'].search(text)
    total_line = text[total.start() : text.find('\n', total.start())] if total else ''
    return {'rows': out, 'unit': unit_of(total_line), 'date': stated_date(text), 'definition': definition, 'page': page or 1}


def read_month(key, entry):
    path = os.path.join(FILES, entry['file'])
    table = read_pdf(path) if path.endswith('.pdf') else read_table(path)
    problems, notes = [], []
    if key in UNIT_GIVEN:
        given, why = UNIT_GIVEN[key]
        if table['unit'] and table['unit'] != given:
            problems.append(f'states {table["unit"]}, but UNIT_GIVEN says {given}')
        table['unit'] = table['unit'] or given
        notes.append(why)
    if table['unit'] not in IN_EUR:
        problems.append(f'no unit found ({table["unit"]})')
    elif (table['unit'] == 'млн. евро') != (key >= '2026'):
        problems.append(f'{table["unit"]} in {key}: the lev was the currency until the end of 2025')
    if month_end(key) != entry['date']:
        problems.append(f'its title gives {entry["date"]}, not the last day of the month')
    if key in DATE_GIVEN:
        printed, why = DATE_GIVEN[key]
        if table['date'] != printed:
            problems.append(f'DATE_GIVEN expects the file to print {printed}, it prints {table["date"]}')
        notes.append(why)
    elif table['date'] and table['date'] != entry['date']:
        problems.append(f'the file says {table["date"]}, its title {entry["date"]}')
    rows = table['rows']
    # Row I, the accounts in the BNB and in banks, exists only under the Public Finance Act.
    for needed in ('total', 'bnb', *(('deposits', 'eu') if table['definition'] == PFA else ())):
        if needed not in rows:
            problems.append(f'no {needed} row')
    if table['definition'] == PFA and {'total', 'deposits', 'eu'} <= rows.keys():
        gap = rows['deposits'][1] + rows['eu'][1] - rows['total'][1]
        if abs(gap) > 0.2:
            problems.append(f'I + II differs from the total by {gap:.3f}')
    if {'bnb', 'total'} <= rows.keys() and rows['bnb'][1] > rows['total'][1]:
        problems.append('the BNB part exceeds the total')
    return {**table, 'key': key, 'entry': entry, 'problems': problems, 'notes': notes}


def read_all():
    with open(os.path.join(FILES, 'index.json'), encoding='utf-8') as handle:
        index = json.load(handle)
    return [read_month(key, entry) for key, entry in index.items()]


def month_end(key):
    year, month = int(key[:4]), int(key[5:7])
    return f'{key}-{calendar.monthrange(year, month)[1]:02d}'


def symmetric_percent(previous, value):
    """The measure the other series use: a plain percentage means nothing across a sign change."""
    mean = (abs(previous) + abs(value)) / 2
    return 0 if mean == 0 else round((value - previous) / mean * 100, 2)


def months_apart(a, b):
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


def build_points(months, row):
    """The readings of one row. The first point under a new definition starts a fresh line, and
    shows no change, as the step between the two scopes is not a movement of the reserve."""
    points, previous = [], None
    for month in months:
        label, amount = month['rows'][row]
        value = round(amount * IN_EUR[month['unit']], 2)
        breaks = previous is not None and previous['definition'] != month['definition']
        comparable = previous is not None and not breaks
        entry = month['entry']
        point = {
            'date': entry['date'],
            'value': value,
            'change': round(value - previous['value'], 2) if comparable else 0,
            'change_percent': symmetric_percent(previous['value'], value) if comparable else 0,
            **({'breakBefore': True} if breaks else {}),
            'report': {
                'title': entry['title'],
                'publisher': 'Министерство на финансите',
                'date': entry['date'],
                'amount': amount,
                'amountUnit': month['unit'],
                'row': label,
                'scope': SCOPE[month['definition']],
                'fileUrl': entry['url'],
                'copy': COPY_BASE + entry['file'],
                'filePage': month['page'],
            },
            **({'comment': ' '.join(month['notes'])} if month['notes'] else {}),
        }
        points.append(point)
        previous = {'value': value, 'definition': month['definition']}
    return points


SOURCE = {
    'name': {
        'en': 'Ministry of Finance of the Republic of Bulgaria: Fiscal reserve, monthly',
        'bg': 'Министерство на финансите: Фискален резерв по месеци',
    },
    'dataset_id': 'MF_FR',
    'url': [PAGE_URL],
}


def series(months):
    def one(id_, name, row, code, label, meta, of=months):
        return {
            'id': id_,
            'name': name,
            'sources': [SOURCE],
            'dataset': {
                'id': 'MF_FR',
                'label': {'en': 'Fiscal reserve', 'bg': 'Фискален резерв'},
                'selection': {
                    'indicator': {'code': code, 'label': label},
                    'freq': {'code': 'M', 'label': {'en': 'Monthly', 'bg': 'Месечно'}},
                },
            },
            'unit': 'EUR',
            'meta': meta,
            'data': build_points(of, row),
        }

    return [
        one(
            ACCOUNTS_ID,
            'Фискален резерв по сметки',
            'deposits',
            'FR_ACCOUNTS',
            {'en': 'Fiscal reserve: accounts at the BNB and in banks', 'bg': 'Средства на фискалния резерв по сметки в БНБ и банки'},
            {'startsOff': True},
            [m for m in months if m['definition'] == PFA],
        ),
    ]


def merge(charts, new):
    """Each new series in place of the one with its id. One that is new goes after the series listed
    before it in `new`, so the reserve's lines stay together, or after the last series."""
    by_id = {entry['id']: entry for entry in new}
    out = [by_id.pop(chart['id'], chart) for chart in charts]
    for index, entry in enumerate(new):
        if entry['id'] not in by_id:
            continue
        ids = [chart['id'] for chart in out]
        before = next((ids.index(e['id']) for e in reversed(new[:index]) if e['id'] in ids), len(out) - 1)
        out.insert(before + 1, entry)
    return out


def check(months):
    problems = [f'{m["key"]}: {p}' for m in months for p in m['problems']]
    keys = [m['key'] for m in months]
    for a, b in zip(keys, keys[1:]):
        if months_apart(a + '-01', b + '-01') != 1:
            problems.append(f'months missing between {a} and {b}')
    return problems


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
    months = read_all()
    for m in months:
        rows = m['rows']
        total = rows.get('total', ('', float('nan')))[1]
        bnb = rows.get('bnb', ('', float('nan')))[1]
        flag = ' ← ' + '; '.join(m['problems']) if m['problems'] else ''
        print(f'{m["key"]}  {m["definition"]:3}  {total:11.1f}  {bnb:11.1f}  {m["unit"] or "?":9}  {m["entry"]["file"]}{flag}')
    problems = check(months)
    if problems:
        print('\n'.join(['', 'Not written:', *problems]), file=sys.stderr)
        return 1
    print(f'\n{len(months)} months, {months[0]["key"]} – {months[-1]["key"]}, all checks passed.')
    if '--write' not in argv:
        print('Nothing written; add --write to replace the series in charts.json.')
        return 0
    with open(CHARTS, encoding='utf-8') as handle:
        charts = json.load(handle)
    with open(CHARTS, 'w', encoding='utf-8') as handle:
        handle.write(to_json(merge(charts, series(months)), indent=2))
        handle.write('\n')
    print(f'Wrote {ACCOUNTS_ID} to public/data/charts.json. Run: npx prettier --write public/data/charts.json')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
