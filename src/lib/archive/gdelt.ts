/**
 * Reads GDELT's raw files. They are tab-separated with no header; the column numbers below come
 * from its codebooks (GKG 2.1, and the 1.0 and 2.0 event tables).
 */

import { findCountries } from '$lib/monitor/countries';
import { FIPS } from './fips';
import type { DayCounts, EventPlace, PlaceKind } from './types';

export interface Article {
	/** Null for articles in other languages, whose headline the site can't read */
	title: string | null;
	link: string;
	domain: string;
	time: number;
	language: string;
	countries: string[];
	conflict: boolean;
	tone: number;
}

const HOUR = 60 * 60 * 1000;
/** Articles found this long after they were published aren't news any more. */
const STALE = 24 * HOUR;
/** An article that names many countries counts for the ones it names most. */
const MAX_COUNTRIES = 3;

/** 20261227211500, in UTC */
export function parseStamp(stamp: string): number {
	const p = stamp.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/);
	return p ? Date.UTC(+p[1], +p[2] - 1, +p[3], +p[4], +p[5], +p[6]) : NaN;
}

export function stampOf(time: number): string {
	return new Date(time).toISOString().replace(/\D/g, '').slice(0, 14);
}

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' '
};

export function decodeEntities(text: string): string {
	return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
		if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole;
		const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
		return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
	});
}

/** "1#Italy#IT#IT#42.8#12.8#IT;4#Rome, Lazio, Italy#IT#..." */
function countriesOf(locations: string): string[] {
	const counts = new Map<string, number>();
	for (const place of locations.split(';')) {
		const code = FIPS.get(place.split('#')[2]);
		if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
	}
	return [...counts]
		.sort((a, b) => b[1] - a[1])
		.slice(0, MAX_COUNTRIES)
		.map(([code]) => code);
}

/** Articles in one 15-minute file of the Global Knowledge Graph. */
export function parseArticles(file: string): Article[] {
	const found: Article[] = [];
	for (const line of file.split('\n')) {
		const f = line.split('\t');
		if (f.length < 27 || !/^https?:\/\//i.test(f[4])) continue;
		const seen = parseStamp(f[1]);
		const published = f[26].match(/<PAGE_PRECISEPUBTIMESTAMP>(\d{14})</)?.[1];
		const time = Math.min(seen, published ? parseStamp(published) : seen);
		if (!(seen - time < STALE)) continue;
		const language = f[25].match(/srclc:(\w+)/)?.[1] ?? 'eng';
		const title = f[26].match(/<PAGE_TITLE>(.*?)<\/PAGE_TITLE>/)?.[1];
		found.push({
			title: language === 'eng' && title ? decodeEntities(title).replace(/\s+/g, ' ').trim() : null,
			link: f[4],
			domain: f[3].toLowerCase().replace(/^www\./, ''),
			time,
			language,
			countries: countriesOf(f[9]),
			conflict: /(^|;)ARMEDCONFLICT(;|$)/.test(f[7]),
			tone: parseFloat(f[15]) || 0
		});
	}
	return found;
}

/** Event classes: 13 threaten; 14 protest; 15 show of force; 17 coerce; 18 assault; 19 fight; 20 mass violence. */
const VIOLENT = new Set(['18', '19', '20']);
const HOSTILE = new Set(['17', ...VIOLENT]);
const THREATS = new Set(['13', '15']);

function kindOf(eventClass: string): PlaceKind | null {
	if (VIOLENT.has(eventClass)) return 'violence';
	if (THREATS.has(eventClass)) return 'threat';
	return eventClass === '14' ? 'protest' : null;
}

interface EventRow {
	f: string[];
	/** Column where its place starts */
	at: number;
	lat: number;
	lon: number;
}

function* eventRows(file: string): Generator<EventRow> {
	for (const line of file.split('\n')) {
		const f = line.split('\t');
		// The 2.0 table has one more column for each of the three places than the 1.0 table,
		// between the region and the coordinates
		if (f.length === 61) yield { f, at: 51, lat: +f[56], lon: +f[57] };
		else if (f.length === 58) yield { f, at: 49, lat: +f[53], lon: +f[54] };
	}
}

/** GDELT files most places in Gaza under Israel, so go by the coordinates there. */
function countryOf({ f, at, lat, lon }: EventRow): string | undefined {
	if (f[at + 2] === 'IS' && lat > 31.2 && lat < 31.59 && lon > 34.2 && lon < 34.56) return 'PSE';
	return FIPS.get(f[at + 2]);
}

export function noCounts(): DayCounts {
	return { total: 0, conflict: {}, protest: {}, threat: {}, pairs: {} };
}

/** Adds the events of one file. With `day`, only events of that day, because files repeat old ones. */
export function countEvents(file: string, into: DayCounts, day?: string): DayCounts {
	const add = (counts: Record<string, number>, key: string) => {
		counts[key] = (counts[key] ?? 0) + 1;
	};
	for (const row of eventRows(file)) {
		const { f } = row;
		if (day && f[1] !== day) continue;
		into.total++;
		const kind = kindOf(f[28]);
		const place = countryOf(row);
		if (place && kind) add(into[kind === 'violence' ? 'conflict' : kind], place);
		const [a, b] = [f[7], f[17]].sort();
		if (a && a !== b && HOSTILE.has(f[28])) add(into.pairs, `${a}-${b}`);
	}
	return into;
}

export function sumCounts(list: DayCounts[]): DayCounts {
	const all = noCounts();
	for (const slot of list) {
		all.total += slot.total;
		for (const kind of ['conflict', 'protest', 'threat', 'pairs'] as const) {
			for (const [key, n] of Object.entries(slot[kind])) all[kind][key] = (all[kind][key] ?? 0) + n;
		}
	}
	return all;
}

/** Violence, protests and threats by city. Events placed only in a country or region are left out. */
export function placesIn(file: string, time: number, titles?: Map<string, string>): EventPlace[] {
	const found: EventPlace[] = [];
	for (const row of eventRows(file)) {
		const { f, at, lat, lon } = row;
		const kind = kindOf(f[28]);
		// 3 is a city in the United States, 4 one anywhere else
		if (!kind || (f[at] !== '3' && f[at] !== '4')) continue;
		if (!lat || !lon) continue;
		const link = f[f.length - 1].trim();
		const name = f[at + 1].split(',')[0].trim();
		const code = countryOf(row) ?? null;
		const title = titles?.get(link);
		// An article can mention a city in passing, so show its headline only if that is about here
		const about = title && (title.includes(name) || findCountries(title).includes(code ?? ''));
		found.push({
			name,
			code,
			lat: Math.round(lat * 100) / 100,
			lon: Math.round(lon * 100) / 100,
			kind,
			events: 1,
			articles: Number(f[33]) || 1,
			last: time,
			link: /^https?:\/\//i.test(link) ? link : '',
			title: about ? title : undefined
		});
	}
	return mergePlaces(found);
}

/** One entry for each place and kind, with its most widely repeated report, busiest first. */
export function mergePlaces(list: EventPlace[]): EventPlace[] {
	const merged = new Map<string, { place: EventPlace; best: number }>();
	for (const p of list) {
		const key = `${p.lat},${p.lon},${p.kind}`;
		// A headline we can show beats a link we can't describe
		const score = p.articles + (p.title ? 1000 : 0);
		const known = merged.get(key);
		if (!known) {
			merged.set(key, { place: { ...p }, best: score });
			continue;
		}
		const { place } = known;
		place.events += p.events;
		place.articles += p.articles;
		place.last = Math.max(place.last, p.last);
		if (score > known.best) {
			known.best = score;
			Object.assign(place, { link: p.link, title: p.title });
		}
	}
	return [...merged.values()]
		.map(({ place }) => place)
		.sort((a, b) => b.events - a.events || b.articles - a.articles);
}
