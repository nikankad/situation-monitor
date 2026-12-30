import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { History } from '$lib/archive/types';
import { groupStories } from '../derive';
import { rateCountries } from '../rate';
import { findSituations } from '../situations';
import { withTags } from '../tags';
import type { StoryItem } from '../types';
import { finishLogin, returned, startLogin } from './login';
import { details, overview, Reports, subjects, type Shown } from './material';
import { geminiModels, PROVIDERS, routerModels } from './providers';
import { parseReply } from './reply';
import { AskError, readEvents } from './stream';

const refs = [
	{ title: 'One', link: 'https://a.example/1', source: 'BBC' },
	{ title: 'Two', link: 'https://b.example/2', source: 'TASS' }
];

function body(...parts: string[]): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	return new ReadableStream({
		start(c) {
			parts.forEach((p) => c.enqueue(encoder.encode(p)));
			c.close();
		}
	});
}

describe('parseReply', () => {
	it('links the reports it knows and drops other numbers', () => {
		const [block] = parseReply('Talks failed [1, 2][9]. **Both** say so [2].', refs);
		expect(block.lines[0]).toEqual([
			{ text: 'Talks failed' },
			{ ref: refs[0] },
			{ ref: refs[1] },
			{ text: '. ' },
			{ text: 'Both', bold: true },
			{ text: ' say so' },
			{ ref: refs[1] },
			{ text: '.' }
		]);
	});

	it('never makes a link of an address the model wrote', () => {
		const [block] = parseReply('Go [here](https://evil.example) now', refs);
		expect(block.lines[0]).toEqual([{ text: 'Go ' }, { text: 'here' }, { text: ' now' }]);
	});

	it('tells paragraphs, headings and lists apart', () => {
		const blocks = parseReply('## Today\nOne\ntwo\n\nThree\n- a\n\n- b\n1. c', []);
		expect(blocks.map((b) => [b.kind, b.lines.length])).toEqual([
			['heading', 1],
			['text', 1],
			['text', 1],
			['bullets', 2],
			['numbers', 1]
		]);
	});
});

describe('readEvents', () => {
	it('joins events cut in two, and skips comments', async () => {
		const seen = [];
		const stream = body(
			': wait\n\ndata: {"a"',
			':"é"}\r\n\r\nevent: x\ndata: {"a":2}\n\ndata: [DONE]\n'
		);
		for await (const e of readEvents(stream)) seen.push(e);
		expect(seen).toEqual([{ a: 'é' }, { a: 2 }]);
	});
});

describe('models', () => {
	const model = (id: string, name: string, output = 'text') => ({
		id,
		name,
		architecture: { output_modalities: [output] },
		pricing: { prompt: '0.000002', completion: '0.00001' }
	});
	const list = [
		model('openrouter/free', 'Free Models Router'),
		model('openai/gpt-5', 'OpenAI: GPT-5'),
		model('~openai/gpt-sol-latest', 'OpenAI: GPT Sol Latest'),
		model('~anthropic/claude-opus-latest', 'Anthropic: Claude Opus Latest'),
		model('google/gemma-4:free', 'Google: Gemma 4 (free)')
	];

	it('starts with a free model when the account has no credit', () => {
		expect(routerModels(list, false)[0]).toMatchObject({ id: 'openrouter/free', price: [0, 0] });
		const paid = routerModels(list, true);
		expect(paid.map((m) => m.name)).toEqual([
			'Claude Opus',
			'GPT Sol',
			'Free Models Router',
			'Gemma 4'
		]);
	});

	it('leaves out Gemini models for other jobs', () => {
		const make = (name: string, method = 'generateContent') => ({
			name: `models/${name}`,
			supportedGenerationMethods: [method]
		});
		const found = geminiModels([
			make('gemini-3.8-flash'),
			make('gemini-3.1-flash-image'),
			make('gemini-embedding-2', 'embedContent'),
			make('gemini-flash-latest')
		]);
		expect(found.map((m) => m.id)).toEqual(['gemini-flash-latest', 'gemini-3.8-flash']);
	});
});

describe('services', () => {
	afterEach(() => vi.unstubAllGlobals());
	const ask = (provider: 'openrouter' | 'gemini' | 'claude', reply: () => Response) => {
		const fetch = vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(async () =>
			reply()
		);
		vi.stubGlobal('fetch', fetch);
		let text = '';
		const ending = PROVIDERS[provider].ask({
			key: 'k',
			model: 'claude-opus-5-6',
			system: 's',
			turns: [{ role: 'user', text: 'q' }],
			signal: new AbortController().signal,
			onText: (t) => (text += t)
		});
		return { ending, text: () => text, fetch };
	};
	const events = (...list: unknown[]) =>
		new Response(body(...list.map((e) => `data: ${JSON.stringify(e)}\n\n`)), {
			headers: { 'content-type': 'text/event-stream' }
		});

	it('reads Gemini, leaving out its thoughts', async () => {
		const parts = [{ text: 'hm', thought: true }, { text: 'Yes' }];
		const { ending, text } = ask('gemini', () =>
			events({ candidates: [{ content: { parts }, finishReason: 'STOP' }] })
		);
		expect(await ending).toBe('done');
		expect(text()).toBe('Yes');
	});

	it('says when a model declines', async () => {
		const gemini = ask('gemini', () => events({ promptFeedback: { blockReason: 'SAFETY' } }));
		expect(await gemini.ending).toBe('declined');
		const router = ask('openrouter', () =>
			events({ choices: [{ delta: {}, finish_reason: 'content_filter' }] })
		);
		expect(await router.ending).toBe('declined');
	});

	it('reports errors, also in the middle of an answer', async () => {
		const middle = ask('openrouter', () =>
			events({ choices: [{ delta: { content: 'a' } }] }, { error: { code: 502, message: 'Down' } })
		);
		await expect(middle.ending).rejects.toThrow('It said: Down');
		const broken = ask('openrouter', () => events({ choices: [{ delta: { content: 'a' } }] }));
		await expect(broken.ending).rejects.toThrow('broke off');
		const poor = ask('openrouter', () =>
			Response.json({ error: { message: 'x' } }, { status: 402 })
		);
		await expect(poor.ending).rejects.toThrow('no credit left');
	});

	it('streams Claude straight from the browser', async () => {
		const usage = { input_tokens: 1, output_tokens: 1 };
		const { ending, text, fetch } = ask(
			'claude',
			() =>
				new Response(
					body(
						...[
							{
								type: 'message_start',
								message: {
									id: 'm',
									type: 'message',
									role: 'assistant',
									model: 'claude-opus-5-6',
									content: [],
									stop_reason: null,
									stop_sequence: null,
									usage
								}
							},
							{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
							{
								type: 'content_block_delta',
								index: 0,
								delta: { type: 'text_delta', text: 'Yes' }
							},
							{ type: 'content_block_stop', index: 0 },
							{ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage },
							{ type: 'message_stop' }
						].map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
					),
					{ headers: { 'content-type': 'text/event-stream' } }
				)
		);
		expect(await ending).toBe('done');
		expect(text()).toBe('Yes');
		const [url, init] = fetch.mock.calls[0];
		expect(String(url)).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
		expect(new Headers(init?.headers).get('anthropic-dangerous-direct-browser-access')).toBe(
			'true'
		);
		expect(JSON.parse(String(init?.body))).toMatchObject({ fallbacks: 'default', stream: true });
	});

	it('asks to connect again when Claude refuses the key', async () => {
		const { ending } = ask('claude', () =>
			Response.json(
				{ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } },
				{ status: 401 }
			)
		);
		const error = await ending.catch((e: unknown) => e);
		expect(error).toBeInstanceOf(AskError);
		expect((error as AskError).signedOut).toBe(true);
	});
});

describe('signing in', () => {
	beforeEach(() => sessionStorage.clear());
	afterEach(() => vi.unstubAllGlobals());

	it('accepts only the answer to its own request, and only once', async () => {
		const url = new URL(
			await startLogin('https://site.example/m/', 'https://site.example/m/map', true)
		);
		const verifier = JSON.parse(sessionStorage.getItem('ask_login_v1')!).verifier as string;
		expect(url.href).not.toContain(verifier);
		const state = url.searchParams.get('state')!;
		const back = new URL(`https://site.example/m/?code=c&state=${state}`);
		const answer = returned(back)!;
		expect(answer.pending).toMatchObject({ from: 'https://site.example/m/map', remember: true });
		expect(returned(back)).toBeNull();

		const fetch = vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(async () =>
			Response.json({ key: 'k' })
		);
		vi.stubGlobal('fetch', fetch);
		expect(await finishLogin(answer)).toBe('k');
		expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).code_verifier).toBe(verifier);
	});

	it('ignores a code with another state', async () => {
		await startLogin('https://site.example/', 'https://site.example/', false);
		expect(returned(new URL('https://site.example/?code=c&state=x'))).toBeNull();
	});
});

describe('material', () => {
	const NOW = Date.UTC(2026, 11, 27, 21);
	const report = (n: number, title: string, source = 'BBC'): StoryItem => ({
		id: `t-${n}`,
		title,
		link: `https://example.com/${n}`,
		pubDate: '',
		timestamp: NOW - 60_000 * n,
		source,
		category: 'politics',
		story: `t-${n}`
	});
	const items = [
		report(1, 'Russia strikes Ukraine power stations'),
		report(2, 'Ukraine drones attack Russia oil depot', 'TASS'),
		report(3, 'Russia and Ukraine trade missile fire near Kharkiv'),
		report(4, 'Kenya bans plastic bags')
	];
	const stories = groupStories(items, NOW).map(withTags);
	const history: History | null = null;
	const shown: Shown = {
		now: NOW,
		countedTo: null,
		totals: null,
		topics: { names: [], only: false },
		situations: findSituations(stories, history),
		stories,
		rows: rateCountries({ stories, advice: {}, disasters: [], history, now: NOW }),
		history,
		changes: [
			{ id: 'c', time: NOW, kind: 'level', countries: ['KEN'], title: 'Kenya rose', worse: true }
		],
		places: [],
		days: [],
		signals: null,
		disasters: [],
		quakes: [],
		outbreaks: [],
		markets: [],
		currencies: [],
		predictions: [],
		missing: ['WHO']
	};

	it('numbers each report once and names government-run outlets', () => {
		const reports = new Reports();
		const text = overview(shown, reports);
		expect(text).toContain('TASS (Russia, government-run): Ukraine drones attack');
		expect(text).toContain('Not available right now: WHO');
		const before = reports.refs.length;
		const more = details('What about Ukraine?', ['UKR'], shown, reports);
		expect(more).toContain('## Ukraine');
		const drones = reports.refs.findIndex((r) => r.title.includes('drones')) + 1;
		expect(more).toContain(`[${drones}] TASS`);
		expect(reports.refs.slice(0, before)).toHaveLength(before);
		expect(new Set(reports.refs.map((r) => r.link)).size).toBe(reports.refs.length);
	});

	it('finds reports by word when no country is named', () => {
		const more = details('any news on plastic?', [], shown, new Reports());
		expect(more).toContain('Kenya bans plastic bags');
		expect(more).not.toContain('Russia strikes');
	});

	it('keeps to the country when one is meant', () => {
		const more = details('why these strikes and bans?', ['KEN'], shown, new Reports());
		expect(more).toContain('Kenya bans plastic bags');
		expect(more).not.toContain('Russia strikes');
	});

	it('takes the country from the question, else from what the reader looks at', () => {
		expect(subjects('what is going on in ukraine', ['KEN'])).toEqual(['UKR']);
		expect(subjects('why?', ['KEN'])).toEqual(['KEN']);
	});
});
