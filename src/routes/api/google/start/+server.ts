import { error, redirect } from '@sveltejs/kit';
import { startFlow } from '$lib/server/accounts';
import { googleAddress, googleKeys, type GoogleFlow } from '$lib/server/google';
import { brake, environment, reader, setFlow } from '$lib/server/request';
import { newToken } from '$lib/server/tokens';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	const env = environment(event);
	const keys = googleKeys(env);
	if (!keys) error(404, 'Signing in with Google is not set up');
	await brake(event);
	const flow: GoogleFlow = {
		verifier: newToken(),
		nonce: newToken(),
		userId: (await reader(event))?.id ?? null
	};
	const state = await startFlow(env.DB, 'google', flow, Date.now());
	setFlow(event, 'google', state);
	redirect(302, await googleAddress(keys, flow, state, `${event.url.origin}/api/google/callback`));
};
