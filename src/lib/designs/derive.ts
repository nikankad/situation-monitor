/**
 * Data shaping shared by the design previews.
 *
 * Everything is computed from the NewsItem list the app already holds, using publish
 * timestamps, so hourly charts work on the first load with no stored history.
 */

import { analyzeSentiment } from '$lib/analysis/sentiment';
import { CORRELATION_TOPICS } from '$lib/config/analysis';
import { getNewsCoordinates } from '$lib/config/map';
import type { MarketItem, NewsItem } from '$lib/types';

const HOUR = 60 * 60 * 1000;
export const HOURS = 24;
/** "Recent" compares the last 6 hours with the 6 before them. */
export const WINDOW = 6;

export interface Story {
	id: string;
	title: string;
	items: NewsItem[];
	sources: string[];
	/** Outlets that carried it in the last 6 hours. */
	recentOutlets: number;
	firstSeen: number;
	lastSeen: number;
	hourly: number[];
	isAlert: boolean;
	region?: string;
}

export interface Tone {
	/** Share of headlines matching negative, neutral and positive keywords. Sums to 1. */
	negative: number;
	neutral: number;
	positive: number;
}

export interface TopicRow {
	id: string;
	name: string;
	items: NewsItem[];
	sources: string[];
	hourly: number[];
	recent: number;
	previous: number;
	tone: Tone;
}

export interface Place {
	id: string;
	name: string;
	lat: number;
	lon: number;
	items: NewsItem[];
	alerts: number;
}

/** Count items per hour, oldest first. The last bin is the hour ending at `now`. */
export function hourlyCounts(items: NewsItem[], now: number): number[] {
	const bins = new Array<number>(HOURS).fill(0);
	for (const item of items) {
		const hoursAgo = Math.floor((now - item.timestamp) / HOUR);
		if (hoursAgo >= 0 && hoursAgo < HOURS) bins[HOURS - 1 - hoursAgo]++;
	}
	return bins;
}

export function sum(values: number[]): number {
	return values.reduce((total, v) => total + v, 0);
}

function uniqueSources(items: NewsItem[]): string[] {
	return [...new Set(items.map((i) => i.source))];
}

function titleKey(title: string): string {
	return title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

/**
 * Merge copies of the same headline into one story, ranked by how many separate outlets
 * carried it, then by recency. Matching is on the normalised title only; near-duplicate
 * wording stays separate.
 */
export function groupStories(news: NewsItem[], now: number): Story[] {
	const groups = new Map<string, NewsItem[]>();
	for (const item of news) {
		const key = titleKey(item.title);
		const group = groups.get(key);
		if (group) group.push(item);
		else groups.set(key, [item]);
	}

	return [...groups.entries()]
		.map(([id, items]) => {
			const times = items.map((i) => i.timestamp);
			return {
				id,
				title: items[0].title,
				items,
				sources: uniqueSources(items),
				recentOutlets: uniqueSources(items.filter((i) => now - i.timestamp < WINDOW * HOUR)).length,
				firstSeen: Math.min(...times),
				lastSeen: Math.max(...times),
				hourly: hourlyCounts(items, now),
				isAlert: items.some((i) => i.isAlert),
				region: items.find((i) => i.region)?.region
			};
		})
		.sort((a, b) => b.sources.length - a.sources.length || b.lastSeen - a.lastSeen);
}

function toneOf(items: NewsItem[]): Tone {
	const d = analyzeSentiment(items, items.length)?.distribution;
	if (!d) return { negative: 0, neutral: 1, positive: 0 };
	return {
		negative: (d.alarming + d.critical + d.negative) / items.length,
		neutral: d.neutral / items.length,
		positive: d.positive / items.length
	};
}

/** Topic ids that don't read well when the hyphens are simply removed. */
const TOPIC_NAMES: Record<string, string> = {
	'ai-regulation': 'AI regulation',
	'israel-gaza': 'Israel and Gaza',
	'russia-ukraine': 'Russia and Ukraine'
};

export function topicName(id: string): string {
	if (id in TOPIC_NAMES) return TOPIC_NAMES[id];
	const name = id.replaceAll('-', ' ');
	return name.charAt(0).toUpperCase() + name.slice(1);
}

const PROPER_NAMES = /^(AI|China|Fed|Iran|Israel|Russia)\b/;

/** Topic name for use in the middle of a sentence. */
export function inSentence(name: string): string {
	return PROPER_NAMES.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

/** One row per tracked topic with at least one mention, busiest in the last 6 hours first. */
export function topicRows(news: NewsItem[], now: number): TopicRow[] {
	return CORRELATION_TOPICS.map((topic) => {
		const items = news.filter((i) => topic.patterns.some((p) => p.test(i.title)));
		const hourly = hourlyCounts(items, now);
		return {
			id: topic.id,
			name: topicName(topic.id),
			items,
			sources: uniqueSources(items),
			hourly,
			recent: sum(hourly.slice(-WINDOW)),
			previous: sum(hourly.slice(-2 * WINDOW, -WINDOW)),
			tone: toneOf(items)
		};
	})
		.filter((row) => row.items.length > 0)
		.sort((a, b) => b.recent - a.recent || b.items.length - a.items.length);
}

/** Group headlines by the place their title mentions. Headlines with no place are dropped. */
export function placesFrom(news: NewsItem[]): Place[] {
	const places = new Map<string, Place>();
	for (const item of news) {
		const at = getNewsCoordinates(item.title);
		if (!at) continue;
		let place = places.get(at.region);
		if (!place) {
			place = {
				id: at.region,
				name: placeName(at.region),
				lat: at.lat,
				lon: at.lon,
				items: [],
				alerts: 0
			};
			places.set(at.region, place);
		}
		place.items.push(item);
		if (item.isAlert) place.alerts++;
	}
	return [...places.values()].sort((a, b) => b.items.length - a.items.length);
}

function placeName(region: string): string {
	if (region === 'usa') return 'United States';
	return region
		.split('_')
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join(' ');
}

/** Where a value sits between the day's low and high, from 0 to 1. */
export function dayPosition(item: MarketItem, value: number | undefined): number | null {
	const { low, high } = item;
	if (low === undefined || high === undefined || value === undefined || !(high > low)) return null;
	return Math.min(1, Math.max(0, (value - low) / (high - low)));
}

export function formatPrice(price: number): string {
	if (Number.isNaN(price)) return '–';
	const digits = price >= 1000 ? 0 : 2;
	return price.toLocaleString('en-US', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	});
}

export function formatChange(percent: number): string {
	if (Number.isNaN(percent)) return '–';
	return `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent).toFixed(1)}%`;
}

export function formatMillions(amount: number): string {
	return amount >= 1e9 ? `$${(amount / 1e9).toFixed(1)}B` : `$${(amount / 1e6).toFixed(0)}M`;
}

export function clock(timestamp: number): string {
	return new Date(timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** Clock label for hourly bin `index`, for example "14:00". */
export function hourLabel(index: number, now: number): string {
	return clock(now - (HOURS - 1 - index) * HOUR);
}
