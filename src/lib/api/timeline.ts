/**
 * Hourly coverage counts from GDELT
 *
 * RSS feeds only list their newest articles, so counting them always makes the latest hours
 * look busiest. GDELT's timeline mode counts every article it saw, at 15 minute steps, which
 * gives a real history on the first visit.
 */

import { logger } from '$lib/config/api';
import { fetchGdelt } from './gdelt';

export interface CoveragePoint {
	/** Start of the 15 minute step, in ms */
	time: number;
	/** Articles matching the search */
	count: number;
	/** All articles GDELT saw in the same step */
	total: number;
}

interface TimelineResponse {
	timeline?: Array<{ data?: Array<{ date: string; value: number; norm?: number }> }>;
}

/** GDELT dates look like 20261018T130000Z */
function parseDate(date: string): number {
	const m = date.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
	return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN;
}

export function parseTimeline(body: string): CoveragePoint[] {
	const response = JSON.parse(body) as TimelineResponse;
	return (response.timeline?.[0]?.data ?? [])
		.map((d) => ({ time: parseDate(d.date), count: d.value, total: d.norm ?? 0 }))
		.filter((p) => !Number.isNaN(p.time));
}

/** Coverage of one search over the last two days, or null if GDELT didn't answer. */
export async function fetchCoverageTimeline(query: string): Promise<CoveragePoint[] | null> {
	const params = new URLSearchParams({
		query: `${query} sourcelang:english`,
		mode: 'timelinevolraw',
		timespan: '2d',
		format: 'json'
	});
	try {
		const response = await fetchGdelt(`https://api.gdeltproject.org/api/v2/doc/doc?${params}`);
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const points = parseTimeline(await response.text());
		return points.length > 0 ? points : null;
	} catch (error) {
		logger.warn('GDELT timeline', `${query}:`, error);
		return null;
	}
}
