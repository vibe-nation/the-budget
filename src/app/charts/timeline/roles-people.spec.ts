import { describe, expect, it } from 'vitest';

import { collectOfficeHolders, normalizeQuery, searchOfficeHolders } from './roles-people';
import { GanttGroup } from './timeline.model';

const bar = (name: string) => ({ name, value: ['2000-01-01', null] as [string, null] });

const groups: GanttGroup[] = [
  {
    name: 'Министър-председател',
    items: [bar('Бойко Борисов'), bar('Иван Костов'), bar('Бойко Борисов')],
  },
  { name: 'Министър на финансите', items: [bar('Иван Костов'), bar('Симеон Дянков')] },
  { name: 'Народно събрание', items: [bar('VII ВНС')] },
];

describe('collectOfficeHolders', () => {
  const holders = collectOfficeHolders(groups, new Set(['Народно събрание']));

  it('lists each person once, sorted, with their bars and rows', () => {
    expect(holders).toEqual([
      { name: 'Бойко Борисов', tenures: 2, institutions: ['Министър-председател'] },
      {
        name: 'Иван Костов',
        tenures: 2,
        institutions: ['Министър-председател', 'Министър на финансите'],
      },
      { name: 'Симеон Дянков', tenures: 1, institutions: ['Министър на финансите'] },
    ]);
  });

  it('leaves out the rows that hold no people', () => {
    expect(holders.some((holder) => holder.name === 'VII ВНС')).toBe(false);
  });
});

describe('searchOfficeHolders', () => {
  const holders = collectOfficeHolders(groups, new Set(['Народно събрание']));

  it('lists everyone for an empty query', () => {
    expect(searchOfficeHolders(holders, '')).toHaveLength(3);
  });

  it('matches every word in any order', () => {
    const found = searchOfficeHolders(holders, normalizeQuery('  Борисов БОЙКО '));
    expect(found.map((holder) => holder.name)).toEqual(['Бойко Борисов']);
  });

  it('puts the names that start with the query first', () => {
    const found = searchOfficeHolders(holders, normalizeQuery('с'));
    expect(found.map((holder) => holder.name)).toEqual([
      'Симеон Дянков',
      'Бойко Борисов',
      'Иван Костов',
    ]);
  });
});
