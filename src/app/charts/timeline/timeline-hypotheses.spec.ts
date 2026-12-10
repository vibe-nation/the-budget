import { describe, expect, it } from 'vitest';

import { buildTimelineOption } from './timeline-chart-option';
import { humanDate, shortDate } from './timeline-format';
import {
  HYPOTHESIS_COLOR,
  attachHypotheses,
  HIGHLIGHT_SERIES_ID,
  buildHighlightLines,
  buildHighlightSegment,
  buildHighlightSegments,
  buildReferenceLine,
  PICKED_REFERENCE_BAND_STYLE,
  PICKED_REFERENCE_STYLE,
  isReferenceSeries,
  REFERENCE_POPOVER_HEIGHT_PX,
  REFERENCE_POPOVER_WIDTH_PX,
  referencePlace,
  referenceNoteOf,
  buildSourceLines,
  buildExtraSegments,
  buildHypothesisBudgets,
  highlightBarIds,
  highlightOf,
  buildHypothesisSeries,
  buildHypothesisVerticalLines,
  holdsAt,
  hypothesesOf,
  hypothesisLegend,
  hypothesisSeries,
  hypothesisRows,
  hypothesisValue,
  pointClaim,
  quoteParts,
  realityLinks,
  linkTime,
  sourceQuote,
  litLines,
  partsBelow,
  sameHighlight,
  oneHypothesis,
  switchedHypothesis,
} from './timeline-hypotheses';
import { attachPlans, chartOfLine, withCompanions } from './timeline-lines';
import { valueAxisRanges } from './timeline-value-axes';
import { DEFAULT_MONEY } from './timeline-money';
import {
  ChartSeries,
  GanttGroup,
  Hypothesis,
  HypothesisPoint,
  PersonEntry,
} from './timeline.model';

const line: ChartSeries = {
  id: 'balance',
  name: 'Салдо',
  unit: 'percent',
  meta: { wholeYear: true, startsOff: true },
  data: [
    { date: '2009-12-31', value: -4.4 },
    { date: '2010-12-31', value: -3.7 },
    { date: '2011-12-31', value: 0.3 },
    { date: '2013-12-31', value: 1.6 },
  ],
};

const surplus = (dates: readonly string[]): Hypothesis => ({
  id: 'surplus',
  statement: 'Винаги излишък',
  chartId: 'balance',
  scope: { role: 'Министър-председател', name: 'Някой' },
  data: dates.map((date) => ({ date, above: 0, daysCovered: 365 })),
});

const at = (point: Partial<HypothesisPoint>): HypothesisPoint => ({
  date: '2009-12-31',
  daysCovered: 365,
  ...point,
});

describe('a hypothesis point', () => {
  it('holds strictly within its bounds, or at its exact value', () => {
    expect(holdsAt(at({ above: 0 }), 0.1)).toBe(true);
    expect(holdsAt(at({ above: 0 }), 0)).toBe(false);
    expect(holdsAt(at({ below: 3 }), 3)).toBe(false);
    expect(holdsAt(at({ above: 0, below: 3 }), 1)).toBe(true);
    expect(holdsAt(at({ value: 2 }), 2)).toBe(true);
    expect(holdsAt(at({ value: 2 }), 2.1)).toBe(false);
  });

  it('would have the line keep its value within the bounds, and stop at the bound it crosses', () => {
    expect(hypothesisValue(at({ above: 0 }), 1.6)).toBe(1.6);
    expect(hypothesisValue(at({ above: 0 }), -4.4)).toBe(0);
    expect(hypothesisValue(at({ below: 3 }), 5)).toBe(3);
  });

  it('gives a value without a reading only when it states one', () => {
    expect(hypothesisValue(at({ above: 0 }), null)).toBeNull();
    expect(hypothesisValue(at({ value: 2 }), null)).toBe(2);
  });

  it('says what it claims in the reader’s units', () => {
    const asIs = (value: number) => value;
    expect(pointClaim(at({ above: 0 }), asIs, '%')).toBe('над 0%');
    expect(pointClaim(at({ below: -3 }), asIs, '%')).toBe('под −3%');
    expect(pointClaim(at({ above: 0, below: 3 }), asIs, '%')).toBe('между 0% и 3%');
    expect(pointClaim(at({ value: 1.5 }), asIs, '%')).toBe('1,5%');
  });
});

describe('a hypothesis series', () => {
  it('reads each point against the line and leaves out a bound with no reading', () => {
    const series = hypothesisSeries(line, surplus(['2009-12-31', '2011-12-31', '2012-12-31']));

    expect(series.data).toEqual([
      { date: '2009-12-31', value: 0 },
      { date: '2011-12-31', value: 0.3 },
    ]);
    expect(series.readings.map(({ actual, holds }) => [actual, holds])).toEqual([
      [-4.4, false],
      [0.3, true],
    ]);
  });

  it('takes the line’s unit and whole-year drawing, but not whether it starts off', () => {
    const series = hypothesisSeries(line, surplus(['2009-12-31']));

    expect(series.unit).toBe('percent');
    expect(series.meta).toEqual({ wholeYear: true });
  });

  it('hangs on the line it names, after the line’s plan', () => {
    const plan: ChartSeries = { ...line, id: 'plan', data: [], meta: { planOf: 'balance' } };
    const [hung, other] = attachHypotheses(attachPlans([line, plan, { ...line, id: 'other' }]), [
      surplus(['2009-12-31']),
    ]);

    expect(hung.hypotheses?.map(({ id }) => id)).toEqual(['hypothesis-surplus']);
    expect(other.hypotheses).toBeUndefined();
    expect(withCompanions([hung]).map(({ id }) => id)).toEqual([
      'balance',
      'plan',
      'hypothesis-surplus',
    ]);
  });
});

describe('a drawn hypothesis', () => {
  const [hung] = attachHypotheses(
    [line],
    [surplus(['2009-12-31', '2010-12-31', '2011-12-31', '2013-12-31'])],
  );
  const series = hung.hypotheses![0];

  it('goes by its own name, so the FactCheck table switches it apart from its line, thin, dashed and red', () => {
    const drawn = buildHypothesisSeries(series) as any;

    expect(drawn).toMatchObject({ id: 'hypothesis-surplus', name: 'hypothesis-surplus' });
    expect(drawn.lineStyle).toMatchObject({ color: '#dc2626', type: 'dashed', width: 1 });
    expect(drawn.itemStyle.color).toBe(HYPOTHESIS_COLOR);
  });

  it('draws nothing of its line when hidden, its series kept for the legend', () => {
    const drawn = buildHypothesisSeries(series) as any;
    const hidden = buildHypothesisSeries({
      ...series,
      hypothesis: { ...series.hypothesis, hideLine: true },
    }) as any;

    expect(drawn.data.length).toBeGreaterThan(0);
    expect(hidden).toMatchObject({ id: drawn.id, name: drawn.name, data: [] });
  });

  it('draws its points alone when asked, no dashed line joining them', () => {
    const drawn = buildHypothesisSeries(series) as any;
    const points = buildHypothesisSeries({
      ...series,
      hypothesis: { ...series.hypothesis, pointsOnly: true },
    }) as any;

    expect(drawn.lineStyle.opacity).toBeUndefined();
    expect(points.lineStyle.opacity).toBe(0);
    expect(points.data).toEqual(drawn.data);
  });

  it('is on in the legend only when the reader has it shown', () => {
    expect(hypothesesOf([hung, line]).map(({ id }) => id)).toEqual(['hypothesis-surplus']);
    expect(hypothesisLegend([hung], new Set())).toEqual({ 'hypothesis-surplus': false });
    expect(hypothesisLegend([hung], new Set(['hypothesis-surplus']))).toEqual({
      'hypothesis-surplus': true,
    });
  });

  it('goes off in the legend with its line, its points and red stretches with it', () => {
    const shown = new Set(['hypothesis-surplus']);

    expect(hypothesisLegend([hung], shown, { balance: false })).toEqual({
      'hypothesis-surplus': false,
    });
    expect(hypothesisLegend([hung], shown, { balance: true })).toEqual({
      'hypothesis-surplus': true,
    });
  });

  it('gives its line when clicked, whose reading the card shows', () => {
    expect(chartOfLine([hung], 'hypothesis-surplus', 'hypothesis-surplus')).toBe(hung);
  });

  it('marks the points the line does not bear out', () => {
    const drawn = buildHypothesisSeries(series) as any;
    const marked = drawn.data.filter(
      (item: any) => item.content && !item.opening && item.symbol === 'emptyCircle',
    );

    expect(marked.map((item: any) => item.content.date)).toEqual(['2009-12-31', '2010-12-31']);
  });

  it('starts each run of years on its first reading and breaks where a year is missing', () => {
    const drawn = buildHypothesisSeries(series) as any;

    expect(drawn.data.map((item: any) => item.value)).toEqual([
      ['2009-12-31', 0],
      ['2010-12-31', 0],
      ['2011-12-31', 0.3],
      ['2013-12-31', null],
      ['2013-12-31', 1.6],
    ]);
  });

  it('draws straight from point to point when the reader asks for lines, from the first reading', () => {
    const drawn = buildHypothesisSeries(series, DEFAULT_MONEY, 'line') as any;

    expect(drawn.step).toBeUndefined();
    expect(drawn.data[0].value).toEqual(['2009-12-31', 0]);
    expect(drawn.data.some((item: any) => item.opening)).toBe(false);
  });

  it('compares the claim with the reading in its tooltip', () => {
    const drawn = buildHypothesisSeries(series) as any;
    const html: string = drawn.tooltip.formatter({ marker: '', data: drawn.data[0] });

    expect(html).toContain('Винаги излишък');
    expect(html).toContain('над 0%');
    expect(html).toContain('−4,4%');
    expect(html).toContain('data-holds="false"');
    expect(html).toContain('Хипотеза · 2009 г.');
    expect(html).toContain('Някой, дни на поста');
    expect(html).toContain('365 от 365');
  });

  it('names its period and its source in the tooltip, for a hypothesis over dates', () => {
    const dated: Hypothesis = {
      ...surplus(['2009-12-31']),
      scope: { from: '1997-01-01', to: '2021-12-31' },
      sources: [
        {
          name: 'Предаване',
          author: 'Някой Някоев',
          media: 'bTV',
          date: '2025-02-07',
          link: ['https://example.org/v'],
        },
      ],
    };
    const [withDated] = attachHypotheses([line], [dated]);
    const drawn = buildHypothesisSeries(withDated.hypotheses![0]) as any;
    const html: string = drawn.tooltip.formatter({ marker: '', data: drawn.data[0] });

    expect(html).toContain('Дни в периода');
    expect(html).toContain(`Източник: Някой Някоев, bTV, ${humanDate('2025-02-07')}`);
  });

  it('quotes its first source in the tooltip, with the locator apart', () => {
    const quoted: Hypothesis = {
      ...surplus(['2009-12-31']),
      sources: [
        { name: 'Видео' },
        { name: 'Предаване', quote: 'Бюджетът е на излишък. [„Предаване“, 4:23–4:31]' },
        { name: 'Статия', quote: 'Друго.' },
      ],
    };
    const [withQuote] = attachHypotheses([line], [quoted]);
    const drawn = buildHypothesisSeries(withQuote.hypotheses![0]) as any;
    const html: string = drawn.tooltip.formatter({ marker: '', data: drawn.data[0] });

    expect(sourceQuote(quoted)).toEqual({
      text: 'Бюджетът е на излишък.',
      locator: '„Предаване“, 4:23–4:31',
    });
    expect(sourceQuote({ ...quoted, sources: [{ name: 'С', quote: 'Без място.' }] })).toEqual({
      text: 'Без място.',
      locator: null,
    });
    expect(sourceQuote(surplus([]))).toBeNull();
    expect(html).toContain('„Бюджетът е на излишък.“');
    expect(html).toContain('[„Предаване“, 4:23–4:31]');
    expect(html).not.toContain('Друго.');
  });

  it('reads the moment a video link opens at', () => {
    expect(linkTime('https://www.youtube.com/watch?v=x&t=263s')).toBe('4:23');
    expect(linkTime('https://youtu.be/x?t=65')).toBe('1:05');
    expect(linkTime('https://example.org/a')).toBeNull();
  });

  it('is drawn right after its line in the chart option', () => {
    const row: GanttGroup = {
      name: 'Ред',
      items: [{ name: 'а', value: ['2000-01-01', '2001-01-01'] }],
    };
    const option = buildTimelineOption([row], [row], [hung]) as any;
    const ids = option.series.map((entry: any) => entry.id);

    expect(ids.indexOf('hypothesis-surplus')).toBe(ids.indexOf('balance') + 1);
  });

  it('widens its axis when it states a value past the line’s', () => {
    const exact: Hypothesis = {
      ...surplus([]),
      data: [{ date: '2010-12-31', value: 9, daysCovered: 365 }],
    };
    const [withExact] = attachHypotheses([line], [exact]);
    const window = { from: Date.parse('2008-01-01'), to: Date.parse('2015-01-01') };

    const on = { 'hypothesis-surplus': true };

    expect(
      valueAxisRanges([withExact], DEFAULT_MONEY, on, window).percent!.max,
    ).toBeGreaterThanOrEqual(9);
    expect(valueAxisRanges([withExact], DEFAULT_MONEY, {}, window).percent!.max).toBeLessThan(9);
    expect(valueAxisRanges([line], DEFAULT_MONEY, on, window).percent!.max).toBeLessThan(9);
  });

  it('sets its axis on its own when its line is off', () => {
    const exact: Hypothesis = {
      ...surplus([]),
      data: [{ date: '2010-12-31', value: 9, daysCovered: 365 }],
    };
    const [withExact] = attachHypotheses([line], [exact]);
    const window = { from: Date.parse('2008-01-01'), to: Date.parse('2015-01-01') };
    const ranges = valueAxisRanges(
      [withExact],
      DEFAULT_MONEY,
      { balance: false, 'hypothesis-surplus': true },
      window,
    );

    expect(ranges.percent!.max).toBeGreaterThanOrEqual(9);
    expect(ranges.percent!.min).toBe(0);
  });
});

describe('one hypothesis at a time', () => {
  it('shows a hypothesis switched on alone', () => {
    expect(switchedHypothesis(new Set(['a']), 'b')).toEqual(new Set(['b']));
    expect(switchedHypothesis(new Set(), 'b')).toEqual(new Set(['b']));
  });

  it('shows none once the one shown is switched off', () => {
    expect(switchedHypothesis(new Set(['b']), 'b')).toEqual(new Set());
  });

  it('keeps the first in table order of a stored set or an address that names more', () => {
    expect(oneHypothesis(new Set(['c', 'b']), ['a', 'b', 'c'])).toEqual(new Set(['b']));
  });

  it('keeps none of those no longer on offer', () => {
    expect(oneHypothesis(new Set(['gone']), ['a'])).toEqual(new Set());
  });
});

describe('the FactCheck table', () => {
  const later: Hypothesis = {
    ...surplus(['2011-12-31']),
    id: 'later',
    statement: 'Излишък след 2010',
  };
  const [chart] = attachHypotheses([line], [surplus(['2009-12-31']), later]);

  it('has a row for every hypothesis, marked whether it is switched on', () => {
    expect(
      hypothesisRows([chart], new Set(['hypothesis-later'])).map(({ id, shown }) => [id, shown]),
    ).toEqual([
      ['hypothesis-surplus', false],
      ['hypothesis-later', true],
    ]);
  });

  it('names who made the statement and when, once for sources that share them', () => {
    const sourced: Hypothesis = {
      ...surplus(['2009-12-31']),
      sources: [
        {
          name: 'Видео',
          author: 'Автор',
          media: 'bTV',
          date: '2025-02-07',
          link: ['https://example.org/v?t=263s'],
        },
        {
          name: 'Статия',
          author: 'Автор',
          media: 'bTV Новините',
          date: '2025-02-07',
          link: ['https://example.org/a'],
        },
      ],
    };
    const [withSources] = attachHypotheses([line], [sourced]);
    const [row] = hypothesisRows([withSources], new Set(['hypothesis-surplus']));
    const [bare] = hypothesisRows([chart], new Set(['hypothesis-surplus']));

    expect(row.statement).toBe('Винаги излишък');
    expect(row.author).toBe('Автор');
    expect(row.date).toBe(shortDate('2025-02-07'));
    expect(row.links).toEqual([
      { label: '4:23', url: 'https://example.org/v?t=263s', title: 'Автор, bTV, 4:23' },
      { label: '', url: 'https://example.org/a', title: 'Автор, bTV Новините' },
    ]);
    expect(bare.description).toEqual([]);
    expect([bare.author, bare.date]).toEqual(['', '']);
  });

  it('lists the newest statement first, by the day it was first made, the undated last', () => {
    const said = (id: string, ...dates: string[]): Hypothesis => ({
      ...surplus(['2009-12-31']),
      id,
      sources: dates.map((date) => ({ name: id, date })),
    });
    const charts = attachHypotheses(
      [line],
      [
        said('old', '2022-10-25'),
        said('undated'),
        said('new', '2026-06-14'),
        said('mid', '2025-02-07', '2027-01-01'),
      ],
    );

    expect(hypothesisRows(charts, new Set()).map(({ id }) => id)).toEqual([
      'hypothesis-new',
      'hypothesis-mid',
      'hypothesis-old',
      'hypothesis-undated',
    ]);
  });

  it('links an address once, however many of its sources share it', () => {
    const shared: Hypothesis = {
      ...surplus(['2009-12-31']),
      sources: [
        { name: 'Статия', author: 'Първи', media: 'БНТ', link: ['https://example.org/a'] },
        { name: 'Статия', author: 'Втори', media: 'БНТ', link: ['https://example.org/a'] },
        { name: 'Без връзка', author: 'Трети' },
      ],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [shared]), new Set());

    expect(row.links).toEqual([
      { label: '', url: 'https://example.org/a', title: 'Първи, БНТ; Втори, БНТ' },
    ]);
  });

  it('takes the statement’s own author over the people its sources quote', () => {
    const answered: Hypothesis = {
      ...surplus(['2009-12-31']),
      author: 'Петкова',
      sources: [
        { name: 'Брифинг', author: 'Василев' },
        { name: 'Брифинг', author: 'Петкова' },
      ],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [answered]), new Set());

    expect(row.author).toBe('Петкова');
  });

  it('leaves a note with no text out of the list but lights it from the reality', () => {
    const retold: Hypothesis = {
      ...surplus(['2009-12-31']),
      reality: 'Първо. Второ.',
      highlights: [{ text: 'Бележка', realityTrigger: 'Първо.' }, { realityTrigger: 'Второ.' }],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [retold]), new Set());

    expect(row.highlights.map(({ index, text }) => [index, text])).toEqual([[0, 'Бележка']]);
    expect(row.reality.map(({ text, highlight }) => [text, highlight])).toEqual([
      ['Първо.', 0],
      [' ', null],
      ['Второ.', 1],
    ]);
  });

  it('lights a listed note while a hidden note with its trigger is lit', () => {
    const shared: Hypothesis = {
      ...surplus(['2009-12-31']),
      highlights: [
        { text: 'Бележка', trigger: 'Тенденцията' },
        { trigger: 'Тенденцията', realityTrigger: 'Първо.' },
      ],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [shared]), new Set());

    expect(row.highlights).toEqual([
      expect.objectContaining({ index: 0, text: 'Бележка', sharedWith: [1] }),
    ]);
  });

  it('lights each reality part of a split note while the note itself is lit', () => {
    const split: Hypothesis = {
      ...surplus(['2009-12-31']),
      reality: 'Първо. Второ.',
      highlights: [
        { text: 'Бележка', trigger: 'Тенденцията' },
        { trigger: 'Тенденцията', realityTrigger: 'Първо.' },
        { trigger: 'Тенденцията', realityTrigger: 'Второ.' },
      ],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [split]), new Set());

    expect(row.reality).toEqual([
      { text: 'Първо.', highlight: 1, sharedWith: [0] },
      { text: ' ', highlight: null },
      { text: 'Второ.', highlight: 2, sharedWith: [0] },
    ]);
  });

  it('lists everyone who said it, in their own words, from the sources that quote them', () => {
    const said: Hypothesis = {
      ...surplus(['2009-12-31']),
      sources: [
        {
          name: 'Видео',
          author: 'Първи',
          media: 'bTV',
          date: '2025-02-07',
          link: ['https://example.org/v?t=263s'],
          quote: 'Винаги излишък. [bTV, 4:23]',
        },
        { name: 'Без цитат', author: 'Никой' },
        {
          name: 'Друго видео',
          author: 'Втори',
          media: 'Канал 3',
          quote: 'Почти без дефицит.',
          highlight: { bars: [] },
        },
      ],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [said]), new Set());

    expect(row.author).toBe('Първи, Никой, Втори');
    expect(row.sayings).toEqual([
      {
        author: 'Първи',
        portrait: { name: 'Първи', photo: null, credit: null, initials: 'П' },
        text: 'Винаги излишък.',
        parts: [{ text: 'Винаги излишък.', highlight: null }],
        where: `bTV, ${humanDate('2025-02-07')}`,
        url: 'https://example.org/v?t=263s',
        time: '4:23',
        highlight: null,
      },
      {
        author: 'Втори',
        portrait: { name: 'Втори', photo: null, credit: null, initials: 'В' },
        text: 'Почти без дефицит.',
        parts: [{ text: 'Почти без дефицит.', highlight: null }],
        where: 'Канал 3',
        url: null,
        time: null,
        highlight: 2,
      },
    ]);
  });

  it("links a quote part to its notes' video moments, a note without text of its own too", () => {
    const said: Hypothesis = {
      ...surplus(['2009-12-31']),
      sources: [{ name: 'Видео', author: 'Първи', quote: 'Винаги излишък. И дългът расте.' }],
      highlights: [
        {
          text: 'Излишък',
          trigger: 'Винаги излишък.',
          sources: [{ name: 'Видео', link: ['https://example.org/v?t=263s'] }],
        },
        {
          trigger: 'И дългът расте.',
          sources: [{ name: 'Видео', link: ['https://example.org/v?t=293s'] }],
        },
      ],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [said]), new Set());

    expect(row.highlights.map(({ index }) => index)).toEqual([0]);
    expect(
      row.sayings[0].parts.map(({ text, links = [] }) => [text, links.map(({ url }) => url)]),
    ).toEqual([
      ['Винаги излишък.', ['https://example.org/v?t=263s']],
      [' ', []],
      ['И дългът расте.', ['https://example.org/v?t=293s']],
    ]);
  });

  it('gives the speakers their portraits from persons.json, matched on the whole name', () => {
    const persons: PersonEntry[] = [
      {
        name: 'Теменужка Петкова',
        photo: 'persons/temenuzhka-petkova.jpg',
        photoSource: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
        photoCredit: 'Министерски съвет на Република България, CC BY 4.0',
      },
    ];
    const answered: Hypothesis = {
      ...surplus(['2009-12-31']),
      author: 'Теменужка Петкова',
      sources: [
        { name: 'Видео', author: 'Теменужка Петкова', quote: 'Дефицитът е малък.' },
        { name: 'Друго', author: 'Людмила Петкова', quote: 'Резервът е 6 млрд.' },
      ],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [answered]), new Set(), persons);

    expect(row.portraits.map(({ name, photo }) => [name, photo])).toEqual([
      ['Теменужка Петкова', 'persons/temenuzhka-petkova.jpg'],
    ]);
    expect(row.sayings.map(({ portrait }) => portrait?.photo ?? null)).toEqual([
      'persons/temenuzhka-petkova.jpg',
      null,
    ]);
  });

  it('has no portrait for a statement or a source that names no one', () => {
    const unnamed: Hypothesis = {
      ...surplus(['2009-12-31']),
      sources: [{ name: 'Статия', media: 'bTV', quote: 'Без автор.' }],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [unnamed]), new Set());

    expect(row.author).toBe('');
    expect(row.portraits).toEqual([]);
    expect(row.sayings[0].portrait).toBeNull();
  });
});

describe('realityLinks', () => {
  it('links each reality source with a link as „източник“, titled by its name over its medium', () => {
    expect(
      realityLinks({
        realitySources: [
          { name: 'Дефицит (Евростат)', media: 'Евростат', link: ['https://example.org/view'] },
          { name: 'Без връзка' },
        ],
      }),
    ).toEqual([
      { label: 'източник', url: 'https://example.org/view', title: 'Дефицит (Евростат)\nЕвростат' },
    ]);
    expect(realityLinks({})).toEqual([]);
  });

  it('links a line of the chart by its id, titled by its name, to its first source', () => {
    const chart = {
      id: 'government-debt-eur',
      name: 'Държавен дълг',
      unit: 'EUR',
      sources: [
        {
          name: { en: 'Debt', bg: 'Дълг' },
          dataset_id: 'GOV_10DD_EDPT1',
          url: ['https://example.org/bookmark'],
        },
      ],
      data: [],
    } as const satisfies ChartSeries;
    expect(
      realityLinks(
        { realitySources: [{ chartId: 'government-debt-eur' }, { chartId: 'missing' }] },
        [chart],
      ),
    ).toEqual([{ label: 'източник', url: 'https://example.org/bookmark', title: 'Държавен дълг' }]);
  });
});

describe('quoteParts', () => {
  it('lets later notes with the same trigger share its words', () => {
    expect(
      quoteParts('Едно. Две.', [{ trigger: 'Две.' }, { trigger: 'Две.' }, { trigger: 'Две.' }]),
    ).toEqual([
      { text: 'Едно. ', highlight: null },
      { text: 'Две.', highlight: 0, sharedWith: [1, 2] },
    ]);
  });

  const quote = 'Бяхме на излишък. Малко минахме към дефицит. Това е истината.';

  it('keeps a quote without triggers whole', () => {
    expect(quoteParts(quote)).toEqual([{ text: quote, highlight: null }]);
    expect(quoteParts('', [{}])).toEqual([{ text: '', highlight: null }]);
  });

  it('cuts the quote at each trigger, in the quote’s order, and joins back into it', () => {
    const parts = quoteParts(quote, [
      { trigger: 'Това е истината.' },
      {},
      { trigger: 'Малко минахме към дефицит.' },
    ]);

    expect(parts).toEqual([
      { text: 'Бяхме на излишък. ', highlight: null },
      { text: 'Малко минахме към дефицит.', highlight: 2 },
      { text: ' ', highlight: null },
      { text: 'Това е истината.', highlight: 0 },
    ]);
    expect(parts.map(({ text }) => text).join('')).toBe(quote);
  });

  it('leaves out a trigger the quote lacks and one overlapping an earlier one', () => {
    expect(
      quoteParts(quote, [
        { trigger: 'Бяхме на излишък.' },
        { trigger: 'излишък. Малко' },
        { trigger: 'Никога не е казано.' },
      ]),
    ).toEqual([
      { text: 'Бяхме на излишък.', highlight: 0 },
      { text: ' Малко минахме към дефицит. Това е истината.', highlight: null },
    ]);
  });
});

describe('a hypothesis’ quotes and its notes’ triggers', () => {
  it('cuts each quote at the triggers it holds, unless the quote lights the chart itself', () => {
    const said: Hypothesis = {
      ...surplus(['2009-12-31']),
      sources: [
        { name: 'Видео', quote: 'Бяхме на излишък. После дефицит. [Канал 3, 10:14]' },
        { name: 'Друго', quote: 'После дефицит.', highlight: { bars: [] } },
      ],
      highlights: [
        { text: 'Излишъкът', trigger: 'Бяхме на излишък.' },
        { text: 'Дефицитът', trigger: 'После дефицит.' },
      ],
    };
    const [row] = hypothesisRows(attachHypotheses([line], [said]), new Set());

    expect(row.sayings.map(({ parts }) => parts)).toEqual([
      [
        { text: 'Бяхме на излишък.', highlight: 0 },
        { text: ' ', highlight: null },
        { text: 'После дефицит.', highlight: 1 },
      ],
      [{ text: 'После дефицит.', highlight: null }],
    ]);
  });
});

describe('a hypothesis’ vertical lines', () => {
  const marked: Hypothesis = {
    ...surplus(['2010-12-31']),
    verticalLines: [
      { date: '2010-01-01', label: 'Първи бюджет', budgetYear: 2010, edge: 'start' },
      { date: '2013-12-31', label: 'Последен бюджет', budgetYear: 2013, edge: 'end' },
    ],
  };

  it('draws none for a hypothesis without them', () => {
    const [chart] = attachHypotheses([line], [surplus(['2010-12-31'])]);
    expect(buildHypothesisVerticalLines(hypothesesOf([chart])[0])).toEqual([]);
  });

  it('marks its days across both grids, switched by the hypothesis’ own legend entry', () => {
    const [chart] = attachHypotheses([line], [marked]);
    const series = buildHypothesisVerticalLines(hypothesesOf([chart])[0]);

    expect(series.map(({ name, xAxisIndex }) => [name, xAxisIndex])).toEqual([
      ['hypothesis-surplus', 0],
      ['hypothesis-surplus', 1],
    ]);
    expect(series[1].markLine.data.map(({ name, xAxis }) => [name, xAxis])).toEqual([
      ['Първи бюджет', Date.UTC(2010, 0, 1)],
      ['Последен бюджет', Date.UTC(2013, 11, 31)],
    ]);
    expect(series[1].markLine.lineStyle).toEqual({ color: '#000000', type: 'solid', width: 1 });
    /* Named in the line grid only: over the bars a label would cover them. */
    expect(series.map(({ markLine }) => markLine.label.show)).toEqual([false, true]);
    /* Only seen: nothing to hover. */
    expect(series.every(({ markLine }) => markLine.silent && !('tooltip' in markLine))).toBe(true);
  });

  it('marks the day each source was published, once per day, clickable for its card', () => {
    const sourced: Hypothesis = {
      ...surplus(['2010-12-31']),
      sources: [
        { name: 'Видео', author: 'А', date: '2022-10-25', quote: 'Казано.' },
        { name: 'Статия', author: 'Б', date: '2022-10-25' },
        { name: 'Без дата' },
      ],
    };
    const [chart] = attachHypotheses([line], [sourced]);
    const series = buildHypothesisVerticalLines(hypothesesOf([chart])[0]);
    const said = series.filter(({ id }) => id.includes(':sources:'));

    expect(said.map(({ name, xAxisIndex }) => [name, xAxisIndex])).toEqual([
      ['hypothesis-surplus', 0],
      ['hypothesis-surplus', 1],
    ]);
    const [mark] = said[1].markLine.data as any[];
    expect([mark.name, mark.xAxis]).toEqual([
      `Изказване, ${shortDate('2022-10-25')}`,
      Date.UTC(2022, 9, 25),
    ]);
    expect(mark.content).toMatchObject({
      id: 'hypothesis-surplus|source|2022-10-25',
      group: 'Изказване',
      name: 'Видео',
      description: sourced.statement,
      from: Date.UTC(2022, 9, 25),
      to: Date.UTC(2022, 9, 25),
    });
    expect(mark.content.sources.map(({ name }: any) => name)).toEqual(['Видео', 'Статия']);
    /* Clicked in the line grid, only seen over the bars, as an event's day line is. */
    expect(said.map(({ markLine }) => markLine.silent)).toEqual([true, false]);
    expect(said[1].markLine.lineStyle).toEqual({ color: '#6b7280', type: 'dashed', width: 2 });
    expect((said[1].markLine as any).tooltip.formatter({ data: mark })).toContain('Видео');
  });

  it('keeps its own days only seen', () => {
    const [chart] = attachHypotheses([line], [marked]);
    const series = buildHypothesisVerticalLines(hypothesesOf([chart])[0]);

    expect(series.some(({ id }) => id.includes(':sources:'))).toBe(false);
    expect(series.every(({ markLine }) => markLine.silent)).toBe(true);
  });

  it('is part of the chart option', () => {
    const [chart] = attachHypotheses([line], [marked]);
    const row: GanttGroup = {
      name: 'Ред',
      items: [{ name: 'а', value: ['2000-01-01', '2001-01-01'] }],
    };
    const option = buildTimelineOption([row], [row], [chart]) as any;
    const ids = option.series.map((entry: any) => entry.id);

    expect(ids).toContain('hypothesis-surplus:lines:0');
    expect(ids).toContain('hypothesis-surplus:lines:1');
  });
});

describe('the budgets a hypothesis shades', () => {
  it('shades none without budgets', () => {
    const [hung] = attachHypotheses([line], [surplus(['2009-12-31'])]);
    expect(buildHypothesisBudgets(hung.hypotheses![0])).toEqual([]);
  });

  it('shades each budget in both grids, by the hypothesis’ name, through its last day', () => {
    const shaded: Hypothesis = {
      ...surplus(['2009-12-31']),
      budgets: [{ budgetYear: 2009, from: '2009-01-01', to: '2009-12-31', label: 'Бюджет 2009' }],
    };
    const [hung] = attachHypotheses([line], [shaded]);
    const drawn = buildHypothesisBudgets(hung.hypotheses![0]) as any[];

    expect(drawn.map(({ name, xAxisIndex }) => [name, xAxisIndex])).toEqual([
      ['hypothesis-surplus', 0],
      ['hypothesis-surplus', 1],
    ]);
    expect(drawn[1].markArea.data).toEqual([
      [{ name: 'Бюджет 2009', xAxis: Date.UTC(2009, 0, 1) }, { xAxis: Date.UTC(2010, 0, 1) }],
    ]);
  });
});

describe('a highlight under a hypothesis', () => {
  const noted: Hypothesis = {
    ...surplus(['2009-12-31']),
    highlights: [
      {
        text: 'Бюджет 2010',
        bars: [
          { row: 'Бюджет в сила', name: '2010', from: '2010-01-01' },
          { row: 'Министър-председател', name: 'Някой', from: '2009-07-27' },
        ],
        segment: { from: '2009-12-31', to: '2010-12-31' },
      },
      { text: 'Само текст' },
    ],
    sources: [
      { name: 'Без бележка', quote: 'Друго.' },
      {
        name: 'Видео',
        quote: 'Бяхме на излишък.',
        highlight: { bars: [{ row: 'Бюджет в сила', name: '2011', from: '2011-01-01' }] },
      },
    ],
  };
  const charts = attachHypotheses([line], [noted]);

  it('is read on its own line and its others, or on its others alone', () => {
    const found = highlightOf(charts, { hypothesis: 'hypothesis-surplus', index: 0 })!;
    const debt = { ...line, id: 'debt' };

    expect(litLines({ ...found, also: [debt] }).map(({ id }) => id)).toEqual(['balance', 'debt']);
    expect(
      litLines({ ...found, highlight: { ...found.highlight, ownLine: false }, also: [debt] }).map(
        ({ id }) => id,
      ),
    ).toEqual(['debt']);
  });

  it('is found from a quote that lights the chart, by its source’s place', () => {
    const ref = { hypothesis: 'hypothesis-surplus', index: 1, saying: true };
    const found = highlightOf(charts, ref);

    expect(found?.chart.id).toBe('balance');
    expect(found?.highlight.text).toBe('Бяхме на излишък.');
    expect(highlightBarIds(found!.highlight)).toEqual(['Бюджет в сила|2011|2011-01-01']);
    expect(highlightOf(charts, { ...ref, index: 0 })).toBeNull();
    expect(sameHighlight(ref, { ...ref, saying: false })).toBe(false);
    expect(sameHighlight(ref, { ...ref })).toBe(true);
  });

  it('is found by its hypothesis and place, with the line it is read against', () => {
    const found = highlightOf(charts, { hypothesis: 'hypothesis-surplus', index: 0 });

    expect(found?.chart.id).toBe('balance');
    expect(found?.highlight.text).toBe('Бюджет 2010');
    expect(highlightOf(charts, { hypothesis: 'hypothesis-surplus', index: 5 })).toBeNull();
    expect(highlightOf(charts, null)).toBeNull();
  });

  it('names its bars by the ids the gantt gives them, in its order', () => {
    expect(highlightBarIds(noted.highlights![0])).toEqual([
      'Бюджет в сила|2010|2010-01-01',
      'Министър-председател|Някой|2009-07-27',
    ]);
    expect(highlightBarIds(noted.highlights![1])).toEqual([]);
  });

  it('draws out the line’s readings from the segment’s first to its last', () => {
    const { highlight, chart } = highlightOf(charts, {
      hypothesis: 'hypothesis-surplus',
      index: 0,
    })!;
    const drawn = buildHighlightSegment(chart, highlight, DEFAULT_MONEY, 'line') as any;

    expect(drawn.id).toBe(HIGHLIGHT_SERIES_ID);
    expect(drawn.name).toBe('balance');
    expect(drawn.data.map((item: any) => item.value)).toEqual([
      ['2009-12-31', -4.4],
      ['2010-12-31', -3.7],
    ]);
    expect(drawn.step).toBe(false);
  });

  it('joins the segment’s ends with a black dashed line that tells the change on hover', () => {
    const { highlight, chart } = highlightOf(charts, {
      hypothesis: 'hypothesis-surplus',
      index: 0,
    })!;
    const plain = buildReferenceLine(chart, highlight) as any;
    const drawn = buildReferenceLine(chart, {
      ...highlight,
      referenceLines: [{ chartId: 'balance', text: 'Дефицитът намалява с 0,7%.' }],
    }) as any;

    expect(plain.markLine.data).toEqual([]);
    expect(drawn.name).toBe('balance');
    const [[start, end]] = drawn.markLine.data;
    expect([start.coord, end.coord]).toEqual([
      ['2009-12-31', -4.4],
      ['2010-12-31', -3.7],
    ]);
    expect(drawn.markLine).toMatchObject({
      silent: false,
      label: { show: false },
      lineStyle: { color: '#000000', type: 'dashed' },
    });
    const tip = drawn.markLine.tooltip.formatter({ data: drawn.markLine.data[0][0] });
    expect(tip).toContain('Разлика');
    expect(tip).toContain('+0,7%');
    expect(tip).toContain(shortDate('2009-12-31'));
    expect(tip).toContain('Дефицитът намалява с 0,7%.');
    expect(buildReferenceLine(null, null).markLine.data).toEqual([]);
  });

  it('draws one dashed line per reference over its own days, each with its own tip', () => {
    const { highlight, chart } = highlightOf(charts, {
      hypothesis: 'hypothesis-surplus',
      index: 0,
    })!;
    const drawn = buildReferenceLine(chart, {
      ...highlight,
      referenceLines: [
        { chartId: 'balance', text: 'Първа.' },
        { chartId: 'balance', text: 'Втора.', from: '2009-12-31', to: '2010-12-31' },
      ],
    }) as any;

    expect(drawn.markLine.data).toHaveLength(2);
    const tip = (index: number) =>
      drawn.markLine.tooltip.formatter({ data: drawn.markLine.data[index][0] });
    expect(tip(0)).toContain('Първа.');
    expect(tip(1)).toContain('Втора.');
  });

  it('tells each dashed line by its own index, as ECharts drops one out of the zoom', () => {
    const { highlight, chart } = highlightOf(charts, {
      hypothesis: 'hypothesis-surplus',
      index: 0,
    })!;
    const drawn = buildReferenceLine(chart, {
      ...highlight,
      referenceLines: [
        { chartId: 'balance', text: 'Първа.' },
        { chartId: 'balance', text: 'Втора.' },
      ],
    }) as any;

    expect(drawn.markLine.data.map(([start]: any) => start.refIndex)).toEqual([0, 1]);
    /* The first left out by the zoom: the second still tells its own. */
    expect(drawn.markLine.tooltip.formatter({ dataIndex: 0, data: { refIndex: 1 } })).toContain(
      'Втора.',
    );
  });

  it('draws out the picked dashed line and leaves the others as they are', () => {
    const { highlight, chart } = highlightOf(charts, {
      hypothesis: 'hypothesis-surplus',
      index: 0,
    })!;
    const lit = {
      ...highlight,
      referenceLines: [
        { chartId: 'balance', text: 'Първа.' },
        { chartId: 'balance', text: 'Втора.' },
      ],
    };
    const drawn = buildReferenceLine(chart, lit, undefined, undefined, 1) as any;

    const [band, first, second] = drawn.markLine.data.map(([start]: any) => start);
    expect(drawn.markLine.data).toHaveLength(3);
    /* The band first, under the lines, and over the picked one's ends. */
    expect(band).toMatchObject({ refIndex: 1, lineStyle: PICKED_REFERENCE_BAND_STYLE });
    expect(drawn.markLine.data[0].map(({ coord }: any) => coord)).toEqual(
      drawn.markLine.data[2].map(({ coord }: any) => coord),
    );
    expect(first.lineStyle).toBeUndefined();
    expect(first.tooltip).toBeUndefined();
    /* Its popover is open: no tooltip to say it twice. */
    expect([band.tooltip, second.tooltip]).toEqual([{ show: false }, { show: false }]);
    expect(second).toMatchObject({
      refIndex: 1,
      lineStyle: PICKED_REFERENCE_STYLE,
      emphasis: { lineStyle: PICKED_REFERENCE_STYLE },
    });
    expect(buildReferenceLine(chart, lit).markLine.data).toHaveLength(2);
  });

  it('gives a picked dashed line its note: both ends, the change and the text', () => {
    const found = highlightOf(charts, { hypothesis: 'hypothesis-surplus', index: 0 })!;
    const lit = {
      ...found,
      highlight: {
        ...found.highlight,
        referenceLines: [{ chartId: 'balance', text: 'Дефицитът намалява с 0,7%.' }],
      },
    };
    const note = referenceNoteOf(lit, { seriesId: `${HIGHLIGHT_SERIES_ID}:reference`, index: 0 });

    expect(note).toEqual({
      from: { date: '2009-12-31', value: -4.4 },
      to: { date: '2010-12-31', value: -3.7 },
      change: '+0,7%',
      fromText: '−4,4%',
      toText: '−3,7%',
      unit: '',
      text: 'Дефицитът намалява с 0,7%.',
    });
    expect(
      referenceNoteOf(lit, { seriesId: `${HIGHLIGHT_SERIES_ID}:reference`, index: 1 }),
    ).toBeNull();
    expect(
      referenceNoteOf(lit, { seriesId: `${HIGHLIGHT_SERIES_ID}:debt:reference`, index: 0 }),
    ).toBeNull();
    expect(
      referenceNoteOf(null, { seriesId: `${HIGHLIGHT_SERIES_ID}:reference`, index: 0 }),
    ).toBeNull();
    expect(isReferenceSeries(`${HIGHLIGHT_SERIES_ID}:reference`)).toBe(true);
    expect(isReferenceSeries(`${HIGHLIGHT_SERIES_ID}:debt:reference`)).toBe(true);
    expect(isReferenceSeries(HIGHLIGHT_SERIES_ID)).toBe(false);
    expect(isReferenceSeries('balance')).toBe(false);
  });

  it('tells a money line’s dashed line in the reader’s currency, its text too', () => {
    const debt: ChartSeries = {
      id: 'debt-eur',
      name: 'Дълг',
      unit: 'EUR',
      data: [
        { date: '2009-12-31', value: 12_300_000_000 },
        { date: '2010-12-31', value: 17_000_000_000 },
      ],
    };
    const lit = {
      ...highlightOf(charts, { hypothesis: 'hypothesis-surplus', index: 0 })!,
      chart: debt,
      highlight: {
        ...noted.highlights![0],
        referenceLines: [{ chartId: 'debt-eur', text: 'Расте с {change}: от {from} до {to}.' }],
      },
    };
    const pick = { seriesId: `${HIGHLIGHT_SERIES_ID}:reference`, index: 0 };

    expect(referenceNoteOf(lit, pick, DEFAULT_MONEY)).toMatchObject({
      change: '+4,7',
      fromText: '12,3',
      toText: '17,0',
      unit: ' млрд. евро',
      text: 'Расте с 4,7 млрд. евро: от 12,3 млрд. евро до 17,0 млрд. евро.',
    });
    expect(referenceNoteOf(lit, pick, { currency: 'BGN', magnitude: 1_000_000_000 })?.text).toBe(
      'Расте с 9,2 млрд. лева: от 24,1 млрд. лева до 33,2 млрд. лева.',
    );
  });

  it('opens a dashed line’s popover beside it, on the side with more room', () => {
    const grid = { x: 300, width: 700 };
    const chart = { width: 1100, height: 800 };
    /* Near the right: left of its first end, level with it. */
    expect(referencePlace([840, 400], [880, 600], grid, chart)).toEqual({
      x: 828,
      y: 400,
      side: 'left',
    });
    /* Near the left: right of its last end. */
    expect(referencePlace([320, 400], [360, 600], grid, chart)).toEqual({
      x: 372,
      y: 600,
      side: 'right',
    });
    /* Held inside the chart, up and down and to the sides. */
    expect(referencePlace([310, 10], [990, 790], grid, chart)).toEqual({
      x: REFERENCE_POPOVER_WIDTH_PX,
      y: REFERENCE_POPOVER_HEIGHT_PX / 2,
      side: 'left',
    });
    expect(referencePlace([305, 10], [900, 790], { x: 300, width: 680 }, chart)).toEqual({
      x: chart.width - REFERENCE_POPOVER_WIDTH_PX,
      y: chart.height - REFERENCE_POPOVER_HEIGHT_PX / 2,
      side: 'right',
    });
  });

  it('draws out only the years under a stepped segment’s bound, each run opening unmarked', () => {
    const points = [
      { date: '2010-12-31', value: -3.7 },
      { date: '2011-12-31', value: -1.7 },
      { date: '2012-12-31', value: -0.8 },
      { date: '2013-12-31', value: 0.3 },
      { date: '2014-12-31', value: -3.8 },
    ];
    expect(partsBelow(points, 0, true)).toEqual([
      { date: '2010-12-31', value: -1.7, opening: true },
      points[1],
      points[2],
      null,
      { date: '2013-12-31', value: -3.8, opening: true },
      points[4],
    ]);
  });

  it('cuts a plain line where it crosses a segment’s bound', () => {
    const points = [
      { date: '2010-01-01', value: -2 },
      { date: '2010-01-05', value: 2 },
      { date: '2010-01-09', value: -2 },
    ];
    expect(partsBelow(points, 0, false)).toEqual([
      points[0],
      { date: '2010-01-03', value: 0, opening: true },
      null,
      { date: '2010-01-07', value: 0, opening: true },
      points[2],
    ]);
  });

  it('draws a bounded hypothesis segment with gaps between its runs', () => {
    const drawn = buildHighlightSegment(
      line,
      { text: '', segment: { from: '0000-01-01', to: '9999-12-31', below: -1e9 } },
      DEFAULT_MONEY,
      'line',
    ) as any;
    expect(drawn.data).toEqual([]);
  });

  it('marks only the readings of a dotted segment', () => {
    const segment = { from: '0000-01-01', to: '9999-12-31' };
    const lined = buildHighlightSegment(line, { text: '', segment }) as any;
    const dotted = buildHighlightSegment(line, {
      text: '',
      segment: { ...segment, dots: true },
    }) as any;
    expect(lined.lineStyle.opacity).toBeGreaterThan(0);
    expect(dotted.lineStyle.opacity).toBe(0);
    expect(dotted.data).toEqual(lined.data);
  });

  it('leaves the readings a segment excepts unmarked', () => {
    const segment = { from: '0000-01-01', to: '9999-12-31' };
    const all = buildHighlightSegment(line, { text: '', segment }) as any;
    const [first] = all.data;
    const some = buildHighlightSegment(line, {
      text: '',
      segment: { ...segment, except: [first.value[0]] },
    }) as any;
    expect(some.data[0]).toEqual({ value: [null, null] });
    expect(some.data.slice(1)).toEqual(all.data.slice(1));
  });

  it('stays in the option empty without a segment, to be filled on a click', () => {
    expect(buildHighlightSegment(null, null).data).toEqual([]);
    expect(buildHighlightSegment(line, { text: 'Само текст' }).data).toEqual([]);
  });

  it('draws out its other lines over the same segment, each in a series kept while unlit', () => {
    const debt: ChartSeries = {
      id: 'debt',
      name: 'Дълг',
      unit: 'percent',
      data: [
        { date: '2009-12-31', value: 14.6 },
        { date: '2010-12-31', value: 15.3 },
        { date: '2011-12-31', value: 15.2 },
      ],
    };
    const withDebt = attachHypotheses(
      [line, debt],
      [{ ...noted, highlights: [{ ...noted.highlights![0], alsoCharts: ['debt'] }] }],
    );
    const lit = highlightOf(withDebt, { hypothesis: 'hypothesis-surplus', index: 0 });
    const drawn = buildHighlightSegments(withDebt, lit, DEFAULT_MONEY, 'line') as any[];

    expect(lit?.also.map(({ id }) => id)).toEqual(['debt']);
    const extras = (base: string) => [0, 1, 2].map((index) => `${base}:extra:${index}`);
    expect(drawn.map(({ id }) => id)).toEqual([
      HIGHLIGHT_SERIES_ID,
      ...extras(HIGHLIGHT_SERIES_ID),
      `${HIGHLIGHT_SERIES_ID}:reference`,
      `${HIGHLIGHT_SERIES_ID}:debt`,
      ...extras(`${HIGHLIGHT_SERIES_ID}:debt`),
      `${HIGHLIGHT_SERIES_ID}:debt:reference`,
      `${HIGHLIGHT_SERIES_ID}:claim`,
    ]);
    expect(drawn[5].data.map((item: any) => item.value)).toEqual([
      ['2009-12-31', 14.6],
      ['2010-12-31', 15.3],
    ]);
    const unlit = buildHighlightSegments(withDebt, null) as any[];
    expect(unlit.map(({ id }) => id)).toEqual(drawn.map(({ id }) => id));
    expect(unlit.every(({ data }) => data.length === 0)).toBe(true);
  });

  it('marks its claim on the hypothesis’ own line, and lets the hypothesis’ segment give way', () => {
    const forecast: Hypothesis = {
      ...surplus([]),
      id: 'forecast',
      data: [
        { date: '2010-12-31', value: -5.4, daysCovered: 365 },
        { date: '2011-12-31', value: -6.6, daysCovered: 365 },
      ],
      segment: { from: '2010-12-31', to: '2011-12-31', dots: true },
      highlights: [
        {
          text: '2010',
          segment: { from: '2010-12-31', to: '2010-12-31', dots: true },
          claim: { from: '2010-12-31', to: '2010-12-31', dots: true },
        },
      ],
    };
    const withForecast = attachHypotheses([line], [forecast]);
    const byId = (series: any[], id: string) => series.find((s) => s.id === id);
    const own = 'hypothesis-forecast:segment';
    const claim = `${HIGHLIGHT_SERIES_ID}:claim`;

    const unlit = buildHighlightSegments(withForecast, null) as any[];
    expect(byId(unlit, claim).data).toEqual([]);
    expect(byId(unlit, own).data.map((item: any) => item.value)).toEqual([
      ['2010-12-31', -3.7],
      ['2011-12-31', 0.3],
    ]);

    const lit = highlightOf(withForecast, { hypothesis: 'hypothesis-forecast', index: 0 });
    const drawn = buildHighlightSegments(withForecast, lit) as any[];
    expect(byId(drawn, claim).name).toBe('hypothesis-forecast');
    expect(byId(drawn, claim).data.map((item: any) => item.value)).toEqual([['2010-12-31', -5.4]]);
    expect(byId(drawn, own).data).toEqual([]);
    expect(byId(drawn, HIGHLIGHT_SERIES_ID).data.map((item: any) => item.value)).toEqual([
      ['2010-12-31', -3.7],
    ]);
  });

  it('marks the days a highlight names across both grids, and none when nothing is lit', () => {
    const lines = buildHighlightLines({
      text: 'Бюджет 2010',
      verticalLines: [
        { date: '2010-01-01', label: 'Начало', budgetYear: 2010, edge: 'start' },
        { date: '2010-12-31', label: 'Край', budgetYear: 2010, edge: 'end' },
      ],
    }) as any[];

    expect(lines.map((s) => s.xAxisIndex)).toEqual([0, 1]);
    expect(lines[1].markLine.data).toEqual([
      { name: 'Начало', xAxis: Date.UTC(2010, 0, 1) },
      { name: 'Край', xAxis: Date.UTC(2010, 11, 31) },
    ]);
    expect((buildHighlightLines(null) as any[]).map((s) => s.markLine.data)).toEqual([[], []]);
  });
});

describe('buildSourceLines', () => {
  it('marks only the dated sources that ask to be shown, by their medium', () => {
    const [gantt, lines] = buildSourceLines([
      { name: 'Видео', media: 'bTV', date: '2020-11-10', showOnChart: true },
      { name: 'Без медия', date: '2020-10-24', showOnChart: true },
      { name: 'Скрит', date: '2020-09-25' },
      { name: 'Без дата', showOnChart: true },
    ]) as any[];

    expect(lines.markLine.data).toEqual([
      { name: 'bTV', xAxis: +new Date('2020-11-10') },
      { name: 'Без медия', xAxis: +new Date('2020-10-24') },
    ]);
    expect(gantt.markLine.data).toHaveLength(2);
    expect(lines.markLine.label.show).toBe(false);
    expect((buildSourceLines([])[1] as any).markLine.data).toEqual([]);
  });
});

describe('buildExtraSegments', () => {
  it('draws each further stretch in its own colour, in a fixed number of series', () => {
    const chart: ChartSeries = {
      id: 'balance',
      name: 'Салдо',
      unit: 'percent',
      data: [
        { date: '2019-12-31', value: 2.2 },
        { date: '2020-12-31', value: -3.8 },
        { date: '2021-12-31', value: -4 },
      ],
    } as ChartSeries;
    const series = buildExtraSegments(chart, {
      text: '',
      segments: [
        { from: '2019-12-31', to: '2020-12-31' },
        { from: '2020-12-31', to: '2021-12-31', color: '#1d4ed8' },
      ],
    }) as any[];

    expect(series.map((entry) => entry.id)).toEqual([
      'hypothesis-highlight:extra:0',
      'hypothesis-highlight:extra:1',
      'hypothesis-highlight:extra:2',
    ]);
    expect(series[0].lineStyle.color).toBe('#dc2626');
    expect(series[1].lineStyle.color).toBe('#1d4ed8');
    expect(series[1].data.map((item: any) => item.value)).toEqual([
      ['2020-12-31', -3.8],
      ['2021-12-31', -4],
    ]);
    expect(series[2].data).toEqual([]);
    expect(
      (buildExtraSegments(null, null) as any[]).every((entry) => entry.data.length === 0),
    ).toBe(true);
  });
});
