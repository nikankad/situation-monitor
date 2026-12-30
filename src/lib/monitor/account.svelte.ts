/**
 * The reader's account, and keeping what they set up the same on all their devices. Without one,
 * or on the copy of the site that only serves files, everything stays in this browser.
 */

import { base } from '$app/paths';
import { untrack } from 'svelte';
import { preferences } from './preferences.svelte';
import { cleanProfile, emptyProfile, mergeProfiles, sameProfile, type Profile } from './profile';
import { myTopics } from './topics.svelte';
import { SAME_VISIT, visitedElsewhere } from './visits';
import { world } from './world.svelte';

/** Whether this copy of the site has a server behind it */
export const HAS_ACCOUNTS = import.meta.env.VITE_GITHUB_PAGES !== '1';

/** Whose settings this browser holds, and what they were when it last agreed with the server */
const KEY = 'monitor_account_v1';
/** Changes in quick succession are saved together */
const SAVE_AFTER = 1500;
const MINUTE = 60 * 1000;
/** Often enough to say what is new since the last visit */
const SEEN_EVERY = 10 * MINUTE;

interface Agreed {
	id: string;
	profile: Profile;
	revision: number;
}

export interface AccountUser {
	id: string;
	name: string;
	google: boolean;
	passkeys: number;
	since: number;
}

interface Answer {
	google: boolean;
	user: AccountUser | null;
	profile?: unknown;
	revision?: number;
}

function readAgreed(): Agreed | null {
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Agreed | null;
		return saved && { ...saved, profile: cleanProfile(saved.profile) };
	} catch {
		return null;
	}
}

async function call(path: string, method = 'GET', body?: unknown): Promise<Response> {
	return fetch(`${base}/api/${path}`, {
		method,
		headers: body === undefined ? {} : { 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body),
		// A save under way goes through even if the reader closes the page
		keepalive: method === 'PUT'
	});
}

/** The server's own words for what went wrong. */
async function problem(response: Response): Promise<Error> {
	const { message } = (await response.json().catch(() => ({}))) as { message?: string };
	return new Error(message || 'That did not work. Try again.');
}

class Account {
	user = $state.raw<AccountUser | null>(null);
	/** Whether signing in with Google is set up */
	google = $state(false);
	state = $state<'waiting' | 'ready' | 'down'>(HAS_ACCOUNTS ? 'waiting' : 'ready');
	saving = $state<'saved' | 'waiting' | 'failed'>('saved');

	private agreed: Agreed | null = null;
	private seen = 0;
	private busy = false;
	private timer: ReturnType<typeof setTimeout> | undefined;

	private mine(): Profile {
		return { ...preferences.current, topics: myTopics.items, seen: this.seen };
	}

	private use(profile: Profile): void {
		this.seen = profile.seen;
		myTopics.replace(profile.topics);
		preferences.replace(profile);
	}

	private agree(agreed: Agreed): void {
		this.agreed = agreed;
		try {
			localStorage.setItem(KEY, JSON.stringify(agreed));
		} catch {
			// Storage is blocked; the next visit asks the server again
		}
	}

	/** Ask who is signed in, and join what they set up elsewhere with what is here. */
	async load(): Promise<void> {
		if (!HAS_ACCOUNTS || this.busy) return;
		this.busy = true;
		try {
			const response = await call('account');
			if (!response.ok) throw await problem(response);
			const answer = (await response.json()) as Answer;
			this.google = answer.google;
			if (answer.user) this.join(answer.user, cleanProfile(answer.profile), answer.revision ?? 0);
			this.user = answer.user;
			this.state = 'ready';
		} catch {
			this.state = 'down';
		}
		this.busy = false;
		this.changed();
	}

	private join(user: AccountUser, theirs: Profile, revision: number): void {
		const now = Date.now();
		const agreed = this.agreed ?? readAgreed();
		// Someone else used this browser before: their settings are not this reader's
		const another = agreed !== null && agreed.id !== user.id;
		const from = agreed && !another ? agreed.profile : emptyProfile();
		const mine = another ? emptyProfile() : this.mine();
		if (now - theirs.seen > SAME_VISIT && theirs.seen > (world.since ?? 0)) {
			world.since = theirs.seen;
			visitedElsewhere(theirs.seen, now);
		}
		if (another) preferences.clear();
		const joined = mergeProfiles(from, mine, theirs);
		this.use(now - joined.seen > SEEN_EVERY ? { ...joined, seen: now } : joined);
		this.agree({ id: user.id, profile: theirs, revision });
	}

	/** Call when anything the account keeps may have changed. */
	changed(): void {
		if (!this.user || !this.agreed) return;
		if (sameProfile(this.mine(), this.agreed.profile)) return;
		this.saving = 'waiting';
		clearTimeout(this.timer);
		this.timer = setTimeout(() => void this.save(), SAVE_AFTER);
	}

	async save(): Promise<void> {
		clearTimeout(this.timer);
		if (!this.user || !this.agreed || this.busy) return;
		if (sameProfile(this.mine(), this.agreed.profile)) return;
		this.busy = true;
		try {
			// Another device can save in between; then join with that and try again
			for (let tries = 0; tries < 3; tries++) {
				const profile = this.mine();
				const response = await call('account', 'PUT', { profile, revision: this.agreed.revision });
				if (response.status === 401) {
					this.user = null;
					break;
				}
				if (!response.ok && response.status !== 409) throw await problem(response);
				const answer = (await response.json()) as { revision: number; profile?: unknown };
				if (response.ok) {
					this.agree({ ...this.agreed, profile, revision: answer.revision });
					this.saving = 'saved';
					break;
				}
				const theirs = cleanProfile(answer.profile);
				this.use(mergeProfiles(this.agreed.profile, this.mine(), theirs));
				this.agree({ ...this.agreed, profile: theirs, revision: answer.revision });
			}
		} catch {
			this.saving = 'failed';
		}
		this.busy = false;
	}

	/** Returns a function that stops it. */
	start(): () => void {
		if (!HAS_ACCOUNTS) return () => {};
		void this.load();
		const stopWatching = $effect.root(() => {
			$effect(() => {
				void [myTopics.items, preferences.current, this.user];
				untrack(() => this.changed());
			});
		});
		let checked = Date.now();
		// Coming back to the page picks up changes made elsewhere; leaving it saves what is waiting
		const onvisibility = () => {
			if (document.visibilityState === 'hidden') void this.save();
			else if (this.user && Date.now() - checked > MINUTE) {
				checked = Date.now();
				void this.load();
			}
		};
		document.addEventListener('visibilitychange', onvisibility);
		const timer = setInterval(() => {
			if (document.visibilityState !== 'visible' || !this.user) return;
			// This also tries failed saves again
			this.seen = Date.now();
			this.changed();
		}, SEEN_EVERY);
		return () => {
			stopWatching();
			clearInterval(timer);
			clearTimeout(this.timer);
			document.removeEventListener('visibilitychange', onvisibility);
		};
	}

	/** Sign in with a passkey, or make one: for a new account, or for the one signed in. */
	async passkey(create: boolean, name = ''): Promise<void> {
		const { startAuthentication, startRegistration } = await import('@simplewebauthn/browser');
		const begun = await call('passkey/start', 'POST', { create, name });
		if (!begun.ok) throw await problem(begun);
		const optionsJSON = await begun.json();
		const answer = await (
			create ? startRegistration({ optionsJSON }) : startAuthentication({ optionsJSON })
		).catch((e: Error) => {
			throw new Error(
				e.name === 'InvalidStateError'
					? 'This device already has a passkey for your account.'
					: 'No passkey was used. Try again, or sign in another way.'
			);
		});
		const done = await call('passkey/finish', 'POST', answer);
		if (!done.ok) throw await problem(done);
		await this.load();
	}

	/** Leaves none of the account's settings in this browser. They stay in the account. */
	async signOut(everywhere = false): Promise<void> {
		await this.save();
		if (this.saving === 'failed')
			throw new Error('Your last changes are not saved yet. Try again.');
		const response = await call('account/sign-out', 'POST', { everywhere });
		if (!response.ok) throw await problem(response);
		this.leave();
	}

	/** Delete the account and what it kept, here and on the server. */
	async remove(): Promise<void> {
		const response = await call('account', 'DELETE');
		if (!response.ok) throw await problem(response);
		this.leave();
	}

	private leave(): void {
		clearTimeout(this.timer);
		this.user = null;
		this.agreed = null;
		this.saving = 'saved';
		myTopics.replace([]);
		myTopics.showAllNews();
		preferences.clear();
		localStorage.removeItem(KEY);
	}

	/** Everything the account keeps, to download. */
	copy(): string {
		return JSON.stringify({ account: this.user, ...this.mine() }, null, '\t');
	}
}

export const account = new Account();
