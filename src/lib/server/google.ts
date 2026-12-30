/** Signing in with Google. It is asked for a name and an id, not for an email address. */

import { fromBase64Url, hashOf } from './tokens';

export interface GoogleKeys {
	id: string;
	secret: string;
}

export function googleKeys(env: App.Platform['env']): GoogleKeys | null {
	return env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
		? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET }
		: null;
}

export interface GoogleFlow {
	verifier: string;
	nonce: string;
	/** Account to add Google to, when the reader was signed in already */
	userId: string | null;
}

/** Where to send the reader. The state is the flow's own token, which their cookie also holds. */
export async function googleAddress(
	keys: GoogleKeys,
	flow: GoogleFlow,
	state: string,
	callback: string
): Promise<string> {
	return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
		client_id: keys.id,
		redirect_uri: callback,
		response_type: 'code',
		scope: 'openid profile',
		state,
		nonce: flow.nonce,
		code_challenge: await hashOf(flow.verifier),
		code_challenge_method: 'S256',
		prompt: 'select_account'
	})}`;
}

const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/** Who came back, or null if the answer isn't for this sign-in. */
export async function whoFromGoogle(
	keys: GoogleKeys,
	flow: GoogleFlow,
	code: string,
	callback: string,
	now: number,
	send: typeof fetch = fetch
): Promise<{ id: string; name: string } | null> {
	const response = await send('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			client_id: keys.id,
			client_secret: keys.secret,
			code,
			code_verifier: flow.verifier,
			grant_type: 'authorization_code',
			redirect_uri: callback
		})
	});
	if (!response.ok) return null;
	const { id_token } = (await response.json()) as { id_token?: string };
	const claims = id_token && claimsOf(id_token);
	// It came straight from Google over https, which vouches for it as its signature would
	if (
		!claims ||
		!ISSUERS.includes(String(claims.iss)) ||
		claims.aud !== keys.id ||
		claims.nonce !== flow.nonce ||
		!(Number(claims.exp) * 1000 > now) ||
		typeof claims.sub !== 'string'
	) {
		return null;
	}
	return { id: claims.sub, name: typeof claims.name === 'string' ? claims.name : '' };
}

function claimsOf(token: string): Record<string, unknown> | null {
	try {
		return JSON.parse(new TextDecoder().decode(fromBase64Url(token.split('.')[1])));
	} catch {
		return null;
	}
}
