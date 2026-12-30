import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adviceLevel, fetchAdvice } from './advice';
import { fetchDayLog, pageFor, parseDayLog } from './daylog';
import { parseGdacs } from './disasters';
import { watchLevel } from './level';
import { chance, outcomesOf } from './odds';
import { parseCoins, parseRates } from './prices';
import { parseExploited, parseOutbreaks, parseQuakes } from './signals';
import { splitWords } from './watch.svelte';

const DAY = Date.UTC(2026, 11, 25);

function reply(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), { status });
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('watchLevel', () => {
	const quiet = { advice: 0 as const, seriousStories: 0, confirmed: false, disasters: [] };

	it('is normal without a reason', () => {
		expect(watchLevel(quiet)).toEqual({ level: 0, reasons: [] });
	});

	it('is critical with a travel warning and several conflict stories', () => {
		const result = watchLevel({ ...quiet, advice: 4, seriousStories: 4, confirmed: true });
		expect(result.level).toBe(3);
		expect(result.reasons).toHaveLength(3);
	});

	it('is not critical on a few stories', () => {
		expect(watchLevel({ ...quiet, advice: 4, seriousStories: 3, confirmed: true }).level).toBe(2);
	});

	it('stays at elevated on news alone', () => {
		expect(watchLevel({ ...quiet, seriousStories: 20, confirmed: true }).level).toBe(1);
	});
});

describe('GDACS', () => {
	const event = (id: number, over: object = {}) => ({
		geometry: { type: 'Point', coordinates: [105.6, 29.1] as [number, number] },
		properties: {
			eventtype: 'EQ',
			eventid: id,
			name: 'Earthquake in China',
			alertlevel: 'Green',
			iscurrent: 'true',
			fromdate: '2026-12-26T08:58:07',
			datemodified: '2026-12-26T10:02:30',
			iso3: 'CHN',
			affectedcountries: [{ iso3: 'CHN' }, { iso3: 'MMR' }],
			...over
		}
	});

	it('reads current events, most serious first, with UTC times', () => {
		const found = parseGdacs({
			features: [event(1), event(2, { alertlevel: 'Orange' }), event(3, { iscurrent: 'false' })]
		});
		expect(found.map((d) => d.id)).toEqual(['EQ2', 'EQ1']);
		expect(found[0]).toMatchObject({
			type: 'Earthquake',
			countries: ['CHN', 'MMR'],
			from: Date.UTC(2026, 11, 26, 8, 58, 7)
		});
	});
});

describe('travel advice', () => {
	it('uses the strongest warning', () => {
		expect(adviceLevel([])).toBe(0);
		expect(
			adviceLevel(['avoid_all_travel_to_parts', 'avoid_all_but_essential_travel_to_parts'])
		).toBe(2);
	});

	const page = (name: string, changed: string) => ({
		public_updated_at: changed,
		api_url: `https://www.gov.uk/${name.toLowerCase()}`,
		details: { country: { name, slug: name.toLowerCase() } }
	});
	const serve = (...children: Array<ReturnType<typeof page>>) => {
		const get = vi.fn(async (url: string) => {
			if (url.endsWith('/chad')) throw new Error('No answer');
			return url.endsWith('/foreign-travel-advice')
				? reply({ links: { children } })
				: reply({ details: { alert_status: ['avoid_all_travel_to_whole_country'] } });
		});
		vi.stubGlobal('fetch', get);
		return get;
	};

	it('reads only the pages that differ from the copy at hand', async () => {
		localStorage.clear();
		const get = serve(page('France', '2026-12-29'), page('Spain', '2026-12-01'));
		const known = { ESP: { slug: 'spain', changed: '2026-12-01', level: 1 as const } };
		const pages = await fetchAdvice(known);
		expect(pages.FRA).toEqual({ slug: 'france', changed: '2026-12-29', level: 4 });
		expect(pages.ESP).toBe(known.ESP);
		expect(get).toHaveBeenCalledTimes(2);
		// The second time, the changed page comes from this browser
		await fetchAdvice(known);
		expect(get).toHaveBeenCalledTimes(3);
	});

	it('leaves out what it could not read, instead of showing old advice', async () => {
		localStorage.clear();
		serve(page('France', '2026-12-29'), page('Chad', '2026-12-28'), page('Spain', '2026-12-01'));
		const old = { TCD: { slug: 'chad', changed: '2026-01-01', level: 0 as const } };
		expect(Object.keys(await fetchAdvice(old, 2))).toEqual(['FRA']);
	});
});

describe('Wikipedia day log', () => {
	const HTML = `<div class="current-events-main"><div class="current-events-content description">
		<p><b>Armed conflicts and attacks</b></p>
		<ul><li><a href="/wiki/X">Example war</a>
			<ul><li>A strike kills three people in <a href="/wiki/Kyiv">Kyiv</a>.
				<a rel="nofollow" class="external text" href="https://example.com/1">(Reuters)</a></li>
			<li>Talks resume. <a class="external text" href="https://example.com/2">(AP)</a>
				<a class="external text" href="javascript:alert(1)">(Bad)</a></li></ul></li></ul>
		<p><b>Disasters and accidents</b></p>
		<ul><li>A ferry sinks. <a class="external text" href="https://example.com/3">(BBC News)</a></li>
			<li>An entry without a source</li></ul></div></div>`;

	it('reads category, topic, text and sources', () => {
		const events = parseDayLog(HTML, DAY);
		expect(events).toHaveLength(3);
		expect(events[0]).toMatchObject({
			category: 'Armed conflicts and attacks',
			topic: 'Example war',
			text: 'A strike kills three people in Kyiv.',
			sources: [{ name: 'Reuters', url: 'https://example.com/1' }]
		});
		expect(events[1].sources).toHaveLength(1);
		expect(events[2]).toMatchObject({ category: 'Disasters and accidents', topic: '' });
	});

	it('skips a day whose page does not exist yet', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string) =>
				decodeURIComponent(url).includes('December_25')
					? reply({ parse: { text: HTML } })
					: reply({ error: { code: 'missingtitle' } })
			)
		);
		expect(pageFor(DAY)).toBe('Portal:Current_events/2026_December_25');
		expect(await fetchDayLog(DAY + 26 * 60 * 60 * 1000, 2)).toHaveLength(3);
	});

	it('throws when Wikipedia refuses', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => reply({}, 429))
		);
		await expect(fetchDayLog(DAY)).rejects.toThrow('429');
	});
});

describe('prediction markets', () => {
	const question = (outcomes: Array<{ title: string; price: number }>) => ({
		id: '1',
		question: '',
		volume: 0,
		url: '',
		outcomes
	});

	it('shows only "Yes" for a yes or no question', () => {
		const yes = { title: 'Yes', price: 0.003 };
		expect(outcomesOf(question([{ title: 'No', price: 0.997 }, yes]))).toEqual([yes]);
		expect(chance(0.003)).toBe('under 1%');
		expect(chance(0.5)).toBe('50%');
	});
});

describe('prices', () => {
	it('turns units per dollar into each currency’s own gain or loss', () => {
		const found = parseRates({
			rates: { '2026-12-24': { EUR: 0.8, TRY: 50 }, '2026-11-25': { EUR: 1, TRY: 40 } }
		});
		expect(found.map((c) => [c.code, Math.round(c.change)])).toEqual([
			['TRY', -20],
			['EUR', 25]
		]);
		expect(found[0]).toMatchObject({ rate: 50, day: '2026-12-24' });
	});

	it('drops one-off spikes from the metal tokens only', () => {
		const row = (id: string) => ({
			id,
			symbol: 'x',
			current_price: 40,
			price_change_24h: 0,
			price_change_percentage_24h: 0,
			high_24h: null,
			low_24h: null,
			sparkline_in_7d: { price: [40, 40, 90, 40, 40] }
		});
		const [silver, bitcoin] = parseCoins([row('bitcoin'), row('kinesis-silver')], DAY);
		expect(silver.history?.map((p) => p.price)).toEqual([40, 40, 40, 40, 40]);
		expect(bitcoin.history?.map((p) => p.price)).toContain(90);
	});
});

describe('alerts', () => {
	it('splits WHO titles into disease and place', () => {
		const notice = (Title: string, OverrideTitle: string | null = null) => ({
			Title,
			OverrideTitle,
			PublicationDate: '2026-12-20T16:32:44Z',
			UrlName: 'x'
		});
		const found = parseOutbreaks({
			value: [
				notice('Nipah virus infection-India'),
				notice('Mpox clade Ia-Germany', 'Mpox clade Ia, Germany'),
				notice('Ebola disease caused by Bundibugyo virus- Democratic Republic of the Congo'),
				notice('Yellow fever - WHO African Region')
			]
		});
		expect(found.map((o) => [o.disease, o.where])).toEqual([
			['Nipah virus infection', 'India'],
			['Mpox clade Ia', 'Germany'],
			['Ebola disease caused by Bundibugyo virus', 'DR Congo'],
			['Yellow fever', 'WHO African Region']
		]);
	});

	it('reads earthquakes, newest first', () => {
		const quake = (id: string, time: number) => ({
			id,
			properties: { mag: 5.5, place: null, time, tsunami: 1, url: '' },
			geometry: { coordinates: [120, -5, 639] as [number, number, number] }
		});
		const found = parseQuakes({ features: [quake('a', 1), quake('b', 2)] });
		expect(found.map((q) => q.id)).toEqual(['b', 'a']);
		expect(found[0]).toMatchObject({ lon: 120, lat: -5, depth: 639, tsunami: true });
	});

	it('names a product once', () => {
		const [found] = parseExploited({
			vulnerabilities: [
				{
					cveID: 'CVE-1',
					vendorProject: 'Acronis',
					product: 'Acronis Backup',
					vulnerabilityName: 'Acronis Backup Improper Authorization Vulnerability',
					dateAdded: '2026-12-18',
					knownRansomwareCampaignUse: 'Known'
				}
			]
		});
		expect(found).toMatchObject({
			product: 'Acronis Backup',
			what: 'Improper Authorization',
			ransomware: true
		});
	});
});

it('splits watched words on commas', () => {
	expect(splitWords(' chip exports, TSMC ,, ')).toEqual(['chip exports', 'TSMC']);
});
