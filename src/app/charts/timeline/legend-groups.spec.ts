import { afterEach, describe, expect, it } from 'vitest';

import { legendGroups, OTHER_GROUP, readFoldedGroups, storeFoldedGroups } from './legend-groups';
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
  it('orders the groups by their first series, each keeping its series in order, and „Други“ last', () => {
    expect(names(legendGroups(CHARTS, {}, '', new Set()))).toEqual([
      ['Държавни показатели', ['debt', 'deficit']],
      ['Бюджети на институции', ['mvr', 'courts']],
      [OTHER_GROUP, ['loose']],
    ]);
  });

  it('keeps every row in the colour of its place in the series, as the chart draws it', () => {
    const [state] = legendGroups(CHARTS, {}, '', new Set());
    expect(state.rows.map(({ color }) => color)).toEqual([lineColor(0), lineColor(3)]);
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

  it('folds the groups the reader folded, but opens them all to a search', () => {
    const folded = new Set(['Държавни показатели']);
    expect(legendGroups(CHARTS, {}, '', folded).map((group) => group.folded)).toEqual([
      true,
      false,
      false,
    ]);
    expect(legendGroups(CHARTS, {}, 'дълг', folded)[0].folded).toBe(false);
  });
});

describe('the groups of chart-extras.json', () => {
  it('give every series of the legend a group', () => {
    const series = attachPlans(attachChartExtras(charts as ChartSeries[], extras as ChartExtras[]));
    expect(series.filter((entry) => !entry.group).map(({ id }) => id)).toEqual([]);
  });
});

describe('the folded groups', () => {
  afterEach(() => localStorage.clear());

  it('are kept between visits', () => {
    storeFoldedGroups(new Set(['Съдебна власт']));
    expect([...readFoldedGroups()]).toEqual(['Съдебна власт']);
  });

  it('are none when nothing, or something else, was kept', () => {
    expect(readFoldedGroups().size).toBe(0);
    localStorage.setItem('the-budget.legendFolded', '{"broken"');
    expect(readFoldedGroups().size).toBe(0);
  });
});
