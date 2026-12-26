import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adviceLevel, fetchAdvice, SNAPSHOT_LEVELS } from './advice';
import { fetchDayLog, pageFor, parseDayLog } from './daylog';
import { parseGdacs } from './disasters';
import { watchLevel } from './level';
import { chance, outcomesOf } from './odds';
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
		const result = watchLevel({ ...quiet, advice: 4, seriousStories: 3, confirmed: true });
		expect(result.level).toBe(3);
		expect(result.reasons).toHaveLength(3);
	});

	it('is never critical on one story', () => {
		expect(watchLevel({ ...quiet, advice: 4, seriousStories: 1, confirmed: true }).level).toBe(2);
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
		expect(SNAPSHOT_LEVELS.YEM).toBeGreaterThanOrEqual(0);
	});

	it('fetches only the pages that changed since the snapshot', async () => {
		const page = (slug: string, changed: string) => ({
			public_updated_at: changed,
			api_url: `https://www.gov.uk/${slug}`,
			details: { country: { slug } }
		});
		const get = vi.fn(async (url: string) =>
			url.endsWith('/france')
				? reply({ details: { alert_status: ['avoid_all_travel_to_whole_country'] } })
				: reply({
						links: {
							children: [
								page('france', '2099-01-01T00:00:00Z'),
								page('spain', '2000-01-01T00:00:00Z')
							]
						}
					})
		);
		vi.stubGlobal('fetch', get);
		const levels = await fetchAdvice();
		expect(levels.FRA).toBe(4);
		expect(levels.ESP).toBe(SNAPSHOT_LEVELS.ESP);
		expect(get).toHaveBeenCalledTimes(2);
		// The second time, the changed page comes from this browser
		await fetchAdvice();
		expect(get).toHaveBeenCalledTimes(3);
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

it('splits watched words on commas', () => {
	expect(splitWords(' chip exports, TSMC ,, ')).toEqual(['chip exports', 'TSMC']);
});
