import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import wages_by_ownership as w  # noqa: E402

PAGE = """\
Statistical Yearbook 2018                                                                   113
         V. Пазар на труда


15. Средна годишна заплата на наетите лица по трудово и служебно правоотношение по икономически дейности и фо
    Average annual wages and salaries of the employees under labour contract by economic activity groupings and kind of ownership
                                                                                                     (Левове)
                                                   2016                            2017

                                          общо     общес-      частен     общо     общес-      частен
 Икономически дейности                     Total     твен      сектор      Total     твен      сектор
                                                    Public      sector              Public      sector
 Общо                                    11379     11772       11257     12448     12789       12344 Total
 Селско, горско и рибно стопанство        9260     11755        8763      9983     12335        9500 Agriculture, forestry and fishing
"""

CONTENTS = PAGE.replace('Statistical Yearbook 2018', '15. Средна годишна заплата ........ 113')

SHEET = [
    (2, {'A': 'СРЕДНА ГОДИШНА ЗАПЛАТА НА НАЕТИТЕ ЛИЦА ... ПРЕЗ 2025 ГОДИНА*'}),
    (4, {'A': 'Икономически дейности', 'B': '2025 година'}),
    (5, {'B': 'Общо', 'C': 'Обществен сектор', 'D': 'Частен сектор'}),
    (6, {'A': 'Общо', 'B': 31148.0, 'C': 32190.0, 'D': 30811.0}),
    (7, {'A': 'Селско, горско и рибно стопанство', 'B': 21611.0, 'C': 25499.0, 'D': 20768.0}),
]


def source(key, years, page=1):
    entry = {'title': f'Статистически годишник {key}', 'url': f'https://x/{key}.pdf', 'file': f'{key}.pdf'}
    return (key, entry, years, page)


class ParsePage(unittest.TestCase):
    def test_reads_both_years_of_the_total_row(self):
        self.assertEqual(
            w.parse_page(PAGE), {2016: (11379, 11772, 11257), 2017: (12448, 12789, 12344)}
        )

    def test_finds_the_table_but_not_the_contents_entry(self):
        self.assertTrue(w.is_table_page(PAGE))
        self.assertFalse(w.is_table_page(CONTENTS))

    def test_refuses_a_page_without_the_total_row(self):
        with self.assertRaises(ValueError):
            w.parse_page(PAGE.replace(' Общо ', ' Всичко '))


class ParseSheet(unittest.TestCase):
    def test_reads_the_year_and_its_total_row(self):
        self.assertEqual(w.parse_sheet(SHEET), {2025: (31148, 32190, 30811)})

    def test_refuses_a_sheet_without_the_three_columns(self):
        with self.assertRaises(ValueError):
            w.parse_sheet([row for row in SHEET if row[0] != 5])


class Check(unittest.TestCase):
    def test_passes_editions_that_agree(self):
        sources = [
            source('God2018', {2016: (10, 11, 9), 2017: (12, 13, 11)}),
            source('God2019', {2017: (12, 13, 11), 2018: (14, 15, 13)}),
        ]
        self.assertEqual(w.check(sources), [])

    def test_catches_editions_that_differ(self):
        sources = [
            source('God2018', {2016: (10, 11, 9), 2017: (12, 13, 11)}),
            source('God2019', {2017: (12, 14, 11), 2018: (14, 15, 13)}),
        ]
        self.assertEqual(len(w.check(sources)), 1)

    def test_catches_a_total_outside_its_sectors_and_a_missing_year(self):
        sources = [source('God2018', {2016: (20, 11, 9)}), source('God2020', {2018: (14, 15, 13)})]
        problems = w.check(sources)
        self.assertIn('no source for 2017', problems)
        self.assertTrue(any('not between' in p for p in problems))


class Series(unittest.TestCase):
    def test_cites_the_newest_edition_and_stores_euro(self):
        sources = [
            source('God2018', {2016: (10, 11, 9), 2017: (12, 13, 11)}, page=146),
            source('God2019', {2017: (12, 13, 11), 2018: (14, 15, 13)}, page=147),
        ]
        public, private = w.series(w.newest(sources))
        self.assertEqual(public['id'], w.PUBLIC_ID)
        self.assertEqual(public['meta'], {'axis': 'monthly', 'wholeYear': True, 'perMonth': True})
        last = public['data'][1]
        self.assertEqual(last['value'], round(13 / w.EUR_TO_BGN, 2))
        self.assertEqual(last['report']['amount'], 13)
        self.assertEqual(last['report']['amountUnit'], 'лв.')
        self.assertEqual(last['report']['filePage'], 147)
        self.assertEqual(last['report']['copy'], 'data/nsi/wages-by-ownership/God2019.pdf')
        self.assertEqual(last['report']['row'], 'Общо, обществен сектор, 2017 г.')
        self.assertEqual(private['data'][0]['change'], 0)
        self.assertEqual(private['data'][2]['report']['amount'], 13)

    def test_a_spreadsheet_has_no_page(self):
        entry = {'title': 'Лист', 'url': 'https://x/a.xlsx', 'file': 'a.xlsx', 'sheet': 'S'}
        cited = w.newest([('Labour', entry, {2025: (31148, 32190, 30811)}, None)])
        report = w.series(cited)[0]['data'][0]['report']
        self.assertNotIn('filePage', report)
        self.assertEqual(report['title'], 'Лист')


if __name__ == '__main__':
    unittest.main()
