import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_OPEN_GROUPS,
  GROUP_ORDER,
  legendGroups,
  OTHER_GROUP,
  readOpenGroups,
  storeOpenGroups,
} from './legend-groups';
import { attachChartExtras, attachPlans, lineColor } from './timeline-lines';
import { ChartExtras, ChartSeries } from './timeline.model';
import charts from '../../../../public/data/charts.json';
import extras from '../../../../public/data/chart-extras.json';

const chart = (id: string, name: string, group?: string) => ({ id, name, group }) as ChartSeries;

const CHARTS = [
  chart('debt', 'Държавен дълг', 'Държавни показатели'),
  chart('mvr', 'Бюджет на МВР', 'Бюджети на институции'),
  chart('loose', 'Нова линия'),
  chart('deficit', 'Държавен дефицит', 'Държавни показатели'),
  chart('courts', 'Бюджет на съдилищата', 'Бюджети на институции'),
];

const names = (groups: ReturnType<typeof legendGroups>) =>
  groups.map((group) => [group.name, group.rows.map(({ id }) => id)]);

describe('legendGroups', () => {
  it('orders the groups by their first series, each with its series by name, and „Други“ last', () => {
    expect(names(legendGroups(CHARTS, {}, '', new Set()))).toEqual([
      ['Държавни показатели', ['deficit', 'debt']],
      ['Бюджети на институции', ['mvr', 'courts']],
      [OTHER_GROUP, ['loose']],
    ]);
  });

  it('puts the groups in GROUP_ORDER, whatever their first series, and the rest after them', () => {
    const mixed = [
      chart('fresh', 'Нова група', 'Нова'),
      chart('eu', 'Вноска в бюджета на ЕС', 'Европейски съюз'),
      chart('loose', 'Нова линия'),
      chart('courts', 'Бюджет на съдилищата', 'Съдебна власт'),
      chart('debt', 'Държавен дълг', 'Държавни показатели'),
    ];
    expect(names(legendGroups(mixed, {}, '', new Set())).map(([name]) => name)).toEqual([
      'Държавни показатели',
      'Съдебна власт',
      'Европейски съюз',
      'Нова',
      OTHER_GROUP,
    ]);
  });

  it('gives a row the full name of its institution, and none to a line about no institution', () => {
    const named = [
      {
        ...chart('mvr', 'Бюджет на МВР', 'Силови структури'),
        dataset: {
          selection: {
            institution: {
              code: 'MVR',
              label: { en: 'Ministry of Interior', bg: 'Министерство на вътрешните работи' },
            },
          },
        },
      } as ChartSeries,
      chart('debt', 'Държавен дълг', 'Държавни показатели'),
    ];
    const rows = legendGroups(named, {}, '', new Set()).flatMap((group) => group.rows);
    expect(rows.map(({ id, fullName }) => [id, fullName])).toEqual([
      ['debt', undefined],
      ['mvr', 'Министерство на вътрешните работи'],
    ]);
  });

  it('keeps every row in the colour of its place in the series, as the chart draws it', () => {
    const [state] = legendGroups(CHARTS, {}, '', new Set());
    expect(state.rows.map(({ color }) => color)).toEqual([lineColor(3), lineColor(0)]);
  });

  it('orders the rows by name in Bulgarian, case aside', () => {
    const mixed = [
      chart('b', 'брутен дълг', 'Г'),
      chart('a', 'Агенция', 'Г'),
      chart('c', 'ВВП', 'Г'),
    ];
    expect(names(legendGroups(mixed, {}, '', new Set()))).toEqual([['Г', ['a', 'b', 'c']]]);
  });

  it('lists the whole list under one unnamed group when no series has a group', () => {
    const plain = [chart('a', 'А'), chart('b', 'Б')];
    expect(names(legendGroups(plain, {}, '', new Set()))).toEqual([['', ['a', 'b']]]);
  });

  it('leaves out the groups the search finds nothing in', () => {
    expect(names(legendGroups(CHARTS, {}, 'бюджет', new Set()))).toEqual([
      ['Бюджети на институции', ['mvr', 'courts']],
    ]);
  });

  it('gives the colours of the lines on, the search aside', () => {
    const [state] = legendGroups(CHARTS, { debt: false }, 'дефицит', new Set());
    expect(state.shownColors).toEqual([lineColor(3)]);
  });

  it('folds the groups not open, but opens them all to a search', () => {
    const open = new Set(['Държавни показатели']);
    expect(legendGroups(CHARTS, {}, '', open).map((group) => group.folded)).toEqual([
      false,
      true,
      true,
    ]);
    expect(legendGroups(CHARTS, {}, 'бюджет', open)[0].folded).toBe(false);
  });

  it('never folds the unnamed group, which has no heading to open it by', () => {
    const plain = [chart('a', 'А'), chart('b', 'Б')];
    expect(legendGroups(plain, {}, '', new Set())[0].folded).toBe(false);
  });
});

describe('the groups of chart-extras.json', () => {
  it('give every series of the legend a group', () => {
    const series = attachPlans(attachChartExtras(charts as ChartSeries[], extras as ChartExtras[]));
    expect(series.filter((entry) => !entry.group).map(({ id }) => id)).toEqual([]);
  });
});

describe('the legend of the chart', () => {
  it('lists its groups in the agreed order', () => {
    const series = attachPlans(attachChartExtras(charts as ChartSeries[], extras as ChartExtras[]));
    expect(legendGroups(series, {}, '', new Set()).map(({ name }) => name)).toEqual([
      'Държавни показатели',
      'Съдебна власт',
      'Силови структури',
      'Бюджети на институции',
      'Социални показатели',
      'Здравеопазване',
      'Образование и наука',
      'Обществени медии',
      'Европейски съюз',
    ]);
    expect(GROUP_ORDER).toEqual([
      'Държавни показатели',
      'Съдебна власт',
      'Силови структури',
      'Бюджети на институции',
      'Социални показатели',
      'Здравеопазване',
      'Образование и наука',
      'Обществени медии',
      'Европейски съюз',
    ]);
  });
});

describe('the open groups', () => {
  afterEach(() => localStorage.clear());

  it('are only Държавни показатели on a first visit', () => {
    expect([...readOpenGroups()]).toEqual(['Държавни показатели']);
    expect(DEFAULT_OPEN_GROUPS).toEqual(new Set(['Държавни показатели']));
  });

  it('are kept between visits, none open included', () => {
    storeOpenGroups(new Set(['Съдебна власт']));
    expect([...readOpenGroups()]).toEqual(['Съдебна власт']);
    storeOpenGroups(new Set());
    expect(readOpenGroups().size).toBe(0);
  });

  it('are the default ones when something else was kept', () => {
    localStorage.setItem('the-budget.legendOpen', '{"broken"');
    expect([...readOpenGroups()]).toEqual(['Държавни показатели']);
  });

  it('drop what the folded groups were kept under before', () => {
    localStorage.setItem('the-budget.legendFolded', '["Съдебна власт"]');
    storeOpenGroups(new Set());
    expect(localStorage.getItem('the-budget.legendFolded')).toBeNull();
  });
});
