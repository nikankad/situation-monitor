/** The conversation with an AI model about what the site shows, and the account it runs on. */

import { archive } from '../archive.svelte';
import { live } from '../live.svelte';
import { describeTopic } from '../topics';
import { world } from '../world.svelte';
import { finishLogin, startLogin, type Returned } from './login';
import { details, overview, Reports, subjects, type Shown } from './material';
import { PROVIDERS, type Ending, type Model, type ProviderId, type Turn } from './providers';
import type { Ref } from './reply';
import { AskError } from './stream';

const ACCOUNT = 'ask_account_v1';
const CHOICE = 'ask_model_v1';

interface Account {
	provider: ProviderId;
	key: string;
}

export interface Message {
	role: 'user' | 'assistant';
	/** What the reader sees */
	text: string;
	/** What the model gets, with the material for a question added */
	sent: string;
	ending?: Ending | 'stopped' | 'failed';
}

/** What the reader is looking at while asking. */
export interface Looking {
	page: string;
	countries: string[];
}

/** Storage can be blocked. Then the account lasts until the page is closed. */
function read(store: () => Storage, key: string): string | null {
	try {
		return store().getItem(key);
	} catch {
		return null;
	}
}

function write(store: () => Storage, key: string, value: string | null): void {
	try {
		if (value === null) store().removeItem(key);
		else store().setItem(key, value);
	} catch {
		// Nothing is kept
	}
}

const session = () => sessionStorage;
const device = () => localStorage;

function shown(): Shown {
	return {
		now: live.now,
		countedTo: archive.countedTo,
		totals: archive.latest,
		topics: {
			names: (world.focused ? world.focus : world.mine).map(
				(v) => `${v.topic.name} (${describeTopic(v.topic)})`
			),
			only: world.focused
		},
		situations: world.situations,
		stories: world.stories,
		rows: world.rows,
		history: archive.history,
		changes: archive.changes,
		places: archive.places,
		days: archive.days,
		signals: archive.signals,
		disasters: world.disasters,
		quakes: world.quakes,
		outbreaks: world.outbreaks,
		markets: live.markets,
		currencies: world.currencies,
		predictions: live.predictions,
		missing: world.sources.filter((s) => s.state === 'down').map((s) => s.name)
	};
}

function messageOf(error: unknown): string {
	if (error instanceof AskError) return error.message;
	return 'The service could not be reached. Check your connection and ask again.';
}

class Ask {
	open = $state(false);
	account = $state.raw<Account | null>(null);
	models = $state.raw<Model[]>([]);
	model = $state('');
	messages = $state<Message[]>([]);
	refs = $state.raw<Ref[]>([]);
	/** Connecting, or waiting for an answer */
	busy = $state(false);
	error = $state('');

	provider = $derived(this.account && PROVIDERS[this.account.provider]);

	private system = '';
	private reports = new Reports();
	/** Countries the conversation was last about, for questions such as "why?" */
	private about: string[] = [];
	private running: AbortController | null = null;
	private restored = false;

	/** Pick up the account from an earlier visit, the first time the panel opens. */
	async restore(): Promise<void> {
		if (this.restored || this.account || this.busy) return;
		this.restored = true;
		const saved = read(session, ACCOUNT) ?? read(device, ACCOUNT);
		if (!saved) return;
		try {
			const { provider, key } = JSON.parse(saved) as Account;
			if (PROVIDERS[provider] && key) await this.use({ provider, key });
		} catch {
			this.disconnect();
		}
	}

	/** Check that a key works, then keep it: in this tab, or on this device if asked to. */
	async connect(provider: ProviderId, key: string, remember: boolean): Promise<void> {
		if (await this.use({ provider, key: key.trim() })) {
			this.restored = true;
			const saved = JSON.stringify(this.account);
			write(session, ACCOUNT, saved);
			write(device, ACCOUNT, remember ? saved : null);
		}
	}

	private async use(account: Account): Promise<boolean> {
		this.busy = true;
		this.error = '';
		try {
			const models = await PROVIDERS[account.provider].models(account.key);
			const wanted = read(device, `${CHOICE}_${account.provider}`);
			this.models = models;
			this.model = models.find((m) => m.id === wanted)?.id ?? models[0].id;
			this.account = account;
			return true;
		} catch (error) {
			this.error = messageOf(error);
			if (error instanceof AskError && error.signedOut) this.forget();
			// A saved account is tried again the next time the panel opens
			else this.restored = false;
			return false;
		} finally {
			this.busy = false;
		}
	}

	choose(model: string): void {
		this.model = model;
		if (this.account) write(device, `${CHOICE}_${this.account.provider}`, model);
	}

	/** Leave for OpenRouter's sign-in page. */
	async signIn(home: string, remember: boolean): Promise<void> {
		this.error = '';
		try {
			location.assign(await startLogin(home, location.href, remember));
		} catch {
			this.error = 'Signing in needs browser storage, which is blocked here.';
		}
	}

	async finishSignIn(returned: Returned): Promise<void> {
		this.open = true;
		this.busy = true;
		try {
			const key = await finishLogin(returned);
			await this.connect('openrouter', key, returned.pending.remember);
		} catch (error) {
			this.error = `Signing in did not work. ${messageOf(error)}`;
		} finally {
			this.busy = false;
		}
	}

	private forget(): void {
		write(session, ACCOUNT, null);
		write(device, ACCOUNT, null);
	}

	disconnect(): void {
		this.stop();
		this.forget();
		this.account = null;
		this.models = [];
		this.error = '';
	}

	clear(): void {
		this.stop();
		this.messages = [];
		this.refs = [];
		this.reports = new Reports();
		this.system = '';
		this.about = [];
		this.error = '';
	}

	stop(): void {
		this.running?.abort();
	}

	async send(question: string, looking: Looking): Promise<void> {
		const { account } = this;
		if (!account || this.busy || !question.trim()) return;
		this.error = '';
		const seen = shown();
		// Kept as it was at the first question, so that the numbers of the reports stay the same
		this.system ||= overview(seen, this.reports);
		this.about = subjects(
			question,
			this.about.length > 0 && this.messages.length > 0 ? this.about : looking.countries
		);
		const more = details(question, this.about, seen, this.reports);
		this.refs = [...this.reports.refs];
		const sent = [
			more && `<material>\n${more}\n</material>`,
			`The reader is on the page "${looking.page}". Time: ${new Date(seen.now).toISOString()}`,
			`Question: ${question.trim()}`
		]
			.filter(Boolean)
			.join('\n\n');
		const turns: Turn[] = this.messages
			// Questions that got no answer would leave two in a row from the reader
			.filter((m, i, all) => m.text && (m.role === 'assistant' || all[i + 1]?.text))
			.map((m) => ({ role: m.role, text: m.sent }));
		this.messages.push({ role: 'user', text: question.trim(), sent });
		this.messages.push({ role: 'assistant', text: '', sent: '' });
		const answer = this.messages.at(-1)!;
		const running = new AbortController();
		this.running = running;
		this.busy = true;
		try {
			answer.ending = await PROVIDERS[account.provider].ask({
				key: account.key,
				model: this.model,
				system: this.system,
				turns: [...turns, { role: 'user', text: sent }],
				signal: running.signal,
				onText: (text) => (answer.text += text)
			});
			if (!answer.text && answer.ending === 'done') answer.ending = 'declined';
		} catch (error) {
			if (running.signal.aborted) {
				answer.ending = 'stopped';
			} else {
				answer.ending = 'failed';
				const message = messageOf(error);
				if (error instanceof AskError && error.signedOut) this.disconnect();
				this.error = message;
			}
		} finally {
			answer.sent = answer.text;
			if (this.running === running) {
				this.running = null;
				this.busy = false;
			}
		}
	}
}

export const ask = new Ask();
