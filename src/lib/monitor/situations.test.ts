import { describe, expect, it } from 'vitest';
import type { History } from '$lib/archive/types';
import {
	earlier,
	listOf,
	marketsFor,
	opening,
	sidesOf,
	unusualCountries,
	violenceSentence
} from './briefing';
import { groupStories } from './derive';
import { findSituations, matchSituation, nameOf } from './situations';
import { withTags } from './tags';
import type { StoryItem } from './types';

const NOW = Date.UTC(2026, 11, 27, 21);
let made = 0;
function report(title: string, source = 'BBC', story?: string): StoryItem {
	const id = `t-${made++}`;
	return {
		id,
		title,
		link: `https://example.com/${id}`,
		pubDate: '',
		timestamp: NOW - 60_000 * made,
		source,
		category: 'politics',
		story: story ?? id
	};
}
const stories = (...items: StoryItem[]) => groupStories(items, NOW).map(withTags);

const WAR = [
	report('Russia strikes Ukraine power stations'),
	report('Ukraine drones attack Russia oil depot'),
	report('Russia and Ukraine trade missile fire near Kharkiv'),
	report('Trump urges Russia and Ukraine to accept a ceasefire')
];
const CUBA = [
	report('US warship nears Cuba as Trump weighs strike'),
	report('Cuba vows no surrender to United States attack', 'Granma'),
	report('Senate debates US military action against Cuba')
];

describe('findSituations', () => {
	it('joins countries that share stories, but not through the United States', () => {
		const found = findSituations(stories(...WAR, ...CUBA), null);
		expect(found.map((s) => s.id).sort()).toEqual(['CUB-USA', 'RUS-UKR']);
		expect(found.find((s) => s.id === 'RUS-UKR')?.stories).toHaveLength(4);
		expect(found.find((s) => s.id === 'CUB-USA')?.name).toBe('Cuba and the United States');
	});

	it('leaves out headlines that name no country or no kind of event', () => {
		expect(findSituations(stories(report('Local bakery wins a prize')), null)).toEqual([]);
	});

	it('puts fighting ahead of calm news of the same size', () => {
		const calm = [
			report('Japan parliament passes budget'),
			report('Japan prime minister reshuffles cabinet'),
			report('Japan election campaign opens'),
			report('Japan opposition leader resigns')
		];
		expect(findSituations(stories(...calm, ...WAR), null)[0].id).toBe('RUS-UKR');
	});

	it('finds a situation again when its countries have changed', () => {
		const found = findSituations(stories(...WAR, ...CUBA), null);
		expect(matchSituation('POL-RUS-UKR', found)?.id).toBe('RUS-UKR');
		expect(matchSituation('JPN', found)).toBeUndefined();
		expect(matchSituation('', found)).toBeUndefined();
	});
});

describe('words', () => {
	it('lists names that contain "and" without confusion', () => {
		expect(listOf(['Chad'])).toBe('Chad');
		expect(listOf(['Chad', 'Mali', 'Niger'])).toBe('Chad, Mali and Niger');
		expect(listOf(['Russia and Ukraine', 'Cuba', 'Chad'])).toBe(
			'Russia and Ukraine; Cuba; and Chad'
		);
	});

	it('writes "the" where a name needs it', () => {
		expect(nameOf(['USA'])).toBe('United States');
		expect(nameOf(['USA'], true)).toBe('the United States');
		expect(nameOf(['CUB', 'USA'])).toBe('Cuba and the United States');
	});

	it('opens with what leads the day', () => {
		const found = findSituations(stories(...WAR, ...CUBA), null);
		const [first] = opening(found, null);
		expect(first).toMatch(/^Two situations lead the day: /);
		expect(first).toContain('7 of the 7 stories that name a country');
		expect(opening([], null)).toEqual([]);
	});
});

describe('with history', () => {
	const daily = Array.from({ length: 30 }, () => 10);
	const history: History = {
		days: daily.map((_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`),
		total: daily.map(() => 1000),
		conflict: { CUB: daily, TCD: daily.map(() => 0) },
		protest: {},
		threat: {},
		pairs: [],
		now: {
			at: NOW,
			total: 1000,
			conflict: { CUB: 60, TCD: 20 },
			protest: {},
			threat: {},
			pairs: {}
		}
	};

	it('says how violence compares, counting the place and not the visitor', () => {
		const [cuba] = findSituations(stories(...CUBA), history);
		expect(violenceSentence(cuba)).toBe(
			'60 reports of violence there in 24 hours, about 6 times the usual 10.'
		);
	});

	it('finds unusual countries the chapters leave out', () => {
		expect(unusualCountries(history, new Set(['CUB'])).map((u) => u.code)).toEqual(['TCD']);
	});
});

describe('one situation in detail', () => {
	const [cuba] = findSituations(stories(...CUBA), null);

	it('sorts reports by the home of the outlet, those involved first', () => {
		const sides = sidesOf(cuba);
		expect(sides.map((s) => s.code)).toEqual(['CUB', 'GBR']);
		expect(sides[0].reports[0]).toMatchObject({ source: 'Granma', state: true });
	});

	it('finds its prediction markets and earlier days', () => {
		const ask = (id: string, question: string) => ({
			id,
			question,
			volume: '',
			url: '',
			outcomes: []
		});
		const markets = [ask('1', 'US strike on Cuba by December 31?'), ask('2', 'Fed cuts rates?')];
		expect(marketsFor(cuba, markets as never).map((m) => m.id)).toEqual(['1']);

		const past = (title: string, countries: string[]) => ({
			title,
			countries,
			link: '',
			source: '',
			outlets: 2,
			time: 0
		});
		const days = [
			{ day: '2026-12-26', stories: [past('a', ['CUB', 'USA']), past('b', ['FRA'])] },
			{ day: '2026-12-25', stories: [past('c', ['FRA'])] }
		];
		expect(earlier(cuba, days).map((d) => d.stories.map((s) => s.title))).toEqual([['a']]);
	});
});
