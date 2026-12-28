import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Analysis, History, Latest } from '$lib/archive/types';
import { groupStories } from '$lib/monitor/derive';
import { withTags } from '$lib/monitor/tags';
import { analyze, toAnalysis } from './analyze';
import { storiesFrom, worldHeadline } from './collect';

const NOW = Date.UTC(2026, 11, 27, 21);
type Row = [string, string, string, number];
const row = (title: string, domain: string, minutes = 0): Row => [
	title,
	`https://${domain}/${title.length}`,
	domain,
	NOW - minutes * 60_000
];

describe('worldHeadline', () => {
	const article = (title: string | null) => ({
		title,
		link: 'https://a.com/1',
		domain: 'a.com',
		time: NOW,
		language: 'eng',
		countries: [],
		conflict: false,
		tone: 0
	});

	it('keeps world affairs and drops the rest', () => {
		expect(worldHeadline(article('Russia strikes Ukraine as ceasefire ends | A News'))?.[0]).toBe(
			'Russia strikes Ukraine as ceasefire ends'
		);
		expect(worldHeadline(article('Ten recipes for the holidays'))).toBeNull();
		expect(worldHeadline(article(null))).toBeNull();
	});
});

describe('storiesFrom', () => {
	it('counts outlets and puts the story told in most ways first', () => {
		const reprinted = ['a.com', 'b.com', 'c.com'].map((d) => row('Quake hits Peru coast hard', d));
		const reported = [
			row('Russia strikes Ukraine as Christmas ceasefire ends', 'bbc.com', 9),
			row('Russia strikes Ukraine hours after Christmas ceasefire ends', 'dw.com', 5),
			row('Christmas ceasefire ends as Russia strikes Ukraine again', 'rt.com', 2)
		];
		const [first, second] = storiesFrom([...reprinted, ...reported]);
		expect(first).toMatchObject({ outlets: 3, versions: 3 });
		expect(second).toMatchObject({ outlets: 3, versions: 1 });
		expect(second.articles).toHaveLength(3);
	});
});

const DRAFT = {
	headline: 'Truce ends',
	overview: 'Fighting resumed.',
	sections: [
		{
			title: 'War',
			countries: ['RUS', 'XXX'],
			text: 'Russia struck.',
			watch: 'More.',
			stories: [1, 1]
		},
		{ title: 'Unfounded', countries: [], text: 'No report.', watch: '', stories: [99] }
	],
	connections: '',
	uncertain: 'Casualties.'
};
const LATEST: Latest = {
	at: NOW,
	articles: 1,
	outlets: 1,
	languages: [],
	hours: [],
	countries: {},
	stories: [
		{
			outlets: 5,
			versions: 5,
			articles: [row('Russia strikes Ukraine as ceasefire ends', 'bbc.com')]
		}
	]
};
const HISTORY: History = { days: [], total: [], conflict: {}, protest: {}, threat: {}, pairs: [] };
const OLD: Analysis = { ...DRAFT, at: 0, sections: [] };

function model(stop_reason: string, text: string) {
	const stream = vi.fn(() => ({
		finalMessage: async () => ({
			stop_reason,
			content: [{ type: 'text', text }],
			usage: { output_tokens: 1 }
		})
	}));
	return { client: { beta: { messages: { stream } } } as never, stream };
}

describe('analysis', () => {
	afterEach(() => vi.unstubAllEnvs());

	it('links each section to its reports and drops ones without any', () => {
		const items = [
			{
				id: '1',
				title: 'Russia strikes Ukraine',
				link: 'https://bbc.com/1',
				source: 'BBC',
				timestamp: NOW,
				category: 'politics' as const
			}
		];
		const found = toAnalysis(DRAFT, groupStories(items, NOW).map(withTags), NOW);
		expect(found?.sections).toEqual([
			{
				title: 'War',
				countries: ['RUS'],
				text: 'Russia struck.',
				watch: 'More.',
				sources: [{ title: 'Russia strikes Ukraine', link: 'https://bbc.com/1', source: 'BBC' }]
			}
		]);
		expect(toAnalysis({} as never, [], NOW)).toBeNull();
	});

	it('writes a new one from the model', async () => {
		vi.spyOn(console, 'log').mockImplementation(() => {});
		const { client, stream } = model('end_turn', JSON.stringify(DRAFT));
		const found = await analyze(null, LATEST, HISTORY, [], client);
		expect(found?.headline).toBe('Truce ends');
		expect(JSON.stringify(stream.mock.calls)).toContain('Russia strikes Ukraine as ceasefire ends');
	});

	it('keeps a recent one, and survives refusals and broken replies', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const recent = { ...OLD, at: Date.now() - 60_000 };
		const unused = model('end_turn', '');
		expect(await analyze(recent, LATEST, HISTORY, [], unused.client)).toBe(recent);
		expect(unused.stream).not.toHaveBeenCalled();

		const older = { ...OLD, at: Date.now() - 8 * 3600_000 };
		for (const [reason, text] of [
			['refusal', ''],
			['end_turn', '{"headline":'],
			['end_turn', '{}']
		]) {
			expect(await analyze(older, LATEST, HISTORY, [], model(reason, text).client)).toBe(older);
		}
		expect(warn).toHaveBeenCalledTimes(3);
	});

	it('does nothing without a key, and takes down an old one', async () => {
		vi.stubEnv('ANTHROPIC_API_KEY', '');
		expect(await analyze(OLD, LATEST, HISTORY, [])).toBeNull();
	});
});
