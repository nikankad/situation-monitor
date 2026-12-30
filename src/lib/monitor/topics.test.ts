import { beforeEach, describe, expect, it, vi } from 'vitest';
import { groupStories } from './derive';
import { withTags } from './tags';
import {
	cleanTopic,
	matchesStory,
	matchesText,
	packTopics,
	placesOf,
	sameTopic,
	searchFor,
	splitWords,
	unpackTopics,
	type TopicFields
} from './topics';
import type { StoryItem } from './types';

const topic = (fields: Partial<TopicFields>): TopicFields => ({
	name: 'T',
	words: [],
	not: [],
	countries: [],
	...fields
});
const NOW = Date.UTC(2026, 11, 30, 12);
const storyOf = (...titles: string[]) =>
	withTags(
		groupStories(
			titles.map((title, i): StoryItem => ({
				id: `${i}`,
				title,
				link: `https://example.com/${i}`,
				pubDate: '',
				timestamp: NOW - 1000,
				source: `S${i}`,
				category: 'politics',
				story: 's'
			})),
			NOW
		)[0]
	);

it('splits words on commas and drops repeats', () => {
	expect(splitWords(' chip exports, TSMC ,, tsmc')).toEqual(['chip exports', 'TSMC']);
});

describe('matching', () => {
	const says = (word: string, text: string) => matchesText(topic({ words: [word] }), text, []);

	it('matches whole words and their longer forms, but not parts', () => {
		expect(says('war', 'Software award')).toBe(false);
		expect(says('war', 'Two wars at once')).toBe(true);
		expect(says('chip', 'New chipmaker opens')).toBe(true);
		expect(says('chip exports', 'Limits on Chip  exports')).toBe(true);
		expect(says('Indiana', 'Indiana votes')).toBe(true);
		expect(says('C++ (2026)', 'C++ (2026) is out')).toBe(true);
	});

	it('takes short words in capitals literally', () => {
		expect(says('WHO', 'Man who fled')).toBe(false);
		expect(says('WHO', 'WHO warns of measles')).toBe(true);
		expect(says('ICE', 'Ice storm hits')).toBe(false);
		expect(says('who', 'WHO warns')).toBe(true);
	});

	it('needs a word and a country when it has both, and no word to leave out', () => {
		const chips = topic({ words: ['chip'], not: ['recipe'], countries: ['TWN'] });
		expect(matchesText(chips, 'Taiwan chip exports rise', ['TWN'])).toBe(true);
		expect(matchesText(chips, 'US chip exports rise', ['USA'])).toBe(false);
		expect(matchesText(chips, 'Taiwan chip recipe', ['TWN'])).toBe(false);
	});

	it('takes in a story when one of its headlines matches', () => {
		const story = storyOf('TSMC halts exports', 'Taiwan firm stops shipping abroad');
		expect(matchesStory(topic({ words: ['tsmc'] }), story)).toBe(true);
		expect(matchesStory(topic({ words: ['tsmc'], not: ['halts'] }), story)).toBe(false);
		expect(matchesStory(topic({ countries: ['UKR'] }), story)).toBe(false);
	});
});

describe('tidying', () => {
	it('lets a name stand for itself, or for the country it names', () => {
		expect(cleanTopic({ name: ' TSMC ' })).toEqual(topic({ name: 'TSMC', words: ['TSMC'] }));
		expect(cleanTopic({ name: 'ukraine' })).toEqual(topic({ name: 'Ukraine', countries: ['UKR'] }));
		expect(cleanTopic({ words: ['chips', 'TSMC'] })?.name).toBe('chips');
	});

	it('refuses what is empty or broken', () => {
		for (const bad of [null, 'x', {}, { name: ' ' }, { name: 3, words: 'chips' }]) {
			expect(cleanTopic(bad)).toBeNull();
		}
		expect(cleanTopic({ name: 'a', words: ['b', 4], countries: ['XXX', 'UKR'] })).toEqual(
			topic({ name: 'a', words: ['b'], countries: ['UKR'] })
		);
	});

	it('knows the same topic under another name', () => {
		expect(
			sameTopic(topic({ words: ['a', 'B'] }), topic({ name: 'other', words: ['b', 'A'] }))
		).toBe(true);
	});
});

it('carries topics in a link and survives a broken one', () => {
	const topics = [
		topic({ name: 'Żywność 🌾', words: ['grain'], not: ['x'], countries: ['POL'] }),
		topic({ name: 'Chips', words: ['chip exports'] })
	];
	const packed = packTopics(topics);
	expect(packed).toMatch(/^[\w-]+$/);
	expect(unpackTopics(packed)).toEqual(topics);
	expect(unpackTopics('%%%')).toEqual([]);
	expect(unpackTopics(btoa('{"a":1}'))).toEqual([]);
	expect(unpackTopics(btoa('[1,[null],["ok",["w"]]]'))).toEqual([
		topic({ name: 'ok', words: ['w'] })
	]);
});

it('writes a search that GDELT accepts', () => {
	expect(searchFor(topic({ words: ['TSMC', 'chip exports', 'AI'], not: ['recipe'] }))).toBe(
		'(TSMC OR "chip exports") -recipe'
	);
	expect(searchFor(topic({ words: ['spider-man'], countries: ['USA'] }))).toBe(
		'"spider-man" "United States"'
	);
	expect(searchFor(topic({ words: ['AI'] }))).toBeNull();
	expect(searchFor(topic({ countries: ['UKR'] }))).toBeNull();
});

it('reads the countries of a topic from its stories', () => {
	const stories = ['a', 'b'].map((x) => storyOf(`Taiwan chip plant ${x}`));
	expect(placesOf(topic({ words: ['chip'] }), [...stories, storyOf('Chip news in Kenya')])).toEqual(
		['TWN']
	);
	expect(placesOf(topic({ countries: ['UKR'] }), stories)).toEqual(['UKR']);
});

describe('the saved list', () => {
	const fresh = async () => {
		vi.resetModules();
		return (await import('./topics.svelte')).myTopics;
	};
	beforeEach(() => localStorage.clear());

	it('takes over the watchlist', async () => {
		localStorage.setItem(
			'monitor_watch_v1',
			JSON.stringify([
				{ id: 'country-UKR', kind: 'country', value: 'UKR' },
				{ id: 'words-1', kind: 'words', value: 'chip exports, TSMC' }
			])
		);
		const mine = await fresh();
		expect(mine.items).toEqual([
			{ id: 'country-UKR', name: 'Ukraine', words: [], not: [], countries: ['UKR'] },
			{
				id: 'words-1',
				name: 'chip exports, TSMC',
				words: ['chip exports', 'TSMC'],
				not: [],
				countries: []
			}
		]);
		expect(mine.hasCountry('UKR')).toBe(true);
	});

	it('keeps topics and what is shown, and forgets a removed one', async () => {
		const mine = await fresh();
		const chips = mine.add({ name: 'Chips' })!;
		const sudan = mine.add({ name: 'Sudan' })!;
		expect(mine.add({ name: 'chips again', words: ['CHIPS'] })).toBeNull();
		mine.toggle(chips.id);
		mine.toggle(sudan.id);
		expect(mine.change(sudan.id, { ...chips })).toBe(false);
		mine.moveUp(sudan.id);

		const later = await fresh();
		expect(later.items.map((t) => t.name)).toEqual(['Sudan', 'Chips']);
		expect(later.focus).toHaveLength(2);
		later.remove(sudan.id);
		expect(later.focus.map((t) => t.name)).toEqual(['Chips']);
		later.remove(chips.id);
		expect(later.focus).toEqual([]);
		expect((await fresh()).items).toEqual([]);
	});

	it('survives broken storage', async () => {
		localStorage.setItem('monitor_topics_v1', '{"a":');
		expect((await fresh()).items).toEqual([]);
		localStorage.setItem('monitor_topics_v1', '[null, {"name": "ok"}]');
		expect((await fresh()).items.map((t) => t.name)).toEqual(['ok']);
	});
});
