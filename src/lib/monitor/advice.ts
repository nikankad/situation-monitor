/**
 * UK government travel advice (GOV.UK content API, open to browsers, Open Government Licence).
 *
 * One request lists when each country's page last changed. A page is read again only when that
 * time differs from the copy at hand: the collector's, or the one this browser read earlier.
 */

import { COUNTRY_NAMES } from './names';

const INDEX_URL = 'https://www.gov.uk/api/content/foreign-travel-advice';
const CACHE_KEY = 'monitor_advice_v2';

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

export interface AdvicePage {
	/** Page name on GOV.UK */
	slug: string;
	/** When the page last changed, as GOV.UK writes it */
	changed: string;
	level: AdviceLevel;
}
/** By country code */
export type AdvicePages = Record<string, AdvicePage>;

export const adviceLink = (page: AdvicePage) =>
	`https://www.gov.uk/foreign-travel-advice/${page.slug}`;

export const levelsOf = (pages: AdvicePages): AdviceLevels =>
	Object.fromEntries(Object.entries(pages).map(([code, p]) => [code, p.level]));

interface IndexPage {
	public_updated_at: string;
	api_url: string;
	details: { country: { name: string; slug: string } };
}

const codeByName = new Map(
	Object.entries(COUNTRY_NAMES).flatMap(([code, names]) => names.split('|').map((n) => [n, code]))
);
/** Pages whose name isn't in names.ts, or means something else there */
const CODES: Record<string, string> = {
	congo: 'COG',
	'cote-d-ivoire': 'CIV',
	georgia: 'GEO',
	myanmar: 'MMR'
};

/** Undefined for small territories, which the monitor doesn't follow. */
const codeFor = ({ name, slug }: { name: string; slug: string }) =>
	CODES[slug] ?? codeByName.get(name.replace(/^The /, ''));

async function json<T>(url: string): Promise<T> {
	const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response.json() as Promise<T>;
}

/**
 * Current advice, starting from the pages already known. Reads at most `most` changed pages,
 * newest first, and leaves out those it couldn't read. Throws if GOV.UK can't be reached.
 */
export async function fetchAdvice(known: AdvicePages, most = Infinity): Promise<AdvicePages> {
	const index = await json<{ links: { children: IndexPage[] } }>(INDEX_URL);
	const saved = readCache();
	const current: AdvicePages = {};
	const queue: Array<{ code: string; page: IndexPage }> = [];
	for (const page of index.links.children) {
		const code = codeFor(page.details.country);
		if (!code) continue;
		const copy = [known[code], saved[code]].find((c) => c?.changed === page.public_updated_at);
		if (copy) current[code] = copy;
		else queue.push({ code, page });
	}
	queue.sort((a, b) => b.page.public_updated_at.localeCompare(a.page.public_updated_at));
	queue.splice(most);

	const worker = async () => {
		for (let next; (next = queue.shift());) {
			const { code, page } = next;
			const found = await json<{ details: { alert_status: string[] } }>(page.api_url).catch(
				() => null
			);
			if (!found) continue;
			current[code] = {
				slug: page.details.country.slug,
				changed: page.public_updated_at,
				level: adviceLevel(found.details.alert_status)
			};
		}
	};
	await Promise.all([worker(), worker(), worker(), worker()]);

	try {
		localStorage.setItem(CACHE_KEY, JSON.stringify(current));
	} catch {
		// Storage is blocked, or this is the collector, which keeps its own copy
	}
	return current;
}

function readCache(): AdvicePages {
	try {
		return (JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as AdvicePages | null) ?? {};
	} catch {
		return {};
	}
}
