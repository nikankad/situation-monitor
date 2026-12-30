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

const HOUR = 60 * 60 * 1000;
/** The collector's files: a war with sources on both sides, and violence in Chad out of nowhere. */
function archive(name: string): unknown {
	const at = Date.now() - HOUR / 4;
	if (name === 'latest') {
		const story = (outlets: number, articles: Array<[string, string]>) => ({
			outlets,
			versions: outlets,
			articles: articles.map(([title, domain], i) => [
				title,
				`https://${domain}/${title.length}`,
				domain,
				at - (i + 1) * HOUR
			])
		});
		return {
			at,
			articles: 160000,
			outlets: 7700,
			languages: [
				['eng', 90000],
				['spa', 70000]
			],
			hours: [[at - HOUR, 7000, 900]],
			countries: { UKR: [7000, 3000, -3], TCD: [100, 90, -6] },
			stories: [
				story(190, [
					['Russia launches mass drone attack on Ukraine capital', 'bbc.com'],
					['Russia says it hit military targets in Ukraine capital', 'tass.com'],
					['Ukraine says Russia drones hit homes in capital', 'kyivindependent.com']
				]),
				story(40, [['Ukraine and Russia envoys to hold peace talks in Geneva', 'dw.com']]),
				story(12, [['Boko Haram kills 56 Chad soldiers near lake', 'france24.com']])
			]
		};
	}
	const flat = (n: number) => Array.from({ length: 40 }, () => n);
	const day = (back: number) => new Date(at - back * 24 * HOUR).toISOString().slice(0, 10);
	if (name === 'history') {
		return {
			days: flat(0).map((_, i) => day(40 - i)),
			total: flat(50000),
			conflict: { UKR: flat(200), RUS: flat(150), TCD: flat(1) },
			protest: { FRA: flat(30) },
			threat: { CUB: flat(20) },
			pairs: [{ a: 'RUS', b: 'UKR', days: flat(180) }],
			now: {
				at,
				total: 50000,
				conflict: { UKR: 210, RUS: 150, TCD: 60 },
				protest: { FRA: 31 },
				threat: { CUB: 300 },
				pairs: { 'RUS-UKR': 200 }
			}
		};
	}
	if (name === 'days') {
		const link = 'https://example.org/past';
		return [
			{
				day: day(1),
				stories: [
					{
						title: 'Christmas truce between Russia and Ukraine expires',
						link,
						source: 'AP',
						outlets: 80,
						countries: ['RUS', 'UKR'],
						time: at - 24 * HOUR
					}
				]
			}
		];
	}
	const slot = Math.floor(at / (HOUR / 4)) * (HOUR / 4);
	if (name === 'events') {
		const place = { articles: 9, last: slot, link: 'https://example.org/strike' };
		return {
			slots: [[slot, { total: 9, conflict: {}, protest: {}, threat: {}, pairs: {} }]],
			places: [
				{ name: 'Kyiv', code: 'UKR', lat: 50.43, lon: 30.52, kind: 'violence', events: 80 },
				{ name: 'Paris', code: 'FRA', lat: 48.87, lon: 2.33, kind: 'protest', events: 12 }
			].map((p) => ({ ...place, ...p, title: `Report from ${p.name}` }))
		};
	}
	if (name === 'signals') {
		const kinds = [
			...['fires', 'aircraft', 'shipping', 'advice', 'sanctions', 'deaths'],
			...['ukAdvice', 'facts']
		];
		return {
			fetched: Object.fromEntries(kinds.map((k) => [k, at])),
			fires: { countries: { UKR: [90, 20] }, cells: [[48.1, 37.8, 12, 80]] },
			aircraft: [
				{
					id: 'ae1234',
					type: 'K35R',
					role: 'Tanker',
					call: 'QID55',
					code: 'USA',
					altitude: 28000,
					track: [
						[at - HOUR, 50, 20],
						[at, 50, 24]
					]
				}
			],
			shipping: [
				{
					id: 'c1',
					name: 'Strait of Hormuz',
					lat: 26.6,
					lon: 56.5,
					until: day(7),
					ships: Array.from({ length: 90 }, (_, i) => (i < 80 ? 50 : 10)),
					tankers: [],
					yearAgo: 100,
					disruption: null
				}
			],
			advice: {
				UKR: { level: 4, why: 'Do not travel, war.', updated: at, link: 'https://example.org' }
			},
			sanctions: [
				{
					id: '1',
					time: at - 24 * HOUR,
					action: 'added',
					title: 'Notice of OFAC Sanctions Actions',
					text: '',
					countries: ['RUS'],
					link: 'https://example.org/notice'
				}
			],
			deaths: {
				month: '2026-11',
				countries: { UKR: [200, 4600, 280, 6000] },
				places: [['Kharkiv', 'UKR', 50, 36.2, 40, 3]]
			},
			outages: null,
			ukAdvice: { UKR: { slug: 'ukraine', changed: '2026-12-01', level: 4 } },
			facts: { UKR: { population: [38980000, 2025] } }
		};
	}
	if (name === 'changes') {
		const change = (hours: number, kind: string, code: string, title: string, worse: boolean) => ({
			id: title,
			time: at - hours * HOUR,
			kind,
			countries: [code],
			title,
			worse
		});
		return {
			since: at - 48 * HOUR,
			changes: [
				change(1, 'level', 'TCD', 'Chad went from Normal to High', true),
				change(60, 'advice', 'FRA', 'The UK lowered its travel warning for France', false),
				change(300, 'violence', 'MLI', 'Reports of violence in Mali rose sharply', true)
			]
		};
	}
	return null;
}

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

/** Without this the archive is down, like everything else that isn't mocked. */
async function mockArchive(page: Page) {
	await page.route(/\/data\/(\w+)\.json$/, (route) => {
		const name = /(\w+)\.json$/.exec(route.request().url())![1];
		return route.fulfill({
			json: archive(name),
			headers: { 'access-control-allow-origin': '*' }
		});
	});
}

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
		/^Three situations lead the day: Russia and Ukraine;/
	);
	await stories(page).getByRole('button', { name: 'Top' }).click();
	await expect(stories(page).getByText('2 outlets')).toBeVisible();
	await expect(stories(page).getByText('Premier League')).toHaveCount(0);
	const side = page.getByRole('region', { name: 'Situations and countries' });
	await expect(side.getByRole('link', { name: /^Russia and Ukraine/ })).toBeVisible();
	await side.getByRole('button', { name: 'Countries' }).click();
	await expect(side.getByRole('listitem').first()).toContainText('Russia');
	await expect(side.getByText('Earthquake in Japan')).toBeVisible();
});

test('choosing a country on the map opens it and can be undone', async ({ page }) => {
	await page.goto('./');
	await page.getByRole('group', { name: 'World map' }).getByLabel('Brazil').click();
	await expect(page).toHaveURL(/country=BRA/);
	const panel = page.getByRole('region', { name: 'Brazil' });
	await expect(panel.getByText('Brasilia')).toBeVisible();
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

test('the briefing writes the day up from the world archive', async ({ page }) => {
	await mockArchive(page);
	await page.goto('./briefing');
	await expect(page.getByText('160,000 articles by 7,700 outlets in 2 languages')).toBeVisible();
	const war = page.getByRole('region', { name: 'Russia and Ukraine' });
	await expect(war.getByText(/360 reports of violence .* the usual 350/)).toBeVisible();
	await expect(war.getByText('190 outlets in all')).toBeVisible();
	const chad = page.getByRole('region', { name: 'Chad' });
	await expect(chad.getByText('Sharply up')).toBeVisible();
	await expect(chad.getByText('about 60 times the usual 1')).toBeVisible();

	await war.getByRole('link', { name: 'Russia and Ukraine' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Russia and Ukraine');
	const sides = page.getByRole('region', { name: 'Who says what' });
	await expect(sides.getByRole('heading', { level: 3 }).first()).toHaveText(/^(Russia|Ukraine) /);
	const tass = sides.getByRole('listitem').filter({ hasText: 'TASS' });
	await expect(tass.getByText('government-run')).toBeVisible();
	await expect(page.getByText('Christmas truce between Russia and Ukraine expires')).toBeVisible();
	await expect(
		page.getByRole('img', { name: /^Reports of violence in Russia and Ukraine/ })
	).toBeVisible();
});

test('the briefing works without the archive, and says it is down', async ({ page }) => {
	await page.goto('./briefing');
	await expect(page.getByRole('region', { name: 'Russia and Ukraine' })).toBeVisible();
	await page.getByRole('link', { name: 'How this works' }).click();
	const source = page.getByRole('listitem').filter({ hasText: 'World news archive' });
	await expect(source.getByText('Not answering')).toBeVisible();
});

test('a link to a situation that is over says so', async ({ page }) => {
	await page.goto('./situation?id=PER');
	await expect(page.getByText('Nothing in the last 24 hours matches this link')).toBeVisible();
	await page.goto('./situation?id=POL-RUS-UKR');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Russia and Ukraine');
});

test('trends compare the world with the past three months', async ({ page }) => {
	await mockArchive(page);
	await page.goto('./topics');
	await expect(page.getByRole('img', { name: /^Reports of violence, share of all/ })).toBeVisible();
	const unusual = page.getByRole('region', { name: 'Out of the ordinary' });
	await unusual.getByRole('button', { name: 'Chad' }).click();
	const chad = page.getByRole('region', { name: 'Chad' });
	await expect(
		chad.getByText(/^60 reports of violence in 24 hours, about 60 times/).first()
	).toBeVisible();
});

test('what changed can be narrowed by period and kind', async ({ page }) => {
	await mockArchive(page);
	await page.goto('./changes');
	await expect(page.getByText('1 change for the worse and 1 for the better')).toBeVisible();
	await expect(page.getByText('Reports of violence in Mali')).toHaveCount(0);
	await page.getByRole('button', { name: '30 days' }).click();
	await expect(page.getByText('Reports of violence in Mali')).toBeVisible();
	await page.getByRole('button', { name: /^Travel advice/ }).click();
	await expect(page.getByText('Reports of violence in Mali')).toHaveCount(0);
	const worse = page.getByRole('region', { name: 'Got worse and has not eased' });
	await worse.getByRole('button', { name: 'Chad' }).click();
	const chad = page.getByRole('region', { name: 'Chad', exact: true });
	await expect(chad.getByText('Chad went from Normal to High')).toBeVisible();
});

test('the map lists the places it shows, by layer', async ({ page }) => {
	await mockArchive(page);
	await page.goto('./map');
	const side = page.getByRole('region', { name: 'Places' });
	await expect(side.getByRole('button', { name: /^Paris/ })).toBeVisible();
	await expect(side.getByRole('button', { name: /^Kharkiv/ })).toHaveCount(0);
	const layers = page.getByRole('group', { name: 'Layers' });
	await layers.getByRole('button', { name: /^Deaths/ }).click();
	await expect(side.getByRole('button', { name: /^Kharkiv/ })).toBeVisible();
	await side.getByRole('button', { name: /^Kyiv/ }).click();
	await expect(side.getByRole('link', { name: 'Report from Kyiv' })).toBeVisible();
	await expect(side.getByText('80 reports of violence in 24 hours')).toBeVisible();
	// The map moved to Kyiv, so far places leave the list
	await expect(side.getByRole('button', { name: /^Strait of Hormuz/ })).toHaveCount(0);
});

test('other sources show beside the news', async ({ page }) => {
	await mockArchive(page);
	await page.goto('./sea-air');
	await expect(page.getByText('90% below last year')).toBeVisible();
	await expect(page.getByRole('link', { name: 'QID55' })).toBeVisible();
	await page.goto('./alerts');
	await expect(page.getByText('Names added. The notice mentions Russia')).toBeVisible();
	await page.goto('./?country=UKR');
	const panel = page.getByRole('region', { name: 'Ukraine' });
	await expect(panel.getByText(/^About 4,600 people killed in November/)).toBeVisible();
	await expect(panel.getByText(/^Level 4 of 4: do not travel/)).toBeVisible();
});

test('the new pages say so when their data is missing', async ({ page }) => {
	await page.goto('./changes');
	await expect(page.getByText('not available right now')).toBeVisible();
	await page.goto('./map');
	await expect(page.getByRole('button', { name: /^Disasters/ })).toBeVisible();
	await page.goto('./sea-air');
	await expect(page.getByText('Ship counts are not available right now')).toBeVisible();
});

test('travel advice and country figures come from the collector, not the site', async ({
	page
}) => {
	const panel = page.getByRole('region', { name: 'Ukraine' });
	await page.goto('./?country=UKR');
	await expect(panel.getByRole('heading', { name: 'Ukraine', exact: true })).toBeVisible();
	await expect(panel.getByText('UK travel advice')).toBeHidden();
	await expect(panel.getByText('Population')).toBeHidden();
	await mockArchive(page);
	await page.reload();
	await expect(panel.getByText('Avoid all travel.')).toBeVisible();
	await expect(panel.getByText('39M')).toBeVisible();
});

test('topics come from what the headlines share', async ({ page }) => {
	await page.goto('./topics');
	await expect(page.getByText('No name is shared by enough headlines')).toBeVisible();
	const titles = [
		'Envoys praise the Geneva Accord as Russia truce holds',
		'What the Geneva Accord means for farmers in Ukraine',
		'Rebels in Sudan say the Geneva Accord is dead'
	];
	titles.forEach((title, i) => post([...OUTLETS.keys()][i], title, i + 1));
	const topic = page.getByRole('region', { name: 'Geneva Accord' });
	await expect(topic.getByText('3 headlines in the last 6 hours')).toBeVisible();
	await expect(topic.getByText(titles[1])).toBeVisible();
	await page.keyboard.press('/');
	await page.getByRole('combobox').fill('accord');
	await expect(
		page.getByRole('option', { name: /Geneva Accord\s*Topic|Topic\s*Geneva Accord/ })
	).toBeVisible();
});

test('threats are told apart from violence', async ({ page }) => {
	await mockArchive(page);
	await page.goto('./topics');
	const unusual = page.getByRole('region', { name: 'Out of the ordinary' });
	const cuba = unusual.getByRole('listitem').filter({ hasText: 'Cuba' });
	await expect(cuba.getByText('Threats up')).toBeVisible();
});

/** OpenRouter, with one paid and one free model, and an account that has bought credit. */
async function mockRouter(page: Page, answer: string) {
	const asked: Array<{ model: string; messages: Array<{ role: string; content: string }> }> = [];
	const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
	const model = (id: string, name: string, price: string) => ({
		id,
		name,
		architecture: { output_modalities: ['text'] },
		pricing: { prompt: price, completion: price }
	});
	await page.route('https://openrouter.ai/**', async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
		if (url.pathname === '/auth') {
			const back = new URL(url.searchParams.get('callback_url')!);
			back.searchParams.set('code', 'code-1');
			back.searchParams.set('state', url.searchParams.get('state')!);
			return route.fulfill({ status: 302, headers: { location: back.href } });
		}
		if (url.pathname.endsWith('/auth/keys')) {
			const { code, code_verifier } = request.postDataJSON();
			expect([code, code_verifier.length]).toEqual(['code-1', 43]);
			return route.fulfill({ json: { key: 'sk-or-reader' }, headers });
		}
		if (url.pathname.endsWith('/models')) {
			return route.fulfill({
				json: {
					data: [
						model('openrouter/free', 'Free Models Router', '0'),
						model('~anthropic/claude-opus-latest', 'Anthropic: Claude Opus Latest', '0.000004')
					]
				},
				headers
			});
		}
		if (request.headers().authorization !== 'Bearer sk-or-reader') {
			return route.fulfill({ status: 401, json: { error: { message: 'No' } }, headers });
		}
		if (url.pathname.endsWith('/key')) {
			return route.fulfill({ json: { data: { is_free_tier: false } }, headers });
		}
		asked.push(request.postDataJSON());
		const chunk = (content: string, finish_reason: string | null) =>
			`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason }] })}\n\n`;
		return route.fulfill({
			body: `: OPENROUTER PROCESSING\n\n${chunk(answer.slice(0, 9), null)}${chunk(answer.slice(9), null)}${chunk('', 'stop')}data: [DONE]\n\n`,
			contentType: 'text/event-stream',
			headers
		});
	});
	return asked;
}

test('signing in with OpenRouter returns to the page and answers from its reports', async ({
	page
}) => {
	await mockArchive(page);
	const asked = await mockRouter(page, '**Fighting** goes on [1]. See [999] <img src=x>.');
	await page.goto('./situation?id=RUS-UKR');
	await page.getByRole('button', { name: 'Ask AI' }).click();
	const panel = page.getByRole('complementary', { name: 'Ask AI' });
	await panel.getByRole('button', { name: 'Sign in with OpenRouter' }).click();
	await expect(page).toHaveURL(/situation\?id=RUS-UKR$/);
	await expect(panel.getByLabel('AI model')).toHaveValue('~anthropic/claude-opus-latest');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Russia and Ukraine');

	await panel.getByRole('button', { name: 'What does each side say?' }).click();
	await expect(panel.getByText('goes on')).toBeVisible();
	const cited = panel.getByRole('link');
	await expect(cited).toHaveCount(1);
	await expect(cited).toHaveAttribute('href', /^https:/);
	await expect(panel.getByText('<img src=x>')).toBeVisible();
	const [{ messages }] = asked;
	expect(messages[0].content).toContain('[1] ');
	expect(messages[0].content).toContain('360 reports of violence');
	expect(messages[1].content).toContain('## Ukraine');

	await panel.getByLabel('Your question').fill('And why?');
	await panel.getByLabel('Your question').press('Enter');
	await expect(panel.getByText('goes on')).toHaveCount(2);
	expect(asked[1].messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
	expect(asked[1].messages[0]).toEqual(messages[0]);

	// Kept for this tab only, unless asked otherwise
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('sk-or-reader');
	await panel.getByRole('button', { name: 'Disconnect' }).click();
	expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('sk-or-reader');
});

test('a sign-in this tab did not start is ignored', async ({ page }) => {
	const asked = await mockRouter(page, '');
	await page.goto('./?code=stolen&state=other');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.getByRole('complementary', { name: 'Ask AI' })).toHaveCount(0);
	expect(asked).toEqual([]);
});

test('a key that does not work says so and is not kept', async ({ page }) => {
	await page.route('https://generativelanguage.googleapis.com/**', (route) =>
		route.fulfill({
			status: 400,
			json: { error: { code: 400, message: 'API key not valid. Please pass a valid API key.' } },
			headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
		})
	);
	await page.goto('./stories');
	await page.getByRole('button', { name: 'Ask AI' }).click();
	const panel = page.getByRole('complementary', { name: 'Ask AI' });
	await panel.getByRole('button', { name: 'Google Gemini' }).click();
	await panel.getByLabel('Google Gemini API key').fill('AIza-wrong');
	await panel.getByRole('button', { name: 'Connect', exact: true }).click();
	await expect(panel.getByRole('alert')).toContainText('was not accepted');
	const kept = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
	expect(kept).not.toContain('AIza-wrong');
	await page.keyboard.press('Escape');
	await expect(panel).toHaveCount(0);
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

const bar = (page: Page) => page.getByRole('group', { name: 'What the site shows' });
const topicCard = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function addTopic(page: Page, name: string, words = '') {
	await page.getByRole('button', { name: 'New topic' }).click();
	const form = page.getByRole('form', { name: 'New topic' });
	await form.getByLabel('Name').fill(name);
	if (words) await form.getByLabel('Words to look for').fill(words);
	await form.getByRole('button', { name: 'Add topic' }).click();
	await expect(topicCard(page, name)).toBeVisible();
}

test('a topic can be made, changed and removed, and is kept after a reload', async ({ page }) => {
	await page.goto('./my-topics');
	await page.getByRole('button', { name: 'New topic' }).click();
	const form = page.getByRole('form', { name: 'New topic' });
	await form.getByLabel('Name').fill('Voting');
	await form.getByLabel('Words to look for').fill('election, border');
	await expect(form.getByRole('heading', { name: '2 stories right now' })).toBeVisible();
	await form.getByLabel('Words to leave out').fill('border');
	await expect(form.getByRole('heading', { name: '1 story right now' })).toBeVisible();
	await form.getByRole('button', { name: 'Add topic' }).click();
	await addTopic(page, 'Ukraine');

	await page.reload();
	const voting = topicCard(page, 'Voting');
	await expect(voting.getByRole('article')).toHaveCount(1);
	await expect(topicCard(page, 'Ukraine').getByText('Headlines about Ukraine')).toBeVisible();
	await voting.getByRole('button', { name: 'Edit' }).click();
	const edit = page.getByRole('form', { name: 'Edit Voting' });
	await edit.getByLabel('Words to leave out').fill('');
	await edit.getByRole('button', { name: 'Save changes' }).click();
	await expect(voting.getByRole('article')).toHaveCount(2);
	await voting.getByRole('button', { name: 'Remove' }).click();
	await expect(voting).toHaveCount(0);
	await expect(bar(page).getByRole('button', { name: 'Voting' })).toHaveCount(0);
});

test('the whole site follows the topics chosen in the bar', async ({ page }) => {
	await mockArchive(page);
	await page.goto('./my-topics');
	await addTopic(page, 'Voting', 'election');
	await addTopic(page, 'Phones', 'phones');

	await page.goto('./stories');
	await expect(stories(page).getByRole('article').nth(4)).toBeVisible();
	await bar(page).getByRole('button', { name: 'Voting' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stories on Voting');
	await expect(stories(page).getByRole('article')).toHaveCount(1);
	// Chosen by the reader, so it counts even though it isn't about world affairs
	await bar(page).getByRole('button', { name: 'Phones' }).click();
	await expect(stories(page).getByRole('article')).toHaveCount(2);

	await page.goto('./');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'2 stories in 24 hours on Voting and Phones.'
	);
	await page.goto('./briefing');
	await expect(page.getByRole('region', { name: 'Phones' }).getByRole('article')).toHaveCount(1);
	await expect(page.getByText('Boko Haram')).toHaveCount(0);
	await page.goto('./live');
	await expect(page.getByText('Best phones of the year')).toBeVisible();
	await expect(page.getByText('Russian drones hit Kharkiv power plant')).toHaveCount(0);

	await page.goto('./stories');
	await bar(page).getByRole('button', { name: 'All news' }).click();
	await expect(stories(page).getByRole('article').nth(4)).toBeVisible();
	await expect(page.getByText('Best phones of the year')).toHaveCount(0);
});

test('alerts and the map keep to the countries a topic is about', async ({ page }) => {
	await mockArchive(page);
	await page.goto('./my-topics');
	await addTopic(page, 'France');
	await bar(page).getByRole('button', { name: 'France' }).click();
	await page.goto('./map');
	const places = page.getByRole('region', { name: 'Places' });
	await expect(places.getByRole('button', { name: /Paris/ })).toBeVisible();
	await expect(places.getByRole('button', { name: /Kyiv/ })).toHaveCount(0);
	await page.goto('./alerts');
	await expect(page.getByRole('heading', { name: 'Disaster alerts' })).toBeVisible();
	await expect(page.getByText('Earthquake in Japan')).toHaveCount(0);
});

test('topics can be shared by link, and are added only after a yes', async ({ page, context }) => {
	await page.goto('./my-topics');
	await addTopic(page, 'Voting', 'election');
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.getByRole('button', { name: 'Copy link to share' }).click();
	await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
	const link = await page.evaluate(() => navigator.clipboard.readText());

	await page.evaluate(() => localStorage.clear());
	await page.goto('about:blank');
	await page.goto(link);
	const offer = page.getByRole('region', { name: 'Shared topics' });
	await expect(offer).toContainText('Headlines with “election”');
	await expect(topicCard(page, 'Voting')).toHaveCount(0);
	await offer.getByRole('button', { name: 'Add to my topics' }).click();
	await expect(topicCard(page, 'Voting').getByRole('article')).toHaveCount(1);
	expect(page.url()).not.toContain('#add');
});

test('a search of more outlets adds headlines to a topic, and only there', async ({ page }) => {
	const now = new Date(Date.now() - HOUR).toISOString().replace(/[-:]|\.\d+/g, '');
	// Other searches answer at once, so that this one doesn't wait for them
	await page.route(
		(url) => url.hostname === 'api.gdeltproject.org',
		(route) => route.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } })
	);
	await page.route(
		(url) => url.hostname === 'api.gdeltproject.org' && url.href.includes('election'),
		(route) =>
			route.fulfill({
				json: {
					articles: [
						{
							url: 'https://www.dhakatribune.com/a',
							title: 'Dhaka sets new election date',
							seendate: now,
							domain: 'dhakatribune.com'
						},
						{
							url: 'https://www.example.com/b',
							title: 'Unrelated headline',
							seendate: now,
							domain: 'example.com'
						}
					]
				},
				headers: { 'access-control-allow-origin': '*' }
			})
	);
	await page.goto('./my-topics');
	await addTopic(page, 'Voting', 'election');
	const card = topicCard(page, 'Voting');
	await expect(card.getByText('Dhaka sets new election date')).toBeVisible({ timeout: 20_000 });
	await expect(card.getByText('Unrelated headline')).toHaveCount(0);
	await page.goto('./stories');
	await expect(stories(page).getByRole('article')).toHaveCount(6);
	await expect(page.getByText('Dhaka sets new election date')).toHaveCount(0);
});

test('search can follow what was typed', async ({ page }) => {
	await page.goto('./stories');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stories');
	await page.keyboard.press('/');
	await page.getByRole('combobox').fill('plastic bags');
	await page.getByRole('option', { name: /Follow “plastic bags”/ }).click();
	await expect(topicCard(page, 'plastic bags')).toBeVisible();
});

test('the watchlist of earlier versions becomes topics', async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem(
			'monitor_watch_v1',
			JSON.stringify([{ id: 'country-UKR', kind: 'country', value: 'UKR' }])
		)
	);
	await page.goto('./watchlist');
	await expect(topicCard(page, 'Ukraine')).toBeVisible();
	await expect(page).toHaveURL(/my-topics$/);
});

test('a new story on a topic sends a notification', async ({ page }) => {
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
	await page.goto('./my-topics');
	await addTopic(page, 'Kenya');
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
	await expect(page.getByText('No name is shared by enough headlines')).toBeVisible();
	await page.goto('./markets');
	await expect(page.getByText('Polymarket is not answering')).toBeVisible();
});

for (const width of [360, 768, 1280]) {
	test(`no page scrolls sideways at ${width}px`, async ({ page }) => {
		await mockArchive(page);
		await page.setViewportSize({ width, height: 800 });
		for (const path of [
			'',
			'briefing',
			'situation?id=RUS-UKR',
			'about',
			'live',
			'stories',
			'topics',
			'countries',
			'alerts',
			'changes',
			'map',
			'sea-air',
			'markets',
			'my-topics'
		]) {
			await page.goto(`./${path}`);
			await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
			const extra = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(extra, path).toBe(0);
		}
		await page.getByRole('button', { name: 'Ask AI' }).click();
		const panel = page.getByRole('complementary', { name: 'Ask AI' });
		await panel.getByRole('button', { name: 'Claude', exact: true }).click();
		expect(
			await panel.evaluate((e) => [...e.children].every((c) => c.scrollWidth <= c.clientWidth))
		).toBe(true);
	});
}
