import { describe, expect, it } from 'vitest';

import { PersonEntry } from '../charts/timeline/timeline.model';
import { initialsOf, portraitOf } from './persons';

const persons: PersonEntry[] = [
  {
    name: 'Теменужка Петкова',
    photo: 'persons/temenuzhka-petkova.jpg',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
    photoCredit: 'Министерски съвет на Република България, CC BY 4.0',
  },
];

describe('portraitOf', () => {
  it('gives a listed person their photo and its credit', () => {
    expect(portraitOf('Теменужка Петкова', persons)).toEqual({
      name: 'Теменужка Петкова',
      photo: 'persons/temenuzhka-petkova.jpg',
      credit: 'Снимка: Министерски съвет на Република България, CC BY 4.0',
      initials: 'ТП',
    });
  });

  it('matches past stray spaces and case, keeping the name as written', () => {
    const portrait = portraitOf('  теменужка   Петкова ', persons);

    expect(portrait.photo).toBe('persons/temenuzhka-petkova.jpg');
    expect(portrait.name).toBe('  теменужка   Петкова ');
  });

  it('never hands a namesake the face: the surname alone is not a match', () => {
    expect(portraitOf('Людмила Петкова', persons)).toEqual({
      name: 'Людмила Петкова',
      photo: null,
      credit: null,
      initials: 'ЛП',
    });
    expect(portraitOf('Петкова', persons).photo).toBeNull();
  });
});

describe('initialsOf', () => {
  it('takes the first letters of the first and the last name', () => {
    expect(initialsOf('Бойко Методиев Борисов')).toBe('ББ');
    expect(initialsOf('Мадона')).toBe('М');
    expect(initialsOf('Асен Василев')).toBe('АВ');
    expect(initialsOf('Канал 3')).toBe('К3');
    expect(initialsOf('')).toBe('');
  });
});
