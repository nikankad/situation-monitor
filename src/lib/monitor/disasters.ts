/** Natural disasters from GDACS, the UN and European Commission alert system. Open to browsers. */

const GDACS_URL = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP';

const TYPES = {
	EQ: 'Earthquake',
	TC: 'Tropical cyclone',
	FL: 'Flood',
	VO: 'Volcano',
	DR: 'Drought',
	WF: 'Wildfire'
} as const;

export type AlertColor = 'Green' | 'Orange' | 'Red';

export interface Disaster {
	id: string;
	type: string;
	title: string;
	/** GDACS's estimate of how much help the countries hit will need */
	alert: AlertColor;
	detail: string;
	/** Country codes */
	countries: string[];
	lat: number;
	lon: number;
	from: number;
	updated: number;
	url: string;
}

interface GdacsFeature {
	geometry: { type: string; coordinates: [number, number] };
	properties: {
		eventtype: string;
		eventid: number;
		name: string;
		alertlevel: string;
		iscurrent: string;
		fromdate: string;
		datemodified: string;
		iso3?: string;
		url?: { report?: string };
		affectedcountries?: Array<{ iso3?: string }>;
		severitydata?: { severitytext?: string };
	};
}

const RANK: Record<AlertColor, number> = { Red: 2, Orange: 1, Green: 0 };
const isColor = (text: string): text is AlertColor => text in RANK;
/** GDACS times are UTC but don't say so. */
const utc = (text: string) => Date.parse(`${text}Z`);

/** Current events, most serious first. */
export function parseGdacs(data: { features?: GdacsFeature[] }): Disaster[] {
	const events = new Map<string, Disaster>();
	for (const { geometry, properties: p } of data.features ?? []) {
		const type = TYPES[p.eventtype as keyof typeof TYPES];
		if (!type || p.iscurrent !== 'true' || geometry.type !== 'Point' || !isColor(p.alertlevel)) {
			continue;
		}
		const id = `${p.eventtype}${p.eventid}`;
		const affected = (p.affectedcountries ?? []).map((c) => c.iso3 ?? '');
		events.set(id, {
			id,
			type,
			title: p.name,
			alert: p.alertlevel,
			detail: p.severitydata?.severitytext?.trim() ?? '',
			countries: [...new Set([p.iso3 ?? '', ...affected])].filter((c) => c.length === 3),
			lon: geometry.coordinates[0],
			lat: geometry.coordinates[1],
			from: utc(p.fromdate),
			updated: utc(p.datemodified),
			url: p.url?.report ?? 'https://www.gdacs.org'
		});
	}
	return [...events.values()].sort((a, b) => RANK[b.alert] - RANK[a.alert] || b.from - a.from);
}

export async function fetchDisasters(): Promise<Disaster[]> {
	const response = await fetch(GDACS_URL);
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return parseGdacs(await response.json());
}
