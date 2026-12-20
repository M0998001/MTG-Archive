// Private tags. A stack keeps the ids of its tags, so a tag can be renamed without touching a card.
import type { Entry, Tag } from '../store/types.ts';
import { plain } from './cards.ts';

type Named = Pick<Tag, 'id' | 'name'>;
export const TAG_LENGTH = 40;
/** An id from a saved search, as opposed to a name someone typed. */
const ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;
export const tagKey = (name: string) => plain(name).replace(/\s+/g, ' ').trim();
/** Always in the same order, so two stacks with the same tags are the same. */
export const cleanTags = (ids: Iterable<string>): string[] => [...new Set(ids)].sort();

/** The tags someone means: the one with this id, or with exactly this name, or else any with it in their name. */
export function tagsCalled<T extends Named>(value: string, tags: T[]): T[] {
  if (ID.test(value)) return tags.filter((t) => t.id === value.toLowerCase());
  const k = tagKey(value), exact = tags.filter((t) => tagKey(t.name) === k);
  return exact.length || !k ? exact : tags.filter((t) => tagKey(t.name).includes(k));
}

/** A name for each tag that tells it from any other. Two phones can each make one with the same name. */
export function tagLabel(t: Named, all: Named[]): string {
  const alike = all.filter((x) => tagKey(x.name) === tagKey(t.name)).sort((a, b) => (a.id < b.id ? -1 : 1)), i = alike.findIndex((x) => x.id === t.id);
  return i > 0 ? `${t.name} (${i + 1})` : t.name;
}
/** The names of a stack's tags. One that was deleted on another phone isn't among them. */
export const tagNames = (e: Pick<Entry, 'tags'>, all: Named[]): string[] => (e.tags?.length ? all.filter((t) => e.tags!.includes(t.id)).map((t) => tagLabel(t, all)) : []);
