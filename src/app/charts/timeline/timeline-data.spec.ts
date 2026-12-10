import { describe, expect, it } from 'vitest';

import { BUDGET_PERIOD_ROW, toBudgetPeriodGroup } from './budget-periods';
import {
  adjustImpreciseOverlaps,
  assignLanes,
  buildGanttCategories,
  keptLanes,
  laneKey,
} from './timeline-lanes';
import { buildGanttSeries } from './timeline-series';
import { BudgetPeriods, GanttGroup } from './timeline.model';

const periods: BudgetPeriods = {
  budgets: [
    { year: 2026, lateByDays: 211, law: { title: 'ЗДБРБ 2026', dv: 'ДВ, бр. 69', adopted: null } },
  ],
  regimes: [
    {
      from: '2026-01-01',
      to: '2026-07-30',
      budgetYear: 2025,
      kind: 'carryover',
      laws: ['ДВ, бр. 1'],
    },
    { from: '2026-07-31', to: '2026-12-31', budgetYear: 2026, kind: 'own', laws: ['ДВ, бр. 69'] },
    { from: '2027-01-01', to: '2027-12-31', budgetYear: 2027, kind: 'own', laws: [] },
  ],
};

describe('toBudgetPeriodGroup', () => {
  it('draws a carryover and an own stretch in their two shades', () => {
    const { name, items } = toBudgetPeriodGroup(periods);

    expect(name).toBe(BUDGET_PERIOD_ROW);
    expect(items.map((item) => item.name)).toEqual(['2025 (удължен)', '2026']);
    expect(items[0].color).not.toBe(items[1].color);
    expect(items[0].title).toContain('удължен до приемането на бюджета за 2026 г.');
  });

  it('cites after the law what the year adds, on its own bar only', () => {
    const planned = { name: 'Бюджетно салдо', quote: '-5 484 420,4' };
    const withPlan: BudgetPeriods = {
      ...periods,
      budgets: [{ ...periods.budgets[0], sources: [planned] }],
    };
    const [carried, own] = toBudgetPeriodGroup(withPlan).items;

    expect(own.sources?.map((s) => s.name)).toEqual(['ЗДБРБ 2026', 'Бюджетно салдо']);
    expect(carried.sources?.some((s) => s.name === 'Бюджетно салдо')).toBe(false);
  });

  it('links the annual law to its act in the gazette', () => {
    const url = 'https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=245041';
    const linked: BudgetPeriods = {
      ...periods,
      budgets: [{ ...periods.budgets[0], law: { ...periods.budgets[0].law, url } }],
    };
    const [law] = toBudgetPeriodGroup(linked).items[1].sources ?? [];

    expect(law.link).toEqual([url]);
    expect(law.media).toBe('Държавен вестник');
    expect(toBudgetPeriodGroup(periods).items[1].sources?.[0].link).toBeUndefined();
  });

  it('never states an adoption date the law did not yield', () => {
    expect(toBudgetPeriodGroup(periods).items[1].description).toContain('не е установена');
  });
});

describe('assignLanes', () => {
  it('keeps back-to-back bars on one lane and splits real overlaps', () => {
    const items = [
      { name: 'a', value: ['2000-01-01', '2001-01-01'] as [string, string] },
      { name: 'b', value: ['2001-01-01', '2002-01-01'] as [string, string] },
      { name: 'c', value: ['2000-06-01', '2000-09-01'] as [string, string] },
    ];

    expect(assignLanes(items)).toEqual([0, 0, 1]);
  });

  it("continues a person's lane when their next bar follows on, even if a lane above is free", () => {
    const items = [
      { name: 'a', value: ['2000-01-01', '2001-01-01'] as [string, string] },
      { name: 'm', value: ['2000-06-01', '2002-01-01'] as [string, string] },
      { name: 'm', value: ['2002-01-01', '2003-01-01'] as [string, string] },
    ];

    expect(assignLanes(items)).toEqual([0, 1, 1]);
  });

  it('treats an open end as running to now', () => {
    const items = [
      { name: 'a', value: ['2000-01-01', null] as [string, null] },
      { name: 'b', value: ['2020-01-01', '2021-01-01'] as [string, string] },
    ];

    expect(assignLanes(items)).toEqual([0, 1]);
  });
});

describe('buildGanttCategories', () => {
  it('labels a row once however many lanes it takes', () => {
    const group: GanttGroup = {
      name: 'Р',
      items: [
        { name: 'a', value: ['2000-01-01', '2002-01-01'] },
        { name: 'b', value: ['2001-01-01', '2003-01-01'] },
      ],
    };

    expect(buildGanttCategories([group])).toEqual({
      labels: ['Р', '\0Р'],
      isGroupStart: [true, false],
    });
  });
});

describe('keptLanes', () => {
  /* Three lanes: a and c in the first, b in the second, d in the third. */
  const group: GanttGroup = {
    name: 'Р',
    items: [
      { name: 'a', value: ['2000-01-01', '2004-01-01'] },
      { name: 'b', value: ['2001-01-01', '2003-01-01'] },
      { name: 'd', value: ['2002-01-01', '2002-06-01'] },
      { name: 'c', value: ['2010-01-01', '2012-01-01'] },
    ],
  };
  const window = (from: string, to: string) => ({ from: +new Date(from), to: +new Date(to) });

  it('keeps every lane without a window', () => {
    expect(keptLanes(group)).toEqual([0, 1, 2]);
  });

  it('drops a lane with no bar in view, keeping the others in their order', () => {
    expect(keptLanes(group, window('2002-07-01', '2002-12-31'))).toEqual([0, 1, -1]);
    expect(keptLanes(group, window('2002-02-01', '2002-03-01'))).toEqual([0, 1, 2]);
  });

  it("keeps a row's first lane even with nothing in view, for its name", () => {
    expect(keptLanes(group, window('2005-01-01', '2006-01-01'))).toEqual([0, -1, -1]);
  });

  it('keeps the lane of an ongoing bar in a view after now, where its term runs on', () => {
    const ongoing: GanttGroup = {
      name: 'Р',
      items: [
        { name: 'a', value: ['2000-01-01', '2030-01-01'] },
        { name: 'b', value: ['2020-01-01', null] },
      ],
    };
    expect(keptLanes(ongoing, window('2040-01-01', '2041-01-01'))).toEqual([0, 1]);
  });

  it('labels only the lanes kept, and keys them apart by which ones', () => {
    const view = window('2002-07-01', '2002-12-31');
    expect(buildGanttCategories([group], view).labels).toEqual(['Р', '\0Р']);
    expect(laneKey([group], view)).not.toBe(laneKey([group], window('2002-02-01', '2002-03-01')));
  });

  it('keeps the bars of a dropped lane in the data, without a lane to draw them in', () => {
    const lanes = buildGanttSeries(
      [group],
      undefined,
      [],
      window('2002-07-01', '2002-12-31'),
    ).data.map((bar) => bar.value[0]);
    expect(lanes).toEqual([0, 1, -1, 0]);
  });
});

describe('adjustImpreciseOverlaps', () => {
  const uncited = [{ name: 'източник' }];

  it('moves two uncited dates that collide to mid-month', () => {
    const group: GanttGroup = {
      name: 'Р',
      items: [
        { name: 'a', value: ['2000-01-01', '2001-03-20'], sources: uncited },
        { name: 'b', value: ['2001-03-01', '2002-01-01'], sources: uncited },
      ],
    };

    adjustImpreciseOverlaps([group]);

    expect(group.items[0].value[1]).toBe('2001-03-15');
    expect(group.items[1].value[0]).toBe('2001-03-15');
  });

  it('leaves a cited date alone', () => {
    const group: GanttGroup = {
      name: 'Р',
      items: [
        {
          name: 'a',
          value: ['2000-01-01', '2001-03-20'],
          sources: [{ name: 'източник', to: { date: '2001-03-20' } }],
        },
        { name: 'b', value: ['2001-03-01', '2002-01-01'], sources: uncited },
      ],
    };

    adjustImpreciseOverlaps([group]);

    expect(group.items[0].value[1]).toBe('2001-03-20');
  });
});
