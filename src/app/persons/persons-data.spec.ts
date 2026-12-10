import { describe, expect, it } from 'vitest';

import hypothesesFile from '../../../public/data/hypotheses.json';
import personsFile from '../../../public/data/persons.json';
import rolesFile from '../../../public/data/roles.json';
import { GanttGroup, HypothesesData, PersonEntry } from '../charts/timeline/timeline.model';

/* The shipped file itself: every face is someone the hypotheses quote or an office-holder on the
   chart, and carries its source and the credit its licence asks for. */
const persons = personsFile as PersonEntry[];
const hypotheses = (hypothesesFile as unknown as HypothesesData).hypotheses;
const quoted = new Set(
  hypotheses.flatMap(({ author, sources = [] }) => [author, ...sources.map((s) => s.author)]),
);
const holders = new Set(
  (rolesFile as unknown as GanttGroup[]).flatMap((g) => g.items.map((i) => i.name)),
);

describe('persons.json', () => {
  it('lists each person once', () => {
    const names = persons.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('has only people the hypotheses quote or roles.json lists, by the name used there', () => {
    for (const { name } of persons) expect(quoted.has(name) || holders.has(name), name).toBe(true);
  });

  it('points each at a photo under public/persons, with its source and credit', () => {
    for (const { name, photo, photoSource, photoCredit } of persons) {
      expect(photo, name).toMatch(/^persons\/[a-z0-9-]+\.jpg$/);
      expect(photoSource, name).toMatch(/^https:\/\//);
      expect(photoCredit, name).toMatch(/, (CC( BY|0)|public domain|European Parliament)/);
    }
  });
});
