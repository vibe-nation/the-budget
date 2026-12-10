import { PersonEntry } from '../charts/timeline/timeline.model';

/** The portraits of the people the hypotheses quote and of the office-holders on the chart. */
export const PERSONS_URL = 'data/persons.json';

/** A person as their name is shown: with a portrait when there is one, initials otherwise. */
export interface Portrait {
  readonly name: string;
  readonly photo: string | null;
  /** „Снимка: …, CC BY 4.0“, the credit the photo's licence asks for; null without a photo. */
  readonly credit: string | null;
  readonly initials: string;
}

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('bg');

/** The first letters of the first and the last name: „ББ“ for Бойко Методиев Борисов. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return ends.map((word) => word.charAt(0).toLocaleUpperCase('bg')).join('');
}

/**
 * The portrait of the person named, matched on the whole name only. A surname alone would hand
 * Людмила Петкова the face of Теменужка Петкова: no face is better than a wrong one.
 */
export function portraitOf(name: string, persons: readonly PersonEntry[]): Portrait {
  const entry = persons.find((person) => key(person.name) === key(name));
  return {
    name,
    photo: entry?.photo ?? null,
    credit: entry ? `Снимка: ${entry.photoCredit}` : null,
    initials: initialsOf(name),
  };
}
