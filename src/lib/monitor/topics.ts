/**
 * Topics a reader makes: what a headline must say to belong, and how they are written down to
 * share. Nothing here suggests a topic; those come from the headlines (trends.ts).
 */

import type { NewsItem } from '$lib/types';
import { COUNTRIES, country } from './countries';
import type { TopicRow } from './trends';
import { hasPublishTime, hourlyCounts, sum, WINDOW } from './derive';
import type { WorldStory } from './tags';

export interface TopicFields {
	name: string;
	/** A headline must have one of these. Without any, being about one of the countries is enough. */
	words: string[];
	/** Headlines with one of these don't count */
	not: string[];
	/** Country codes. With words as well, a story must have both. */
	countries: string[];
}

export interface Topic extends TopicFields {
	id: string;
}

const MAX_NAME = 60;
const MAX_WORDS = 30;
export const MAX_TOPICS = 40;

export function splitWords(text: string): string[] {
	const seen = new Set<string>();
	return text
		.split(/[,;\n]/)
		.map((w) => w.trim().replace(/\s+/g, ' ').replace(/^"|"$/g, ''))
		.filter((w) => {
			const key = w.toLowerCase();
			return w !== '' && !seen.has(key) && seen.add(key);
		});
}

const patterns = new Map<string, RegExp>();

/**
 * Whole words only, so "war" doesn't match "software". Words of four letters or more also match
 * longer forms ("Iran" in "Iranian"). Short words in capitals, such as WHO or ICE, must be in
 * capitals in the headline too.
 */
function patternFor(word: string): RegExp {
	let pattern = patterns.get(word);
	if (!pattern) {
		const text = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
		const strict = word.length <= 4 && /[A-Z]/.test(word) && word === word.toUpperCase();
		const ending = strict || word.length <= 3 ? 's?(?![\\p{L}\\p{N}])' : '';
		pattern = new RegExp(`(?<![\\p{L}\\p{N}])${text}${ending}`, strict ? 'u' : 'iu');
		patterns.set(word, pattern);
	}
	return pattern;
}

const hasOne = (text: string, words: string[]) => words.some((w) => patternFor(w).test(text));

/** Whether a text says what the topic asks for, countries aside. */
function saysIt(topic: TopicFields, text: string): boolean {
	return (topic.words.length === 0 || hasOne(text, topic.words)) && !hasOne(text, topic.not);
}

export function matchesText(topic: TopicFields, text: string, countries: string[]): boolean {
	return (
		(topic.countries.length === 0 || topic.countries.some((c) => countries.includes(c))) &&
		saysIt(topic, text)
	);
}

/** One headline of a story is enough: the others tell the same event in other words. */
export function matchesStory(topic: TopicFields, story: WorldStory): boolean {
	return (
		(topic.countries.length === 0 || topic.countries.some((c) => story.countries.includes(c))) &&
		story.items.some((i) => saysIt(topic, i.title))
	);
}

/** Tidy up what a reader typed, a browser saved or a link carried. Null if nothing usable is left. */
export function cleanTopic(input: unknown): TopicFields | null {
	if (typeof input !== 'object' || input === null) return null;
	const raw = input as Record<string, unknown>;
	const list = (value: unknown) =>
		(Array.isArray(value) ? value : []).filter((v): v is string => typeof v === 'string');
	const words = splitWords(list(raw.words).join(',')).slice(0, MAX_WORDS);
	const countries = [...new Set(list(raw.countries))].filter((c) => country(c));
	const typed = typeof raw.name === 'string' ? raw.name.trim().replace(/\s+/g, ' ') : '';
	const name = (typed || words[0] || country(countries[0])?.name || '').slice(0, MAX_NAME);
	if (!name) return null;
	const not = splitWords(list(raw.not).join(',')).slice(0, MAX_WORDS);
	if (words.length > 0 || countries.length > 0) return { name, words, not, countries };
	// Only a name: a country's stands for the country, which also matches its people and capital
	const named = COUNTRIES.find((c) => c.name.toLowerCase() === name.toLowerCase());
	return named
		? { name: named.name, words: [], not, countries: [named.code] }
		: { name, words: [name], not, countries: [] };
}

/** Two topics that ask for the same are one, whatever they are called. */
export function sameTopic(a: TopicFields, b: TopicFields): boolean {
	const key = (t: TopicFields) =>
		JSON.stringify([t.words, t.not, t.countries].map((l) => l.map((w) => w.toLowerCase()).sort()));
	return key(a) === key(b);
}

/** What a topic looks for, in words. */
export function describeTopic(topic: TopicFields): string {
	const places = topic.countries.map((c) => country(c)?.name ?? c).join(' or ');
	const words = topic.words.map((w) => `“${w}”`).join(' or ');
	const wanted = words
		? `Headlines with ${words}${places ? `, about ${places}` : ''}`
		: `Headlines about ${places}`;
	return topic.not.length > 0
		? `${wanted}, without ${topic.not.map((w) => `“${w}”`).join(' or ')}`
		: wanted;
}

/** The topic as a row for the hour-by-hour tables. */
export function rowOf(topic: Topic, stories: WorldStory[], now: number) {
	const items: NewsItem[] = stories.flatMap((s) => s.items);
	const hourly = hourlyCounts(items.filter(hasPublishTime), now);
	return {
		id: topic.id,
		name: topic.name,
		items,
		sources: [...new Set(items.map((i) => i.source))],
		hourly,
		recent: sum(hourly.slice(-WINDOW)),
		previous: sum(hourly.slice(-2 * WINDOW, -WINDOW))
	} satisfies Partial<TopicRow>;
}

/** The countries a topic is about: those chosen, or the ones its stories keep naming. */
export function placesOf(topic: TopicFields, stories: WorldStory[], limit = 5): string[] {
	if (topic.countries.length > 0) return topic.countries;
	const counts = new Map<string, number>();
	for (const s of stories) for (const c of s.countries) counts.set(c, (counts.get(c) ?? 0) + 1);
	const enough = Math.max(2, stories.length / 10);
	return [...counts]
		.filter(([, n]) => n >= enough)
		.sort((a, b) => b[1] - a[1])
		.slice(0, limit)
		.map(([code]) => code);
}

/** A search for GDELT, or null where it has nothing to add: countries alone are covered already. */
export function searchFor(topic: TopicFields): string | null {
	const usable = (w: string) => w.replace(/["()]/g, '').trim();
	const quote = (w: string) => (/^[\p{L}\p{N}]+$/u.test(w) ? w : `"${w}"`);
	const any = (list: string[]) => (list.length > 1 ? `(${list.join(' OR ')})` : list[0]);
	// GDELT turns the whole search down if one word is shorter than this
	const words = topic.words.map(usable).filter((w) => w.length > 2);
	if (words.length === 0) return null;
	const places = topic.countries
		.map((c) => quote(country(c)?.name ?? ''))
		.filter((c) => c !== '""');
	const not = topic.not.map(usable).filter((w) => w.length > 2);
	return [
		any(words.slice(0, 12).map(quote)),
		...(places.length > 0 ? [any(places.slice(0, 6))] : []),
		...not.slice(0, 6).map((w) => `-${quote(w)}`)
	].join(' ');
}

/** Topics as text for the end of a link. */
export function packTopics(topics: TopicFields[]): string {
	const json = JSON.stringify(topics.map((t) => [t.name, t.words, t.not, t.countries]));
	const bytes = String.fromCharCode(...new TextEncoder().encode(json));
	return btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The topics in a link. Anyone can write one, so everything in it is checked. */
export function unpackTopics(text: string): TopicFields[] {
	try {
		const bytes = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
		const json = new TextDecoder().decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0)));
		const list = JSON.parse(json) as unknown;
		if (!Array.isArray(list)) return [];
		return list.slice(0, MAX_TOPICS).flatMap((t: unknown) => {
			if (!Array.isArray(t)) return [];
			const [name, words, not, countries] = t as unknown[];
			return cleanTopic({ name, words, not, countries }) ?? [];
		});
	} catch {
		return [];
	}
}
