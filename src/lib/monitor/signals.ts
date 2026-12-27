/** Earthquakes, disease outbreaks and software under attack. All three are open to browsers. */

import { country, findCountries } from './countries';

const QUAKES = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson';
const OUTBREAKS =
	'https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=20' +
	'&$select=Title,OverrideTitle,PublicationDate,UrlName';
const OUTBREAK_PAGE = 'https://www.who.int/emergencies/disease-outbreak-news/item/';
const EXPLOITED =
	'https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json';
const MAX_EXPLOITED = 25;

export interface Quake {
	id: string;
	magnitude: number;
	place: string;
	time: number;
	lat: number;
	lon: number;
	depth: number;
	tsunami: boolean;
	url: string;
}

export interface Outbreak {
	id: string;
	disease: string;
	/** As WHO words it, which can be "Global" or a region */
	where: string;
	countries: string[];
	time: number;
	url: string;
}

export interface Exploited {
	id: string;
	product: string;
	what: string;
	added: number;
	ransomware: boolean;
	url: string;
}

interface QuakeFeed {
	features: Array<{
		id: string;
		properties: { mag: number; place: string | null; time: number; tsunami: number; url: string };
		geometry: { coordinates: [number, number, number] };
	}>;
}

interface OutbreakList {
	value: Array<{
		Title: string;
		OverrideTitle: string | null;
		PublicationDate: string;
		UrlName: string;
	}>;
}

interface ExploitedList {
	vulnerabilities: Array<{
		cveID: string;
		vendorProject: string;
		product: string;
		vulnerabilityName: string;
		dateAdded: string;
		knownRansomwareCampaignUse?: string;
	}>;
}

async function getJson<T>(url: string): Promise<T> {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response.json() as Promise<T>;
}

/** Newest first. */
export function parseQuakes(data: QuakeFeed): Quake[] {
	return data.features
		.map(({ id, properties: p, geometry }) => ({
			id,
			magnitude: p.mag,
			place: p.place ?? 'Unnamed place',
			time: p.time,
			lon: geometry.coordinates[0],
			lat: geometry.coordinates[1],
			depth: geometry.coordinates[2],
			tsunami: p.tsunami === 1,
			url: p.url
		}))
		.sort((a, b) => b.time - a.time);
}

/** WHO titles read "Disease - Place", with every kind of dash and spacing. */
export function parseOutbreaks(data: OutbreakList): Outbreak[] {
	return data.value.map((o) => {
		const title = (o.OverrideTitle || o.Title).replace(/\s+/g, ' ').trim();
		const countries = findCountries(title);
		const cut = title.match(/^(.*\S)\s*(?:\s[-–—]|[-–—]\s|,\s|[-–—](?=\p{Lu}))\s*(\p{Lu}.*)$/u);
		return {
			id: o.UrlName,
			disease: cut?.[1] ?? title,
			where: countries.length === 1 ? country(countries[0])!.name : (cut?.[2] ?? ''),
			countries,
			time: Date.parse(o.PublicationDate),
			url: OUTBREAK_PAGE + o.UrlName
		};
	});
}

export function parseExploited(data: ExploitedList): Exploited[] {
	return data.vulnerabilities
		.map((v) => {
			// Some products already start with their maker's name
			const product = v.product.startsWith(v.vendorProject)
				? v.product
				: `${v.vendorProject} ${v.product}`;
			return {
				id: v.cveID,
				product,
				what: v.vulnerabilityName.replace(`${product} `, '').replace(/ Vulnerability$/, ''),
				added: Date.parse(v.dateAdded),
				ransomware: v.knownRansomwareCampaignUse === 'Known',
				url: `https://nvd.nist.gov/vuln/detail/${v.cveID}`
			};
		})
		.sort((a, b) => b.added - a.added)
		.slice(0, MAX_EXPLOITED);
}

export const fetchQuakes = () => getJson<QuakeFeed>(QUAKES).then(parseQuakes);
export const fetchOutbreaks = () => getJson<OutbreakList>(OUTBREAKS).then(parseOutbreaks);
export const fetchExploited = () => getJson<ExploitedList>(EXPLOITED).then(parseExploited);
