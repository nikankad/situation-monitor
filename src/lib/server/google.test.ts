// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { googleAddress, whoFromGoogle, type GoogleFlow } from './google';
import { base64Url, hashOf } from './tokens';

const keys = { id: 'app', secret: 'shh' };
const flow: GoogleFlow = { verifier: 'v'.repeat(43), nonce: 'n', userId: null };
const NOW = 1_000_000;
const good = { iss: 'https://accounts.google.com', aud: 'app', nonce: 'n', exp: 2000, sub: '42' };

function google(claims: object, ok = true) {
	const token = `e30.${base64Url(new TextEncoder().encode(JSON.stringify(claims)))}.x`;
	return vi.fn<typeof fetch>(
		async () =>
			new Response(JSON.stringify({ id_token: token }), {
				status: ok ? 200 : 400
			})
	);
}
const ask = (send: typeof fetch) => whoFromGoogle(keys, flow, 'code', 'https://a/cb', NOW, send);

describe('Google', () => {
	it('is asked for no email address, and never sent the verifier up front', async () => {
		const url = new URL(await googleAddress(keys, flow, 'state', 'https://a/cb'));
		expect(url.searchParams.get('scope')).toBe('openid profile');
		expect(url.searchParams.get('code_challenge')).toBe(await hashOf(flow.verifier));
		expect(url.href).not.toContain(flow.verifier);
		expect(url.href).not.toContain(keys.secret);
	});

	it('says who came back', async () => {
		const send = google({ ...good, name: 'Zoë' });
		expect(await ask(send)).toEqual({ id: '42', name: 'Zoë' });
		const body = send.mock.calls[0][1]?.body as URLSearchParams;
		expect(body.get('code_verifier')).toBe(flow.verifier);
	});

	it.each([
		['another app', { aud: 'other' }],
		['another sign-in', { nonce: 'x' }],
		['another issuer', { iss: 'https://evil.example' }],
		['an old answer', { exp: 1 }],
		['nobody', { sub: undefined }]
	])('turns down an answer for %s', async (_, change) => {
		expect(await ask(google({ ...good, ...change }))).toBeNull();
	});

	it('turns down a refusal', async () => {
		expect(await ask(google(good, false))).toBeNull();
	});
});
