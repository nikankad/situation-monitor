/** Patterns across the day's headlines: topics, names on the rise and countries named together. */

import { outletNamed } from '$lib/config/directory';
import type { NewsItem } from '$lib/types';
import {
	HOURS,
	WINDOW,
	hasPublishTime,
	hourBin,
	hourlyCounts,
	sum,
	toneOf,
	type Tone
} from './derive';
import { COUNTRY_MARK, markCountries } from './countries';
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
		'weeks day days today yesterday tomorrow night morning time times jan feb mar apr jun jul aug sep sept oct nov dec january february ' +
		'march april june july august september october november december monday tuesday wednesday ' +
		'thursday friday saturday sunday people man men woman women world news live update updates ' +
		'analysis opinion video photos watch read best top many much least dont doesnt wont cant isnt ' +
		'did does doing done want wants need needs come comes going goes went set sets way ways off big ' +
		'long high low old good bad part end part help know think use used using find found show shows ' +
		'near per via vs among percent million billion trillion least nearly another around across ' +
		'without within whether despite every ever never always often sometimes christmas'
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

/**
 * Titles, offices and kinds of place. They say nothing alone or together ("Prime Minister"), but
 * can be part of a name ("White House", "Strait of Hormuz").
 */
const GENERIC = new Set(
	(
		'president presidents vice prime minister ministers ministry foreign defence defense interior ' +
		'finance secretary government parliament senate senator congress house court supreme high ' +
		'police army navy air force forces guard military state states federal national international ' +
		'united party king queen prince governor mayor judge general chief leader opposition ' +
		'republicans republican democrats democrat asia asian europe european europeans africa african ' +
		'america american americans middle east eastern west western north northern south southern ' +
		'central arab strait sea gulf ocean bay canal river lake island islands mount valley airport ' +
		'port coast bank street square city county province region university church department agency ' +
		'council commission committee union office service war day eve ceo ceos capital globe cross max'
	).split(' ')
);

/** Only names together with another word: "Red Sea", "White House" */
const COLORS = new Set(['red', 'black', 'white', 'blue', 'green', 'gold', 'golden', 'cold', 'new']);

interface Word {
	text: string;
	/** Capitalized in the middle of a headline that mostly isn't, so it must be a name */
	name: boolean;
	/** Written small, so here it is an ordinary word */
	small: boolean;
	/** Says nothing alone: a country, which has lists of its own, or a word such as "minister" */
	country: boolean;
	generic: boolean;
}

/**
 * Words of a headline in order. Null marks a gap, so phrases don't form across common words.
 * "of" stays, for "Strait of Hormuz".
 */
function wordsOf(title: string): Array<Word | 'of' | null> {
	const text = markCountries(withoutOutlet(title));
	const raw = text.match(/[\p{L}\p{N}][\p{L}\p{N}_'’.-]*|[^\s\p{L}\p{N}]+/gu) ?? [];
	const plainWords = raw.filter((w) => /^\p{L}/u.test(w));
	const lower = plainWords.filter((w) => /^\p{Ll}/u.test(w)).length;
	const sentenceCase = lower > plainWords.length * 0.4;
	return raw.map((token, i) => {
		if (token === 'of') return 'of';
		const text = token.replace(/['’]s$/i, '').replace(/[.'’-]+$/, '');
		const plain = text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
		const country = text.endsWith(COUNTRY_MARK);
		if (!country && (plain.length < 3 || /^\d+$/.test(plain) || COMMON.has(plain))) return null;
		return {
			text: country ? text.slice(0, -1).replaceAll('_', ' ') : text,
			name: sentenceCase && i > 0 && /^\p{Lu}/u.test(text),
			small: /^\p{Ll}/u.test(text),
			country,
			generic: country || GENERIC.has(plain)
		};
	});
}

/** Single words and phrases of a headline that could be names. */
function phrasesOf(title: string): Map<string, Word> {
	const list = wordsOf(title);
	const found = new Map<string, Word>();
	const beforeCountry = (i: number) => {
		const next = list[i + 1];
		return next !== null && typeof next === 'object' && next.country;
	};
	list.forEach((word, i) => {
		if (!word || word === 'of') return;
		const joined = list[i + 1] === 'of';
		const next = list[joined ? i + 2 : i + 1];
		// "Trump" stands for a country, so the "Donald" before it isn't a name of its own
		const cut = beforeCountry(i);
		if (!word.generic && !cut && !COLORS.has(word.text.toLowerCase())) {
			found.set(word.text.toLowerCase(), word);
		}
		if (!next || next === 'of') return;
		// "Geneva Accord" and "Strait of Hormuz", but not "Trump Iran" or "Foreign Minister"
		if (next.country ? !joined || word.country : word.generic && next.generic) return;
		if (beforeCountry(joined ? i + 2 : i + 1)) return;
		const text = `${word.text}${joined ? ' of ' : ' '}${next.text}`;
		// The first word of a headline is always capitalized, so the second one decides
		found.set(text.toLowerCase(), {
			text,
			name: next.name && (word.name || i === 0),
			small: word.small || next.small,
			country: false,
			generic: false
		});
	});
	return found;
}

interface Tally {
	recent: number;
	before: number;
	/** Times it was clearly a name */
	named: number;
	/** Times it was clearly an ordinary word */
	small: number;
	/** Outlets that used it in the last 6 hours */
	outlets: Set<string>;
	forms: Map<string, number>;
	items: NewsItem[];
}

/** Every word and phrase in the last 24 hours of headlines. */
function tallyNames(items: NewsItem[], now: number): Map<string, Tally> {
	const tallies = new Map<string, Tally>();
	for (const item of items) {
		const bin = hourBin(item.timestamp, now);
		if (bin === null) continue;
		const timed = hasPublishTime(item);
		for (const [key, { text, name, small }] of phrasesOf(item.title)) {
			let tally = tallies.get(key);
			if (!tally) {
				tally = {
					recent: 0,
					before: 0,
					named: 0,
					small: 0,
					outlets: new Set(),
					forms: new Map(),
					items: []
				};
				tallies.set(key, tally);
			}
			tally.items.push(item);
			if (timed && bin >= HOURS - WINDOW) {
				tally.recent++;
				tally.outlets.add(item.source);
			} else if (timed) tally.before++;
			if (name) tally.named++;
			if (small) tally.small++;
			tally.forms.set(text, (tally.forms.get(text) ?? 0) + 1);
		}
	}
	return tallies;
}

const wordsIn = (key: string) => key.split(' ').filter((w) => w !== 'of');

/** "Secret Service" doesn't make "secret" a name, and an outlet isn't news. */
function isName(t: Tally): boolean {
	return t.named >= 2 && t.named >= t.small * 3 && !outletNamed(formOf(t));
}

const formOf = (t: Tally) => [...t.forms].sort((a, b) => b[1] - a[1])[0][0];

/** Whether one name is part of the other: "Qassem" and "Naim Qassem". */
const isPart = (short: string, long: string) =>
	short !== long && ` ${long} `.includes(` ${short} `);

/**
 * Names used much more in the last 6 hours than in the 18 before. Only names, because other
 * words that jump ("record", "customers") say little on their own. The amount of news overall is
 * allowed for, so a busy morning doesn't make everything rise.
 */
export function risingNames(items: StoryItem[], now: number, limit = 14): RisingName[] {
	const hourly = hourlyCounts(items.filter(hasPublishTime), now);
	const recentTotal = sum(hourly.slice(-WINDOW));
	const beforeTotal = sum(hourly.slice(0, -WINDOW));
	if (beforeTotal === 0) return [];
	const volume = recentTotal / beforeTotal;
	const tallies = tallyNames(items, now);

	// Among hundreds of headlines, three with the same name happen by chance
	const least = recentTotal > 200 ? 4 : 3;

	const ranked = [...tallies.entries()]
		.filter(([key, t]) => {
			if (t.recent < least || t.outlets.size < 3 || !isName(t)) return false;
			// "Donald Trump" isn't news when "Trump" is everywhere anyway
			const parts = wordsIn(key);
			return (
				parts.length < 2 || parts.every((p) => t.recent >= (tallies.get(p)?.recent ?? 0) * 0.5)
			);
		})
		.map(([key, t]) => {
			const expected = t.before * volume;
			return {
				key,
				name: formOf(t),
				recent: t.recent,
				expected,
				outlets: t.outlets.size,
				score: (t.recent - expected) / Math.sqrt(expected + 1)
			};
		})
		.filter((t) => t.recent > t.expected * 1.5)
		.sort((a, b) => b.score - a.score || b.key.length - a.key.length);

	return ranked
		.filter((t) => !ranked.some((o) => isPart(t.key, o.key)))
		.slice(0, limit)
		.map(({ name, recent, expected, outlets }) => ({ name, recent, expected, outlets }));
}

export interface TopicRow {
	id: string;
	name: string;
	items: NewsItem[];
	sources: string[];
	hourly: number[];
	/** Headlines in the last 6 hours, and in the 6 before */
	recent: number;
	previous: number;
	/** The change in count, allowing for more or less news overall. Above 1 is rising. */
	ratio: number;
	/** How sure the change is real and not chance. Useful for ranking topics of any size. */
	pace: number;
	tone: Tone;
}

/** Topics that mostly share their headlines are one topic. */
const SAME_TOPIC = 0.5;

/**
 * What the day's headlines are about, besides countries: the names that most of them share. There
 * is no list of topics to look for, so one exists only while the headlines mention it.
 */
export function topicRows(news: NewsItem[], now: number, limit = 24): TopicRow[] {
	const tallies = tallyNames(news, now);
	const total = hourlyCounts(news.filter(hasPublishTime), now);
	const before = sum(total.slice(-2 * WINDOW, -WINDOW));
	const volume = before > 0 ? sum(total.slice(-WINDOW)) / before : 1;

	const ranked = [...tallies.entries()]
		.filter(([key, t]) => {
			if (t.items.length < 3 || !isName(t)) return false;
			if (new Set(t.items.map((i) => i.source)).size < 3) return false;
			// A phrase speaks for a word when most of the headlines with the word use the phrase
			return !wordsIn(key).some(
				(w) => w !== key && t.items.length < (tallies.get(w)?.items.length ?? 0) * SAME_TOPIC
			);
		})
		.sort(([a, x], [b, y]) => y.items.length - x.items.length || b.length - a.length);

	const chosen: Array<{ key: string; tally: Tally; ids: Set<string> }> = [];
	for (const [key, tally] of ranked) {
		if (chosen.length === limit) break;
		// The full name goes before a part of it that is only a little more common
		if (ranked.some(([other]) => isPart(key, other))) continue;
		const ids = new Set(tally.items.map((i) => i.id));
		const shared = (o: Set<string>) => [...ids].filter((id) => o.has(id)).length;
		if (chosen.some((c) => shared(c.ids) > ids.size * SAME_TOPIC)) continue;
		chosen.push({ key, tally, ids });
	}

	return chosen
		.map(({ key, tally }) => {
			const hourly = hourlyCounts(tally.items.filter(hasPublishTime), now);
			const recent = sum(hourly.slice(-WINDOW));
			const previous = sum(hourly.slice(-2 * WINDOW, -WINDOW));
			const expected = previous * volume;
			return {
				id: key,
				name: formOf(tally),
				items: tally.items,
				sources: [...new Set(tally.items.map((i) => i.source))],
				hourly,
				recent,
				previous,
				ratio: recent / Math.max(1, expected),
				pace: (recent - expected) / Math.sqrt(Math.max(1, recent + expected)),
				tone: toneOf(tally.items)
			};
		})
		.sort((a, b) => b.recent - a.recent || b.items.length - a.items.length);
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
