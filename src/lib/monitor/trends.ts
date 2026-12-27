/** Patterns across the day's headlines: names on the rise and countries named together. */

import { HOURS, WINDOW, hasPublishTime, hourBin } from './derive';
import { findCountries } from './countries';
import { withoutOutlet } from './stories';
import type { StoryItem } from './types';

const COMMON = new Set(
	(
		'the and for with from into over that this than then they them their there these those what when ' +
		'where which while who whom why how has have had his her him hers its our your you are was were ' +
		'been being will would could should can may might must not but nor yet all any both each few more ' +
		'most other some such only own same too very just now new say says said tell tells told report ' +
		'reports reported according after before amid against among about above below between during ' +
		'through under until since because again further once here out off off up down back still even ' +
		'also like make makes made take takes took get gets got give gives gave see sees seen look looks ' +
		'one two three four five six seven eight nine ten first last next year years month months week ' +
		'weeks day days today yesterday tomorrow night morning time times 2025 2026 2027 january february ' +
		'march april june july august september october november december monday tuesday wednesday ' +
		'thursday friday saturday sunday people man men woman women world news live update updates ' +
		'analysis opinion video photos watch read best top many much least dont doesnt wont cant isnt ' +
		'did does doing done want wants need needs come comes going goes went set sets way ways off big ' +
		'long high low old good bad part end part help know think use used using find found show shows ' +
		'near per via vs among percent million billion trillion least nearly another around across ' +
		'without within whether despite every ever never always often sometimes'
	).split(/\s+/)
);

export interface RisingName {
	name: string;
	/** Headlines in the last 6 hours */
	recent: number;
	/** What the 18 hours before would lead one to expect in 6 hours */
	expected: number;
	outlets: number;
}

interface Word {
	text: string;
	/** Capitalized in the middle of a headline that mostly isn't, so it must be a name */
	name: boolean;
	/** Written small, so here it is an ordinary word */
	small: boolean;
}

/** Words of a headline in order. Null marks a gap, so phrases don't form across common words. */
function wordsOf(title: string): Array<Word | null> {
	const raw = withoutOutlet(title).match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*|[^\s\p{L}\p{N}]+/gu) ?? [];
	const plainWords = raw.filter((w) => /^\p{L}/u.test(w));
	const lower = plainWords.filter((w) => /^\p{Ll}/u.test(w)).length;
	const sentenceCase = lower > plainWords.length * 0.4;
	return raw.map((token, i) => {
		const text = token.replace(/['’]s$/i, '').replace(/[.'’-]+$/, '');
		const plain = text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
		if (plain.length < 3 || /^\d+$/.test(plain) || COMMON.has(plain)) return null;
		return {
			text,
			name: sentenceCase && i > 0 && /^\p{Lu}/u.test(text),
			small: /^\p{Ll}/u.test(text)
		};
	});
}

interface Tally {
	recent: number;
	before: number;
	/** Times it was clearly a name */
	named: number;
	/** Times it was clearly an ordinary word */
	small: number;
	outlets: Set<string>;
	forms: Map<string, number>;
}

/**
 * Names used much more in the last 6 hours than in the 18 before. Only names, because other
 * words that jump ("record", "customers") say little on their own. The amount of news overall is
 * allowed for, so a busy morning doesn't make everything rise.
 */
export function risingNames(items: StoryItem[], now: number, limit = 14): RisingName[] {
	const tallies = new Map<string, Tally>();
	let recentTotal = 0;
	let beforeTotal = 0;
	for (const item of items) {
		const bin = hasPublishTime(item) ? hourBin(item.timestamp, now) : null;
		if (bin === null) continue;
		const isRecent = bin >= HOURS - WINDOW;
		if (isRecent) recentTotal++;
		else beforeTotal++;

		const list = wordsOf(item.title);
		const found = new Map<string, Word>();
		list.forEach((word, i) => {
			if (!word) return;
			found.set(word.text.toLowerCase(), word);
			const next = list[i + 1];
			if (!next) return;
			const text = `${word.text} ${next.text}`;
			// The first word of a headline is always capitalized, so the second one decides
			found.set(text.toLowerCase(), {
				text,
				name: next.name && (word.name || i === 0),
				small: word.small || next.small
			});
		});
		for (const [key, { text, name, small }] of found) {
			let tally = tallies.get(key);
			if (!tally) {
				tally = { recent: 0, before: 0, named: 0, small: 0, outlets: new Set(), forms: new Map() };
				tallies.set(key, tally);
			}
			if (isRecent) {
				tally.recent++;
				tally.outlets.add(item.source);
			} else tally.before++;
			if (name) tally.named++;
			if (small) tally.small++;
			tally.forms.set(text, (tally.forms.get(text) ?? 0) + 1);
		}
	}
	if (beforeTotal === 0) return [];
	const volume = recentTotal / beforeTotal;

	// Among hundreds of headlines, three with the same name happen by chance
	const least = recentTotal > 200 ? 4 : 3;

	const ranked = [...tallies.entries()]
		.filter(([key, t]) => {
			if (t.recent < least || t.outlets.size < 3 || t.named < 2) return false;
			// "Secret Service" doesn't make "secret" a name
			if (t.named < t.small * 3) return false;
			// "Donald Trump" isn't news when "Trump" is everywhere anyway
			const parts = key.split(' ');
			return parts.length < 2 || parts.every((p) => t.recent >= tallies.get(p)!.recent * 0.5);
		})
		.map(([key, t]) => {
			const expected = t.before * volume;
			return {
				key,
				name: [...t.forms].sort((a, b) => b[1] - a[1])[0][0],
				recent: t.recent,
				expected,
				outlets: t.outlets.size,
				score: (t.recent - expected) / Math.sqrt(expected + 1)
			};
		})
		// Countries have lists of their own
		.filter((t) => t.recent > t.expected * 1.5 && findCountries(t.name).length === 0)
		.sort((a, b) => b.score - a.score || b.key.length - a.key.length);

	// Between a full name and part of it ("Naim Qassem", "Qassem"), keep the full one
	const inside = (short: string, long: string) =>
		short !== long && ` ${long} `.includes(` ${short} `);
	return ranked
		.filter((t) => !ranked.some((o) => inside(t.key, o.key)))
		.slice(0, limit)
		.map(({ name, recent, expected, outlets }) => ({ name, recent, expected, outlets }));
}

export interface Pair {
	a: string;
	b: string;
	stories: number;
	/** Stories about conflict, unrest or nuclear matters */
	serious: number;
}

/** Countries named in the same story, most often first. */
export function countryPairs(
	stories: Array<{ countries: string[]; serious: boolean }>,
	limit = 40
): Pair[] {
	const pairs = new Map<string, Pair>();
	for (const { countries, serious } of stories) {
		// A story that names many countries is a list, not a link between any two of them
		if (countries.length < 2 || countries.length > 4) continue;
		const sorted = [...countries].sort();
		for (let i = 0; i < sorted.length; i++) {
			for (let j = i + 1; j < sorted.length; j++) {
				const key = sorted[i] + sorted[j];
				const pair = pairs.get(key) ?? { a: sorted[i], b: sorted[j], stories: 0, serious: 0 };
				pair.stories++;
				if (serious) pair.serious++;
				pairs.set(key, pair);
			}
		}
	}
	return [...pairs.values()]
		.sort((x, y) => y.stories - x.stories || y.serious - x.serious)
		.slice(0, limit);
}
