import { json } from '@sveltejs/kit';
import { startFlow } from '$lib/server/accounts';
import { offerNew, offerSignIn } from '$lib/server/passkeys';
import { bodyOf, brake, environment, reader, setFlow } from '$lib/server/request';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { DB } = environment(event);
	await brake(event);
	const { create, name } = await bodyOf(event);
	const { options, flow } = create
		? await offerNew(DB, event.url, await reader(event), name)
		: await offerSignIn(event.url);
	setFlow(event, 'passkey', await startFlow(DB, 'passkey', flow, Date.now()));
	return json(options);
};
