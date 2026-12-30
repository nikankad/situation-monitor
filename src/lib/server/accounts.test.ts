// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { D1Database } from '@cloudflare/workers-types';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import {
	addGoogleUser,
	addPasskey,
	deleteUser,
	endAllSessions,
	endSession,
	FLOW_LASTS,
	passkeysOf,
	profileOf,
	saveProfile,
	SESSION_LASTS,
	startFlow,
	startSession,
	takeFlow,
	userOf,
	userWithGoogle
} from './accounts';

const { DatabaseSync: Database } = createRequire(import.meta.url)('node:sqlite') as {
	DatabaseSync: typeof DatabaseSync;
};

let sqlite: DatabaseSync;
/** As much of Cloudflare's database as accounts.ts uses, over the same SQLite. */
function d1(): D1Database {
	const prepare = (sql: string) => {
		let values: Array<string | number | null> = [];
		const statement = {
			bind(...given: typeof values) {
				values = given;
				return statement;
			},
			first: async () => sqlite.prepare(sql).get(...values) ?? null,
			all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
			run: async () => sqlite.prepare(sql).run(...values)
		};
		return statement;
	};
	const batch = async (list: Array<ReturnType<typeof prepare>>) => {
		sqlite.exec('BEGIN');
		try {
			for (const s of list) await s.run();
			sqlite.exec('COMMIT');
		} catch (e) {
			sqlite.exec('ROLLBACK');
			throw e;
		}
	};
	return { prepare, batch } as unknown as D1Database;
}

let db: D1Database;
beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.exec('PRAGMA foreign_keys = ON');
	sqlite.exec(readFileSync('migrations/0001_accounts.sql', 'utf8'));
	db = d1();
});
const rows = (table: string) => sqlite.prepare(`SELECT * FROM ${table}`).all();

describe('sessions', () => {
	it('last, renew half way, and end', async () => {
		const id = await addGoogleUser(db, 'g1', '  Ada   L ', 0);
		const token = await startSession(db, id, 0);
		expect((await userOf(db, token, 1))?.user).toMatchObject({ id, name: 'Ada L' });
		expect((await userOf(db, token, 1))?.renew).toBe(false);
		expect((await userOf(db, token, SESSION_LASTS * 0.6))?.renew).toBe(true);
		expect(await userOf(db, token, SESSION_LASTS * 1.5)).not.toBeNull();
		expect(await userOf(db, token, SESSION_LASTS * 2.6)).toBeNull();
		await endSession(db, token);
		expect(rows('sessions')).toHaveLength(0);
	});

	it('keep no token that could sign someone in', async () => {
		const token = await startSession(db, await addGoogleUser(db, 'g1', 'Ada', 0), 0);
		expect(JSON.stringify(rows('sessions'))).not.toContain(token);
		expect(await userOf(db, 'made up', 1)).toBeNull();
	});

	it('end for one person only', async () => {
		const [a, b] = [await addGoogleUser(db, 'a', 'A', 0), await addGoogleUser(db, 'b', 'B', 0)];
		await startSession(db, a, 0);
		await startSession(db, a, 0);
		const other = await startSession(db, b, 0);
		await endAllSessions(db, a);
		expect(rows('sessions')).toHaveLength(1);
		expect((await userOf(db, other, 1))?.user.id).toBe(b);
	});
});

describe('sign-ins under way', () => {
	it('finish once, in time, and only as what they began as', async () => {
		const token = await startFlow(db, 'google', { n: 1 }, 0);
		expect(await takeFlow(db, 'passkey', token, 1)).toBeNull();
		expect(await takeFlow(db, 'google', token, 1)).toEqual({ n: 1 });
		expect(await takeFlow(db, 'google', token, 1)).toBeNull();
		const late = await startFlow(db, 'google', {}, 0);
		expect(await takeFlow(db, 'google', late, FLOW_LASTS + 1)).toBeNull();
		expect(await takeFlow(db, 'google', undefined, 1)).toBeNull();
	});
});

describe('profiles', () => {
	it('refuse to overwrite what another device saved', async () => {
		const id = await addGoogleUser(db, 'a', 'A', 0);
		expect(await profileOf(db, id)).toEqual({ data: null, revision: 0 });
		expect(await saveProfile(db, id, { v: 1 }, 0, 1)).toBe(1);
		expect(await saveProfile(db, id, { v: 'other' }, 0, 1)).toBeNull();
		expect(await saveProfile(db, id, { v: 2 }, 1, 2)).toBe(2);
		expect(await saveProfile(db, id, { v: 'late' }, 1, 2)).toBeNull();
		expect(await profileOf(db, id)).toEqual({ data: { v: 2 }, revision: 2 });
	});
});

describe('accounts', () => {
	const key = (id: string, user_id: string) => ({
		id,
		user_id,
		public_key: 'k',
		counter: 0,
		transports: '[]'
	});

	it('are not made if the passkey is already in use', async () => {
		await addPasskey(db, key('k1', 'u1'), { name: 'A' }, 0);
		await expect(addPasskey(db, key('k1', 'u2'), { name: 'B' }, 0)).rejects.toThrow();
		expect(rows('users')).toHaveLength(1);
	});

	it('leave nothing behind when deleted', async () => {
		await addPasskey(db, key('k1', 'u1'), { name: 'A' }, 0);
		const other = await addGoogleUser(db, 'g2', 'B', 0);
		await startSession(db, 'u1', 0);
		await saveProfile(db, 'u1', {}, 0, 0);
		await deleteUser(db, 'u1');
		expect(rows('users')).toHaveLength(1);
		for (const table of ['passkeys', 'sessions', 'profiles']) expect(rows(table)).toEqual([]);
		expect((await userWithGoogle(db, 'g2'))?.id).toBe(other);
		expect(await passkeysOf(db, 'u1')).toEqual([]);
	});
});
