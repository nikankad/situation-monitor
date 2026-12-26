/**
 * UK government travel advice (GOV.UK content API, open to browsers, Open Government Licence).
 *
 * The site ships with a snapshot of every country. One request then lists when each page last
 * changed, and only pages newer than the snapshot are fetched again.
 */

import snapshot from './data/advice.json';

const INDEX_URL = 'https://www.gov.uk/api/content/foreign-travel-advice';
const CACHE_KEY = 'monitor_advice_v1';
/** Pages to fetch in one round, in case a very old snapshot is live. */
const MAX_PAGES = 60;

/** From "no warning" up to "avoid all travel". */
export type AdviceLevel = 0 | 1 | 2 | 3 | 4;

export const ADVICE_TEXT: Record<AdviceLevel, string> = {
	0: 'No warning against travel',
	1: 'Avoid all but essential travel to some areas',
	2: 'Avoid all travel to some areas',
	3: 'Avoid all but essential travel',
	4: 'Avoid all travel'
};

const STATUS_LEVELS: Record<string, AdviceLevel> = {
	avoid_all_but_essential_travel_to_parts: 1,
	avoid_all_travel_to_parts: 2,
	avoid_all_but_essential_travel_to_whole_country: 3,
	avoid_all_travel_to_whole_country: 4
};

export function adviceLevel(status: string[]): AdviceLevel {
	return Math.max(0, ...status.map((s) => STATUS_LEVELS[s] ?? 0)) as AdviceLevel;
}

export type AdviceLevels = Record<string, AdviceLevel>;

const pages = snapshot.levels as Record<string, { slug: string; status: string[] }>;

export const SNAPSHOT_LEVELS: AdviceLevels = Object.fromEntries(
	Object.entries(pages).map(([code, p]) => [code, adviceLevel(p.status)])
);

interface Cached {
	[code: string]: { changed: string; status: string[] };
}

interface IndexPage {
	public_updated_at: string;
	api_url: string;
	details: { country: { slug: string } };
}

async function json<T>(url: string): Promise<T> {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response.json() as Promise<T>;
}

/** Current levels for every country. Throws if GOV.UK can't be reached. */
export async function fetchAdvice(): Promise<AdviceLevels> {
	const index = await json<{ links: { children: IndexPage[] } }>(INDEX_URL);
	const codes = new Map(Object.entries(pages).map(([code, p]) => [p.slug, code]));
	const old = readCache();
	const cache: Cached = {};
	const stale: Array<{ code: string; page: IndexPage }> = [];

	for (const page of index.links.children) {
		const code = codes.get(page.details.country.slug);
		if (!code || page.public_updated_at <= snapshot.taken) continue;
		if (old[code]?.changed === page.public_updated_at) cache[code] = old[code];
		else stale.push({ code, page });
	}

	const queue = stale.slice(0, MAX_PAGES);
	const worker = async () => {
		for (let next; (next = queue.shift());) {
			const { code, page } = next;
			const { details } = await json<{ details: { alert_status: string[] } }>(page.api_url);
			cache[code] = { changed: page.public_updated_at, status: details.alert_status };
		}
	};
	await Promise.all([worker(), worker(), worker()]);

	try {
		localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
	} catch {
		// Storage is blocked; the pages are fetched again next time
	}
	const changed = Object.entries(cache).map(([code, c]) => [code, adviceLevel(c.status)]);
	return { ...SNAPSHOT_LEVELS, ...Object.fromEntries(changed) };
}

function readCache(): Cached {
	try {
		return (JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Cached | null) ?? {};
	} catch {
		return {};
	}
}
