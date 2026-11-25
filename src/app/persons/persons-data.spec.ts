import { describe, expect, it } from 'vitest';

import hypothesesFile from '../../../public/data/hypotheses.json';
import personsFile from '../../../public/data/persons.json';
import { HypothesesData, PersonEntry } from '../charts/timeline/timeline.model';

/* The shipped file itself: every face is someone the hypotheses quote, and carries its source
   and the credit its licence asks for. */
const persons = personsFile as PersonEntry[];
const hypotheses = (hypothesesFile as unknown as HypothesesData).hypotheses;
const quoted = new Set(
  hypotheses.flatMap(({ author, sources = [] }) => [author, ...sources.map((s) => s.author)]),
);

describe('persons.json', () => {
  it('lists each person once', () => {
    const names = persons.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('has only people the hypotheses quote, by the name they are quoted under', () => {
    for (const { name } of persons) expect(quoted.has(name), name).toBe(true);
  });

  it('points each at a photo under public/persons, with its source and credit', () => {
    for (const { name, photo, photoSource, photoCredit } of persons) {
      expect(photo, name).toMatch(/^persons\/[a-z0-9-]+\.jpg$/);
      expect(photoSource, name).toMatch(/^https:\/\//);
      expect(photoCredit, name).toMatch(/, CC (BY|0)/);
    }
  });
});
