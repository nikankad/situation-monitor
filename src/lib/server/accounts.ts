/** Accounts in the database. Every statement is here, so what is kept can be read in one place. */

import type { D1Database } from '@cloudflare/workers-types';
import { hashOf, newToken } from './tokens';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
export const SESSION_LASTS = 60 * DAY;
export const FLOW_LASTS = 10 * MINUTE;

export interface User {
	id: string;
	name: string;
	google_id: string | null;
	created_at: number;
}

export interface Passkey {
	id: string;
	user_id: string;
	public_key: string;
	counter: number;
	transports: string;
}

const NAME = 60;
export function tidyName(name: unknown): string {
	const text = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, NAME) : '';
	return text || 'Reader';
}

/* Sessions */

export async function startSession(db: D1Database, userId: string, now: number): Promise<string> {
	const token = newToken();
	await db
		.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
		.bind(await hashOf(token), userId, now + SESSION_LASTS)
		.run();
	return token;
}

/** Who a session belongs to. `renew` says that its cookie should be sent again. */
export async function userOf(
	db: D1Database,
	token: string,
	now: number
): Promise<{ user: User; renew: boolean } | null> {
	const hash = await hashOf(token);
	const row = await db
		.prepare(
			`SELECT users.*, sessions.expires_at FROM sessions JOIN users ON users.id = sessions.user_id
			WHERE token_hash = ? AND expires_at > ?`
		)
		.bind(hash, now)
		.first<User & { expires_at: number }>();
	if (!row) return null;
	const { expires_at, ...user } = row;
	const renew = expires_at - now < SESSION_LASTS / 2;
	if (renew) {
		await db
			.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
			.bind(now + SESSION_LASTS, hash)
			.run();
	}
	return { user, renew };
}

export async function endSession(db: D1Database, token: string): Promise<void> {
	await db
		.prepare('DELETE FROM sessions WHERE token_hash = ?')
		.bind(await hashOf(token))
		.run();
}

export async function endAllSessions(db: D1Database, userId: string): Promise<void> {
	await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
}

/* Sign-ins under way */

export async function startFlow(
	db: D1Database,
	kind: string,
	data: unknown,
	now: number
): Promise<string> {
	const token = newToken();
	await db.batch([
		db.prepare('DELETE FROM flows WHERE expires_at < ?').bind(now),
		db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
		db
			.prepare('INSERT INTO flows (token_hash, kind, data, expires_at) VALUES (?, ?, ?, ?)')
			.bind(await hashOf(token), kind, JSON.stringify(data), now + FLOW_LASTS)
	]);
	return token;
}

/** Take a sign-in out of the table, so that it can't be finished twice. */
export async function takeFlow<T>(
	db: D1Database,
	kind: string,
	token: string | undefined,
	now: number
): Promise<T | null> {
	if (!token) return null;
	const row = await db
		.prepare('DELETE FROM flows WHERE token_hash = ? AND kind = ? RETURNING data, expires_at')
		.bind(await hashOf(token), kind)
		.first<{ data: string; expires_at: number }>();
	return row && row.expires_at > now ? (JSON.parse(row.data) as T) : null;
}

/* People */

export async function userWithGoogle(db: D1Database, googleId: string): Promise<User | null> {
	return db.prepare('SELECT * FROM users WHERE google_id = ?').bind(googleId).first<User>();
}

export async function addGoogleUser(
	db: D1Database,
	googleId: string,
	name: string,
	now: number
): Promise<string> {
	const id = crypto.randomUUID();
	await db
		.prepare('INSERT INTO users (id, name, google_id, created_at) VALUES (?, ?, ?, ?)')
		.bind(id, tidyName(name), googleId, now)
		.run();
	return id;
}

export async function linkGoogle(db: D1Database, userId: string, googleId: string): Promise<void> {
	await db.prepare('UPDATE users SET google_id = ? WHERE id = ?').bind(googleId, userId).run();
}

/** Everything about a person goes with their row. */
export async function deleteUser(db: D1Database, userId: string): Promise<void> {
	await db.batch([
		db.prepare('DELETE FROM profiles WHERE user_id = ?').bind(userId),
		db.prepare('DELETE FROM passkeys WHERE user_id = ?').bind(userId),
		db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
		db.prepare('DELETE FROM users WHERE id = ?').bind(userId)
	]);
}

/* Passkeys */

export async function passkeysOf(db: D1Database, userId: string): Promise<Passkey[]> {
	const { results } = await db
		.prepare('SELECT * FROM passkeys WHERE user_id = ?')
		.bind(userId)
		.all<Passkey>();
	return results;
}

export async function passkey(db: D1Database, id: string): Promise<Passkey | null> {
	return db.prepare('SELECT * FROM passkeys WHERE id = ?').bind(id).first<Passkey>();
}

/** Save a passkey, along with the account it opens if that is new. */
export async function addPasskey(
	db: D1Database,
	key: Passkey,
	newUser: { name: string } | null,
	now: number
): Promise<void> {
	const saveKey = db
		.prepare(
			`INSERT INTO passkeys (id, user_id, public_key, counter, transports, created_at)
			VALUES (?, ?, ?, ?, ?, ?)`
		)
		.bind(key.id, key.user_id, key.public_key, key.counter, key.transports, now);
	const saveUser = db
		.prepare('INSERT INTO users (id, name, created_at) VALUES (?, ?, ?)')
		.bind(key.user_id, tidyName(newUser?.name), now);
	await db.batch(newUser ? [saveUser, saveKey] : [saveKey]);
}

export async function usedPasskey(db: D1Database, id: string, counter: number): Promise<void> {
	await db.prepare('UPDATE passkeys SET counter = ? WHERE id = ?').bind(counter, id).run();
}

/* What the reader set up */

export interface SavedProfile {
	data: unknown;
	revision: number;
}

export async function profileOf(db: D1Database, userId: string): Promise<SavedProfile> {
	const row = await db
		.prepare('SELECT data, revision FROM profiles WHERE user_id = ?')
		.bind(userId)
		.first<{ data: string; revision: number }>();
	return row ? { data: JSON.parse(row.data), revision: row.revision } : { data: null, revision: 0 };
}

/** Save over revision `from`. Returns the new one, or null if another device saved first. */
export async function saveProfile(
	db: D1Database,
	userId: string,
	data: unknown,
	from: number,
	now: number
): Promise<number | null> {
	const text = JSON.stringify(data);
	const statement =
		from === 0
			? db
					.prepare(
						`INSERT INTO profiles (user_id, data, revision, updated_at) VALUES (?, ?, 1, ?)
						ON CONFLICT DO NOTHING RETURNING revision`
					)
					.bind(userId, text, now)
			: db
					.prepare(
						`UPDATE profiles SET data = ?, revision = revision + 1, updated_at = ?
						WHERE user_id = ? AND revision = ? RETURNING revision`
					)
					.bind(text, now, userId, from);
	return (await statement.first<{ revision: number }>())?.revision ?? null;
}
