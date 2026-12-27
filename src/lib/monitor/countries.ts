import advice from './data/advice.json';
import facts from './data/countries.json';
import { COUNTRY_NAMES } from './names';

export type FactKey =
	'population' | 'gdp' | 'growth' | 'inflation' | 'military' | 'militaryShare' | 'refugees';

export interface Country {
	/** ISO 3166 alpha-3, for example "UKR" */
	code: string;
	/** Id of the shape in world-atlas, or null where it has none */
	numeric: number | null;
	name: string;
	capital: string;
	lat: number;
	lon: number;
	region: string;
	/** World Bank value and the year it describes */
	facts: Partial<Record<FactKey, [number, number]>>;
	/** Page name on GOV.UK travel advice */
	adviceSlug?: string;
}

/** Countries whose first entry in names.ts isn't the name to show. */
const DISPLAY: Record<string, string> = {
	BIH: 'Bosnia and Herzegovina',
	GEO: 'Georgia',
	PSE: 'Palestinian territories',
	VAT: 'Vatican City'
};

const REGIONS: Record<string, string> = {
	'East Asia & Pacific': 'Asia-Pacific',
	'Europe & Central Asia': 'Europe and Central Asia',
	'Latin America & Caribbean': 'Latin America and Caribbean',
	'Middle East, North Africa, Afghanistan & Pakistan': 'Middle East and North Africa',
	'Middle East & North Africa': 'Middle East and North Africa',
	'North America': 'North America',
	'South Asia': 'South Asia',
	'Sub-Saharan Africa': 'Sub-Saharan Africa'
};

const slugs = advice.levels as Record<string, { slug: string } | undefined>;

export const COUNTRIES: Country[] = (facts as unknown as Array<Omit<Country, 'name'>>).map((c) => ({
	...c,
	name: DISPLAY[c.code] ?? COUNTRY_NAMES[c.code].split('|')[0],
	region: REGIONS[c.region] ?? c.region,
	adviceSlug: slugs[c.code]?.slug
}));

const byCode = new Map(COUNTRIES.map((c) => [c.code, c]));
const byNumeric = new Map(COUNTRIES.map((c) => [c.numeric, c]));

export function country(code: string | null | undefined): Country | undefined {
	return code ? byCode.get(code) : undefined;
}

/** Country for a world-atlas shape. Kosovo and Somaliland have no numeric id there, only a name. */
export function countryForShape(
	id: string | number | undefined,
	name?: string
): Country | undefined {
	if (id !== undefined) return byNumeric.get(Number(id));
	if (name === 'Kosovo') return byCode.get('XKX');
	if (name === 'Somaliland') return byCode.get('SOM');
	return undefined;
}

/** Phrases that contain a country's name but aren't about it. */
const NOT_COUNTRIES = [
	'New Mexico',
	'Indian Ocean',
	'New England',
	'Latin America',
	'South America',
	'North America',
	'Central America',
	'South American',
	'Latin American',
	'North American',
	'Central American',
	'African American',
	'Native American',
	'Jim Jordan',
	'Michael Jordan',
	'Michael B Jordan',
	'Air Jordan',
	'Paris Agreement',
	'Paris Hilton',
	'Geneva Convention',
	'French Open',
	'US Open',
	'Australian Open',
	'Dutch oven',
	'Guinea pig',
	'Al Jazeera'
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const codeByName = new Map<string, string | null>([
	...NOT_COUNTRIES.map((n): [string, null] => [n, null]),
	// An Iraqi group, not the Lebanese one
	['Kataib Hezbollah', 'IRQ'],
	["Kata'ib Hezbollah", 'IRQ']
]);
for (const [code, names] of Object.entries(COUNTRY_NAMES)) {
	for (const name of names.split('|')) codeByName.set(name, code);
}
// Longest first, so "South Sudan" isn't read as "Sudan"
const NAME_PATTERN = new RegExp(
	`(?<![\\p{L}\\p{N}])(${[...codeByName.keys()]
		.sort((a, b) => b.length - a.length)
		.map(escape)
		.join('|')})(?![\\p{L}\\p{N}])`,
	'gu'
);

/** Codes of the countries a headline mentions, in the order it mentions them. */
export function findCountries(text: string): string[] {
	const codes = new Set<string>();
	for (const [name] of text.matchAll(NAME_PATTERN)) {
		const code = codeByName.get(name);
		if (code) codes.add(code);
	}
	// India's Congress party, and a group that also fights in Chad, Niger and Cameroon
	if (codes.has('IND') && !/\b(US|U\.S\.|America|American|Trump|Washington)\b/.test(text)) {
		codes.delete('USA');
	}
	if (codes.size > 1 && !/\bNigerian?s?\b/.test(text) && text.includes('Boko Haram')) {
		codes.delete('NGA');
	}
	return [...codes];
}
