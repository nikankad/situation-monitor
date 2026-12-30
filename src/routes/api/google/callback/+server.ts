import { redirect } from '@sveltejs/kit';
import { addGoogleUser, linkGoogle, takeFlow, userWithGoogle } from '$lib/server/accounts';
import { googleKeys, whoFromGoogle, type GoogleFlow } from '$lib/server/google';
import { brake, dropCookie, environment, readCookie, reader, signIn } from '$lib/server/request';
import type { RequestHandler } from './$types';

/** The end of signing in with Google. Always goes back to the account page. */
export const GET: RequestHandler = async (event) => {
	const env = environment(event);
	const keys = googleKeys(env);
	await brake(event);
	const { searchParams, origin } = event.url;
	const cookie = readCookie(event, 'google');
	dropCookie(event, 'google');
	// The state must be the one this browser was given, or someone else began the sign-in
	const started = cookie !== undefined && cookie === searchParams.get('state');
	const flow = started ? await takeFlow<GoogleFlow>(env.DB, 'google', cookie, Date.now()) : null;
	const code = searchParams.get('code');
	const who =
		keys && flow && code
			? await whoFromGoogle(keys, flow, code, `${origin}/api/google/callback`, Date.now()).catch(
					() => null
				)
			: null;
	if (!flow || !who) redirect(303, '/account?problem=google');

	const known = await userWithGoogle(env.DB, who.id);
	if (flow.userId) {
		// Signed in already: add Google to that account, unless it opens another one
		if ((await reader(event))?.id !== flow.userId) redirect(303, '/account?problem=google');
		if (known && known.id !== flow.userId) redirect(303, '/account?problem=taken');
		await linkGoogle(env.DB, flow.userId, who.id);
	} else {
		const id = known?.id ?? (await addGoogleUser(env.DB, who.id, who.name, Date.now()));
		await signIn(event, id);
	}
	redirect(303, '/account');
};
