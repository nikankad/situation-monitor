/** What the incident map can show, as marks of one shape for each layer. */

import type { EventPlace, PlaceKind, Signals } from '$lib/archive/types';
import { country } from './countries';
import { ago, count } from './derive';
import type { Disaster } from './disasters';
import { compareTraffic, isFarBelow, monthName, trafficOf } from './signs';

export const LAYERS = {
	violence: { name: 'Violence', color: '#ff6a45', shape: 'circle' },
	protest: { name: 'Protests', color: '#5b96d6', shape: 'circle' },
	threat: { name: 'Threats', color: '#d3a6ff', shape: 'ring' },
	deaths: { name: 'Deaths last month', color: '#eef1f6', shape: 'ring' },
	aircraft: { name: 'Military aircraft', color: '#eef1f6', shape: 'plane' },
	shipping: { name: 'Shipping routes', color: '#4fc3b5', shape: 'diamond' },
	heat: { name: 'Fires and heat', color: '#c08f2a', shape: 'square' },
	disaster: { name: 'Disasters', color: '#ffd76b', shape: 'triangle' },
	outage: { name: 'Internet outages', color: '#ff9ecb', shape: 'square' }
} as const;
export type Layer = keyof typeof LAYERS;

export interface Mark {
	id: string;
	layer: Layer;
	lat: number;
	lon: number;
	/** Radius in pixels on the whole map */
	size: number;
	title: string;
	/** Shown after the title in lists */
	value: string;
	lines: string[];
	link?: { href: string; text: string };
	code: string | null;
	/** Where it has been, oldest first: [lat, lon] */
	track?: Array<[number, number]>;
	/** A route with far fewer ships than usual */
	hollow?: boolean;
}

const EVENT_WORDS: Record<PlaceKind, string> = {
	violence: 'violence',
	protest: 'protests',
	threat: 'threats'
};
const area = (n: number, scale: number, max: number) => Math.min(max, 2 + Math.sqrt(n) * scale);
const safe = (href: string) => (/^https?:\/\//i.test(href) ? href : '');

export function eventMarks(places: EventPlace[]): Mark[] {
	return places.map((p) => ({
		id: `${p.kind}-${p.lat}-${p.lon}`,
		layer: p.kind,
		lat: p.lat,
		lon: p.lon,
		size: area(p.events, 1.25, 26),
		title: p.name,
		value: count(p.events),
		lines: [
			`${count(p.events)} ${p.events === 1 ? 'report' : 'reports'} of ${EVENT_WORDS[p.kind]} in 24 hours, the last ${ago(p.last)}`,
			`${count(p.articles)} ${p.articles === 1 ? 'article' : 'articles'}`
		],
		link: safe(p.link) ? { href: p.link, text: p.title ?? 'A report about this' } : undefined,
		code: p.code
	}));
}

export function disasterMarks(disasters: Disaster[]): Mark[] {
	return disasters
		.filter((d) => d.alert !== 'Green' || d.type === 'Tropical cyclone' || d.type === 'Volcano')
		.map((d) => ({
			id: `disaster-${d.id}`,
			layer: 'disaster',
			lat: d.lat,
			lon: d.lon,
			size: d.alert === 'Green' ? 5 : 8,
			title: d.title,
			value: `${d.alert} alert`,
			lines: [`${d.alert} alert, started ${ago(d.from)}`, d.detail].filter(Boolean),
			link: { href: d.url, text: 'GDACS report' },
			code: d.countries[0] ?? null
		}));
}

export function signalMarks(signals: Signals | null): Mark[] {
	if (!signals) return [];
	const { aircraft, shipping, fires, deaths, outages } = signals;
	return [
		...(deaths?.places ?? [])
			.filter((p) => p[4] > 0)
			.map(([name, code, lat, lon, killed, events], i): Mark => ({
				id: `deaths-${i}`,
				layer: 'deaths',
				lat,
				lon,
				size: area(killed, 1.1, 22),
				title: name,
				value: count(killed),
				lines: [
					`About ${count(killed)} killed in ${count(events)} ${events === 1 ? 'event' : 'events'} in ${monthName(deaths!.month)}`
				],
				link: { href: 'https://ucdp.uu.se/', text: 'Uppsala Conflict Data Program' },
				code
			})),
		...aircraft.map((a): Mark => {
			const [time, lat, lon] = a.track.at(-1)!;
			return {
				id: `aircraft-${a.id}`,
				layer: 'aircraft',
				lat,
				lon,
				size: 6,
				title: a.call || a.type,
				value: a.role === 'Other' ? a.type : a.role,
				lines: [
					[a.role === 'Other' ? '' : a.role, a.type, country(a.code)?.name ?? '']
						.filter(Boolean)
						.join(', '),
					`${a.altitude ? `${count(a.altitude)} feet, ` : ''}seen ${ago(time)}`
				],
				link: { href: `https://globe.adsb.lol/?icao=${a.id}`, text: 'Follow it on adsb.lol' },
				code: a.code,
				track: a.track.map((t) => [t[1], t[2]])
			};
		}),
		...shipping.map((r): Mark => {
			const traffic = trafficOf(r);
			const { week } = traffic;
			return {
				id: `route-${r.id}`,
				layer: 'shipping',
				lat: r.lat,
				lon: r.lon,
				size: area(week, 0.5, 9) + 1,
				title: r.name,
				value: `${week.toFixed(0)} a day`,
				lines: [
					`${week.toFixed(0)} ships a day in the week to ${r.until}`,
					compareTraffic(traffic),
					...(r.disruption ? [r.disruption.text] : [])
				],
				link: { href: 'https://portwatch.imf.org/', text: 'IMF PortWatch' },
				code: null,
				hollow: isFarBelow(traffic)
			};
		}),
		...(fires?.cells ?? []).map(([lat, lon, n, megawatts]): Mark => ({
			id: `heat-${lat}-${lon}`,
			layer: 'heat',
			lat,
			lon,
			size: Math.min(4, 1.2 + Math.log10(n * (megawatts + 1)) * 0.6),
			title: 'Heat seen by satellite',
			value: `${n} spots`,
			lines: [
				`${n} hot ${n === 1 ? 'spot' : 'spots'} in 24 hours, the strongest ${megawatts} megawatts`,
				'Usually a farm or forest fire. It can also be an explosion or a burning building.'
			],
			link: {
				href: `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${lon},${lat},10z`,
				text: 'See it on NASA’s map'
			},
			code: null
		})),
		...(outages ?? [])
			.filter((o) => !o.to)
			.flatMap((o) =>
				o.countries.flatMap((code): Mark[] => {
					const c = country(code);
					if (!c) return [];
					return [
						{
							id: `outage-${o.id}-${code}`,
							layer: 'outage',
							lat: c.lat,
							lon: c.lon,
							size: 7,
							title: `Internet outage in ${c.name}`,
							value: o.cause,
							lines: [`Since ${ago(o.from)}`, o.scope].filter(Boolean),
							link: { href: o.link, text: 'Cloudflare Radar' },
							code
						}
					];
				})
			)
	];
}
