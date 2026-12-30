import { json } from '@sveltejs/kit';
import { cleanProfile } from '$lib/monitor/profile';
import { deleteUser, passkeysOf, profileOf, saveProfile } from '$lib/server/accounts';
import { googleKeys } from '$lib/server/google';
import {
	bodyOf,
	brake,
	dropCookie,
	environment,
	mustBeSignedIn,
	reader
} from '$lib/server/request';
import type { RequestHandler } from './$types';

/** Who is signed in, and what they set up. */
export const GET: RequestHandler = async (event) => {
	const env = environment(event);
	const user = await reader(event);
	const google = googleKeys(env) !== null;
	if (!user) return json({ google, user: null });
	const [keys, saved] = await Promise.all([
		passkeysOf(env.DB, user.id),
		profileOf(env.DB, user.id)
	]);
	return json({
		google,
		user: {
			id: user.id,
			name: user.name,
			google: user.google_id !== null,
			passkeys: keys.length,
			since: user.created_at
		},
		profile: cleanProfile(saved.data),
		revision: saved.revision
	});
};

/** Save. If another device saved first, answers 409 with what it saved. */
export const PUT: RequestHandler = async (event) => {
	const { DB } = environment(event);
	const user = await mustBeSignedIn(event);
	await brake(event, user.id);
	const { profile, revision } = await bodyOf(event);
	const saved = await saveProfile(
		DB,
		user.id,
		cleanProfile(profile),
		Number(revision) || 0,
		Date.now()
	);
	if (saved !== null) return json({ revision: saved });
	const other = await profileOf(DB, user.id);
	return json({ profile: cleanProfile(other.data), revision: other.revision }, { status: 409 });
};

export const DELETE: RequestHandler = async (event) => {
	const { DB } = environment(event);
	const user = await mustBeSignedIn(event);
	await deleteUser(DB, user.id);
	dropCookie(event, 'session');
	return new Response(null, { status: 204 });
};
