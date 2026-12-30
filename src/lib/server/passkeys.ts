/**
 * Passkeys: the reader's device or password manager signs a random challenge. There is no password
 * to steal, and a passkey only works on the address it was made for.
 */

import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
	type AuthenticationResponseJSON,
	type RegistrationResponseJSON
} from '@simplewebauthn/server';
import type { D1Database } from '@cloudflare/workers-types';
import { addPasskey, passkey, passkeysOf, tidyName, usedPasskey, type User } from './accounts';
import { base64Url, fromBase64Url } from './tokens';

export interface PasskeyFlow {
	challenge: string;
	/** Missing when signing in: the passkey says who it is */
	make?: { userId: string; name: string; isNew: boolean };
}

/** Options for a new passkey, for the account signed in or for a new one. */
export async function offerNew(db: D1Database, url: URL, user: User | null, typed: unknown) {
	const make = user
		? { userId: user.id, name: user.name, isNew: false }
		: { userId: crypto.randomUUID(), name: tidyName(typed), isNew: true };
	const known = user ? await passkeysOf(db, user.id) : [];
	const options = await generateRegistrationOptions({
		rpName: 'Situation Monitor',
		rpID: url.hostname,
		userName: make.name,
		userDisplayName: make.name,
		userID: new TextEncoder().encode(make.userId),
		excludeCredentials: known.map(({ id }) => ({ id })),
		authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
	});
	return { options, flow: { challenge: options.challenge, make } satisfies PasskeyFlow };
}

export async function offerSignIn(url: URL) {
	const options = await generateAuthenticationOptions({
		rpID: url.hostname,
		userVerification: 'required'
	});
	return { options, flow: { challenge: options.challenge } satisfies PasskeyFlow };
}

/** Check what the device answered. Returns whose account it opens, or null. */
export async function finish(
	db: D1Database,
	url: URL,
	flow: PasskeyFlow,
	answer: unknown,
	now: number
): Promise<string | null> {
	const expected = {
		expectedChallenge: flow.challenge,
		expectedOrigin: url.origin,
		expectedRPID: url.hostname
	};
	if (flow.make) {
		const { registrationInfo } = await verifyRegistrationResponse({
			response: answer as RegistrationResponseJSON,
			...expected
		});
		if (!registrationInfo) return null;
		const { id, publicKey, counter, transports } = registrationInfo.credential;
		await addPasskey(
			db,
			{
				id,
				user_id: flow.make.userId,
				public_key: base64Url(publicKey),
				counter,
				transports: JSON.stringify(transports ?? [])
			},
			flow.make.isNew ? { name: flow.make.name } : null,
			now
		);
		return flow.make.userId;
	}
	const response = answer as AuthenticationResponseJSON;
	const key = typeof response?.id === 'string' ? await passkey(db, response.id) : null;
	if (!key) return null;
	const { verified, authenticationInfo } = await verifyAuthenticationResponse({
		response,
		...expected,
		credential: {
			id: key.id,
			publicKey: fromBase64Url(key.public_key),
			counter: key.counter,
			transports: JSON.parse(key.transports)
		}
	});
	if (!verified) return null;
	await usedPasskey(db, key.id, authenticationInfo.newCounter);
	return key.user_id;
}
