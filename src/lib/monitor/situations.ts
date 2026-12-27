/**
 * Groups the day's stories into the ongoing situations they belong to, such as a war between two
 * countries, so that hundreds of stories can be read as a dozen.
 *
 * Countries that keep turning up in the same stories form one situation. Each story then goes to
 * the situation that covers most of the countries it names.
 */

import { compare, type Comparison } from '$lib/archive/baseline';
import type { History } from '$lib/archive/types';
import { country } from './countries';
import type { Kind } from './events';
import { assignStories } from './stories';
import { isSerious, type WorldStory } from './tags';

/** Named in stories about everything, so it joins situations but never links two of them. */
const HUB = 'USA';
/** The part of a country's stories another must share to join it */
const LINK = 0.33;
const HUB_LINK = 0.3;
const MIN_LINKED = 3;
const MAX_COUNTRIES = 6;
/** Name a country only if this share of the situation's stories mention it, and at most three. */
const NAMED = 0.12;
const MAX_NAMES = 3;
/** A story that names more countries than this is a list, not a link between them. */
const MAX_NAMED = 4;
/** Headlines this alike, within one situation, are developments of one event. */
const SAME_EVENT = 0.3;

export interface SituationEvent {
	id: string;
	/** The most widely carried story comes first */
	stories: WorldStory[];
	title: string;
	outlets: number;
	firstSeen: number;
	lastSeen: number;
}

export interface Situation {
	/** Its country codes, sorted, as in "RUS-UKR" */
	id: string;
	name: string;
	countries: string[];
	stories: WorldStory[];
	events: SituationEvent[];
	/** Most common first */
	kinds: Kind[];
	/** Share of its weight that is conflict, unrest or nuclear, from 0 to 1 */
	serious: number;
	weight: number;
	/** Violence there against what is usual */
	violence: Comparison | null;
	lastSeen: number;
}

/** Ten outlets with the same agency text say little more than one. */
export function weigh(story: WorldStory): number {
	const reach = Math.min(story.outlets, story.versions);
	return Math.log2(1 + reach) * (isSerious(story) ? 1.6 : 1);
}

const WITH_THE = new Set([
	'USA',
	'PSE',
	'GBR',
	'ARE',
	'PHL',
	'NLD',
	'CAF',
	'COD',
	'DOM',
	'BHS',
	'GMB',
	'MDV',
	'SLB',
	'MHL',
	'COM',
	'SYC'
]);

/** "Russia and Ukraine", "Cuba and the United States" */
export function nameOf(codes: string[], inText = false): string {
	const names = codes.map((code, i) => {
		const name = country(code)?.name ?? code;
		return WITH_THE.has(code) && (inText || i > 0) && !/^the /i.test(name) ? `the ${name}` : name;
	});
	return names.length < 2
		? (names[0] ?? '')
		: `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function add<K>(map: Map<K, number>, key: K, amount: number): void {
	map.set(key, (map.get(key) ?? 0) + amount);
}

const pairKey = (a: string, b: string) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Sets of countries whose stories overlap. */
function groupCountries(stories: WorldStory[]): Map<string, string[]> {
	const alone = new Map<string, number>();
	const shared = new Map<string, number>();
	const times = new Map<string, number>();
	for (const story of stories) {
		const codes = story.countries.filter((c) => c !== HUB);
		const w = weigh(story);
		for (const c of codes) add(alone, c, w);
		if (codes.length > MAX_NAMED) continue;
		for (let i = 0; i < codes.length; i++) {
			for (let j = i + 1; j < codes.length; j++) {
				add(shared, pairKey(codes[i], codes[j]), w);
				add(times, pairKey(codes[i], codes[j]), 1);
			}
		}
	}

	const groupOf = new Map<string, string[]>([...alone.keys()].map((c) => [c, [c]]));
	for (;;) {
		// Join the pair with the most in common first, so that small neighbors don't take the place
		// of the countries a situation is really about
		let best: [string[], string[]] | null = null;
		let bestTogether = 0;
		for (const key of shared.keys()) {
			const [a, b] = key.split('-').map((c) => groupOf.get(c)!);
			if (a === b || a.length + b.length > MAX_COUNTRIES) continue;
			let together = 0;
			let count = 0;
			for (const x of a) {
				for (const y of b) {
					together += shared.get(pairKey(x, y)) ?? 0;
					count += times.get(pairKey(x, y)) ?? 0;
				}
			}
			const total = (g: string[]) => g.reduce((sum, c) => sum + (alone.get(c) ?? 0), 0);
			if (count < MIN_LINKED || together < LINK * Math.min(total(a), total(b))) continue;
			if (together > bestTogether) {
				best = [a, b];
				bestTogether = together;
			}
		}
		if (!best) return groupOf;
		const merged = [...best[0], ...best[1]];
		for (const c of merged) groupOf.set(c, merged);
	}
}

/** Put the developments of one event together, most widely carried first. */
export function groupEvents(stories: WorldStory[]): SituationEvent[] {
	const ids = assignStories(
		stories.map((s) => ({ ...s.items[0], id: s.id, title: s.title, timestamp: s.firstSeen })),
		undefined,
		SAME_EVENT
	);
	const groups = new Map<string, WorldStory[]>();
	for (const story of stories) {
		const id = ids.get(story.id)!;
		const list = groups.get(id);
		if (list) list.push(story);
		else groups.set(id, [story]);
	}
	return [...groups.values()]
		.map((list) => {
			list.sort((a, b) => weigh(b) - weigh(a) || b.outlets - a.outlets);
			return {
				id: list[0].id,
				stories: list,
				title: list[0].title,
				outlets: Math.max(
					new Set(list.flatMap((s) => s.sources)).size,
					...list.map((s) => s.outlets)
				),
				firstSeen: Math.min(...list.map((s) => s.firstSeen)),
				lastSeen: Math.max(...list.map((s) => s.lastSeen))
			};
		})
		.sort((a, b) => eventWeight(b) - eventWeight(a));
}

/** Its best-covered story, and a little for each follow-up, so repeats don't outweigh reach. */
const eventWeight = (event: SituationEvent) =>
	event.stories.reduce((sum, s, i) => sum + weigh(s) / (i + 1), 0);

export function findSituations(stories: WorldStory[], history: History | null): Situation[] {
	const placed = stories.filter((s) => s.countries.length > 0 && s.kinds.length > 0);
	const groupOf = groupCountries(placed);

	const members = new Map<string[], WorldStory[]>();
	const hubGroup = [HUB];
	for (const story of placed) {
		// The country named first in the headline counts most
		const votes = new Map<string[], number>();
		story.countries.forEach((c, i) => {
			if (c !== HUB) add(votes, groupOf.get(c)!, 1 / (i + 1) + 0.5);
		});
		const group = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? hubGroup;
		const list = members.get(group);
		if (list) list.push(story);
		else members.set(group, [story]);
	}

	return [...members]
		.map(([group, own]): Situation => {
			const weight = own.reduce((sum, s) => sum + weigh(s), 0);
			const sum = (list: WorldStory[]) => list.reduce((total, s) => total + weigh(s), 0);
			const mentions = (code: string) => sum(own.filter((s) => s.countries.includes(code)));
			const codes = [...group]
				.sort((a, b) => mentions(b) - mentions(a))
				.filter((c, i) => i === 0 || (i < MAX_NAMES && mentions(c) >= weight * NAMED));
			if (!codes.includes(HUB) && mentions(HUB) >= weight * HUB_LINK) codes.push(HUB);
			const kinds = new Map<Kind, number>();
			for (const s of own) for (const k of s.kinds) add(kinds, k, weigh(s));
			return {
				id: [...codes].sort().join('-'),
				name: nameOf(codes),
				countries: codes,
				stories: own.sort((a, b) => weigh(b) - weigh(a) || b.lastSeen - a.lastSeen),
				events: groupEvents([...own]),
				kinds: [...kinds].sort((a, b) => b[1] - a[1]).map(([k]) => k),
				serious: sum(own.filter(isSerious)) / weight,
				weight,
				violence: compare(
					history,
					'conflict',
					codes.filter((c) => c !== HUB || codes.length === 1)
				),
				lastSeen: Math.max(...own.map((s) => s.lastSeen))
			};
		})
		.sort((a, b) => rank(b) - rank(a));
}

/** Situations with fighting or unrest come before busy but calm ones. */
function rank(s: Situation): number {
	const boost = s.violence?.trend === 'far above' ? 1.5 : s.violence?.trend === 'above' ? 1.2 : 1;
	return s.weight * (0.4 + s.serious) * boost;
}

/** A situation by id. Its countries can change within a day, so take the closest one. */
export function matchSituation(id: string, situations: Situation[]): Situation | undefined {
	const exact = situations.find((s) => s.id === id);
	if (exact) return exact;
	const wanted = id.split('-').filter((c) => c !== HUB);
	const overlap = (s: Situation) => s.countries.filter((c) => wanted.includes(c)).length;
	const closest = [...situations].sort((a, b) => overlap(b) - overlap(a))[0];
	return closest && overlap(closest) > 0 ? closest : undefined;
}
