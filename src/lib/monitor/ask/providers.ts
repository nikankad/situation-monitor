/**
 * The AI services a reader can connect. Requests go straight from the browser to the service, so
 * the key never reaches this site's owner or its proxy.
 *
 * There is no OpenAI key here: their API refuses error replies to web pages, and signing in with
 * ChatGPT is limited to programs on the reader's own computer. OpenRouter offers their models.
 */

import { AskError, call, errorFrom, readEvents } from './stream';

export type ProviderId = 'openrouter' | 'claude' | 'gemini';

export interface Turn {
	role: 'user' | 'assistant';
	text: string;
}

export interface Model {
	id: string;
	name: string;
	/** Heading to list it under */
	group: string;
	/** US dollars for each token read and written, where the service says */
	price?: [number, number];
}

export interface Question {
	key: string;
	model: string;
	system: string;
	turns: Turn[];
	signal: AbortSignal;
	onText: (text: string) => void;
}

/** Why an answer ended: it was finished, it hit the length limit, or the model declined. */
export type Ending = 'done' | 'cut' | 'declined';

export interface Provider {
	id: ProviderId;
	name: string;
	/** Where to make a key, for services without a sign-in */
	keyPage?: string;
	keyExample?: string;
	/** What the reader should know about cost and privacy */
	note: string;
	/** The models this key can use, the best first choice first. Throws if the key doesn't work. */
	models(key: string): Promise<Model[]>;
	ask(question: Question): Promise<Ending>;
}

const ANSWER_LIMIT = 16_000;

interface RouterModel {
	id: string;
	name: string;
	architecture?: { output_modalities?: string[] };
	pricing: { prompt: string; completion: string };
}

const ROUTER = 'https://openrouter.ai/api/v1';
const FAMILIES: Record<string, string> = {
	'~anthropic': 'Claude',
	'~openai': 'ChatGPT',
	'~google': 'Gemini'
};
/** First choices. Names ending in "latest" move on by themselves when a new model comes out. */
const PAID_FIRST = ['~anthropic/claude-opus-latest', '~openai/gpt-sol-latest'];
const FREE_FIRST = [
	'~z-ai/glm-latest:free',
	'nvidia/nemotron-3-ultra-550b-a55b:free',
	'openrouter/free'
];

const FREE = 'Free';

/** The newest Claude, ChatGPT and Gemini models, then the free ones. */
export function routerModels(list: RouterModel[], hasCredit: boolean): Model[] {
	const models = list
		.filter((m) => m.architecture?.output_modalities?.join() === 'text')
		.flatMap((m): Model[] => {
			const family = FAMILIES[m.id.split('/')[0]];
			const free = m.id.endsWith(':free') || m.id === 'openrouter/free';
			if (!free && !(family && m.id.endsWith('-latest'))) return [];
			return [
				{
					id: m.id,
					name: m.name.replace(/^[^:]+: /, '').replace(/ (Latest|\(free\))/g, ''),
					group: free ? FREE : family,
					price: free ? [0, 0] : [Number(m.pricing.prompt), Number(m.pricing.completion)]
				}
			];
		});
	const groups = [...Object.values(FAMILIES), FREE];
	const first = [...(hasCredit ? PAID_FIRST : []), ...FREE_FIRST].find((id) =>
		models.some((m) => m.id === id)
	);
	return models.sort(
		(a, b) =>
			Number(b.id === first) - Number(a.id === first) ||
			groups.indexOf(a.group) - groups.indexOf(b.group) ||
			a.name.localeCompare(b.name)
	);
}

interface RouterChunk {
	error?: { code?: number; message?: string };
	choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
}

const openrouter: Provider = {
	id: 'openrouter',
	name: 'OpenRouter',
	note: 'Paid models use your OpenRouter credit. Free ones are limited to about 50 questions a day, and the companies that run them may keep what you send.',
	async models(key) {
		const headers = { authorization: `Bearer ${key}` };
		const [account, list] = await Promise.all([
			call(`${ROUTER}/key`, { headers }).then((r) => r.json()) as Promise<{
				data: { is_free_tier?: boolean };
			}>,
			call(`${ROUTER}/models`, {}).then((r) => r.json()) as Promise<{ data: RouterModel[] }>
		]);
		return routerModels(list.data, account.data.is_free_tier === false);
	},
	async ask({ key, model, system, turns, signal, onText }) {
		const response = await call(`${ROUTER}/chat/completions`, {
			method: 'POST',
			signal,
			headers: {
				authorization: `Bearer ${key}`,
				'content-type': 'application/json',
				'x-openrouter-title': 'Situation Monitor'
			},
			body: JSON.stringify({
				model,
				stream: true,
				max_tokens: ANSWER_LIMIT,
				messages: [
					{ role: 'system', content: system },
					...turns.map((t) => ({ role: t.role, content: t.text }))
				]
			})
		});
		let reason: string | null = null;
		for await (const event of readEvents(response.body!)) {
			const { error, choices } = event as RouterChunk;
			if (error) throw errorFrom(error.code ?? 500, error.message ?? '');
			const text = choices?.[0]?.delta?.content;
			if (text) onText(text);
			reason = choices?.[0]?.finish_reason ?? reason;
		}
		if (!reason) throw new AskError('The answer broke off. Ask again.');
		return reason === 'length' ? 'cut' : reason === 'content_filter' ? 'declined' : 'done';
	}
};

const CLAUDE_MODELS: Model[] = [
	{ id: 'claude-opus-5-6', name: 'Claude Opus 5.6', group: 'Claude' },
	{ id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', group: 'Claude' },
	{ id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', group: 'Claude' },
	{ id: 'claude-opus-5-5', name: 'Claude Opus 5.5', group: 'Claude' }
];

/** Loaded only when someone connects Claude. */
async function claudeClient(key: string) {
	const { default: Anthropic } = await import('@anthropic-ai/sdk');
	return {
		Anthropic,
		// The key is the reader's own and stays in their browser
		client: new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true })
	};
}

async function withClaude<T>(
	key: string,
	run: (client: Awaited<ReturnType<typeof claudeClient>>['client']) => Promise<T>
): Promise<T> {
	const { Anthropic, client } = await claudeClient(key);
	try {
		return await run(client);
	} catch (error) {
		if (error instanceof Anthropic.APIUserAbortError) throw new DOMException('', 'AbortError');
		if (error instanceof Anthropic.APIError && error.status) {
			const body = error.error as { error?: { message?: string } } | undefined;
			throw errorFrom(error.status, body?.error?.message ?? error.message);
		}
		throw error;
	}
}

const claude: Provider = {
	id: 'claude',
	name: 'Claude',
	keyPage: 'https://platform.claude.com/settings/keys',
	keyExample: 'sk-ant-…',
	note: 'Billed to your Claude Console account, which is separate from a claude.ai plan. Anthropic keeps questions to Opus 5.6 for 30 days.',
	models: (key) =>
		withClaude(key, async (client) => {
			const usable = new Set<string>();
			for await (const model of client.models.list({ limit: 100 })) usable.add(model.id);
			const models = CLAUDE_MODELS.filter((m) => usable.has(m.id));
			if (models.length === 0) throw new AskError('This key cannot use any current Claude model.');
			return models;
		}),
	ask: ({ key, model, system, turns, signal, onText }) =>
		withClaude(key, async (client) => {
			const stream = client.beta.messages.stream(
				{
					model,
					max_tokens: ANSWER_LIMIT,
					output_config: { effort: 'medium' },
					// Another Claude model answers if this one's safety filter stops by mistake
					...(model.includes('haiku')
						? {}
						: { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
					system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
					messages: turns.map((t) => ({ role: t.role, content: t.text }))
				},
				{ signal }
			);
			stream.on('text', onText);
			const { stop_reason } = await stream.finalMessage();
			if (stop_reason === 'refusal') return 'declined';
			return stop_reason === 'max_tokens' ? 'cut' : 'done';
		})
};

interface GeminiModel {
	name: string;
	displayName?: string;
	supportedGenerationMethods?: string[];
}

interface GeminiChunk {
	error?: { code?: number; message?: string };
	promptFeedback?: { blockReason?: string };
	candidates?: Array<{
		content?: { parts?: Array<{ text?: string; thought?: boolean }> };
		finishReason?: string;
	}>;
}

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_FIRST = 'gemini-flash-latest';
/** Models for pictures, speech and other jobs that share the list */
const OTHER_JOBS = /image|tts|audio|live|embed|robotics|computer|customtools|research/;

export function geminiModels(list: GeminiModel[]): Model[] {
	return list
		.filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
		.map((m) => ({ id: m.name.replace(/^models\//, ''), name: m.displayName ?? m.name }))
		.filter((m) => m.id.startsWith('gemini-') && !OTHER_JOBS.test(m.id))
		.sort(
			(a, b) =>
				Number(b.id === GEMINI_FIRST) - Number(a.id === GEMINI_FIRST) ||
				b.id.localeCompare(a.id, 'en', { numeric: true })
		)
		.map((m) => ({ ...m, group: 'Gemini' }));
}

const gemini: Provider = {
	id: 'gemini',
	name: 'Google Gemini',
	keyPage: 'https://aistudio.google.com/apikey',
	keyExample: 'Your Gemini API key',
	note: 'You make the key by signing in with Google. On its free tier, Google may use what you send to improve its products.',
	async models(key) {
		const response = await call(`${GEMINI}/models?pageSize=1000`, {
			headers: { 'x-goog-api-key': key }
		});
		const models = geminiModels(
			((await response.json()) as { models?: GeminiModel[] }).models ?? []
		);
		if (models.length === 0) throw new AskError('This key cannot use any Gemini model.');
		return models;
	},
	async ask({ key, model, system, turns, signal, onText }) {
		const response = await call(
			`${GEMINI}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
			{
				method: 'POST',
				signal,
				headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
				body: JSON.stringify({
					systemInstruction: { parts: [{ text: system }] },
					contents: turns.map((t) => ({
						role: t.role === 'user' ? 'user' : 'model',
						parts: [{ text: t.text }]
					})),
					generationConfig: { maxOutputTokens: ANSWER_LIMIT }
				})
			}
		);
		let reason = '';
		for await (const event of readEvents(response.body!)) {
			const { error, promptFeedback, candidates } = event as GeminiChunk;
			if (error) throw errorFrom(error.code ?? 500, error.message ?? '');
			if (promptFeedback?.blockReason) return 'declined';
			for (const part of candidates?.[0]?.content?.parts ?? []) {
				if (part.text && !part.thought) onText(part.text);
			}
			reason = candidates?.[0]?.finishReason ?? reason;
		}
		if (!reason) throw new AskError('The answer broke off. Ask again.');
		return reason === 'STOP' ? 'done' : reason === 'MAX_TOKENS' ? 'cut' : 'declined';
	}
};

export const PROVIDERS: Record<ProviderId, Provider> = { openrouter, claude, gemini };
