/**
 * What a reader set up: their topics, and what they want more or less of. Kept in the browser, and
 * in their account when they have one. The server and the site both use this file.
 */

import { country } from './countries';
import { KINDS, type Kind } from './events';
import type { Tags } from './tags';
import { cleanTopic, MAX_TOPICS, sameTopic, type Topic } from './topics';

/** Something a story is about: "c:SDN" for a country, "k:conflict" for a kind of event. */
export type Subject = `c:${string}` | `k:${string}`;

export const ORDERS = ['you', 'live', 'top'] as const;
export type Order = (typeof ORDERS)[number];

export interface Profile {
	topics: Topic[];
	/** What the reader asked for more (1) or less (-1) of */
	taste: Record<string, number>;
	/** Outlets left out of For you */
	hidden: Record<string, true>;
	/** Whether to learn from the stories opened. Off until the reader turns it on. */
	learn: boolean;
	/** How many opened stories were about each subject. Which stories is not kept. */
	opened: Record<string, number>;
	/** The order headlines come in, once the reader picked one */
	order: Order | null;
	/** When the site was last open on any device */
	seen: number;
}

export const emptyProfile = (): Profile => ({
	topics: [],
	taste: {},
	hidden: {},
	learn: false,
	opened: {},
	order: null,
	seen: 0
});

export function subjectsOf(tags: Tags): Subject[] {
	return [
		...tags.countries.map((c): Subject => `c:${c}`),
		...tags.kinds.map((k): Subject => `k:${k}`)
	];
}

/** "Sudan" or "Conflict"; null for something this site doesn't know. */
export function subjectName(subject: string): string | null {
	const [type, id] = [subject.slice(0, 2), subject.slice(2)];
	if (type === 'c:') return country(id)?.name ?? null;
	return type === 'k:' && Object.hasOwn(KINDS, id) ? KINDS[id as Kind] : null;
}

const MAX_HIDDEN = 200;
const MAX_OPENED = 100_000;

/** Check what a browser or the database held, and drop whatever doesn't belong. */
export function cleanProfile(input: unknown): Profile {
	const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
	const entries = (value: unknown): Array<[string, unknown]> =>
		typeof value === 'object' && value !== null ? Object.entries(value) : [];
	const topics: Topic[] = [];
	for (const item of Array.isArray(raw.topics) ? raw.topics : []) {
		const fields = cleanTopic(item);
		const id = (item as { id?: unknown } | null)?.id;
		if (!fields || typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id)) continue;
		if (topics.length >= MAX_TOPICS || topics.some((t) => t.id === id)) continue;
		topics.push({ ...fields, id });
	}
	return {
		topics,
		taste: Object.fromEntries(
			entries(raw.taste).flatMap(([k, v]) =>
				subjectName(k) && (v === 1 || v === -1) ? [[k, v]] : []
			)
		),
		hidden: Object.fromEntries(
			entries(raw.hidden)
				.filter(([k, v]) => v === true && k.length > 0 && k.length <= 100)
				.slice(0, MAX_HIDDEN)
				.map(([k]) => [k, true as const])
		),
		learn: raw.learn === true,
		opened: Object.fromEntries(
			entries(raw.opened).flatMap(([k, v]) =>
				subjectName(k) && typeof v === 'number' && v >= 1
					? [[k, Math.min(Math.floor(v), MAX_OPENED)]]
					: []
			)
		),
		order: ORDERS.find((o) => o === raw.order) ?? null,
		seen: typeof raw.seen === 'number' && raw.seen > 0 ? raw.seen : 0
	};
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Whether two profiles hold the same, whatever order their entries were added in. */
export function sameProfile(a: Profile, b: Profile): boolean {
	const sorted = (record: object) => Object.entries(record).sort(([x], [y]) => (x < y ? -1 : 1));
	const flat = (p: Profile) => [
		p.topics,
		sorted(p.taste),
		sorted(p.hidden),
		p.learn,
		sorted(p.opened),
		p.order,
		p.seen
	];
	return same(flat(a), flat(b));
}

/** The value that changed since `base`; mine if both did. */
const pick = <T>(base: T, mine: T, theirs: T): T => (same(mine, base) ? theirs : mine);

function mergeRecords<T>(
	base: Record<string, T>,
	mine: Record<string, T>,
	theirs: Record<string, T>
): Record<string, T> {
	const merged: Record<string, T> = {};
	for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
		const value = pick(base[key], mine[key], theirs[key]);
		if (value !== undefined) merged[key] = value;
	}
	return merged;
}

function mergeTopics(base: Topic[], mine: Topic[], theirs: Topic[]): Topic[] {
	// One side only: take it whole, so that its order counts too
	if (same(theirs, base)) return mine;
	if (same(mine, base)) return theirs;
	const byId = (list: Topic[]) => Object.fromEntries(list.map((t) => [t.id, t]));
	const merged = mergeRecords(byId(base), byId(mine), byId(theirs));
	const order = [...new Set([...theirs, ...mine].map((t) => t.id))];
	return order
		.flatMap((id) => merged[id] ?? [])
		.filter((t, i, all) => all.findIndex((o) => sameTopic(o, t)) === i)
		.slice(0, MAX_TOPICS);
}

/**
 * Join what changed here and on another device since they last agreed on `base`. Something removed
 * on either side stays removed.
 */
export function mergeProfiles(base: Profile, mine: Profile, theirs: Profile): Profile {
	const opened: Record<string, number> = {};
	for (const key of new Set([...Object.keys(theirs.opened), ...Object.keys(mine.opened)])) {
		const added = (mine.opened[key] ?? 0) - (base.opened[key] ?? 0);
		const total = (theirs.opened[key] ?? 0) + added;
		if (total > 0) opened[key] = total;
	}
	return {
		topics: mergeTopics(base.topics, mine.topics, theirs.topics),
		taste: mergeRecords(base.taste, mine.taste, theirs.taste),
		hidden: mergeRecords(base.hidden, mine.hidden, theirs.hidden),
		learn: pick(base.learn, mine.learn, theirs.learn),
		opened,
		order: pick(base.order, mine.order, theirs.order),
		seen: Math.max(mine.seen, theirs.seen)
	};
}
