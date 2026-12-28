/**
 * Collects the world's news from GDELT's raw files and writes the JSON files the site reads.
 *
 * Runs on a schedule in GitHub Actions (.github/workflows/collect.yml), which keeps the output on
 * the `data` branch. Each run reads the files published since the last one; the first run also
 * reads the past, so history is there from the start.
 */

import { gunzipSync, gzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { outletAt } from '$lib/config/directory';
import {
	countEvents,
	mergePlaces,
	noCounts,
	parseArticles,
	parseStamp,
	placesIn,
	stampOf,
	sumCounts,
	type Article
} from '$lib/archive/gdelt';
import type {
	ArchivedStory,
	DayCounts,
	EventPlace,
	Events,
	History,
	Latest,
	PastDay
} from '$lib/archive/types';
import { country, findCountries } from '$lib/monitor/countries';
import { isWorldAffairs, kindsOf } from '$lib/monitor/events';
import { assignStories, withoutOutlet } from '$lib/monitor/stories';
import type { NewsItem } from '$lib/types';
import type { ChangeState } from './changes';
import type { SignalState } from './signals';
import { unzip } from '$lib/archive/unzip';

/** The bucket behind data.gdeltproject.org, which has no valid certificate of its own. */
const SOURCE = 'https://storage.googleapis.com/data.gdeltproject.org';
const SLOT = 15 * 60 * 1000;
const HOUR = 4 * SLOT;
const DAY = 24 * HOUR;

const AT_ONCE = 8;
/** Headlines are kept this long, so a story keeps its first report. */
const KEEP_HEADLINES = 36 * HOUR;
/** Longest gap to fill in full after missed runs. */
const MAX_CATCH_UP = 25 * HOUR;
export const HISTORY_DAYS = 90;
const PAST_DAYS = 45;
/** On the first run, one file an hour gives the main stories of each past day. */
const FIRST_PAST_DAYS = 7;
const PAST_STORIES = 60;
const MAX_STORIES = 500;
const ARTICLES_PER_STORY = 6;
/** Stories only one outlet carried, for each home country */
const LOCAL_STORIES = 10;
/** Pairs of countries to keep a history for */
const PAIRS = 120;
/** Cities to publish */
const PLACES = 1200;
/** Raised when events are counted in a new way, so that the history is counted again */
const VERSION = 2;

/** [title, link, domain, time in ms] */
type Headline = [string, string, string, number];

interface HourCounts {
	articles: number;
	conflict: number;
	languages: Record<string, number>;
	/** [articles, about armed conflict, sum of tones] */
	countries: Record<string, [number, number, number]>;
}

export interface State {
	version: number;
	/** Newest 15-minute slot read */
	slot: number;
	headlines: Headline[];
	hours: Record<string, HourCounts>;
	/** Last hour each outlet was seen */
	outlets: Record<string, number>;
	events: Record<string, DayCounts>;
	/** Events in each of the last 96 slots */
	slots: Record<string, DayCounts>;
	/** Where the events of each of those slots were */
	places: Record<string, EventPlace[]>;
	past: PastDay[];
	/** What the other modules keep between runs */
	signals?: SignalState;
	changes?: ChangeState;
}

const EMPTY: State = {
	version: VERSION,
	slot: 0,
	headlines: [],
	hours: {},
	outlets: {},
	events: {},
	slots: {},
	places: {},
	past: []
};

async function inBatches<T>(list: T[], work: (item: T) => Promise<void>): Promise<void> {
	const queue = [...list];
	await Promise.all(
		Array.from({ length: AT_ONCE }, async () => {
			for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
		})
	);
}

/** One of GDELT's files as text, or null if it was never published. */
async function download(path: string): Promise<string | null> {
	for (let attempt = 1; ; attempt++) {
		try {
			const response = await fetch(`${SOURCE}/${path}`, { signal: AbortSignal.timeout(60_000) });
			if (response.status === 404) return null;
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			return await unzip(new Uint8Array(await response.arrayBuffer()));
		} catch (error) {
			if (attempt === 3) {
				console.warn(`Skipped ${path}: ${String(error)}`);
				return null;
			}
			await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
		}
	}
}

/** Headlines about world affairs. Everything else counts toward the totals only. */
export function worldHeadline(article: Article): Headline | null {
	if (!article.title) return null;
	const title = withoutOutlet(article.title);
	if (title.length > 200 || title.split(' ').length < 4) return null;
	if (!isWorldAffairs(title, true, findCountries(title), kindsOf(title))) return null;
	return [title, article.link, article.domain, article.time];
}

export function countArticles(state: State, slot: number, articles: Article[]): void {
	const hour = Math.floor((slot - 1) / HOUR) * HOUR;
	const counts = (state.hours[hour] ??= { articles: 0, conflict: 0, languages: {}, countries: {} });
	for (const a of articles) {
		counts.articles++;
		if (a.conflict) counts.conflict++;
		counts.languages[a.language] = (counts.languages[a.language] ?? 0) + 1;
		for (const code of a.countries) {
			const c = (counts.countries[code] ??= [0, 0, 0]);
			c[0]++;
			if (a.conflict) c[1]++;
			c[2] += a.tone;
		}
		state.outlets[a.domain] = Math.max(state.outlets[a.domain] ?? 0, hour);
		const headline = worldHeadline(a);
		if (headline) state.headlines.push(headline);
	}
}

/** Group headlines into stories, most widely carried first. */
export function storiesFrom(headlines: Headline[]): ArchivedStory[] {
	const items = headlines.map(([title, link, domain, timestamp], i): NewsItem => ({
		id: String(i),
		title,
		link,
		source: domain,
		timestamp,
		category: 'politics'
	}));
	const groups = new Map<string, Headline[]>();
	for (const [id, story] of assignStories(items)) {
		const list = groups.get(story);
		if (list) list.push(headlines[Number(id)]);
		else groups.set(story, [headlines[Number(id)]]);
	}
	return [...groups.values()]
		.map((articles) => {
			const outlets = new Set(articles.map((a) => a[2])).size;
			const versions = new Set(articles.map((a) => a[0].toLowerCase())).size;
			return { outlets, versions, articles: choose(articles) };
		})
		.sort(
			(a, b) =>
				Math.min(b.outlets, b.versions) - Math.min(a.outlets, a.versions) || b.outlets - a.outlets
		);
}

/**
 * The most widely carried stories, plus some from outlets in every country the directory covers,
 * so that places the world's press ignores are still heard.
 */
function selectStories(all: ArchivedStory[]): ArchivedStory[] {
	const shared = all.filter((s) => s.outlets > 1).slice(0, MAX_STORIES);
	const taken = new Map<string, number>();
	const local = all
		.filter((s) => s.outlets === 1)
		.sort((a, b) => b.articles[0][3] - a.articles[0][3])
		.filter(({ articles: [[, , domain]] }) => {
			const home = outletAt(domain)?.home;
			const n = taken.get(home ?? '') ?? 0;
			if (!home || n >= LOCAL_STORIES) return false;
			taken.set(home, n + 1);
			return true;
		});
	return [...shared, ...local];
}

/** A few articles that show the range: known outlets, different countries, different words. */
function choose(articles: Headline[]): Headline[] {
	const left = [...articles].sort(
		(a, b) => Number(!outletAt(a[2])) - Number(!outletAt(b[2])) || a[3] - b[3]
	);
	const chosen: Headline[] = [];
	const homes = new Set<string>();
	const titles = new Set<string>();
	const domains = new Set<string>();
	for (const strict of [true, false]) {
		for (const a of left) {
			if (chosen.length === ARTICLES_PER_STORY) return chosen;
			const home = outletAt(a[2])?.home ?? '?';
			const title = a[0].toLowerCase();
			if (domains.has(a[2]) || (strict && (titles.has(title) || homes.has(home)))) continue;
			chosen.push(a);
			domains.add(a[2]);
			titles.add(title);
			homes.add(home);
		}
	}
	return chosen;
}

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

function pastDay(day: string, stories: ArchivedStory[]): PastDay {
	return {
		day,
		stories: stories.slice(0, PAST_STORIES).map(({ outlets, articles }) => {
			const [title, link, domain, time] = articles[0];
			return {
				title,
				link,
				source: outletAt(domain)?.name ?? domain,
				outlets,
				countries: [...new Set(articles.flatMap((a) => findCountries(a[0])))].slice(0, 4),
				time
			};
		})
	};
}

export function buildLatest(state: State): Latest {
	const from = state.slot - DAY;
	const hours = Object.entries(state.hours)
		.map(([time, counts]) => ({ time: Number(time), counts }))
		.filter((h) => h.time >= from - HOUR && h.time < state.slot)
		.sort((a, b) => a.time - b.time)
		.slice(-24);
	const languages: Record<string, number> = {};
	const countries: Latest['countries'] = {};
	let articles = 0;
	for (const { counts } of hours) {
		articles += counts.articles;
		for (const [l, n] of Object.entries(counts.languages)) languages[l] = (languages[l] ?? 0) + n;
		for (const [code, [n, conflict, tone]] of Object.entries(counts.countries)) {
			const c = (countries[code] ??= [0, 0, 0]);
			c[0] += n;
			c[1] += conflict;
			c[2] += tone;
		}
	}
	for (const c of Object.values(countries)) c[2] = Math.round((c[2] / c[0]) * 10) / 10;
	return {
		at: state.slot,
		articles,
		outlets: Object.values(state.outlets).filter((h) => h >= from - HOUR).length,
		languages: Object.entries(languages).sort((a, b) => b[1] - a[1]),
		hours: hours.map((h) => [h.time, h.counts.articles, h.counts.conflict]),
		countries,
		stories: selectStories(storiesFrom(state.headlines.filter((h) => h[3] >= from)))
	};
}

export function buildHistory(state: State): History {
	const days = Object.keys(state.events).sort();
	const series = (kind: 'conflict' | 'protest' | 'threat') => {
		const codes = new Set(days.flatMap((d) => Object.keys(state.events[d][kind])));
		return Object.fromEntries(
			[...codes].sort().map((c) => [c, days.map((d) => state.events[d][kind][c] ?? 0)])
		);
	};
	const now = sumCounts(Object.values(state.slots));

	const totals = new Map<string, number>();
	for (const day of [...days.map((d) => state.events[d]), now]) {
		for (const [pair, n] of Object.entries(day.pairs))
			totals.set(pair, (totals.get(pair) ?? 0) + n);
	}
	const pairs = [...totals]
		.filter(([pair]) => pair.split('-').every((code) => country(code)))
		.sort((a, b) => b[1] - a[1])
		.slice(0, PAIRS)
		.map(([pair]) => {
			const [a, b] = pair.split('-');
			return { a, b, days: days.map((d) => state.events[d].pairs[pair] ?? 0) };
		});
	const kept = new Set(pairs.map((p) => `${p.a}-${p.b}`));
	now.pairs = Object.fromEntries(Object.entries(now.pairs).filter(([pair]) => kept.has(pair)));
	return {
		days,
		total: days.map((d) => state.events[d].total),
		conflict: series('conflict'),
		protest: series('protest'),
		threat: series('threat'),
		pairs,
		now: Object.keys(state.slots).length >= 90 ? { ...now, at: state.slot } : undefined
	};
}

export function buildEvents(state: State): Events {
	return {
		slots: Object.entries(state.slots)
			.map(([slot, counts]): [number, DayCounts] => [Number(slot), counts])
			.sort((a, b) => a[0] - b[0]),
		places: mergePlaces(Object.values(state.places).flat()).slice(0, PLACES)
	};
}

function readEvents(state: State, slot: number, file: string, titles?: Map<string, string>): void {
	state.slots[slot] = countEvents(file, noCounts());
	state.places[slot] = placesIn(file, slot, titles);
}

async function readSlots(state: State, slots: number[]): Promise<void> {
	let missing = 0;
	await inBatches(slots, async (slot) => {
		const stamp = stampOf(slot);
		const [english, translated, events] = await Promise.all([
			download(`gdeltv2/${stamp}.gkg.csv.zip`),
			download(`gdeltv2/${stamp}.translation.gkg.csv.zip`),
			download(`gdeltv2/${stamp}.export.CSV.zip`)
		]);
		if (!english) missing++;
		const articles = parseArticles(english ?? '');
		countArticles(state, slot, articles);
		countArticles(state, slot, parseArticles(translated ?? ''));
		const titles = articles.flatMap((a): Array<[string, string]> =>
			a.title ? [[a.link, withoutOutlet(a.title)]] : []
		);
		if (events) readEvents(state, slot, events, new Map(titles));
	});
	if (missing > 0) console.warn(`${missing} of ${slots.length} news files were missing`);
}

/** After a change of version, count the last day's events again. Their articles stay as they are. */
async function readAgain(state: State): Promise<void> {
	console.log('Counting events again');
	const known = new Map(state.headlines.map(([title, link]) => [link, title]));
	const slots = Array.from({ length: 96 }, (_, i) => state.slot - i * SLOT);
	Object.assign(state, { version: VERSION, events: {}, slots: {}, places: {} });
	await inBatches(slots, async (slot) => {
		const file = await download(`gdeltv2/${stampOf(slot)}.export.CSV.zip`);
		if (file) readEvents(state, slot, file, known);
	});
}

/** GDELT publishes a day's events the next morning. */
async function readDays(state: State, now: number): Promise<void> {
	const wanted = Array.from({ length: HISTORY_DAYS }, (_, i) => dayOf(now - (i + 1) * DAY));
	state.events = Object.fromEntries(
		Object.entries(state.events).filter(([day]) => wanted.includes(day))
	);
	await inBatches(
		wanted.filter((day) => !state.events[day]),
		async (day) => {
			const compact = day.replaceAll('-', '');
			const file = await download(`events/${compact}.export.CSV.zip`);
			if (file) state.events[day] = countEvents(file, noCounts(), compact);
		}
	);
}

async function readPast(state: State, now: number): Promise<void> {
	for (let i = FIRST_PAST_DAYS; i >= 1; i--) {
		const start = Math.floor(now / DAY - i) * DAY;
		const found: Headline[] = [];
		await inBatches(
			Array.from({ length: 24 }, (_, h) => start + h * HOUR),
			async (slot) => {
				const file = await download(`gdeltv2/${stampOf(slot)}.gkg.csv.zip`);
				for (const a of parseArticles(file ?? '')) {
					const headline = worldHeadline(a);
					if (headline) found.push(headline);
				}
			}
		);
		state.past.unshift(pastDay(dayOf(start), storiesFrom(found)));
	}
}

/** Drops what is too old to matter. */
function prune(state: State): void {
	state.headlines = state.headlines.filter((h) => h[3] > state.slot - KEEP_HEADLINES);
	const keep = <T>(record: Record<string, T>, from: number) =>
		Object.fromEntries(Object.entries(record).filter(([time]) => Number(time) > from));
	state.hours = keep(state.hours, state.slot - 27 * HOUR);
	state.slots = keep(state.slots, state.slot - DAY);
	state.places = keep(state.places, state.slot - DAY);
	state.outlets = Object.fromEntries(
		Object.entries(state.outlets).filter(([, hour]) => hour > state.slot - 27 * HOUR)
	);
}

async function load(folder: string): Promise<State> {
	try {
		const saved = gunzipSync(await readFile(join(folder, 'state.json.gz'))).toString('utf8');
		return { ...structuredClone(EMPTY), version: 1, ...(JSON.parse(saved) as Partial<State>) };
	} catch {
		console.log('No earlier state, so this run starts from scratch');
		return structuredClone(EMPTY);
	}
}

export const save = (folder: string, name: string, value: unknown) =>
	writeFile(join(folder, name), JSON.stringify(value));

export async function saveState(folder: string, state: State): Promise<void> {
	await writeFile(join(folder, 'state.json.gz'), gzipSync(JSON.stringify(state)));
}

export async function collect(
	folder: string
): Promise<{ latest: Latest; past: PastDay[]; history: History; state: State }> {
	await mkdir(folder, { recursive: true });
	const state = await load(folder);
	if (state.version !== VERSION && state.slot) await readAgain(state);

	const pointer = await fetch(`${SOURCE}/gdeltv2/lastupdate.txt`);
	if (!pointer.ok) throw new Error(`GDELT answered ${pointer.status}`);
	const newest = parseStamp((await pointer.text()).match(/(\d{14})\.gkg/)?.[1] ?? '');
	if (Number.isNaN(newest)) throw new Error('GDELT did not name its newest file');

	// The translated file comes out a little later, so stop at the slot before the newest
	const until = newest - SLOT;
	const from = Math.max(state.slot, until - MAX_CATCH_UP);
	const slots: number[] = [];
	for (let slot = from + SLOT; slot <= until; slot += SLOT) slots.push(slot);
	console.log(`Reading ${slots.length} slots up to ${new Date(until).toISOString()}`);
	await readSlots(state, slots);

	const yesterday = dayOf(until - DAY);
	const wasDay = state.slot ? dayOf(state.slot) : null;
	state.slot = Math.max(state.slot, until);
	await readDays(state, until);
	if (state.past.length === 0) await readPast(state, until);
	else if (wasDay === yesterday) {
		const start = Date.parse(yesterday);
		const stories = storiesFrom(state.headlines.filter((h) => h[3] >= start && h[3] < start + DAY));
		state.past = [pastDay(yesterday, stories), ...state.past.filter((d) => d.day !== yesterday)];
	}
	state.past = state.past.slice(0, PAST_DAYS);
	prune(state);

	const latest = buildLatest(state);
	const history = buildHistory(state);
	await Promise.all([
		save(folder, 'latest.json', latest),
		save(folder, 'history.json', history),
		save(folder, 'events.json', buildEvents(state)),
		save(folder, 'days.json', state.past)
	]);
	console.log(
		`${latest.articles} articles from ${latest.outlets} outlets in ${latest.languages.length} languages, ` +
			`${latest.stories.length} stories, ${history.days.length} days of history`
	);
	return { latest, past: state.past, history, state };
}
