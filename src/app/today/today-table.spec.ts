import { afterEach, describe, expect, it } from 'vitest';

import { ChartSeries, LawCitation, TodayData } from '../charts/timeline/timeline.model';
import {
  barPercent,
  daysInYear,
  formatAmount,
  formatYearAmount,
  fullCitation,
  perDay,
  perMonth,
  readTodayExcluded,
  readTodayMagnitude,
  rowKeys,
  sourceLabel,
  sourceLinks,
  storeTodayExcluded,
  storeTodayMagnitude,
  toTodayRows,
  todayTotal,
} from './today-table';

const citation = (over: Partial<LawCitation> = {}): LawCitation => ({
  title: 'Закон за държавния бюджет на Република България за 2026 г.',
  amount: 2115233.2,
  amountUnit: 'хил. евро',
  article: 12,
  paragraph: 1,
  row: 'II. РАЗХОДИ',
  column: 'Сума',
  gazette: {
    citation: 'ДВ, бр. 69 от 31.07.2026 г.',
    date: '2026-07-31',
    page: 14,
    actUrl: 'https://dv.example/act',
    issueUrl: null,
  },
  fileUrl: 'https://minfin.example/law.pdf',
  filePage: 14,
  ...over,
});

const series = (id: string, points: readonly [string, number][]): ChartSeries => ({
  id,
  name: id,
  unit: 'EUR',
  data: points.map(([date, value]) => ({ date, value, change: 0, sources: [citation()] })),
});

const plain = (text: string) => text.replace(/\s/g, ' ');

describe('toTodayRows', () => {
  it('puts the largest institution first', () => {
    const data: TodayData = {
      year: 2026,
      entries: [
        { name: 'Малка', value: 10, sources: [citation()] },
        { name: 'Голяма', value: 30, sources: [citation()] },
      ],
    };

    expect(toTodayRows(data, []).map((row) => row.name)).toEqual(['Голяма', 'Малка']);
  });

  it('takes a series figure of the page year, not its latest', () => {
    const data: TodayData = { year: 2026, entries: [{ name: 'МВР', series: 'mvr' }] };
    const charts = [
      series('mvr', [
        ['2026-12-31', 100],
        ['2027-12-31', 999],
      ]),
    ];

    expect(toTodayRows(data, charts)[0].amount).toBe(100);
  });

  it('leaves out an institution with no figure that year rather than showing a zero', () => {
    const data: TodayData = { year: 2026, entries: [{ name: 'Няма', series: 'absent' }] };

    expect(toTodayRows(data, [])).toEqual([]);
  });

  it('keeps the parts under their institution, largest first', () => {
    const data: TodayData = {
      year: 2026,
      entries: [
        {
          name: 'Съдебна власт',
          value: 30,
          sources: [citation()],
          parts: [
            { name: 'Резерв', value: 10, sources: [citation()] },
            { name: 'Съдилища', value: 20, sources: [citation()] },
          ],
        },
      ],
    };

    expect(toTodayRows(data, [])[0].parts.map((part) => part.name)).toEqual(['Съдилища', 'Резерв']);
  });
});

describe('the sources of a row', () => {
  it('keeps every citation of a series figure, not just the first', () => {
    const data: TodayData = { year: 2026, entries: [{ name: 'Съд', series: 'courts' }] };
    const first = citation({ paragraph: 1 });
    const second = citation({ paragraph: 3 });
    const charts: ChartSeries[] = [
      { id: 'courts', name: 'courts', unit: 'EUR', data: [{ date: '2026-12-31', value: 5, sources: [first, second] }] },
    ];

    expect(toTodayRows(data, charts)[0].sources).toEqual([first, second]);
  });
});

describe('todayTotal', () => {
  it('adds the institutions without counting their parts again', () => {
    const data: TodayData = {
      year: 2026,
      entries: [
        { name: 'МВР', value: 100, sources: [citation()] },
        {
          name: 'Съдебна власт',
          value: 30,
          sources: [citation()],
          parts: [{ name: 'Съдилища', value: 30, sources: [citation()] }],
        },
      ],
    };

    expect(todayTotal(toTodayRows(data, []))).toBe(130);
  });

  const withParts: TodayData = {
    year: 2026,
    entries: [
      { name: 'МВР', value: 100, sources: [citation()] },
      {
        name: 'Съдебна власт',
        value: 30,
        sources: [citation()],
        parts: [
          { name: 'Съдилища', value: 20, sources: [citation()] },
          { name: 'Прокуратура', value: 10, sources: [citation()] },
        ],
      },
    ],
  };

  it('leaves out an institution the reader left out', () => {
    expect(todayTotal(toTodayRows(withParts, []), new Set(['МВР']))).toBe(30);
  });

  it('takes a part left out off its institution', () => {
    expect(todayTotal(toTodayRows(withParts, []), new Set(['Съдебна власт / Прокуратура']))).toBe(120);
  });

  it('takes the parts away with their institution, without subtracting them twice', () => {
    expect(todayTotal(toTodayRows(withParts, []), new Set(['Съдебна власт', 'Съдебна власт / Прокуратура']))).toBe(100);
  });

  it('ignores a key that names no row', () => {
    expect(todayTotal(toTodayRows(withParts, []), new Set(['Закрита агенция']))).toBe(130);
  });

  it('names a part within its institution', () => {
    expect(rowKeys(toTodayRows(withParts, []))).toEqual(['МВР', 'Съдебна власт', 'Съдебна власт / Съдилища', 'Съдебна власт / Прокуратура']);
  });
});

describe('the stored rows left out', () => {
  afterEach(() => localStorage.clear());

  it('comes back as it was stored', () => {
    storeTodayExcluded(new Set(['МВР', 'Съдебна власт / Прокуратура']));

    expect([...readTodayExcluded()]).toEqual(['МВР', 'Съдебна власт / Прокуратура']);
  });

  it('is cleared when every row is counted again', () => {
    storeTodayExcluded(new Set(['МВР']));
    storeTodayExcluded(new Set());

    expect(localStorage.getItem('the-budget.today-excluded')).toBeNull();
  });

  it('counts every row when what is stored cannot be read', () => {
    localStorage.setItem('the-budget.today-excluded', '{not json');
    expect(readTodayExcluded().size).toBe(0);

    localStorage.setItem('the-budget.today-excluded', '{"МВР": true}');
    expect(readTodayExcluded().size).toBe(0);
  });
});

describe('perDay', () => {
  it('divides by the days of that year', () => {
    expect(daysInYear(2026)).toBe(365);
    expect(daysInYear(2028)).toBe(366);
    expect(perDay(365, 2026)).toBe(1);
    expect(perDay(366, 2028)).toBe(1);
  });
});

describe('perMonth', () => {
  it('divides by twelve', () => {
    expect(perMonth(1200)).toBe(100);
  });
});

describe('barPercent', () => {
  it('measures an amount against the largest one', () => {
    expect(barPercent(200, 200)).toBe(100);
    expect(barPercent(50, 200)).toBe(25);
  });

  it('draws nothing when there is no amount to measure against', () => {
    expect(barPercent(0, 0)).toBe(0);
  });
});

describe('formatAmount', () => {
  it('prints whole euro with every thousand grouped', () => {
    expect(plain(formatAmount(9964.4, { currency: 'EUR', magnitude: 1 }))).toBe('9 964 €');
    expect(plain(formatAmount(2115233200, { currency: 'EUR', magnitude: 1 }))).toBe('2 115 233 200 €');
  });

  it('converts to leva at the fixed rate', () => {
    expect(plain(formatAmount(1000, { currency: 'BGN', magnitude: 1 }))).toBe('1 956 лв.');
  });

  it('states a scaled amount with two decimals and names the scale', () => {
    expect(plain(formatAmount(2115233200, { currency: 'EUR', magnitude: 1_000_000_000 }))).toBe('2,12 млрд. €');
    expect(plain(formatAmount(1_000_000, { currency: 'BGN', magnitude: 1_000_000 }))).toBe('1,96 млн. лв.');
    expect(plain(formatAmount(9964.4, { currency: 'EUR', magnitude: 1_000 }))).toBe('9,96 хил. €');
  });

  it('never rounds a small amount down to a zero', () => {
    expect(plain(formatAmount(2879, { currency: 'EUR', magnitude: 1_000_000_000 }))).toBe('< 0,01 млрд. €');
  });
});

describe('formatYearAmount', () => {
  const thousands = { currency: 'EUR', magnitude: 1_000 } as const;

  it('reads in thousands as the law prints it, with no zero after the last digit', () => {
    expect(plain(formatYearAmount(5_256_677_200, thousands))).toBe('5 256 677,2 хил. €');
  });

  it('drops the decimals of a round amount', () => {
    expect(plain(formatYearAmount(762_033_000, thousands))).toBe('762 033 хил. €');
  });

  it('keeps two decimals where they are not zeros', () => {
    expect(plain(formatYearAmount(2_115_233_200, { currency: 'EUR', magnitude: 1_000_000_000 }))).toBe('2,12 млрд. €');
  });

  it('still prints whole units in full', () => {
    expect(plain(formatYearAmount(5_256_677_200, { currency: 'EUR', magnitude: 1 }))).toBe('5 256 677 200 €');
  });

  it('never rounds a small amount down to a zero', () => {
    expect(plain(formatYearAmount(2879, { currency: 'EUR', magnitude: 1_000_000_000 }))).toBe('< 0,01 млрд. €');
  });
});

describe('the stored scale', () => {
  afterEach(() => localStorage.clear());

  it('starts at whole units, where every amount reads in full', () => {
    expect(readTodayMagnitude()).toBe(1);
  });

  it('comes back as it was stored', () => {
    storeTodayMagnitude(1_000_000);

    expect(readTodayMagnitude()).toBe(1_000_000);
  });

  it('ignores a value that is not on offer', () => {
    localStorage.setItem('the-budget.today-magnitude', '7');

    expect(readTodayMagnitude()).toBe(1);
  });
});

describe('the source of a row', () => {
  it('names only where the figure stands in the state budget act', () => {
    expect(sourceLabel({ sources: [citation()] })).toBe('чл. 12, ал. 1');
  });

  it('names the law too when it is a different one', () => {
    expect(sourceLabel({ sources: [citation({ article: 1, paragraph: 2 })], lawShort: 'ЗБНЗОК' })).toBe('ЗБНЗОК, чл. 1, ал. 2');
  });

  it('spells out the act, gazette, place, row, column and printed amount', () => {
    expect(plain(fullCitation(citation()))).toBe(
      'Закон за държавния бюджет на Република България за 2026 г., ДВ, бр. 69 от 31.07.2026 г., стр. 14, чл. 12, ал. 1, ред „II. РАЗХОДИ“, колона „Сума“: 2 115 233,2 хил. евро',
    );
  });

  it('places a figure in an annex by the annex, and falls back to where the act starts', () => {
    const source = citation({
      annex: 'Приложение № 2 към чл. 6, ал. 3',
      gazette: { ...citation().gazette, page: null, actPage: 34 },
    });

    expect(plain(fullCitation(source))).toContain('актът започва на стр. 34, Приложение № 2 към чл. 6, ал. 3, ред');
  });

  it('links to the act and to the published law, opened on the page', () => {
    expect(sourceLinks(citation())).toEqual([
      { label: 'Акт в ДВ', href: 'https://dv.example/act' },
      { label: 'PDF на закона', href: 'https://minfin.example/law.pdf#page=14' },
    ]);
  });

  it('links to the gazette issue where the act has no link of its own', () => {
    const source = citation({ gazette: { ...citation().gazette, actUrl: null, issueUrl: 'https://dv.example/issue' } });

    expect(sourceLinks(source).map((link) => link.href)).toEqual([
      'https://dv.example/issue',
      'https://minfin.example/law.pdf#page=14',
    ]);
  });

  it('does not repeat a gazette page that is also the file of the law', () => {
    const source = citation({ fileUrl: 'https://dv.example/act', filePage: 1 });

    expect(sourceLinks(source)).toEqual([{ label: 'Акт в ДВ', href: 'https://dv.example/act' }]);
  });

  it('does not call a file a PDF when it is not one', () => {
    const source = citation({ fileUrl: 'https://lex.example/law.html', filePage: 1 });

    expect(sourceLinks(source).at(-1)).toEqual({ label: 'Текст на закона', href: 'https://lex.example/law.html' });
  });
});
