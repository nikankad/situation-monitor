import { describe, expect, it } from 'vitest';
import type { NewsItem } from '$lib/types';
import { dayPosition, groupStories, hourlyCounts, movers, placesFrom } from './derive';

const NOW = 1_700_000_000_000;
const HOUR = 60 * 60 * 1000;

function item(title: string, source: string, hoursAgo: number): NewsItem {
	return {
		id: `${title}-${source}`,
		title,
		source,
		link: '#',
		timestamp: NOW - hoursAgo * HOUR,
		category: 'finance'
	};
}

describe('design data shaping', () => {
	it('puts the current hour last and ignores items older than 24 hours', () => {
		const bins = hourlyCounts([item('a', 's', 0.5), item('b', 's', 23.5), item('c', 's', 30)], NOW);
		expect(bins).toHaveLength(24);
		expect(bins[23]).toBe(1);
		expect(bins[0]).toBe(1);
		expect(bins.reduce((a, b) => a + b)).toBe(2);
	});

	it('merges the same headline from different outlets', () => {
		const stories = groupStories(
			[
				item('Tariff talks resume', 'A', 1),
				item('Tariff talks resume.', 'B', 8),
				item('Other', 'A', 1)
			],
			NOW
		);
		expect(stories).toHaveLength(2);
		expect(stories[0].sources).toEqual(['A', 'B']);
	});

	it('drops headlines that name no place', () => {
		const places = placesFrom([item('Kyiv update', 'A', 1), item('Nothing here', 'A', 1)]);
		expect(places.map((p) => p.name)).toEqual(['Ukraine']);
	});

	it('returns no day position without a low and high', () => {
		const quote = { symbol: 'X', name: 'X', price: 5, change: 0, changePercent: 0 };
		expect(dayPosition(quote, 5)).toBeNull();
		expect(dayPosition({ ...quote, low: 0, high: 10 }, 5)).toBe(0.5);
	});

	it('ranks separately written stories above copies of one text', () => {
		const copies = ['A', 'B', 'C'].map((s) => ({ ...item('Copied text', s, 1), story: 'copy' }));
		const written = [
			{ ...item('Ship runs aground', 'A', 2), story: 'ship' },
			{ ...item('Tanker stuck off coast', 'B', 2), story: 'ship' }
		];
		expect(groupStories([...copies, ...written], NOW).map((s) => s.sources.length)).toEqual([2, 3]);
	});

	it('ignores markets without a price', () => {
		const m = (symbol: string, changePercent: number) => ({
			symbol,
			name: symbol,
			price: 1,
			change: 0,
			changePercent
		});
		expect(movers([m('a', NaN), m('b', 1), m('c', -3)]).map((x) => x.symbol)).toEqual(['c', 'b']);
	});
});
