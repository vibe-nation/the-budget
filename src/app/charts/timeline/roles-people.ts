import { GanttGroup } from './timeline.model';

/** One office-holder the rows panel can search: everyone who holds a bar, once. */
export interface OfficeHolder {
  readonly name: string;
  /** How many bars the chart draws for them. */
  readonly tenures: number;
  /** The rows they sat in, in the rows' order: tells two namesakes apart. */
  readonly institutions: readonly string[];
}

/**
 * Everyone who holds a bar, merged on the exact name and sorted as Bulgarian reads. The rows in
 * `skip` hold no people: Народно събрание's bars are assemblies, the budget row's are laws.
 */
export function collectOfficeHolders(
  groups: readonly GanttGroup[],
  skip: ReadonlySet<string>,
): OfficeHolder[] {
  const holders = new Map<string, { tenures: number; institutions: string[] }>();
  for (const group of groups) {
    if (skip.has(group.name)) continue;
    for (const item of group.items) {
      if (!item.name) continue;
      let holder = holders.get(item.name);
      if (!holder) holders.set(item.name, (holder = { tenures: 0, institutions: [] }));
      holder.tenures++;
      if (!holder.institutions.includes(group.name)) holder.institutions.push(group.name);
    }
  }
  return Array.from(holders, ([name, { tenures, institutions }]) => ({
    name,
    tenures,
    institutions,
  })).sort((a, b) => a.name.localeCompare(b.name, 'bg'));
}

/** The query as the search compares it: trimmed, Bulgarian lower case. */
export function normalizeQuery(query: string): string {
  return query.trim().toLocaleLowerCase('bg');
}

/* Every word of the query in the name, in any order: „борисов бойко“ reaches Бойко Борисов. */
function nameMatches(name: string, query: string): boolean {
  const haystack = name.toLocaleLowerCase('bg');
  return query.split(/\s+/).every((word) => haystack.includes(word));
}

/**
 * The office-holders who answer `query`, already normalised; an empty one lists everyone. A name
 * that starts with the query leads: „Бор“ reaches Борисов before those whose middle name holds it.
 */
export function searchOfficeHolders<T extends OfficeHolder>(
  holders: readonly T[],
  query: string,
): T[] {
  if (!query) return [...holders];
  const rank = (holder: T) => (holder.name.toLocaleLowerCase('bg').startsWith(query) ? 0 : 1);
  return holders
    .filter((holder) => nameMatches(holder.name, query))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'bg'));
}
