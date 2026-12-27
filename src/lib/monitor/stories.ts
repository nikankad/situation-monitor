/**
 * Groups articles about the same event into one story.
 *
 * Outlets word the same event differently, so matching exact headlines finds almost nothing.
 * This compares the words two headlines share, giving rare words ("Hormuz") more weight than
 * common ones ("government"), and only joins articles published close together.
 */

import { outletAt } from '$lib/config/directory';
import type { NewsItem } from '$lib/types';

const DAY = 24 * 60 * 60 * 1000;
/** How alike a headline must be to join a story, from 0 to 1. */
const MIN_SIMILARITY = 0.42;
/** Headlines that share fewer words than this stay apart, however rare the words are. */
const MIN_SHARED = 3;

const COMMON = new Set(
	(
		'a an the and or but if as at by for from in into of off on onto out over per to up via with ' +
		'about after again against amid among before between during under while without ' +
		'is are was were be been being has have had do does did will would could should can may might must ' +
		'it its he she his her they their them we our us you your i my this that these those there here ' +
		'who what when where why how which not no nor so than then too very just more most new now ' +
		'say says said tell tells told report reports reported live update updates latest news video watch'
	).split(' ')
);

/** Outlets often end a headline with their own name, as in "Talks resume | Example News". */
export function withoutOutlet(title: string): string {
	const cut = title
		.replace(/\s+::.*$/, '')
		.replace(/-Xinhua$/, '')
		.replace(/\s+[|–—-]\s+[^|–—]{2,40}$/, '')
		.replace(/^[^|]{2,30}\s\|\s+/, '');
	return cut.split(/\s+/).length >= 4 ? cut : title;
}

function stem(word: string): string {
	if (word.length <= 4) return word;
	return word.replace(/(?:ies|ied)$/, 'y').replace(/(?:ing|ed|es|s)$/, '');
}

export function headlineWords(title: string): Set<string> {
	const words = withoutOutlet(title)
		.toLowerCase()
		.replace(/\s*['’]\s*s\b/g, '')
		.replace(/u\s*\.\s*s\s*\.?(?![a-z])/g, 'usa ')
		.split(/[^\p{L}\p{N}]+/u)
		.filter((w) => w.length > 1 && !COMMON.has(w));
	return new Set(words.map(stem));
}

interface Cluster {
	id: string;
	weights: Map<string, number>;
	length: number;
	latest: number;
}

const lengthOf = (weights: Iterable<number>) => {
	let total = 0;
	for (const w of weights) total += w * w;
	return Math.sqrt(total);
};

/**
 * Story id for each article id. Articles in the same story share one. `given` names articles that
 * are already known to belong together; they stay together, and new ones can join them.
 */
export function assignStories<T extends NewsItem>(
	news: T[],
	given: (item: T) => string | undefined = () => undefined,
	similarity = MIN_SIMILARITY
): Map<string, string> {
	const entries = news
		.map((item) => ({ item, words: headlineWords(item.title) }))
		.sort((a, b) => a.item.timestamp - b.item.timestamp);

	const uses = new Map<string, number>();
	for (const { words } of entries) for (const w of words) uses.set(w, (uses.get(w) ?? 0) + 1);
	const weight = (word: string) => Math.log(1 + entries.length / (uses.get(word) ?? 1));

	const clusters: Cluster[] = [];
	const byWord = new Map<string, Set<Cluster>>();
	const result = new Map<string, string>();
	const groups = new Map<string, Cluster>();

	for (const { item, words } of entries) {
		const own = new Map([...words].map((w) => [w, weight(w)]));
		const ownLength = lengthOf(own.values());

		const candidates = new Map<Cluster, number>();
		for (const w of words) {
			for (const c of byWord.get(w) ?? []) candidates.set(c, (candidates.get(c) ?? 0) + 1);
		}

		const group = given(item);
		let best: Cluster | null = (group && groups.get(group)) || null;
		if (best) candidates.clear();
		let bestScore = similarity;
		for (const [cluster, shared] of candidates) {
			if (shared < Math.min(MIN_SHARED, words.size) || item.timestamp - cluster.latest > DAY) {
				continue;
			}
			let dot = 0;
			for (const [w, value] of own) dot += value * (cluster.weights.get(w) ?? 0);
			const score = dot / (ownLength * cluster.length || 1);
			if (score >= bestScore) {
				best = cluster;
				bestScore = score;
			}
		}

		if (!best) {
			best = { id: item.id, weights: new Map(), length: 0, latest: item.timestamp };
			clusters.push(best);
		}
		if (group) groups.set(group, best);
		for (const [w, value] of own) {
			best.weights.set(w, (best.weights.get(w) ?? 0) + value);
			let holders = byWord.get(w);
			if (!holders) byWord.set(w, (holders = new Set()));
			holders.add(best);
		}
		best.length = lengthOf(best.weights.values());
		best.latest = Math.max(best.latest, item.timestamp);
		result.set(item.id, best.id);
	}
	return result;
}

/** GDELT puts spaces around punctuation: "U . S . , Iran" becomes "U.S., Iran". */
export function tidyTitle(title: string): string {
	return withoutOutlet(
		title
			.replace(/\s+([,.;:!?%])/g, '$1')
			.replace(/\b([A-Z])\. (?=[A-Z]\.)/g, '$1.')
			.replace(/\s+/g, ' ')
			.trim()
	);
}

function hostOf(link: string): string {
	try {
		return new URL(link).hostname.toLowerCase();
	} catch {
		return '';
	}
}

/** "news.bbc.co.uk" and "bbc.com" both become "bbc". */
export function outletKey(link: string): string {
	const host = hostOf(link);
	if (!host) return link;
	const parts = host.split('.');
	const country =
		parts.length > 2 && /^(?:co|com|org|net|gov|ac|edu)$/.test(parts[parts.length - 2]);
	return parts[Math.max(0, parts.length - (country ? 3 : 2))];
}

/** Use one name per outlet, so a feed and a GDELT article from the same site count once. */
export function nameOutlets<T extends NewsItem>(news: T[]): T[] {
	const names = new Map<string, string>();
	for (const item of news) {
		if (!item.id.startsWith('rss-')) continue;
		const key = outletKey(item.link);
		const known = names.get(key);
		// Sections of one outlet can have their own names ("BBC World"); the shortest covers them all
		if (!known || item.source.length < known.length) names.set(key, item.source);
	}
	return news.map((item) => {
		// The stream names its outlets itself, and often links through address shorteners
		if (item.id.startsWith('sky-')) return item;
		const source =
			outletAt(hostOf(item.link))?.name ??
			names.get(outletKey(item.link)) ??
			item.source.replace(/^www\./, '');
		return source === item.source ? item : { ...item, source };
	});
}
