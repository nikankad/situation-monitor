import { describe, expect, it } from 'vitest';
import type { NewsItem } from '$lib/types';
import { assignStories, nameOutlets, outletKey, tidyTitle } from './stories';

const HOUR = 60 * 60 * 1000;

function article(id: string, title: string, hour = 0, link = `https://${id}.com/a`): NewsItem {
	return { id, title, link, source: id, timestamp: hour * HOUR, category: 'politics' };
}

// Other headlines, so common and rare words can be told apart
const BACKGROUND = [
	'Brazil swelters as Rio hits its highest heat alert',
	'Central bank flags risks in bond market',
	'Folding phones finally broke through this year',
	'Stampede at charity event kills 19 in Nigeria',
	'How AI companies can avoid paying their fair share'
].map((title, i) => article(`other${i}`, title, 1));

describe('assignStories', () => {
	it('joins different wordings of one event', () => {
		const stories = assignStories([
			...BACKGROUND,
			article('a', 'Finland says downed object was probably a Russian cruise missile', 1),
			article('b', 'Finland says it likely shot down an armed Russian cruise missile', 3)
		]);
		expect(stories.get('a')).toBe(stories.get('b'));
	});

	it('keeps separate events on the same subject apart', () => {
		const stories = assignStories([
			...BACKGROUND,
			article('a', 'Iran threatens US AI infrastructure if war resumes', 1),
			article('b', 'How is Iran exporting oil despite the US naval blockade?', 2)
		]);
		expect(stories.get('a')).not.toBe(stories.get('b'));
	});

	it('does not join articles published days apart', () => {
		const title = 'Morning markets briefing for global investors';
		const stories = assignStories([article('a', title, 0), article('b', title, 40)]);
		expect(stories.get('a')).not.toBe(stories.get('b'));
	});
});

describe('outlets', () => {
	it('reads one key from any address of an outlet', () => {
		expect(outletKey('https://www.bbc.co.uk/news/1')).toBe('bbc');
		expect(outletKey('https://news.bbc.com/1')).toBe('bbc');
	});

	it('uses the feed name for GDELT articles from the same site', () => {
		const named = nameOutlets([
			{ ...article('rss-1', 'A', 0, 'https://www.bbc.com/1'), source: 'BBC World' },
			{ ...article('rss-2', 'B', 0, 'https://www.bbc.com/2'), source: 'BBC' },
			{ ...article('gdelt-1', 'C', 0, 'https://www.bbc.co.uk/3'), source: 'bbc.co.uk' }
		]);
		expect(new Set(named.map((i) => i.source))).toEqual(new Set(['BBC']));
	});
});

describe('tidyTitle', () => {
	it('repairs GDELT spacing and drops the outlet name', () => {
		expect(tidyTitle('China urges U . S . to stop threat , officials say | Example News')).toBe(
			'China urges U.S. to stop threat, officials say'
		);
	});
});
