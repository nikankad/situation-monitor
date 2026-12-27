import { describe, expect, it } from 'vitest';
import { compare, dailyShare, describeComparison } from './baseline';
import type { History } from './types';

function history(daily: number[], now: number, total = 1000): History {
	return {
		days: daily.map((_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`),
		total: daily.map(() => total),
		conflict: { AAA: daily },
		protest: {},
		pairs: [],
		now: { at: 0, total, conflict: { AAA: now }, protest: {}, pairs: {} }
	};
}
const steady = Array.from({ length: 30 }, (_, i) => 20 + (i % 3));

describe('compare', () => {
	it('grades the last day against the month before', () => {
		expect(compare(history(steady, 21), 'conflict', ['AAA'])?.trend).toBe('usual');
		expect(compare(history(steady, 38), 'conflict', ['AAA'])?.trend).toBe('above');
		expect(compare(history(steady, 90), 'conflict', ['AAA'])?.trend).toBe('far above');
		expect(compare(history(steady, 5), 'conflict', ['AAA'])?.trend).toBe('below');
	});

	it('does not call a handful of events a change', () => {
		const quiet = steady.map(() => 0);
		expect(compare(history(quiet, 5), 'conflict', ['AAA'])?.trend).toBe('usual');
		expect(compare(history(quiet, 12), 'conflict', ['AAA'])?.trend).toBe('far above');
	});

	it('allows for days with less news', () => {
		const h = history(steady, 11);
		h.now!.total = 500;
		expect(compare(h, 'conflict', ['AAA'])).toEqual({ now: 11, usual: 11, trend: 'usual' });
	});

	it('says nothing without enough to compare with', () => {
		expect(compare(null, 'conflict', ['AAA'])).toBeNull();
		expect(compare(history([1, 2, 3], 9), 'conflict', ['AAA'])).toBeNull();
		expect(compare({ ...history(steady, 9), now: undefined }, 'conflict', ['AAA'])).toBeNull();
	});

	it('adds countries together', () => {
		const h = history(steady, 20);
		h.conflict.BBB = steady;
		expect(dailyShare(h, 'conflict', ['AAA', 'BBB', 'CCC'])[0]).toBe(40);
	});
});

describe('describeComparison', () => {
	const say = (
		now: number,
		usual: number,
		trend: Parameters<typeof describeComparison>[0]['trend']
	) => describeComparison({ now, usual, trend });

	it('matches the numbers it describes', () => {
		expect(say(190, 26, 'far above')).toBe('about 7 times the usual 26');
		expect(say(21, 10, 'above')).toBe('about twice the usual 10');
		expect(say(15, 10, 'above')).toBe('up from the usual 10');
		expect(say(11, 0, 'far above')).toBe('where there are usually none');
		expect(say(20, 60, 'below')).toBe('down from the usual 60');
		expect(say(101, 100, 'usual')).toBe('close to the usual 100');
		expect(say(4800, 3600, 'usual')).toBe('33% above the usual 3,600 but within the normal range');
		expect(say(2, 7, 'usual')).toBe('below the usual 7 but within the normal range');
	});
});
