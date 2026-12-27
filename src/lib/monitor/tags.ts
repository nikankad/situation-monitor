/** Which countries and kinds of event headlines and stories are about. */

import { OUTLETS } from '$lib/config/outlets';
import { findCountries } from './countries';
import type { Story } from './derive';
import { isWorldAffairs, kindsOf, SERIOUS, type Kind } from './events';
import type { StoryItem } from './types';

export interface Tags {
	countries: string[];
	kinds: Kind[];
}

export interface WorldStory extends Story, Tags {}

/** Tags for each title. Titles don't change, so one look at each is enough. */
const known = new Map<string, Tags>();

export function tagsFor(title: string): Tags {
	let found = known.get(title);
	if (!found) {
		found = { countries: findCountries(title), kinds: kindsOf(title) };
		known.set(title, found);
	}
	return found;
}

const STRICT_CATEGORIES = new Set(['tech', 'ai', 'finance']);
const STRICT_OUTLETS = new Set([...OUTLETS.values()].filter((o) => o.strict).map((o) => o.name));

/** Whether each headline is about world affairs. Its text and outlet don't change either. */
const aboutWorldById = new Map<string, boolean>();

export function aboutWorld(item: StoryItem): boolean {
	let answer = aboutWorldById.get(item.id);
	if (answer === undefined) {
		const { countries, kinds } = tagsFor(item.title);
		const strict = STRICT_CATEGORIES.has(item.category) || STRICT_OUTLETS.has(item.source);
		answer = isWorldAffairs(item.title, strict, countries, kinds);
		aboutWorldById.set(item.id, answer);
	}
	return answer;
}

/** Tags that the story's own headline has, or that enough of the other wordings share. */
export function withTags(story: Story): WorldStory {
	const own = tagsFor(story.title);
	const all = story.items.map((i) => tagsFor(i.title));
	const enough = Math.max(1, Math.ceil(all.length / 4));
	const pick = <T>(first: T[], lists: T[][]) => {
		const counts = new Map<T, number>();
		for (const list of lists) for (const x of list) counts.set(x, (counts.get(x) ?? 0) + 1);
		const added = [...counts].filter(([x, n]) => n >= enough && !first.includes(x));
		return [...first, ...added.sort((a, b) => b[1] - a[1]).map(([x]) => x)];
	};
	return {
		...story,
		countries: pick(
			own.countries,
			all.map((t) => t.countries)
		),
		kinds: pick(
			own.kinds,
			all.map((t) => t.kinds)
		)
	};
}

export function isSerious(tags: { kinds: Kind[] }): boolean {
	return tags.kinds.some((k) => SERIOUS.has(k));
}
