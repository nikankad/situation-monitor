/**
 * Sources other than news: heat seen by satellites, military aircraft, ships through chokepoints,
 * US and UK travel advice, US sanctions, deaths counted by researchers, internet outages and the
 * World Bank's figures.
 *
 * Each is fetched no more often than it changes. One that fails keeps what it last gave, along
 * with when that was, and never stops the others.
 */

import { FIPS } from '$lib/archive/fips';
import type {
	Advisory,
	Aircraft,
	Deaths,
	Fires,
	Outage,
	Route,
	SanctionNotice,
	SignalName,
	Signals
} from '$lib/archive/types';
import { fetchAdvice } from '$lib/monitor/advice';
import { COUNTRIES, findCountries } from '$lib/monitor/countries';
import { LIGHT, registeredIn, roleOf } from './aircraft';
import { fetchFacts } from './facts';
import { countryAt } from './geo';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export interface SignalState {
	data: Signals;
	/** Usual heat: detections by country on a usual day, and squares that are always hot */
	heat?: { at: number; usual: Record<string, number>; constant: string[] };
}

const NOTHING: Signals = {
	fetched: {},
	fires: null,
	aircraft: [],
	shipping: [],
	advice: {},
	sanctions: [],
	deaths: null,
	outages: null
};

/** Hours to wait before asking again. A little less than the time between changes. */
const EVERY: Record<SignalName, number> = {
	fires: 2.8,
	aircraft: 0,
	shipping: 11,
	advice: 2.8,
	sanctions: 2.8,
	deaths: 23,
	outages: 0.8,
	ukAdvice: 0,
	facts: 71
};

async function get(url: string, headers?: Record<string, string>): Promise<Response> {
	const response = await fetch(url, { headers, signal: AbortSignal.timeout(90_000) });
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response;
}
const json = async <T>(url: string, headers?: Record<string, string>) =>
	(await (await get(url, headers)).json()) as T;

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** Rows of a CSV file with a header, as objects. Quoted fields can hold commas and line breaks. */
export function parseCsv(text: string): Array<Record<string, string>> {
	const rows: string[][] = [[]];
	for (const [, quoted, plain, end] of text
		.replace(/^\uFEFF/, '')
		.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
		rows.at(-1)!.push(quoted === undefined ? (plain ?? '') : quoted.replaceAll('""', '"'));
		if (end !== ',') rows.push([]);
	}
	const [header, ...body] = rows;
	return body
		.filter((r) => r.length === header.length)
		.map((r) => Object.fromEntries(header.map((name, i) => [name, r[i]])));
}

/* Fires: NASA FIRMS, from the VIIRS instrument on the NOAA-20 satellite */

const FIRMS =
	'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_';
const CELLS = 2500;
/** Hot on this many of the last days means a gas flare, a steelworks or a volcano. */
const CONSTANT_DAYS = 5;

/** Quarter-degree squares, named by their south-west corner */
const cellOf = (lat: number, lon: number) =>
	`${Math.floor(lat * 4) / 4},${Math.floor(lon * 4) / 4}`;

interface Heat {
	day: string;
	cell: string;
	megawatts: number;
}

export function readHeat(csv: string): Heat[] {
	const found: Heat[] = [];
	for (const line of csv.split('\n').slice(1)) {
		const f = line.split(',');
		if (f.length < 13 || f[8] === 'low') continue;
		found.push({ day: f[5], cell: cellOf(+f[0], +f[1]), megawatts: +f[11] || 0 });
	}
	return found;
}

const countryOfCell = new Map<string, string | null>();
function cellCountry(cell: string): string | null {
	let code = countryOfCell.get(cell);
	if (code === undefined) {
		const [lat, lon] = cell.split(',').map(Number);
		code = countryAt(lat + 0.125, lon + 0.125);
		countryOfCell.set(cell, code);
	}
	return code;
}

/** What is usual, from the week's file. The first and last day in it are incomplete. */
export function usualHeat(week: Heat[], at: number): NonNullable<SignalState['heat']> {
	const daysOf = new Map<string, Set<string>>();
	for (const h of week) {
		const days = daysOf.get(h.cell) ?? new Set();
		daysOf.set(h.cell, days.add(h.day));
	}
	const constant = new Set([...daysOf].filter(([, d]) => d.size >= CONSTANT_DAYS).map(([c]) => c));
	const full = [...new Set(week.map((h) => h.day))].sort().slice(1, -1);
	const counts = new Map<string, Map<string, number>>();
	for (const h of week) {
		const code = !constant.has(h.cell) && cellCountry(h.cell);
		if (!code) continue;
		const days = counts.get(code) ?? new Map<string, number>();
		counts.set(code, days.set(h.day, (days.get(h.day) ?? 0) + 1));
	}
	return {
		at,
		constant: [...constant],
		usual: Object.fromEntries(
			[...counts].map(([code, days]) => [code, median(full.map((d) => days.get(d) ?? 0))])
		)
	};
}

export function summarizeHeat(day: Heat[], heat: NonNullable<SignalState['heat']>): Fires {
	const constant = new Set(heat.constant);
	const cells = new Map<string, [number, number]>();
	const countries: Fires['countries'] = Object.fromEntries(
		Object.entries(heat.usual).map(([code, usual]) => [code, [0, usual]])
	);
	for (const h of day) {
		if (constant.has(h.cell)) continue;
		const cell = cells.get(h.cell) ?? [0, 0];
		cells.set(h.cell, [cell[0] + 1, Math.max(cell[1], h.megawatts)]);
		const code = cellCountry(h.cell);
		if (code) (countries[code] ??= [0, 0])[0]++;
	}
	return {
		countries,
		cells: [...cells]
			.sort((a, b) => b[1][0] * b[1][1] - a[1][0] * a[1][1])
			.slice(0, CELLS)
			.map(([cell, [n, strongest]]) => {
				const [lat, lon] = cell.split(',').map(Number);
				return [lat + 0.125, lon + 0.125, n, Math.round(strongest)];
			})
	};
}

async function fires(state: SignalState, now: number): Promise<Fires> {
	if (!state.heat || now - state.heat.at > 23 * HOUR) {
		state.heat = usualHeat(readHeat(await (await get(`${FIRMS}7d.csv`)).text()), now);
	}
	const day = readHeat(await (await get(`${FIRMS}24h.csv`)).text());
	if (day.length === 0) throw new Error('The file is empty');
	return summarizeHeat(day, state.heat);
}

/* Military aircraft: adsb.lol, a network of volunteers with receivers */

interface Seen {
	hex: string;
	flight?: string;
	t?: string;
	alt_baro?: number | 'ground';
	lat?: number;
	lon?: number;
}
const KEEP_AIRCRAFT = 12 * HOUR;

export function followAircraft(before: Aircraft[], seen: Seen[], now: number): Aircraft[] {
	const known = new Map(before.map((a) => [a.id, a]));
	for (const s of seen) {
		// Without a type it is usually a tower or a vehicle at an airfield
		if (!s.t || /^(TWR|GND|SERV)/.test(s.t) || LIGHT.test(s.t)) continue;
		if (s.lat === undefined || s.lon === undefined || s.alt_baro === 'ground') continue;
		const track = known.get(s.hex)?.track ?? [];
		known.set(s.hex, {
			id: s.hex,
			type: s.t,
			role: roleOf(s.t),
			call: /^[A-Z0-9]+$/.exec(s.flight?.trim() ?? '')?.[0] ?? '',
			code: registeredIn(s.hex),
			altitude: typeof s.alt_baro === 'number' ? s.alt_baro : null,
			track: [...track, [now, Math.round(s.lat * 100) / 100, Math.round(s.lon * 100) / 100]]
		});
	}
	return [...known.values()]
		.map((a) => ({ ...a, track: a.track.filter(([time]) => now - time < KEEP_AIRCRAFT) }))
		.filter((a) => a.track.length > 0);
}

/* Shipping: IMF PortWatch, daily counts from ships' own signals, about a week behind */

const PORTWATCH = 'https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services';
const SHIP_DAYS = 90;

async function table<T>(name: string, query: Record<string, string>): Promise<T[]> {
	const found: T[] = [];
	for (;;) {
		const params = new URLSearchParams({
			where: '1=1',
			outFields: '*',
			returnGeometry: 'false',
			f: 'json',
			...query,
			...(found.length > 0 && { resultOffset: String(found.length) })
		});
		const page = await json<{
			features?: Array<{ attributes: T }>;
			exceededTransferLimit?: boolean;
			error?: { message: string };
		}>(`${PORTWATCH}/${name}/FeatureServer/0/query?${params}`);
		if (page.error) throw new Error(page.error.message);
		found.push(...(page.features ?? []).map((f) => f.attributes));
		if (!page.exceededTransferLimit || !page.features?.length) return found;
	}
}

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

async function shipping(now: number): Promise<Route[]> {
	type Transit = { date: string; portid: string; n_total: number; n_tanker: number };
	const rows = await table<Transit>('Daily_Chokepoints_Data', {
		where: `date >= TIMESTAMP '${dayOf(now - (SHIP_DAYS + 10) * DAY)}'`,
		outFields: 'date,portid,n_total,n_tanker',
		orderByFields: 'date,portid'
	});
	if (rows.length === 0) throw new Error('No transits');
	const end = Date.parse(rows.at(-1)!.date);
	const from = (days: number) => `TIMESTAMP '${dayOf(end - days * DAY)}'`;
	const [places, before, disruptions] = await Promise.all([
		table<{ portid: string; portname: string; lat: number; lon: number }>(
			'PortWatch_chokepoints_database',
			{ outFields: 'portid,portname,lat,lon' }
		),
		table<{ portid: string; ships: number }>('Daily_Chokepoints_Data', {
			where: `date >= ${from(365 + 15)} AND date <= ${from(365 - 15)}`,
			groupByFieldsForStatistics: 'portid',
			outStatistics: JSON.stringify([
				{ statisticType: 'avg', onStatisticField: 'n_total', outStatisticFieldName: 'ships' }
			])
		}),
		table<{ affectedports: string | null; fromdate: number; htmldescription: string }>(
			'portwatch_disruptions_database',
			{ where: 'todate IS NULL', outFields: 'affectedports,fromdate,htmldescription' }
		)
	]);
	return places.map((p) => {
		const own = rows.filter((r) => r.portid === p.portid).slice(-SHIP_DAYS);
		const last = before.find((b) => b.portid === p.portid)?.ships;
		const now = disruptions.find((d) => d.affectedports?.split(/;\s*/).includes(p.portid));
		return {
			id: p.portid,
			name: p.portname,
			lat: p.lat,
			lon: p.lon,
			until: own.at(-1)?.date ?? '',
			ships: own.map((r) => r.n_total),
			tankers: own.map((r) => r.n_tanker),
			yearAgo: last === undefined ? null : Math.round(last * 10) / 10,
			disruption: now
				? { since: now.fromdate, text: now.htmldescription.replace(/\s+from:.*$/s, '').trim() }
				: null
		};
	});
}

/* US travel advice */

interface AdvisoryPage {
	Title: string;
	Link: string;
	Category: string[];
	Summary: string;
	Updated: string;
}

const plain = (html: string) =>
	html
		.replace(/<[^>]+>|&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&(?:rsquo|#39|apos);/g, '’')
		.replace(/&\w+;/g, ' ')
		.replace(/\s+/g, ' ')
		.replace(/\s+([.,;])/g, '$1')
		.trim();

function firstSentence(text: string): string {
	const first = text.match(/^.*?[.!](?=\s|$)/)?.[0] ?? text;
	return first.length > 180 ? `${first.slice(0, 178).replace(/\s+\S*$/, '')}…` : first;
}

export function readAdvisories(pages: AdvisoryPage[]): Record<string, Advisory> {
	const found: Record<string, Advisory> = {};
	for (const page of pages) {
		const [, place, level] = page.Title.match(/^(.*?)\s*-\s*Level (\d)/) ?? [];
		if (!level) continue;
		// Its codes repeat Israel's for Gaza and the West Bank, so the name goes first
		const name = place.replace(/\s*Travel Advisory$/, '');
		const code = /Gaza|West Bank/.test(name)
			? 'PSE'
			: (findCountries(name)[0] ?? FIPS.get(page.Category[0]));
		if (!code || (found[code]?.level ?? 0) >= +level) continue;
		found[code] = {
			level: +level,
			why: firstSentence(plain(page.Summary)),
			updated: Date.parse(page.Updated),
			link: page.Link
		};
	}
	return found;
}

/* US sanctions: notices of the Treasury's sanctions office in the Federal Register */

const REGISTER = 'https://www.federalregister.gov/api/v1/documents.json';
const SANCTION_DAYS = 60;

interface Notice {
	document_number: string;
	publication_date: string;
	title: string;
	type: string;
	abstract: string | null;
	html_url: string;
}

export function readNotice(n: Notice, countries: string[]): SanctionNotice {
	const text = n.abstract ?? '';
	const action = /have been placed|has been placed/.test(text)
		? 'added'
		: /removed from/.test(text)
			? 'removed'
			: /updat|identifying information/.test(text)
				? 'updated'
				: 'rule';
	const named = findCountries(n.title);
	return {
		id: n.document_number,
		time: Date.parse(n.publication_date),
		action,
		title: n.title,
		text,
		countries: [...new Set([...named, ...countries])].filter((c) => c !== 'USA'),
		link: n.html_url
	};
}

async function sanctions(before: SanctionNotice[], now: number): Promise<SanctionNotice[]> {
	const search = (extra: Record<string, string>, fields: string[]) => {
		const params = new URLSearchParams({
			'conditions[agencies][]': 'foreign-assets-control-office',
			'conditions[publication_date][gte]': dayOf(now - SANCTION_DAYS * DAY),
			per_page: '100',
			order: 'newest',
			...extra
		});
		for (const f of fields) params.append('fields[]', f);
		return json<{ results?: Notice[] }>(`${REGISTER}?${params}`).then((r) => r.results ?? []);
	};
	const notices = await search({}, [
		'document_number',
		'publication_date',
		'title',
		'type',
		'abstract',
		'html_url'
	]);
	const known = new Map(before.map((n) => [n.id, n]));
	if (notices.every((n) => known.has(n.document_number))) {
		return notices.map((n) => known.get(n.document_number)!);
	}
	// The abstracts name no one, so ask the Register's search which new notices name each country
	const fresh = notices.filter((n) => !known.has(n.document_number));
	const since = fresh.map((n) => n.publication_date).sort()[0];
	const named = new Map<string, string[]>();
	const queue = [...COUNTRIES];
	await Promise.all(
		Array.from({ length: 6 }, async () => {
			for (let next; (next = queue.shift());) {
				const hits = await search(
					{ 'conditions[term]': `"${next.name}"`, 'conditions[publication_date][gte]': since },
					['document_number']
				);
				for (const { document_number: id } of hits) {
					named.set(id, [...(named.get(id) ?? []), next.name]);
				}
			}
		})
	);
	return notices.map(
		(n) => known.get(n.document_number) ?? readNotice(n, codesOf(named.get(n.document_number)))
	);
}

/** "Sudan" is also found in "South Sudan", so a name inside another one found doesn't count. */
function codesOf(names: string[] = []): string[] {
	return COUNTRIES.filter(
		(c) => names.includes(c.name) && !names.some((n) => n !== c.name && n.includes(c.name))
	).map((c) => c.code);
}

/* Deaths: Uppsala Conflict Data Program, monthly files of events that researchers have checked */

const DEATH_PLACES = 400;

export function countDeaths(rows: Array<Record<string, string>>): Deaths | null {
	const events = new Map(rows.map((r) => [r.id, r]));
	const months = [...new Set(rows.map((r) => r.date_start.slice(0, 7)))].sort().slice(-2);
	const month = months.at(-1);
	if (!month) return null;
	const countries: Deaths['countries'] = {};
	const places = new Map<string, Deaths['places'][number]>();
	for (const e of events.values()) {
		const when = e.date_start.slice(0, 7);
		// UCDP files Gaza and the West Bank under Israel
		const code = /Gaza|West Bank/.test(e.adm_1)
			? 'PSE'
			: findCountries(e.country.replace(/\s*\(.*/, ''))[0];
		const deaths = Number(e.best) || 0;
		if (!code || !months.includes(when)) continue;
		const c = (countries[code] ??= [0, 0, 0, 0]);
		if (when !== month) {
			c[3] += deaths;
			continue;
		}
		c[0]++;
		c[1] += deaths;
		c[2] += Number(e.deaths_civilians) || 0;
		// 1 is an exact place, 2 is within 25 km. Anything wider would put a dot where nothing happened
		if (!['1', '2'].includes(e.where_prec)) continue;
		const [lat, lon] = [Number(e.latitude), Number(e.longitude)];
		const place = places.get(`${lat},${lon}`) ?? [e.where_coordinates, code, lat, lon, 0, 0];
		place[4] += deaths;
		place[5]++;
		places.set(`${lat},${lon}`, place);
	}
	return {
		month,
		countries,
		places: [...places.values()].sort((a, b) => b[4] - a[4]).slice(0, DEATH_PLACES)
	};
}

async function deaths(now: number): Promise<Deaths> {
	const rows: Array<Record<string, string>> = [];
	let files = 0;
	for (let back = 1; back <= 5 && files < 2; back++) {
		const month = new Date(now);
		month.setUTCDate(1);
		month.setUTCMonth(month.getUTCMonth() - back);
		const name = `v${month.getUTCFullYear() % 100}_0_${month.getUTCMonth() + 1}`;
		const response = await fetch(`https://ucdp.uu.se/downloads/candidateged/GEDEvent_${name}.csv`, {
			signal: AbortSignal.timeout(90_000)
		});
		const text = response.ok ? await response.text() : '';
		if (!/^\W?id,/.test(text)) continue;
		rows.push(...parseCsv(text));
		files++;
	}
	const found = countDeaths(rows);
	if (!found) throw new Error('No monthly file');
	return found;
}

/* Internet outages: Cloudflare Radar. Needs a free token, as a secret CLOUDFLARE_RADAR_TOKEN */

interface Annotation {
	id: string;
	startDate: string;
	endDate: string | null;
	description: string | null;
	linkedUrl: string | null;
	scope: string | null;
	locationsDetails: Array<{ name: string } | null>;
	outage: { outageCause: string; outageType: string } | null;
}

const words = (constant: string | undefined) =>
	(constant ?? '')
		.toLowerCase()
		.replaceAll('_', ' ')
		.replace(/^./, (c) => c.toUpperCase());

export function readOutages(annotations: Annotation[]): Outage[] {
	return annotations.map((a) => ({
		id: a.id,
		countries: [
			...new Set(a.locationsDetails.flatMap((l) => findCountries(l?.name ?? '').slice(0, 1)))
		],
		from: Date.parse(a.startDate),
		to: a.endDate ? Date.parse(a.endDate) : null,
		cause: words(a.outage?.outageCause),
		scope: a.scope || words(a.outage?.outageType),
		link: /^https?:\/\//.test(a.linkedUrl ?? '')
			? a.linkedUrl!
			: 'https://radar.cloudflare.com/outage-center'
	}));
}

/** Bring every source up to date. Never throws. */
export async function collectSignals(
	before: SignalState | undefined,
	now = Date.now()
): Promise<SignalState> {
	const state: SignalState = { ...before, data: { ...structuredClone(NOTHING), ...before?.data } };
	const { data } = state;
	const update = async (name: SignalName, work: () => Promise<Partial<Signals>>) => {
		if (now - (data.fetched[name] ?? 0) < EVERY[name] * HOUR) return;
		try {
			Object.assign(data, await work());
			data.fetched[name] = now;
		} catch (error) {
			console.warn(`${name}: ${String(error)}`);
		}
	};
	const token = process.env.CLOUDFLARE_RADAR_TOKEN;
	await Promise.all([
		update('fires', async () => ({ fires: await fires(state, now) })),
		update('aircraft', async () => {
			const { ac } = await json<{ ac: Seen[] }>('https://api.adsb.lol/v2/mil');
			return { aircraft: followAircraft(data.aircraft, ac, now) };
		}),
		update('shipping', async () => ({ shipping: await shipping(now) })),
		update('advice', async () => {
			const pages = await json<AdvisoryPage[]>('https://cadataapi.state.gov/api/TravelAdvisories');
			const advice = readAdvisories(pages);
			if (Object.keys(advice).length < 100) throw new Error('Most countries are missing');
			return { advice };
		}),
		update('sanctions', async () => ({ sanctions: await sanctions(data.sanctions, now) })),
		update('deaths', async () => ({ deaths: await deaths(now) })),
		update('ukAdvice', async () => ({ ukAdvice: await fetchAdvice(data.ukAdvice ?? {}) })),
		update('facts', async () => ({ facts: await fetchFacts(data.facts ?? {}, json) })),
		...(token
			? [
					update('outages', async () => {
						const { result } = await json<{ result: { annotations: Annotation[] } }>(
							'https://api.cloudflare.com/client/v4/radar/annotations/outages?dateRange=28d&limit=100',
							{ Authorization: `Bearer ${token}` }
						);
						return { outages: readOutages(result.annotations) };
					})
				]
			: [])
	]);
	return state;
}
