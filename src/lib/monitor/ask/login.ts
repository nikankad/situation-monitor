/**
 * Signing in with OpenRouter: the reader approves there and comes back with a code, which is
 * swapped for a key of their own. The secret that proves the request was ours stays in this tab.
 */

import { call } from './stream';

const PENDING = 'ask_login_v1';
/** Suggested on their page, where the reader can change both */
const SPENDING_LIMIT = '5';
const EXPIRES = '30-days';

interface Pending {
	verifier: string;
	state: string;
	/** Page to return to */
	from: string;
	remember: boolean;
}

function base64Url(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');
}

const secret = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));

/** Where to send the reader. `home` is the address of the front page, which finishes the job. */
export async function startLogin(home: string, from: string, remember: boolean): Promise<string> {
	const pending: Pending = { verifier: secret(), state: secret(), from, remember };
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pending.verifier));
	sessionStorage.setItem(PENDING, JSON.stringify(pending));
	return `https://openrouter.ai/auth?${new URLSearchParams({
		callback_url: home,
		code_challenge: base64Url(new Uint8Array(hash)),
		code_challenge_method: 'S256',
		state: pending.state,
		key_label: 'Situation Monitor',
		limit: SPENDING_LIMIT,
		expiration: EXPIRES
	})}`;
}

export interface Returned {
	code: string;
	pending: Pending;
}

/** What the reader came back with, or null if this isn't the end of a sign-in begun in this tab. */
export function returned(url: URL): Returned | null {
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	if (!code || !state) return null;
	try {
		const pending = JSON.parse(sessionStorage.getItem(PENDING) ?? 'null') as Pending | null;
		sessionStorage.removeItem(PENDING);
		return pending?.state === state ? { code, pending } : null;
	} catch {
		return null;
	}
}

export async function finishLogin({ code, pending }: Returned): Promise<string> {
	const response = await call('https://openrouter.ai/api/v1/auth/keys', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			code,
			code_verifier: pending.verifier,
			code_challenge_method: 'S256'
		})
	});
	return ((await response.json()) as { key: string }).key;
}
