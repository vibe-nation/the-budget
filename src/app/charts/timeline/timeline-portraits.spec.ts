import { describe, expect, it } from 'vitest';

import { buildGanttSeries } from './timeline-series';
import { GanttGroup, PersonEntry } from './timeline.model';

const persons: PersonEntry[] = [
  {
    name: 'Теменужка Петкова',
    photo: 'persons/temenuzhka-petkova.jpg',
    photoSource: 'https://commons.wikimedia.org/wiki/File:x.jpg',
    photoCredit: 'X, CC BY 4.0',
  },
];

const finance: GanttGroup = {
  name: 'Министър на финансите',
  items: [
    { name: 'Теменужка Петкова', value: ['2021-05-04', '2021-12-13'] },
    { name: 'Людмила Петкова', value: ['2024-04-09', '2025-01-16'] },
  ],
};

describe('portraits in the office-holders’ tooltips', () => {
  const series = buildGanttSeries([finance], undefined, persons);
  const [withPhoto, without] = series.data as any[];
  const tooltip = (bar: unknown) =>
    (series.tooltip.formatter as (p: unknown) => string)({ data: bar });

  it('gives the bar of a person with a portrait its photo, shown beside the name', () => {
    expect(withPhoto.content.photo).toBe('persons/temenuzhka-petkova.jpg');
    expect(withPhoto.content.photoCredit).toBe('Снимка: X, CC BY 4.0');
    expect(tooltip(withPhoto)).toContain('<img src="persons/temenuzhka-petkova.jpg"');
  });

  it('matches the whole name only, so a namesake gets no face and no initials', () => {
    expect(without.content.photo).toBeUndefined();
    expect(without.content.photoCredit).toBeUndefined();
    expect(tooltip(without)).not.toContain('<img');
  });
});
