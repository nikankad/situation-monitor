import { describe, expect, it } from 'vitest';
import { COUNTRIES, country, countryForShape, findCountries } from './countries';

describe('findCountries', () => {
	it.each([
		['Russia resumes strikes across Ukraine after ceasefire ends', ['RUS', 'UKR']],
		['South Sudan and Sudan agree oil deal', ['SSD', 'SDN']],
		['Nigerian troops cross into Niger', ['NGA', 'NER']],
		['Kim warns Seoul as North Korea fires missile', ['KOR', 'PRK']],
		['China urges U.S. to wait', ['CHN', 'USA']],
		['Iraq tightens security as Kataib Hezbollah warns people', ['IRQ']],
		['Papua New Guinea landslide kills dozens', ['PNG']],
		['DR Congo’s army retakes town', ['COD']]
	])('%s', (title, codes) => {
		expect(findCountries(title)).toEqual(codes);
	});

	it.each([
		'Best turkey recipes for Christmas',
		'How to polish silver',
		'Tell us what you think',
		'Indiana governor signs bill',
		'Fishing in the Indian Ocean',
		'New Mexico wildfire spreads',
		'Al Jazeera wins award'
	])('finds no country in "%s"', (title) => {
		expect(findCountries(title)).toEqual([]);
	});
});

describe('country data', () => {
	it('has a location, region and capital for every country', () => {
		expect(COUNTRIES.length).toBeGreaterThan(185);
		for (const c of COUNTRIES) {
			expect(Math.abs(c.lat), c.code).toBeLessThanOrEqual(90);
			expect(c.name && c.region && c.capital, c.code).toBeTruthy();
		}
	});

	it('finds the country of a map shape', () => {
		expect(countryForShape('804')?.code).toBe('UKR');
		expect(countryForShape('004')?.code).toBe('AFG');
		expect(countryForShape(undefined, 'Kosovo')?.code).toBe('XKX');
		expect(country('GEO')?.name).toBe('Georgia');
	});
});
