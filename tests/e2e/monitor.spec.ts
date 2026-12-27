import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { OUTLETS } from '../../src/lib/config/outlets';

/** Headlines each feed address returns. Everything else on the network fails, as in an outage. */
const FEEDS: Record<string, string[]> = {
	aljazeera: [
		'Russia resumes strikes across Ukraine after ceasefire ends',
		'Russian drones hit Kharkiv power plant',
		'Russian missile kills five in Odesa market',
		'Russian army shells village near Sumy',
		'Thousands protest in Bangladesh over election delay',
		'Manchester United win Premier League match'
	],
	'world/rss.xml': [
		'Russia restarts strikes on Ukraine as ceasefire ends',
		'Sudan and Ethiopia hold border talks'
	],
	wired: ['Best phones of the year']
};

const GDACS = {
	features: [
		{
			geometry: { type: 'Point', coordinates: [139, 36] },
			properties: {
				eventtype: 'EQ',
				eventid: 1,
				name: 'Earthquake in Japan',
				alertlevel: 'Orange',
				iscurrent: 'true',
				fromdate: '2026-12-26T01:00:00',
				datemodified: '2026-12-26T02:00:00',
				iso3: 'JPN'
			}
		}
	]
};

async function mockNetwork(page: Page) {
	const cors = { 'access-control-allow-origin': '*' };
	await page.route(
		(url) => url.hostname !== 'localhost',
		(route) => {
			const url = decodeURIComponent(route.request().url());
			if (url.includes('gdacs.org')) return route.fulfill({ json: GDACS, headers: cors });
			const feed = Object.keys(FEEDS).find((key) => url.includes(key));
			if (!feed) return route.abort();
			const items = FEEDS[feed].map((title, i) => {
				const date = new Date(Date.now() - (i + 1) * 40 * 60 * 1000).toUTCString();
				return `<item><title>${title}</title><link>https://${feed.replace(/\W/g, '')}.com/${i}</link><pubDate>${date}</pubDate></item>`;
			});
			return route.fulfill({
				body: `<rss><channel>${items.join('')}</channel></rss>`,
				contentType: 'application/xml',
				headers: cors
			});
		}
	);
}

/** Outlets' posts, as the stream sends them. */
let stream: WebSocketRoute;
let posts = 0;

function post(did: string, title: string, minutesAgo = 0) {
	const time = Date.now() - minutesAgo * 60 * 1000;
	stream.send(
		JSON.stringify({
			did,
			time_us: time * 1000,
			commit: {
				operation: 'create',
				rkey: `post${posts++}`,
				record: {
					text: title,
					createdAt: new Date(time).toISOString(),
					embed: { external: { title, uri: `https://example.com/${posts}` } }
				}
			}
		})
	);
}
const [FIRST, SECOND] = [...OUTLETS.keys()];

test.beforeEach(async ({ page }) => {
	await mockNetwork(page);
	await page.routeWebSocket(/jetstream/, (socket) => {
		stream = socket;
	});
});

const stories = (page: Page) => page.getByRole('region', { name: 'Stories' });

test('overview groups the news and ranks countries', async ({ page }) => {
	await page.goto('./');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Russia is at the critical level.'
	);
	await stories(page).getByRole('button', { name: 'Top' }).click();
	await expect(stories(page).getByText('2 outlets')).toBeVisible();
	await expect(stories(page).getByText('Premier League')).toHaveCount(0);
	const side = page.getByRole('region', { name: 'Countries' });
	await expect(side.getByRole('button').first()).toContainText('Russia');
	await expect(side.getByText('Earthquake in Japan')).toBeVisible();
});

test('choosing a country on the map opens it and can be undone', async ({ page }) => {
	await page.goto('./');
	await page.getByRole('group', { name: 'World map' }).getByLabel('Brazil').click();
	await expect(page).toHaveURL(/country=BRA/);
	const panel = page.getByRole('region', { name: 'Brazil' });
	await expect(panel.getByText('Brasilia')).toBeVisible();
	await expect(panel.getByText('GDP growth')).toBeVisible();
	await page.goBack();
	await expect(panel).toHaveCount(0);
});

test('search opens from the keyboard and goes to a country', async ({ page }) => {
	await page.goto('./stories');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stories');
	await page.keyboard.press('/');
	const field = page.getByRole('combobox', { name: 'Search' });
	await field.fill('ethi');
	await page.keyboard.press('Escape');
	await expect(field).toBeHidden();
	await page.keyboard.press('/');
	await field.fill('ethi');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('region', { name: 'Ethiopia' })).toBeVisible();
});

test('headlines appear as outlets post them', async ({ page }) => {
	await page.goto('./live');
	const list = page.getByRole('region', { name: 'Headlines' });
	await expect(list.getByText('Kharkiv')).toBeVisible();
	await expect(page.getByRole('button', { name: /^Live, / })).toBeVisible();
	post(FIRST, 'Kenya hosts peace talks between Sudan rivals');
	await expect(list.getByRole('link').first()).toContainText('Kenya hosts peace talks');
	post(FIRST, 'Ten best films to watch this winter');
	post('did:plc:stranger', 'Kenya declares war on everyone, says stranger');

	await page.getByRole('button', { name: 'Pause' }).click();
	post(SECOND, 'Venezuela president meets Colombia envoy');
	const more = page.getByRole('button', { name: '1 new headline' });
	await expect(more).toBeVisible();
	await expect(list.getByText('Venezuela president')).toHaveCount(0);
	await more.click();
	await expect(list.getByRole('link').first()).toContainText('Venezuela president');
	await expect(list.getByText('best films')).toHaveCount(0);
	await expect(list.getByText('stranger')).toHaveCount(0);
});

test('the live list holds still while reading further down', async ({ page }) => {
	await page.goto('./live');
	const list = page.getByRole('region', { name: 'Headlines' });
	await expect(list.getByText('Kharkiv')).toBeVisible();
	for (let i = 0; i < 40; i++) post(FIRST, `Iran and Iraq sign border deal number ${i}`, i + 1);
	await expect(list.getByText('number 39')).toBeVisible();
	await list.getByText('number 39').scrollIntoViewIfNeeded();
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(500);
	const before = await list.getByText('number 39').boundingBox();
	post(SECOND, 'Venezuela president meets Colombia envoy');
	const more = page.getByRole('button', { name: '1 new headline' });
	await expect(more).toBeInViewport();
	expect((await list.getByText('number 39').boundingBox())?.y).toBe(before?.y);
	await more.click();
	await expect(list.getByText('Venezuela president')).toBeInViewport();
});

test('trends open the country they show', async ({ page }) => {
	await page.goto('./topics');
	const map = page.getByRole('region', { name: 'Where the attention is' });
	await map.getByRole('button', { name: /^Russia, / }).click();
	await expect(page.getByRole('region', { name: 'Russia' })).toBeVisible();
});

test('stories can be filtered by kind and word', async ({ page }) => {
	await page.goto('./stories');
	const list = stories(page).getByRole('article');
	await expect(list).toHaveCount(6);
	await page.getByRole('button', { name: /^Unrest/ }).click();
	await expect(list).toHaveCount(1);
	await expect(page).toHaveURL(/kind=unrest/);
	await page.getByRole('button', { name: /^Unrest/ }).click();
	await page.getByLabel('Filter by word or outlet').fill('kharkiv');
	await expect(list).toHaveCount(1);
	await page.getByLabel('Filter by word or outlet').fill('');
	await page.getByLabel('Include other news').check();
	await expect(list).toHaveCount(8);
});

test('the watchlist is kept after a reload', async ({ page }) => {
	await page.goto('./watchlist');
	const field = page.getByLabel('Country or words to follow');
	await field.fill('ukraine');
	await field.press('Enter');
	await field.fill('election delay');
	await field.press('Enter');
	await page.reload();
	const card = page.getByRole('region', { name: 'Ukraine' });
	await expect(card.getByText('stories in 24 hours')).toBeVisible();
	await expect(
		page.getByRole('region', { name: 'election delay' }).getByRole('article')
	).toHaveCount(1);
	await card.getByRole('button', { name: 'Remove' }).click();
	await expect(card).toHaveCount(0);
});

test('a new story on the watchlist sends a notification', async ({ page }) => {
	await page.clock.install();
	await page.addInitScript(() => {
		const shown: string[] = [];
		class FakeNotification {
			static permission = 'granted';
			static requestPermission = async () => 'granted';
			constructor(title: string) {
				shown.push(title);
			}
		}
		Object.assign(window, { Notification: FakeNotification, shown });
	});
	await page.goto('./watchlist');
	const field = page.getByLabel('Country or words to follow');
	await field.fill('Kenya');
	await field.press('Enter');
	await page.getByRole('button', { name: 'Turn on notifications' }).click();
	await expect(page.getByRole('button', { name: 'Notifications on' })).toBeVisible();
	await page.goto('./stories');
	await expect(stories(page).getByRole('article')).toHaveCount(6);

	const headline = 'Kenya hosts peace talks';
	await page.route(
		(url) => decodeURIComponent(url.href).includes('aljazeera'),
		(route) =>
			route.fulfill({
				body: `<rss><channel><item><title>${headline}</title><link>https://aljazeera.com/new</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`,
				contentType: 'application/xml',
				headers: { 'access-control-allow-origin': '*' }
			})
	);
	await page.clock.runFor('10:30');
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { shown: string[] }).shown))
		.toEqual([headline]);
});

test('countries can be sorted and filtered by region', async ({ page }) => {
	await page.goto('./countries');
	const first = page.locator('tbody tr').first();
	await expect(first).toContainText('Russia');
	await page.getByRole('button', { name: 'Country' }).click();
	await expect(first).toContainText('Afghanistan');
	await page.getByLabel('Region').selectOption('South Asia');
	await expect(first).toContainText('Bangladesh');
});

test('says so when nothing loads', async ({ page }) => {
	await page.route(
		(url) => url.hostname !== 'localhost',
		(route) => route.abort()
	);
	await page.goto('./');
	await expect(stories(page).getByText('No headlines arrived')).toBeVisible();
	await page.goto('./topics');
	await expect(page.getByText('No tracked topic')).toBeVisible();
	await page.goto('./markets');
	await expect(page.getByText('Polymarket is not answering')).toBeVisible();
});

for (const width of [360, 768, 1280]) {
	test(`no page scrolls sideways at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 });
		for (const path of [
			'',
			'live',
			'stories',
			'topics',
			'countries',
			'alerts',
			'markets',
			'watchlist'
		]) {
			await page.goto(`./${path}`);
			await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
			const extra = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(extra, path).toBe(0);
		}
	});
}
