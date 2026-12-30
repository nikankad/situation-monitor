import { expect, test, type Browser, type Page } from '@playwright/test';

/** Headlines from one feed; everything else outside the site fails, as in an outage. */
const TITLES = [
	'Sudan army retakes Khartoum airport after battle',
	'Hackers hit Estonia government in cyberattack',
	'Parliament in Japan votes on new prime minister'
];

async function open(browser: Browser): Promise<Page> {
	const page = await (await browser.newContext()).newPage();
	const items = TITLES.map(
		(title, i) =>
			`<item><title>${title}</title><link>https://example.com/${i}</link><pubDate>${new Date(Date.now() - (i + 1) * 60_000).toUTCString()}</pubDate></item>`
	).join('');
	await page.route(
		(url) => url.hostname !== 'localhost',
		(route) =>
			decodeURIComponent(route.request().url()).includes('aljazeera')
				? route.fulfill({
						contentType: 'text/xml',
						headers: { 'access-control-allow-origin': '*' },
						body: `<rss version="2.0"><channel>${items}</channel></rss>`
					})
				: route.abort()
	);
	await page.routeWebSocket(/jetstream/, () => {});
	return page;
}

/** A stand-in for the reader's phone or password manager. Returns the passkeys it holds. */
async function giveDevice(page: Page, credentials: object[] = []) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});
	for (const credential of credentials) {
		await cdp.send('WebAuthn.addCredential', {
			authenticatorId,
			credential: credential as never
		});
	}
	return async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials;
}

async function createAccount(page: Page, name: string) {
	await page.goto('./account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('What should we call you?').fill(name);
	await page.getByRole('button', { name: 'Create with a passkey' }).click();
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function addTopic(page: Page, name: string) {
	await page.goto('./my-topics');
	await page.getByRole('button', { name: 'New topic' }).click();
	await page.getByLabel('Name', { exact: true }).fill(name);
	const saved = page.waitForResponse(
		(r) => r.url().endsWith('/api/account') && r.request().method() === 'PUT' && r.ok()
	);
	await page.getByRole('button', { name: 'Add topic' }).click();
	return saved;
}

const bar = (page: Page) => page.getByRole('group', { name: 'What the site shows' });

test('an account carries topics from one device to another', async ({ browser }) => {
	const laptop = await open(browser);
	const keys = await giveDevice(laptop);
	// Made before there was an account
	await laptop.goto('./my-topics');
	await laptop.getByRole('button', { name: 'New topic' }).click();
	await laptop.getByLabel('Name', { exact: true }).fill('Sudan');
	await laptop.getByRole('button', { name: 'Add topic' }).click();
	await createAccount(laptop, 'Ada');
	await addTopic(laptop, 'Oil');

	const phone = await open(browser);
	await giveDevice(phone, await keys());
	await phone.goto('./account');
	await phone.getByRole('button', { name: 'Sign in with a passkey' }).click();
	await expect(phone.getByRole('heading', { level: 1, name: 'Ada' })).toBeVisible();
	await expect(bar(phone).getByRole('button', { name: /Sudan/ })).toBeVisible();
	await expect(bar(phone).getByRole('button', { name: /Oil/ })).toBeVisible();

	// Both add one without having seen the other's
	await addTopic(phone, 'Chips');
	const joined = addTopic(laptop, 'Wheat');
	await joined;
	await laptop.reload();
	for (const name of ['Sudan', 'Oil', 'Chips', 'Wheat']) {
		await expect(bar(laptop).getByRole('button', { name: new RegExp(name) })).toBeVisible();
	}

	// Signing out leaves nothing in the browser
	await phone.goto('./account');
	await phone.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(phone.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
	await expect(bar(phone).getByRole('button')).toHaveCount(1);
	expect(await phone.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('Wheat');
});

test('a deleted account is gone, passkey and all', async ({ browser }) => {
	const page = await open(browser);
	await giveDevice(page);
	await createAccount(page, 'Short Stay');
	await page.getByRole('button', { name: 'Delete account' }).click();
	await page.getByRole('button', { name: 'Delete my account now' }).click();
	await expect(page.getByRole('status')).toHaveText('Your account is deleted.');
	await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
	await expect(page.getByRole('status')).toHaveText('No account here uses that passkey.');
});

test('the server turns down other sites and strangers', async ({ browser, baseURL }) => {
	const page = await open(browser);
	const origin = new URL(baseURL!).origin;
	const put = (headers: Record<string, string>) =>
		page.request.put('./api/account', { headers, data: { profile: {}, revision: 0 } });
	expect((await put({ origin: 'https://evil.example' })).status()).toBe(403);
	expect((await put({ origin })).status()).toBe(401);
	expect((await page.request.get('./api/google/callback?code=x&state=y')).url()).toContain(
		'problem=google'
	);
	expect((await page.request.get('./')).headers()['x-frame-options']).toBe('DENY');
});

test('For you follows what the reader asks for, and says why', async ({ browser }) => {
	const page = await open(browser);
	await page.goto('./');
	const list = page.getByRole('region', { name: 'Stories' });
	await list.getByRole('button', { name: 'For you' }).click();
	await expect(list.getByRole('article')).toHaveCount(3);

	const about = (title: string) => list.getByRole('article').filter({ hasText: title });
	await about(TITLES[2]).getByText('More or less like this').click();
	await about(TITLES[2]).getByRole('button', { name: 'More on Japan' }).click();
	await expect(list.getByRole('article').first()).toContainText('You asked for more on Japan');
	await expect(list.getByRole('article').first()).toContainText(TITLES[2]);
	await about(TITLES[0]).getByText('More or less like this').click();
	await about(TITLES[0]).getByRole('button', { name: 'Less on Sudan' }).click();
	await expect(list.getByRole('article').last()).toContainText(TITLES[0]);

	// Kept without an account, and can be taken back
	await page.reload();
	await expect(list.getByRole('article').first()).toContainText(TITLES[2]);
	await page.goto('./account');
	await page.getByRole('button', { name: 'More of Japan: remove' }).click();
	await expect(page.getByRole('button', { name: 'More of Japan: remove' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Less of Sudan: remove' })).toBeVisible();
});
