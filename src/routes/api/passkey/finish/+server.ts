import { error } from '@sveltejs/kit';
import { takeFlow } from '$lib/server/accounts';
import { finish, type PasskeyFlow } from '$lib/server/passkeys';
import {
	bodyOf,
	brake,
	dropCookie,
	environment,
	readCookie,
	reader,
	signIn
} from '$lib/server/request';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { DB } = environment(event);
	await brake(event);
	const now = Date.now();
	const flow = await takeFlow<PasskeyFlow>(DB, 'passkey', readCookie(event, 'passkey'), now);
	dropCookie(event, 'passkey');
	if (!flow) error(400, 'That took too long. Try again.');
	// Adding a passkey to an account needs that account to be signed in still
	if (flow.make && !flow.make.isNew && (await reader(event))?.id !== flow.make.userId) {
		error(401, 'Not signed in');
	}
	const userId = await finish(DB, event.url, flow, await bodyOf(event), now).catch(() => null);
	if (!userId) error(400, 'No account here uses that passkey.');
	await signIn(event, userId);
	return new Response(null, { status: 204 });
};
