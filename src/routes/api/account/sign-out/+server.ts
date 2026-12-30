import { endAllSessions, endSession } from '$lib/server/accounts';
import { bodyOf, dropCookie, environment, readCookie, reader } from '$lib/server/request';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { DB } = environment(event);
	const { everywhere } = await bodyOf(event);
	const user = everywhere === true ? await reader(event) : null;
	const token = readCookie(event, 'session');
	if (user) await endAllSessions(DB, user.id);
	else if (token) await endSession(DB, token);
	dropCookie(event, 'session');
	return new Response(null, { status: 204 });
};
