import { describe, expect, it } from 'vitest';
import { forYou, type Reader } from './foryou';
import type { WorldStory } from './tags';

const NOW = Date.UTC(2026, 11, 30, 12);
const HOUR = 60 * 60 * 1000;

function story(id: string, change: Partial<WorldStory> & { by?: string[] } = {}): WorldStory {
	const { by = [`Outlet ${id}`], ...rest } = change;
	return {
		id,
		title: id,
		items: by.map((source, i) => ({
			id: `${id}${i}`,
			title: id,
			link: `https://example.com/${id}/${i}`,
			pubDate: '',
			timestamp: NOW - HOUR,
			source,
			category: 'politics' as const
		})),
		sources: by,
		outlets: by.length,
		versions: by.length,
		firstSeen: NOW - HOUR,
		lastSeen: NOW - HOUR,
		hourly: new Array<number>(24).fill(0),
		isAlert: false,
		countries: [],
		kinds: [],
		...rest
	};
}
const reader = (change: Partial<Reader> = {}): Reader => ({
	taste: {},
	hidden: {},
	learn: false,
	opened: {},
	topicsOf: () => [],
	read: {},
	...change
});
const ids = (stories: WorldStory[], who: Reader) =>
	forYou(stories, who, NOW).map((p) => p.story.id);

describe('forYou', () => {
	it('puts topics first and says why', () => {
		const [first] = forYou(
			[story('big', { by: ['A', 'B', 'C'] }), story('oil')],
			reader({ topicsOf: (s) => (s.id === 'oil' ? ['Oil'] : []) }),
			NOW
		);
		expect(first.story.id).toBe('oil');
		expect(first.reasons).toContain('Matches Oil');
	});

	it('lets in a story from outside after three in a row on topics', () => {
		const mine = ['1', '2', '3', '4', '5'].map((n) => story(`oil${n}`));
		const picks = forYou(
			[...mine, story('other')],
			reader({ topicsOf: (s) => (s.id.startsWith('oil') ? ['Oil'] : []) }),
			NOW
		);
		expect(picks[3].story.id).toBe('other');
		expect(picks[3].reasons[0]).toBe('Outside your topics');
	});

	it('follows what the reader asked for more or less of', () => {
		const stories = [
			story('a'),
			story('b', { countries: ['SDN'] }),
			story('c', { kinds: ['cyber'] })
		];
		const picks = forYou(stories, reader({ taste: { 'c:SDN': 1, 'k:cyber': -1 } }), NOW);
		expect(picks.map((p) => p.story.id)).toEqual(['b', 'a', 'c']);
		expect(picks[0].reasons).toContain('You asked for more on Sudan');
	});

	it('leaves out hidden outlets, and stories only they carried', () => {
		const picks = forYou(
			[story('a', { by: ['Loud'] }), story('b', { by: ['Loud', 'BBC'] })],
			reader({ hidden: { Loud: true } }),
			NOW
		);
		expect(picks.map((p) => p.story.id)).toEqual(['b']);
		expect(picks[0].story.sources).toEqual(['BBC']);
		expect(picks[0].story.outlets).toBe(1);
	});

	it('moves opened stories down, unless many more outlets reported since', () => {
		const a = story('a', { by: ['A', 'B', 'C', 'D'] });
		const opened = (outlets: number) =>
			reader({ read: { [a.items[1].link]: { at: NOW - 2 * HOUR, outlets } } });
		expect(ids([a, story('b')], opened(4))).toEqual(['b', 'a']);
		const [first] = forYou([a, story('b')], opened(1), NOW);
		expect(first.story.id).toBe('a');
		expect(first.reasons[0]).toBe('More reports since you opened it');
	});

	it('learns only when allowed, and only from enough', () => {
		const stories = [story('a'), story('b', { countries: ['SDN'] })];
		const reasons = (change: Partial<Reader>) =>
			forYou(stories, reader(change), NOW).find((p) => p.story.id === 'b')!.reasons;
		const often = 'You often open news on Sudan';
		expect(reasons({ learn: true, opened: { 'c:SDN': 8 } })).toContain(often);
		expect(reasons({ learn: false, opened: { 'c:SDN': 8 } })).not.toContain(often);
		expect(reasons({ learn: true, opened: { 'c:SDN': 2 } })).not.toContain(often);
	});

	it('spreads out one country', () => {
		const cuba = ['1', '2', '3'].map((n) =>
			story(`cuba${n}`, { countries: ['CUB'], by: ['A', 'B', 'C'].map((s) => s + n) })
		);
		expect(ids([...cuba, story('other', { by: ['X', 'Y'] })], reader())[3]).not.toBe('other');
	});

	it('prefers newer stories and gives each a reason', () => {
		const picks = forYou(
			[story('old', { lastSeen: NOW - 20 * HOUR }), story('new')],
			reader(),
			NOW
		);
		expect(picks.map((p) => p.story.id)).toEqual(['new', 'old']);
		expect(picks.every((p) => p.reasons.length > 0)).toBe(true);
	});
});
