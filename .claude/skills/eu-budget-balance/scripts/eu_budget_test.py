import os
import unittest

import eu_budget as ob


def sheet(*rows):
    """A sheet with a header naming BG in column C and one row per (label, amount)."""
    return [{'A': 'year (EUR million)', 'C': 'BG'}] + [{'A': label, 'C': amount} for label, amount in rows]


class Rows(unittest.TestCase):
    def test_reads_the_country_column_below_its_header(self):
        found = ob.country_rows(sheet(('TOTAL EXPENDITURE', 10.0), ('TOTAL NGEU', 2.0)))
        self.assertEqual(ob.find(found, 'TOTAL EXPENDITURE'), 10.0)
        self.assertEqual(ob.find(found, 'TOTAL NGEU'), 2.0)

    def test_matches_a_label_by_its_start_without_the_item_code(self):
        found = ob.country_rows(sheet(('7. European Public Administration', 9.0)))
        self.assertEqual(ob.find(found, 'European Public Administration'), 9.0)

    def test_adds_ngeu_from_2021_only(self):
        found = ob.country_rows(sheet(('TOTAL EXPENDITURE', 10.0), ('TOTAL NGEU', 2.0)))
        self.assertEqual(ob.year_rows(found, 2021), [('TOTAL EXPENDITURE', 10.0), ('TOTAL NGEU', 2.0)])
        only = ob.country_rows(sheet(('TOTAL EXPENDITURE', 10.0)))
        self.assertEqual(ob.year_rows(only, 2020), [('TOTAL EXPENDITURE', 10.0)])

    def test_refuses_a_year_missing_a_row(self):
        with self.assertRaises(ValueError):
            ob.year_rows(ob.country_rows(sheet(('TOTAL EXPENDITURE', 10.0))), 2022)

    def test_refuses_ngeu_in_a_year_before_it_began(self):
        found = ob.country_rows(sheet(('TOTAL EXPENDITURE', 10.0), ('TOTAL NGEU', 2.0)))
        with self.assertRaises(ValueError):
            ob.year_rows(found, 2020)


class Merge(unittest.TestCase):
    def test_replaces_the_series_in_place_keeping_its_meta(self):
        charts = [{'id': 'a'}, {'id': ob.SERIES_ID, 'meta': {'startsOff': True}}, {'id': 'b'}]
        merged = ob.merge(charts, {'id': ob.SERIES_ID, 'name': 'new'})
        self.assertEqual([c['id'] for c in merged], ['a', ob.SERIES_ID, 'b'])
        self.assertEqual(merged[1], {'id': ob.SERIES_ID, 'name': 'new', 'meta': {'startsOff': True}})

    def test_adds_it_at_the_end_when_absent(self):
        self.assertEqual([c['id'] for c in ob.merge([{'id': 'a'}], {'id': ob.SERIES_ID})], ['a', ob.SERIES_ID])


@unittest.skipUnless(os.path.exists(ob.FILE), 'the Commission file is not in public/data/ec')
class TheCommissionFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.points = {p['date'][:4]: p for p in ob.build_points(ob.read_sheets(ob.FILE))}

    def test_covers_every_sheet(self):
        self.assertEqual(sorted(self.points), [str(y) for y in range(2000, 2026)])

    def test_is_the_expenditure_alone_before_2021(self):
        p = self.points['2015']
        self.assertEqual([(r['row'], r['amount']) for r in p['reports']], [('TOTAL EXPENDITURE', 2729.548)])
        self.assertEqual(p['value'], 2_729_548_000)

    def test_adds_ngeu_from_2021(self):
        p = self.points['2022']
        self.assertEqual([(r['row'], r['amount']) for r in p['reports']], [
            ('TOTAL EXPENDITURE', 2343.671),
            ('TOTAL NGEU', 1661.963),
        ])
        self.assertEqual(p['value'], 4_005_634_000)

    def test_value_is_the_sum_of_the_cited_amounts(self):
        for year, p in self.points.items():
            self.assertEqual(p['value'], round(sum(r['amount'] for r in p['reports']) * 1_000_000), year)


class Writing(unittest.TestCase):
    def test_writes_a_whole_float_as_the_js_scripts_do(self):
        charts = [{'data': [{'value': 8117.0, 'change': -57.5, 'reports': [{'amount': 3.0}]}], 'flag': True}]
        self.assertEqual(ob.to_json(charts), '[{"data": [{"value": 8117, "change": -57.5, "reports": [{"amount": 3}]}], "flag": true}]')


if __name__ == '__main__':
    unittest.main()
