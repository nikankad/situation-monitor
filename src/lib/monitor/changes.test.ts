import { describe, expect, it } from 'vitest';
import type { Change, PastDay } from '$lib/archive/types';
import { attentionShifts, byDay, stillWorse } from './changes';
import { opening } from './briefing';
import { signsFor, trafficOf } from './signs';
import type { WorldStory } from './tags';

const NOW = new Date(2026, 11, 28, 12).getTime();
const HOUR = 60 * 60 * 1000;
const change = (hours: number, countries: string[], worse: boolean | null): Change => ({
	id: `${hours}`,
	time: NOW - hours * HOUR,
	kind: 'violence',
	countries,
	title: '',
	worse
});

describe('changes', () => {
	const list = [change(1, ['KEN'], true), change(20, ['KEN', 'FRA'], false), change(60, [], null)];

	it('groups them by day', () => {
		expect(byDay(list, NOW).map((d) => [d.day, d.changes.length])).toEqual([
			['Today', 1],
			['Yesterday', 1],
			['Saturday 26 December', 1]
		]);
	});

	it('lists countries whose last change was for the worse', () => {
		expect(stillWorse(list).map((w) => w.code)).toEqual(['KEN']);
		expect(stillWorse([change(0, ['KEN'], false), ...list])).toEqual([]);
	});

	it('compares attention with the days before', () => {
		const story = (code: string, outlets: number) => ({ countries: [code], outlets });
		const days = [1, 2, 3].map(
			() => ({ day: '', stories: [story('FRA', 90), story('KEN', 10)] }) as unknown as PastDay
		);
		const today = [story('KEN', 80), story('FRA', 20)] as unknown as WorldStory[];
		expect(attentionShifts(today, days)).toEqual({
			gaining: [{ code: 'KEN', now: 80, before: 10 }],
			losing: [{ code: 'FRA', now: 20, before: 90 }]
		});
	});
});

describe('signs', () => {
	it('compares ships with the two months before and a year ago', () => {
		const ships = [...Array<number>(83).fill(50), ...Array<number>(7).fill(25)];
		const found = trafficOf({ ships, yearAgo: 100 } as never);
		expect(found).toEqual({ week: 25, usual: 50, swing: -0.5, yearSwing: -0.75 });
	});

	it('says nothing without data', () => {
		expect(signsFor(['KEN'], null)).toEqual([]);
		expect(opening([], null)).toEqual([]);
	});
});
