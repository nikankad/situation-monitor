/** What every /api route needs: the database, the reader's session, and a brake on repeats. */

import { error, type RequestEvent } from '@sveltejs/kit';
import { endSession, FLOW_LASTS, SESSION_LASTS, startSession, userOf, type User } from './accounts';

export function environment(event: RequestEvent): App.Platform['env'] {
	const env = event.platform?.env;
	if (!env?.DB) error(404, 'This copy of the site has no accounts');
	return env;
}

/** Browsers refuse the stricter names and Secure cookies without https, which local runs lack. */
const isSecure = (event: RequestEvent) => event.url.protocol === 'https:';
const nameOf = (event: RequestEvent, name: string) => (isSecure(event) ? `__Host-${name}` : name);

function setCookie(event: RequestEvent, name: string, value: string, lasts: number): void {
	event.cookies.set(nameOf(event, name), value, {
		path: '/',
		httpOnly: true,
		secure: isSecure(event),
		sameSite: 'lax',
		maxAge: lasts / 1000
	});
}

export function readCookie(event: RequestEvent, name: string): string | undefined {
	return event.cookies.get(nameOf(event, name));
}

export function dropCookie(event: RequestEvent, name: string): void {
	event.cookies.delete(nameOf(event, name), { path: '/', secure: isSecure(event) });
}

export const setFlow = (event: RequestEvent, name: string, token: string) =>
	setCookie(event, name, token, FLOW_LASTS);

/** The reader who is signed in, or null. */
export async function reader(event: RequestEvent): Promise<User | null> {
	const token = readCookie(event, 'session');
	if (!token) return null;
	const found = await userOf(environment(event).DB, token, Date.now());
	if (!found) dropCookie(event, 'session');
	else if (found.renew) setCookie(event, 'session', token, SESSION_LASTS);
	return found?.user ?? null;
}

export async function mustBeSignedIn(event: RequestEvent): Promise<User> {
	return (await reader(event)) ?? error(401, 'Not signed in');
}

/** Sign in with a new session, ending the one this browser had. */
export async function signIn(event: RequestEvent, userId: string): Promise<void> {
	const { DB } = environment(event);
	const old = readCookie(event, 'session');
	if (old) await endSession(DB, old);
	setCookie(event, 'session', await startSession(DB, userId, Date.now()), SESSION_LASTS);
}

/** Stop anyone from trying again and again. The address is only a counter's key and isn't kept. */
export async function brake(event: RequestEvent, key?: string): Promise<void> {
	const limit = environment(event).LIMIT;
	if (!limit) return;
	const from = key ?? event.request.headers.get('cf-connecting-ip') ?? 'local';
	const { success } = await limit.limit({ key: from });
	if (!success) error(429, 'Too many tries. Wait a minute and try again.');
}

const MAX_BODY = 100_000;

export async function bodyOf(event: RequestEvent): Promise<Record<string, unknown>> {
	const text = await event.request.text();
	if (text.length > MAX_BODY) error(413, 'Too much to save');
	try {
		const body = JSON.parse(text) as unknown;
		if (typeof body === 'object' && body !== null) return body as Record<string, unknown>;
	} catch {
		// Answered below
	}
	error(400, 'Not understood');
}
