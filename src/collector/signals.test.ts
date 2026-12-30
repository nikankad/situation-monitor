import { describe, expect, it } from 'vitest';
import type { History, Signals } from '$lib/archive/types';
import type { AdviceLevel } from '$lib/monitor/advice';
import type { CountryRow } from '$lib/monitor/rate';
import { shippingChanges, trackAdvice, trackLevels, violence, type ChangeState } from './changes';
import { countryAt } from './geo';
import {
	countDeaths,
	followAircraft,
	parseCsv,
	readAdvisories,
	readHeat,
	readNotice,
	readOutages,
	summarizeHeat,
	usualHeat
} from './signals';

const HOUR = 60 * 60 * 1000;

describe('fires', () => {
	const line = (lat: number, lon: number, day: string, confidence = 'nominal') =>
		`${lat},${lon},300,0.4,0.4,${day},0100,N20,${confidence},2.0NRT,280,5.5,N`;
	const csv = (...lines: string[]) => ['latitude,longitude', ...lines].join('\n');
	const days = ['01', '02', '03', '04', '05', '06', '07'].map((d) => `2026-12-${d}`);

	it('leaves out what is always hot and compares the rest with a usual day', () => {
		const week = readHeat(
			csv(
				...days.map((d) => line(50.45, 30.52, d)),
				...days.map((d, i) => line(48.85 + i, 2.35, d)),
				line(48.85, 2.35, days[2], 'low')
			)
		);
		expect(week).toHaveLength(14);
		const heat = usualHeat(week, 0);
		expect(heat.constant).toEqual(['50.25,30.5']);
		const found = summarizeHeat(
			readHeat(csv(line(50.45, 30.52, 'x'), line(48.85, 2.35, 'x'), line(48.86, 2.36, 'x'))),
			heat
		);
		expect(found.countries.FRA[0]).toBe(2);
		expect(found.countries.UKR).toBeUndefined();
		expect(found.cells).toEqual([[48.875, 2.375, 2, 6]]);
	});

	it('knows which country a point is in', () => {
		expect(countryAt(48.85, 2.35)).toBe('FRA');
		expect(countryAt(45.3, 34.3)).toBe('UKR');
		expect(countryAt(0, -30)).toBeNull();
	});
});

describe('aircraft', () => {
	const seen = { hex: 'ae1234', flight: 'RCH1 ', t: 'C17', alt_baro: 30000, lat: 50, lon: 10 };

	it('follows aircraft in the air for half a day', () => {
		const first = followAircraft(
			[],
			[
				seen,
				{ ...seen, hex: 'ae0001', t: 'TWR' },
				{ ...seen, hex: 'ae0002', alt_baro: 'ground' },
				{ ...seen, hex: 'a00003', t: 'C172' }
			],
			0
		);
		expect(first).toMatchObject([
			{ id: 'ae1234', role: 'Transport', code: 'USA', call: 'RCH1', track: [[0, 50, 10]] }
		]);
		const next = followAircraft(first, [{ ...seen, lat: 51 }], HOUR);
		expect(next[0].track).toEqual([
			[0, 50, 10],
			[HOUR, 51, 10]
		]);
		expect(followAircraft(next, [], 14 * HOUR)).toEqual([]);
	});
});

describe('official sources', () => {
	it('reads US advice, with Gaza apart from Israel', () => {
		const page = (Title: string, Category: string, Summary: string) => ({
			Title,
			Category: [Category],
			Summary,
			Link: 'https://travel.state.gov/x',
			Updated: '2026-12-11T00:00:00Z'
		});
		const found = readAdvisories([
			page('Israel - Level 3: Reconsider Travel', 'IS', '<p>Reconsider travel. More.</p>'),
			page('Gaza - Level 4: Do Not Travel', 'IS', '<p>Do not travel to&nbsp;Gaza  .</p>'),
			page('Worldwide Caution', 'XX', '')
		]);
		expect(found).toMatchObject({
			ISR: { level: 3, why: 'Reconsider travel.' },
			PSE: { level: 4, why: 'Do not travel to Gaza.' }
		});
		expect(Object.keys(found)).toHaveLength(2);
	});

	it('reads what a sanctions notice does', () => {
		const notice = (abstract: string) =>
			readNotice(
				{
					document_number: '1',
					publication_date: '2026-12-28',
					title: 'Notice of OFAC Sanctions Actions',
					type: 'Notice',
					abstract,
					html_url: 'https://www.federalregister.gov/d/1'
				},
				['USA', 'IRN']
			);
		expect(notice('persons that have been placed on the SDN List')).toMatchObject({
			action: 'added',
			countries: ['IRN']
		});
		expect(notice('persons who have been removed from the SDN List').action).toBe('removed');
	});

	it('counts deaths by month, once for each event', () => {
		const row = (id: string, date_start: string, country: string, adm_1: string, best: string) =>
			({
				id,
				date_start,
				country,
				adm_1,
				best,
				deaths_civilians: '1',
				where_prec: '1',
				where_coordinates: 'Town',
				latitude: '1',
				longitude: '2'
			}) as Record<string, string>;
		const found = countDeaths([
			row('1', '2026-10-09', 'Yemen (North Yemen)', '', '3'),
			row('2', '2026-11-09', 'Yemen (North Yemen)', '', '4'),
			row('2', '2026-11-09', 'Yemen (North Yemen)', '', '5'),
			row('3', '2026-11-10', 'Israel', 'Gaza Strip', '2')
		]);
		expect(found?.month).toBe('2026-11');
		expect(found?.countries).toEqual({ YEM: [1, 5, 1, 3], PSE: [1, 2, 1, 0] });
		expect(found?.places).toEqual([['Town', 'YEM', 1, 2, 7, 2]]);
	});

	it('reads quoted CSV fields', () => {
		expect(parseCsv('\uFEFFid,note\r\n1,"a, ""b""\nc"\r\n2,\r\n')).toEqual([
			{ id: '1', note: 'a, "b"\nc' },
			{ id: '2', note: '' }
		]);
	});

	it('reads outages', () => {
		const [found] = readOutages([
			{
				id: '7',
				startDate: '2026-12-01T00:00:00Z',
				endDate: null,
				description: null,
				linkedUrl: 'javascript:alert(1)',
				scope: null,
				locationsDetails: [{ name: 'Iraq' }, null],
				outage: { outageCause: 'GOVERNMENT_DIRECTED', outageType: 'NATIONWIDE' }
			}
		]);
		expect(found).toMatchObject({
			countries: ['IRQ'],
			cause: 'Government directed',
			scope: 'Nationwide',
			to: null,
			link: 'https://radar.cloudflare.com/outage-center'
		});
	});
});

describe('changes', () => {
	const fresh = (): ChangeState => ({ since: 0, levels: {}, uk: {}, us: {}, log: [] });
	const row = (level: number) => [{ code: 'KEN', level, reasons: ['Because'] } as CountryRow];

	it('writes down a watch level only once it has held', () => {
		const state = fresh();
		trackLevels(state, row(1), 0);
		trackLevels(state, row(2), HOUR);
		trackLevels(state, row(1), 2 * HOUR);
		trackLevels(state, row(2), 3 * HOUR);
		trackLevels(state, row(2), 5 * HOUR);
		expect(state.log).toEqual([]);
		trackLevels(state, row(2), 6 * HOUR);
		trackLevels(state, row(2), 9 * HOUR);
		expect(state.log).toMatchObject([
			{ countries: ['KEN'], time: 3 * HOUR, worse: true, detail: 'Because' }
		]);
	});

	it('compares travel advice with the last run, not with nothing', () => {
		const state = fresh();
		const us = (level: number) =>
			({ FRA: { level, why: 'Unrest.', updated: 5, link: '' } }) as Signals['advice'];
		const uk = (level: AdviceLevel) => ({ FRA: { slug: 'france', changed: '', level } });
		trackAdvice(state, uk(0), us(1), 0);
		expect(state.log).toEqual([]);
		trackAdvice(state, uk(3), us(2), 1);
		trackAdvice(state, {}, us(2), 2);
		expect(state.log.map((c) => c.title)).toEqual([
			'The UK raised its travel warning for France',
			'The US raised its travel warning for France'
		]);
	});

	it('finds when ships stop coming and when they return', () => {
		const ships = [...Array<number>(70).fill(50), ...Array<number>(10).fill(10)];
		const route = {
			id: 'c1',
			name: 'Strait',
			lat: 0,
			lon: 0,
			until: '2026-12-20',
			ships,
			tankers: [],
			yearAgo: 50,
			disruption: null
		};
		const found = shippingChanges([route]);
		expect(found).toHaveLength(1);
		expect(found[0]).toMatchObject({ worse: true, kind: 'shipping' });
		expect(found[0].title).toMatch(/^Ship traffic through the Strait fell by 3\d%$/);
	});

	it('finds jumps in reports of violence and the way back', () => {
		const daily = [...Array.from({ length: 40 }, (_, i) => 10 + (i % 3)), 90, 11, 10, 12];
		const start = Date.UTC(2026, 10, 1);
		const history: History = {
			days: daily.map((_, i) => new Date(start + i * 24 * HOUR).toISOString().slice(0, 10)),
			total: daily.map(() => 1000),
			conflict: { KEN: daily },
			protest: {},
			threat: {},
			pairs: []
		};
		expect(violence(history).map((c) => [c.title, c.worse])).toEqual([
			['Reports of violence in Kenya rose sharply', true],
			['Reports of violence in Kenya are back to usual', false]
		]);
	});
});
