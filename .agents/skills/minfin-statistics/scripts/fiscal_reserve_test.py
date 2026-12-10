"""python3 -m unittest discover -s .agents/skills/minfin-statistics/scripts -p '*_test.py'"""

import os
import struct
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fiscal_reserve as fr  # noqa: E402
import sheets  # noqa: E402

LEV, EURO = 'млн. лв.', 'млн. евро'


def month(key, definition, total, bnb, unit=LEV, notes=()):
    date = fr.month_end(key)
    return {
        'key': key,
        'definition': definition,
        'unit': unit,
        'page': 1,
        'notes': list(notes),
        'rows': {'total': ('Общ', total), 'bnb': ('БНБ', bnb)},
        'entry': {'date': date, 'title': f'Фискален резерв по месеци към {date}', 'url': f'https://www.minfin.bg/upload/1/{key}.pdf', 'file': f'{key}.pdf'},
    }


class Numbers(unittest.TestCase):
    def test_reads_a_number_stored_as_text_with_a_grouping_space(self):
        self.assertEqual(fr.parse_number('7 939.9'), 7939.9)
        self.assertEqual(fr.parse_number('4 897,8'), 4897.8)
        self.assertEqual(fr.parse_number(5679.2), 5679.2)

    def test_takes_an_ungrouped_amount_whole(self):
        # „5835.3“ once read as 583: the grouped form matched first and stopped at the fourth digit.
        line = 'Общ баланс на ФР                             5835.3 млн лв.'
        self.assertEqual(fr.parse_number(fr.PDF_ROWS[fr.IMF]['total'].search(line)[2]), 5835.3)
        line = 'Общ баланс на ФР                            3 848.8 млн лв.'
        self.assertEqual(fr.parse_number(fr.PDF_ROWS[fr.IMF]['total'].search(line)[2]), 3848.8)

    def test_knows_the_units_however_they_are_spaced(self):
        self.assertEqual(fr.unit_of('3 848.8 млн лв.'), LEV)
        self.assertEqual(fr.unit_of('3 280.1 млн.лв.'), LEV)
        self.assertEqual(fr.unit_of('(млн. евро)'), EURO)
        self.assertIsNone(fr.unit_of('Забележка'))

    def test_dates_a_month_on_its_last_day(self):
        self.assertEqual(fr.month_end('2008-02'), '2008-02-29')
        self.assertEqual(fr.month_end('2018-10'), '2018-10-31')


class Points(unittest.TestCase):
    months = [
        month('2013-11', fr.IMF, 4988.9, 4692.8),
        month('2013-12', fr.IMF, 4680.6, 4418.7),
        month('2014-01', fr.PFA, 6624.9, 3885.0),
        month('2014-02', fr.PFA, 6061.0, 3662.8),
    ]

    def test_stores_euro_at_the_fixed_rate(self):
        points = fr.build_points([month('2025-12', fr.PFA, 1955.83, 1), month('2026-01', fr.PFA, 1000, 1, EURO)], 'total')
        self.assertEqual([p['value'] for p in points], [1_000_000_000, 1_000_000_000])
        self.assertEqual(points[1]['change'], 0)

    def test_breaks_where_the_definition_changes_and_shows_no_change_there(self):
        points = fr.build_points(self.months, 'total')
        self.assertEqual([p.get('breakBefore', False) for p in points], [False, False, True, False])
        self.assertEqual((points[2]['change'], points[2]['change_percent']), (0, 0))
        self.assertNotEqual(points[3]['change'], 0)
        self.assertLess(points[1]['change'], 0)

    def test_cites_the_file_as_printed(self):
        report = fr.build_points(self.months, 'bnb')[2]['report']
        self.assertEqual(report['amount'], 3885.0)
        self.assertEqual(report['amountUnit'], LEV)
        self.assertEqual(report['row'], 'БНБ')
        self.assertEqual(report['copy'], 'data/minfin/fiscal-reserve/2014-01.pdf')
        self.assertIn('Закона за публичните финанси', report['scope'])

    def test_keeps_a_settled_omission_with_its_reason(self):
        points = fr.build_points([month('2026-06', fr.PFA, 1, 1, EURO, ['без единица'])], 'total')
        self.assertEqual(points[0]['comment'], 'без единица')


class Checks(unittest.TestCase):
    def test_finds_a_missing_month(self):
        months = [{**month('2014-01', fr.PFA, 1, 1), 'problems': []}, {**month('2014-03', fr.PFA, 1, 1), 'problems': []}]
        self.assertEqual(fr.check(months), ['months missing between 2014-01 and 2014-03'])

    def test_replaces_a_series_in_place_and_appends_a_new_one(self):
        charts = [{'id': 'a'}, {'id': fr.TOTAL_ID, 'old': True}, {'id': 'b'}]
        merged = fr.merge(charts, [{'id': fr.TOTAL_ID}, {'id': fr.BNB_ID}])
        self.assertEqual([c['id'] for c in merged], ['a', fr.TOTAL_ID, fr.BNB_ID, 'b'])

    def test_puts_a_new_series_beside_its_siblings(self):
        charts = [{'id': 'a'}, {'id': fr.TOTAL_ID}, {'id': fr.BNB_ID}, {'id': 'b'}]
        merged = fr.merge(charts, [{'id': fr.TOTAL_ID}, {'id': fr.ACCOUNTS_ID}, {'id': fr.BNB_ID}])
        self.assertEqual([c['id'] for c in merged], ['a', fr.TOTAL_ID, fr.ACCOUNTS_ID, fr.BNB_ID, 'b'])
        self.assertEqual([c['id'] for c in fr.merge([{'id': 'a'}], [{'id': fr.TOTAL_ID}])], ['a', fr.TOTAL_ID])
        self.assertNotIn('old', merged[1])


class LegacySheets(unittest.TestCase):
    def test_unpacks_rk_numbers(self):
        self.assertEqual(sheets._rk((5679 << 2) | 2), 5679.0)
        self.assertEqual(sheets._rk((567920 << 2) | 3), 5679.2)
        as_double = struct.unpack('<Q', struct.pack('<d', 1.5))[0] >> 32
        self.assertEqual(sheets._rk(as_double), 1.5)

    def test_reads_a_string_split_across_records(self):
        # Two strings, the second running on into a CONTINUE record that switches to two-byte characters.
        first = struct.pack('<II', 2, 2) + struct.pack('<HB', 2, 0) + b'ab' + struct.pack('<HB', 4, 0) + b'cd'
        rest = b'\x01' + 'ея'.encode('utf-16-le')
        self.assertEqual(sheets._shared_strings([first, rest]), ['ab', 'cdея'])

    def test_names_columns_past_z(self):
        self.assertEqual([sheets.column_letter(i) for i in (0, 1, 25, 26)], ['A', 'B', 'Z', 'AA'])


class TheFiles(unittest.TestCase):
    """Every file the ministry has published so far, as kept in public/data/minfin/fiscal-reserve."""

    @classmethod
    def setUpClass(cls):
        cls.months = fr.read_all()

    def test_passes_every_check(self):
        self.assertEqual(fr.check(self.months), [])

    def test_reads_the_legacy_xls_files(self):
        by_key = {m['key']: m for m in self.months}
        self.assertEqual(by_key['2015-02']['rows']['total'][1], 7939.9)
        self.assertEqual(by_key['2015-07']['rows']['bnb'][1], 9853.517)

    def test_gives_the_accounts_line_only_under_the_public_finance_act(self):
        accounts = next(s for s in fr.series(self.months) if s['id'] == fr.ACCOUNTS_ID)['data']
        self.assertEqual(accounts[0]['date'], '2014-01-31')
        self.assertFalse(any(p.get('breakBefore') for p in accounts))
        march_2024 = next(p for p in accounts if p['date'] == '2024-03-31')['report']
        self.assertEqual((march_2024['amount'], march_2024['amountUnit']), (9977.922, LEV))

    def test_changes_definition_once_in_january_2014(self):
        changes = [b['key'] for a, b in zip(self.months, self.months[1:]) if a['definition'] != b['definition']]
        self.assertEqual(changes, ['2014-01'])


class Writing(unittest.TestCase):
    def test_writes_a_whole_float_as_the_js_scripts_do(self):
        charts = [{'data': [{'value': 8117.0, 'change': -57.5, 'sources': [{'amount': 3.0, 'page': 2}]}], 'flag': True}]
        self.assertEqual(fr.to_json(charts), '[{"data": [{"value": 8117, "change": -57.5, "sources": [{"amount": 3, "page": 2}]}], "flag": true}]')


if __name__ == '__main__':
    unittest.main()
