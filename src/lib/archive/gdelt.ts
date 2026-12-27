/**
 * Reads GDELT's raw files. They are tab-separated with no header; the column numbers below come
 * from its codebooks (GKG 2.1, and the 1.0 and 2.0 event tables).
 */

import { FIPS } from './fips';
import type { DayCounts } from './types';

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

/** Event classes: 14 protest; 17 coerce; 18 assault; 19 fight; 20 mass violence. */
const VIOLENT = new Set(['18', '19', '20']);
const HOSTILE = new Set(['17', ...VIOLENT]);

export function noCounts(): DayCounts {
	return { total: 0, conflict: {}, protest: {}, pairs: {} };
}

/** Adds the events of one file. With `day`, only events of that day, because files repeat old ones. */
export function countEvents(file: string, into: DayCounts, day?: string): DayCounts {
	const add = (counts: Record<string, number>, key: string) => {
		counts[key] = (counts[key] ?? 0) + 1;
	};
	for (const line of file.split('\n')) {
		const f = line.split('\t');
		// The 2.0 table has one more column for each of the three places than the 1.0 table
		if (f.length !== 58 && f.length !== 61) continue;
		if (day && f[1] !== day) continue;
		into.total++;
		const kind = f[28];
		const place = FIPS.get(f[f.length === 61 ? 53 : 51]);
		if (place && VIOLENT.has(kind)) add(into.conflict, place);
		if (place && kind === '14') add(into.protest, place);
		const [a, b] = [f[7], f[17]].sort();
		if (a && a !== b && HOSTILE.has(kind)) add(into.pairs, `${a}-${b}`);
	}
	return into;
}
