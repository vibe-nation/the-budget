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
  it('sets the neighbours in a row clearly apart', () => {
    const colors = holderColors([finance]);
    const distance = (a: string, b: string) => colorDistance(colors.get(a)!, colors.get(b)!);

    expect(distance('Асен Василев', 'Валери Белчев')).toBeGreaterThanOrEqual(
      NEIGHBOUR_MIN_DISTANCE,
    );
    expect(distance('Людмила Петкова', 'Теменужка Петкова')).toBeGreaterThanOrEqual(
      NEIGHBOUR_MIN_DISTANCE,
    );
  });

  it('sets apart two holders with one between them, counting a run of terms as one', () => {
    const colors = holderColors([finance]);

    expect(
      colorDistance(colors.get('Асен Василев')!, colors.get('Теменужка Петкова')!),
    ).toBeGreaterThanOrEqual(NEIGHBOUR_MIN_DISTANCE);
  });

  it('sets bars that overlap in time apart, though not next to each other in start order', () => {
    const row: GanttGroup = {
      name: 'Ред',
      items: [
        bar('а', '2000-01-01', '2010-01-01'),
        bar('б', '2001-01-01', '2002-01-01'),
        bar('в', '2002-01-01', '2003-01-01'),
      ],
    };
    const colors = holderColors([row]);

    expect(colorDistance(colors.get('а')!, colors.get('в')!)).toBeGreaterThanOrEqual(
      NEIGHBOUR_MIN_DISTANCE,
    );
  });

  it('gives a person one colour, apart from the neighbours on each of their rows', () => {
    const premier: GanttGroup = {
      name: 'Министър-председател',
      items: [
        bar('Стефан Янев', '2021-05-12', '2021-12-13'),
        bar('Кирил Петков', '2021-12-13', null),
      ],
    };
    const deputy: GanttGroup = {
      name: 'Вицепремиер',
      items: [
        bar('Асен Василев', '2021-12-13', '2022-08-02'),
        bar('Кирил Петков', '2022-08-02', null),
      ],
    };
    const colors = holderColors([finance, premier, deputy]);
    const series = buildGanttSeries([finance, premier, deputy], colors);
    const shades = new Set(
      series.data.filter((d) => d.name === 'Асен Василев').map((d) => d.itemStyle.color),
    );

    expect(shades.size).toBe(1);
    expect(
      colorDistance(colors.get('Кирил Петков')!, colors.get('Асен Василев')!),
    ).toBeGreaterThanOrEqual(NEIGHBOUR_MIN_DISTANCE);
  });

  it('leaves everyone else as they were when a newcomer takes office', () => {
    const before = holderColors([finance]);
    const after = holderColors([
      { ...finance, items: [...finance.items, bar('Новодошъл', '2026-02-19', null)] },
    ]);

    for (const [name, color] of before) expect(after.get(name), name).toBe(color);
  });

  it('passes a colorShift person over that many fitting colours, still apart from neighbours', () => {
    const shifted = (shift: number): GanttGroup => ({
      ...finance,
      items: finance.items.map((item) =>
        item.name === 'Асен Василев' ? { ...item, colorShift: shift } : item,
      ),
    });
    const seen = [0, 1, 2].map((shift) => holderColors([shifted(shift)]).get('Асен Василев'));

    expect(new Set(seen).size).toBe(3);
    const colors = holderColors([shifted(2)]);
    for (const other of ['Кирил Ананиев', 'Валери Белчев', 'Росица Велкова-Желева']) {
      expect(
        colorDistance(colors.get('Асен Василев')!, colors.get(other)!),
        other,
      ).toBeGreaterThanOrEqual(NEIGHBOUR_MIN_DISTANCE);
    }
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
    expect(
      colorDistance(colors.get('Асен Василев')!, colors.get('Теменужка Петкова')!),
    ).toBeGreaterThanOrEqual(NEIGHBOUR_MIN_DISTANCE);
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

  it('is printed beside the role in the tooltip', () => {
    const series = buildGanttSeries([premier]) as any;
    const [elected, caretaker] = series.data;

    expect(series.tooltip.formatter({ data: caretaker })).toContain(
      'Министър-председател · Служебен',
    );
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

describe('roleLabel', () => {
  it('adds the capitalised status after the row, or leaves the row alone', () => {
    expect(roleLabel('Министър на финансите', 'служебен')).toBe('Министър на финансите · Служебен');
    expect(roleLabel('Министър на финансите')).toBe('Министър на финансите');
  });
});

describe('roles.json statuses', () => {
  it('lightens only the caretaker prime ministers and finance ministers', () => {
    const lit = roles.filter((group) => group.lightStatuses?.length);

    expect(lit.map((group) => [group.name, group.lightStatuses])).toEqual([
      ['Министър-председател', ['служебен']],
      ['Министър на финансите', ['служебен']],
    ]);
  });
});
