/** Puts the collector's other sources into words: ships, heat, deaths, advice and sanctions. */

import type { Route, Signals } from '$lib/archive/types';
import { count } from './derive';
import { nameOf } from './situations';

export const US_ADVICE: Record<number, string> = {
	1: 'Take normal precautions',
	2: 'Take extra care',
	3: 'Reconsider travel',
	4: 'Do not travel'
};

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

export interface Traffic {
	/** Ships a day in the last week with counts */
	week: number;
	/** Ships a day in the two months before it */
	usual: number;
	/** 0.2 is 20% above usual */
	swing: number;
	/** The same against a year ago */
	yearSwing: number | null;
}

export function trafficOf({ ships, yearAgo }: Route): Traffic {
	const week = mean(ships.slice(-7));
	const usual = mean(ships.slice(-67, -7));
	return {
		week,
		usual,
		swing: usual > 0 ? week / usual - 1 : 0,
		yearSwing: yearAgo ? week / yearAgo - 1 : null
	};
}

/** With fewer ships than this, one more or less looks like a swing. */
export const MIN_SHIPS = 5;
const FAR_BELOW = -0.3;

const usualSwing = (t: Traffic) => (t.usual >= MIN_SHIPS ? t.swing : 0);
export const isFarBelow = (t: Traffic) => Math.min(usualSwing(t), t.yearSwing ?? 0) < FAR_BELOW;

/** "14% below last year, close to the two months before" */
export function compareTraffic(t: Traffic): string {
	const parts = [
		...(t.yearSwing === null ? [] : [`${swingText(t.yearSwing)} last year`]),
		...(t.usual < MIN_SHIPS ? [] : [`${swingText(t.swing)} the two months before`])
	].join(', ');
	return parts.charAt(0).toUpperCase() + parts.slice(1);
}

/** "38% below" or "close to" */
export function swingText(swing: number): string {
	const percent = Math.round(Math.abs(swing) * 100);
	return percent < 5 ? 'close to' : `${percent}% ${swing > 0 ? 'above' : 'below'}`;
}

export function monthName(month: string): string {
	return new Date(`${month}-15T00:00:00Z`).toLocaleDateString('en-GB', {
		month: 'long',
		timeZone: 'UTC'
	});
}

export interface Sign {
	key: string;
	label: string;
	text: string;
	link?: string;
	source: string;
}

/** What sources other than news show for some countries. Each states its number and its source. */
export function signsFor(codes: string[], signals: Signals | null): Sign[] {
	if (!signals) return [];
	const signs: Sign[] = [];
	const one = codes.length === 1;
	const { deaths, fires, advice, sanctions, outages } = signals;

	const killed = codes.flatMap((c) => (deaths?.countries[c] ? [deaths.countries[c]] : []));
	const total = (i: number) => killed.reduce((sum, c) => sum + c[i], 0);
	if (deaths && total(1) + total(3) > 0) {
		signs.push({
			key: 'deaths',
			label: 'Deaths in conflict',
			text: `About ${count(total(1))} people killed in ${monthName(deaths.month)}, ${count(total(2))} of them civilians. The month before: ${count(total(3))}.`,
			link: 'https://ucdp.uu.se/',
			source: 'Uppsala Conflict Data Program'
		});
	}
	const heat = codes.flatMap((c) => (fires?.countries[c] ? [fires.countries[c]] : []));
	const hot = heat.reduce((sum, h) => sum + h[0], 0);
	const usual = heat.reduce((sum, h) => sum + h[1], 0);
	if (hot + usual >= 20) {
		signs.push({
			key: 'fires',
			label: 'Heat seen from space',
			text: `${count(hot)} hot spots in 24 hours, usually ${count(usual)}. Most are farm or forest fires.`,
			link: 'https://firms.modaps.eosdis.nasa.gov/map/',
			source: 'NASA FIRMS'
		});
	}
	for (const o of (outages ?? []).filter((o) => o.countries.some((c) => codes.includes(c)))) {
		if (o.to) continue;
		signs.push({
			key: `outage-${o.id}`,
			label: 'Internet outage',
			text: `${[o.cause, o.scope].filter(Boolean).join(', ')}.`,
			link: o.link,
			source: 'Cloudflare Radar'
		});
	}
	for (const code of codes.filter((c) => advice[c] && (one || advice[c].level > 2)).slice(0, 4)) {
		const a = advice[code];
		signs.push({
			key: `advice-${code}`,
			label: one ? 'US travel advice' : `US advice, ${nameOf([code])}`,
			text: `Level ${a.level} of 4: ${US_ADVICE[a.level].toLowerCase()}. ${a.why}`,
			link: a.link,
			source: 'US State Department'
		});
	}
	const named = sanctions.filter((s) => s.countries.some((c) => codes.includes(c)));
	if (named.length > 0) {
		signs.push({
			key: 'sanctions',
			label: 'US sanctions',
			text: `Named in ${named.length} ${named.length === 1 ? 'notice' : 'notices'} in 60 days, the last on ${new Date(named[0].time).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}.`,
			link: named[0].link,
			source: 'US Federal Register'
		});
	}
	return signs;
}
