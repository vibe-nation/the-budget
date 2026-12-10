import { describe, expect, it } from 'vitest';

import rolesFile from '../../../../public/data/roles.json';
import {
  HOLDER_PALETTE,
  NEIGHBOUR_MIN_DISTANCE,
  colorDistance,
  lightShade,
  holderColors,
} from './timeline-colors';
import { roleLabel } from './timeline-format';
import { buildGanttSeries } from './timeline-series';
import { relatedTenures } from './timeline-selection';
import { GanttGroup, GanttItem } from './timeline.model';

const roles = rolesFile as unknown as GanttGroup[];

function bar(name: string, from: string, to: string | null, color?: string): GanttItem {
  return { name, value: [from, to], ...(color ? { color } : {}) };
}

/** The finance ministers around the two who looked alike. */
const finance: GanttGroup = {
  name: 'Министър на финансите',
  items: [
    bar('Кирил Ананиев', '2020-07-24', '2021-05-12'),
    bar('Асен Василев', '2021-05-12', '2021-09-16'),
    bar('Валери Белчев', '2021-09-16', '2021-12-13'),
    bar('Асен Василев', '2021-12-13', '2022-08-02'),
    bar('Росица Велкова-Желева', '2022-08-02', '2023-06-06'),
    bar('Асен Василев', '2023-06-06', '2024-04-09'),
    bar('Людмила Петкова', '2024-04-09', '2024-08-27'),
    bar('Людмила Петкова', '2024-08-27', '2025-01-16'),
    bar('Теменужка Петкова', '2025-01-16', '2026-02-19'),
  ],
};

describe('HOLDER_PALETTE', () => {
  it('holds no two colours that are hard to tell apart', () => {
    for (const [i, a] of HOLDER_PALETTE.entries()) {
      for (const b of HOLDER_PALETTE.slice(i + 1)) {
        expect(colorDistance(a, b), `${a} ${b}`).toBeGreaterThanOrEqual(0.05);
      }
    }
  });
});

describe('holderColors', () => {
  it('gives a person the same colour whatever else is on the chart', () => {
    const alone = holderColors([
      { name: 'Ред', items: [bar('Асен Василев', '2021-05-12', '2021-09-16')] },
    ]);
    const among = holderColors([
      finance,
      { name: 'Вицепремиер', items: [bar('Асен Василев', '2021-12-13', '2022-08-02')] },
    ]);

    expect(among.get('Асен Василев')).toBe(alone.get('Асен Василев'));
  });

  it('leaves everyone else as they were when a person is added anywhere', () => {
    const before = holderColors([finance]);
    const after = holderColors([
      { ...finance, items: [bar('Новодошъл', '2000-01-01', '2026-12-31'), ...finance.items] },
    ]);

    for (const [name, color] of before) expect(after.get(name), name).toBe(color);
  });

  it('moves a colorShift person that many palette slots on', () => {
    const colorWith = (shift: number) =>
      holderColors([
        { name: 'Ред', items: [{ ...bar('Асен Василев', '2021-05-12', null), colorShift: shift }] },
      ]).get('Асен Василев')!;
    const at = HOLDER_PALETTE.indexOf(colorWith(0));

    expect(colorWith(3)).toBe(HOLDER_PALETTE[(at + 3) % HOLDER_PALETTE.length]);
    expect(colorWith(HOLDER_PALETTE.length)).toBe(colorWith(0));
  });

  it('gives every bar of a person in roles.json the same colorShift', () => {
    const shifts = new Map<string, Set<number>>();
    for (const item of roles.flatMap((group) => group.items)) {
      if (!shifts.has(item.name)) shifts.set(item.name, new Set());
      shifts.get(item.name)!.add(item.colorShift ?? 0);
    }
    const mixed = [...shifts].filter(([, values]) => values.size > 1).map(([name]) => name);

    expect(mixed).toEqual([]);
  });

  it('leaves out bars with a colour of their own, and keeps that colour on them', () => {
    const row: GanttGroup = {
      name: 'Народно събрание',
      items: [bar('48-о НС', '2023-04-12', '2024-06-19', '#173f6d')],
    };

    expect(holderColors([row]).has('48-о НС')).toBe(false);
    expect(buildGanttSeries([row]).data[0].itemStyle.color).toBe('#173f6d');
  });

  it('sets every holder in roles.json apart from the one before them in their row', () => {
    const colors = holderColors(roles);
    const clashes: string[] = [];
    for (const group of roles) {
      const succession = group.items
        .filter((item) => !item.color)
        .sort((a, b) => a.value[0].localeCompare(b.value[0]))
        .map((item) => item.name)
        .filter((name, i, names) => i === 0 || names[i - 1] !== name);
      for (const [i, name] of succession.entries()) {
        for (const before of succession.slice(Math.max(0, i - 1), i)) {
          if (before === name) continue;
          const d = colorDistance(colors.get(before)!, colors.get(name)!);
          if (d < NEIGHBOUR_MIN_DISTANCE) clashes.push(`${group.name}: ${before} / ${name}`);
        }
      }
    }

    expect(clashes).toEqual([]);
  });
});

describe('lightShade', () => {
  it('mixes a colour with white by the given share', () => {
    expect(lightShade('#334155', 0)).toBe('#334155');
    expect(lightShade('#334155', 1)).toBe('#ffffff');
    expect(lightShade('#000000', 0.5)).toBe('#808080');
  });
});

describe('a row with lightStatuses', () => {
  const premier: GanttGroup = {
    name: 'Министър-председател',
    lightStatuses: ['служебен'],
    items: [
      bar('Бойко Борисов', '2017-05-04', '2021-05-12'),
      { ...bar('Стефан Янев', '2021-05-12', '2021-12-13'), status: 'служебен' },
    ],
  };
  const finance: GanttGroup = {
    name: 'Министър на финансите',
    items: [{ ...bar('Асен Василев', '2021-05-12', '2021-09-16'), status: 'служебен' }],
  };

  it('draws the bars of those statuses in a light shade of the holder colour', () => {
    const colors = holderColors([premier, finance]);
    const [elected, caretaker] = buildGanttSeries([premier], colors).data;

    expect(elected.itemStyle.color).toBe(colors.get('Бойко Борисов'));
    expect(caretaker.itemStyle.color).toBe(lightShade(colors.get('Стефан Янев')!));
  });

  it('outlines a light bar in the full colour, so it stands out on an event band', () => {
    const colors = holderColors([premier]);
    const series = buildGanttSeries([premier], colors) as any;
    const [elected, caretaker] = series.data;
    const strokeOf = (bar: { value: unknown[] }) => {
      const api = {
        value: (index: number) => bar.value[index],
        coord: ([x]: number[]) => [x / 1e9, 200],
        size: () => [0, 20],
        visual: () => bar.value[7] || '#123456',
      };
      const params = { coordSys: { x: -1e6, y: 0, width: 2e6, height: 1000 } };
      return series.renderItem(params, api).children[0].style.stroke;
    };

    expect(caretaker.value[7]).toBe(colors.get('Стефан Янев'));
    expect(strokeOf(caretaker)).toBe(colors.get('Стефан Янев'));
    expect(elected.value[7]).toBe('');
    expect(strokeOf(elected)).toBe('rgba(0,0,0,0.22)');
  });

  it('leaves the same status alone on a row that does not list it', () => {
    const colors = holderColors([premier, finance]);
    const [minister] = buildGanttSeries([finance], colors).data;

    expect(minister.itemStyle.color).toBe(colors.get('Асен Василев'));
  });
});

describe('the status of a light bar', () => {
  const premier: GanttGroup = {
    name: 'Министър-председател',
    lightStatuses: ['служебен'],
    items: [
      bar('Бойко Борисов', '2017-05-04', '2021-05-12'),
      { ...bar('Стефан Янев', '2021-05-12', '2021-12-13'), status: 'служебен' },
    ],
  };
  const deputy: GanttGroup = {
    name: 'Вицепремиер',
    items: [{ ...bar('Стефан Янев', '2022-01-01', '2022-06-01'), status: 'служебен' }],
  };

  it('stands at the right of the role in the tooltip, apart from it', () => {
    const series = buildGanttSeries([premier]) as any;
    const [elected, caretaker] = series.data;
    const html = series.tooltip.formatter({ data: caretaker });

    expect(html).toContain('justify-content:space-between');
    expect(html).toMatch(/<span>Министър-председател<\/span><span[^>]*>Служебен<\/span>/);
    expect(html).not.toContain('· Служебен');
    expect(series.tooltip.formatter({ data: elected })).not.toContain('Служебен');
  });

  it('is carried only on a row that lists it', () => {
    const data = buildGanttSeries([premier, deputy]).data;

    expect(data.map((d) => d.content.status)).toEqual([undefined, 'служебен', undefined]);
  });

  it("is printed beside the role in the list of the person's other posts", () => {
    const data = buildGanttSeries([premier, deputy]).data;
    const rows = relatedTenures(data, data[2].content.id);

    expect(rows.map((row) => row.role)).toEqual(['Министър-председател · Служебен', 'Вицепремиер']);
  });
});

describe('a row with badgeStatuses', () => {
  const finance: GanttGroup = {
    name: 'Министър на финансите',
    badgeStatuses: ['служебен'],
    items: [
      bar('Владислав Горанов', '2017-05-04', '2021-05-12'),
      { ...bar('Асен Василев', '2021-05-12', '2021-12-13'), status: 'служебен' },
    ],
  };
  const render = (series: any, bar: { value: unknown[] }, width = 2e6) => {
    const api = {
      value: (index: number) => bar.value[index],
      coord: ([x]: number[]) => [x / 1e8, 200],
      size: () => [0, 20],
      visual: () => '#123456',
    };
    return series.renderItem({ coordSys: { x: -1e6, y: 0, width, height: 1000 } }, api);
  };
  const badgeOf = (group: any) =>
    group.children.find((child: any) => child.type === 'group')?.children[1].style.text;

  it('keeps the bar in its holder colour', () => {
    const colors = holderColors([finance]);
    const [, caretaker] = buildGanttSeries([finance], colors).data;

    expect(caretaker.itemStyle.color).toBe(colors.get('Асен Василев'));
    expect(caretaker.value[7]).toBe('');
  });

  it("marks the status' bars with a badge holding its first letter", () => {
    const series = buildGanttSeries([finance]) as any;
    const [elected, caretaker] = series.data;

    expect(caretaker.value[8]).toBe('С');
    expect(badgeOf(render(series, caretaker))).toBe('С');
    expect(elected.value[8]).toBe('');
    expect(badgeOf(render(series, elected))).toBeUndefined();
  });

  it('prints the status at the right of the role in the tooltip', () => {
    const series = buildGanttSeries([finance]) as any;

    expect(series.tooltip.formatter({ data: series.data[1] })).toMatch(
      /<span>Министър на финансите<\/span><span[^>]*>Служебен<\/span>/,
    );
  });
});

describe('roleLabel', () => {
  it('adds the capitalised status after the row, or leaves the row alone', () => {
    expect(roleLabel('Министър на финансите', 'служебен')).toBe('Министър на финансите · Служебен');
    expect(roleLabel('Министър на финансите')).toBe('Министър на финансите');
  });
});

describe('roles.json statuses', () => {
  it('lightens no row', () => {
    expect(roles.filter((group) => group.lightStatuses?.length)).toEqual([]);
  });

  it('badges the caretaker prime ministers, finance ministers and their deputies', () => {
    const badged = roles.filter((group) => group.badgeStatuses?.length);

    expect(badged.map((group) => [group.name, group.badgeStatuses])).toEqual([
      ['Министър-председател', ['служебен']],
      ['Министър на финансите', ['служебен']],
      ['Заместник-министри на финансите', ['служебен']],
    ]);
  });
});
