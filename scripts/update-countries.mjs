/**
 * Saves the slow-changing country data the monitor ships with:
 *   src/lib/monitor/data/countries.json  codes, location and World Bank figures
 *   src/lib/monitor/data/advice.json     UK travel advice levels
 *
 * Run with: node scripts/update-countries.mjs
 * The site itself fetches any travel advice that changed after this snapshot.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import iso from 'i18n-iso-countries';

const OUT = new URL('../src/lib/monitor/data/', import.meta.url);
const NAMES = readFileSync(new URL('../src/lib/monitor/names.ts', import.meta.url), 'utf8');
const codes = [...NAMES.matchAll(/^\t([A-Z]{3}): /gm)].map((m) => m[1]);

const INDICATORS = {
	population: 'SP.POP.TOTL',
	gdp: 'NY.GDP.MKTP.CD',
	growth: 'NY.GDP.MKTP.KD.ZG',
	inflation: 'FP.CPI.TOTL.ZG',
	military: 'MS.MIL.XPND.CD',
	militaryShare: 'MS.MIL.XPND.GD.ZS',
	refugees: 'SM.POP.RHCR.EO'
};

/** Fills or corrects World Bank entries. Coordinates are the capital's. */
const EXTRA = {
	TWN: { capital: 'Taipei', lat: 25.03, lon: 121.56, region: 'East Asia & Pacific' },
	VAT: { capital: 'Vatican City', lat: 41.9, lon: 12.45, region: 'Europe & Central Asia' },
	ESH: { capital: 'Laayoune', lat: 27.15, lon: -13.2, region: 'Middle East & North Africa' },
	PSE: { capital: 'Ramallah', lat: 31.5, lon: 34.47 },
	UKR: { capital: 'Kyiv' },
	ISR: { capital: 'Jerusalem', lat: 31.77, lon: 35.21 }
};

async function json(url) {
	for (let attempt = 0; ; attempt++) {
		const response = await fetch(url).catch(() => null);
		if (response?.ok) return response.json();
		if (response?.status === 404 || attempt === 3) {
			throw new Error(`${response?.status ?? 'network error'} ${url}`);
		}
		await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
	}
}

async function countries() {
	const [, list] = await json('https://api.worldbank.org/v2/country?format=json&per_page=400');
	const bank = new Map(list.map((c) => [c.id, c]));
	const facts = {};
	for (const [key, id] of Object.entries(INDICATORS)) {
		try {
			const [, rows] = await json(
				`https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&per_page=400&mrnev=1`
			);
			for (const row of rows ?? []) {
				(facts[row.countryiso3code] ??= {})[key] = [
					Number(row.value.toPrecision(4)),
					Number(row.date)
				];
			}
			console.log(key, rows?.length ?? 0);
		} catch (error) {
			console.log(`${key} skipped: ${error.message}`);
		}
	}
	return codes.map((code) => {
		const b = bank.get(code);
		const place = {
			capital: b?.capitalCity,
			lat: Number(b?.latitude),
			lon: Number(b?.longitude),
			region: b?.region.value.trim(),
			...EXTRA[code]
		};
		if (!place.lat) throw new Error(`No location for ${code}`);
		const numeric = code === 'XKX' ? null : Number(iso.alpha3ToNumeric(code));
		return { code, numeric, ...place, facts: facts[code] ?? {} };
	});
}

/** Travel advice names that differ from names.ts */
const ADVICE_CODES = { congo: 'COG', 'cote-d-ivoire': 'CIV', georgia: 'GEO', myanmar: 'MMR' };

/** Country code for a travel advice page, or undefined for small territories the monitor skips. */
function codeFor({ name, slug }) {
	if (ADVICE_CODES[slug]) return ADVICE_CODES[slug];
	const plain = name.replace(/^The /, '');
	return [...NAMES.matchAll(/^\t([A-Z]{3}): ['"](.*)['"],?$/gm)].find((m) =>
		m[2].split('|').includes(plain)
	)?.[1];
}

async function advice() {
	const index = await json('https://www.gov.uk/api/content/foreign-travel-advice');
	const pages = index.links.children;
	const levels = {};
	const queue = [...pages];
	await Promise.all(
		Array.from({ length: 4 }, async () => {
			for (let page; (page = queue.shift());) {
				const { details } = await json(page.api_url);
				const code = codeFor(details.country);
				if (code) levels[code] = { slug: details.country.slug, status: details.alert_status };
			}
		})
	);
	const taken = pages
		.map((p) => p.public_updated_at)
		.sort()
		.at(-1);
	return { taken, levels: Object.fromEntries(Object.entries(levels).sort()) };
}

mkdirSync(OUT, { recursive: true });
const save = (name, data) =>
	writeFileSync(new URL(name, OUT), JSON.stringify(data, null, '\t') + '\n');
await Promise.all([
	countries().then((data) => save('countries.json', data)),
	advice().then((data) => save('advice.json', data))
]);
