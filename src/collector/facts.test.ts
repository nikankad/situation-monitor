import { describe, expect, it, vi } from 'vitest';
import { fetchFacts, INDICATORS, type BankRow } from './facts';

const row = (value: number | null): BankRow => ({ countryiso3code: 'FRA', date: '2025', value });

describe('World Bank figures', () => {
	it('keeps the last value of a figure that could not be read', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const json = async <T>(url: string): Promise<T> => {
			if (url.includes(INDICATORS.gdp)) throw new Error('HTTP 502');
			return [{}, [row(url.includes(INDICATORS.population) ? 68_123_456 : null)]] as T;
		};
		const facts = await fetchFacts({ FRA: { gdp: [3e12, 2024] } }, json);
		expect(facts.FRA).toEqual({ gdp: [3e12, 2024], population: [68_120_000, 2025] });
	});

	it('fails when nothing answers, so that the old copy keeps its date', async () => {
		const json = () => Promise.reject(new Error('HTTP 502'));
		await expect(fetchFacts({}, json)).rejects.toThrow('No figures');
	});
});
