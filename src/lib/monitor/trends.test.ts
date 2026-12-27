import { describe, expect, it } from 'vitest';
import { countryPairs, risingNames } from './trends';
import type { StoryItem } from './types';

const NOW = Date.UTC(2026, 11, 27, 20);
const HOUR = 60 * 60 * 1000;
let id = 0;
const at = (hoursAgo: number, title: string, source = `Outlet ${id}`): StoryItem => ({
	id: `sky-${id++}`,
	title,
	link: '',
	timestamp: NOW - hoursAgo * HOUR,
	source,
	category: 'politics'
});
const usual = Array.from({ length: 18 }, (_, i) =>
	at(7 + (i % 16), 'Markets wait as Trump speaks again')
);
const recent = Array.from({ length: 6 }, (_, i) =>
	at(i + 0.5, 'Officials wait while Trump speaks again')
);

describe('risingNames', () => {
	it('finds a name that wasn’t there before, in full', () => {
		const news = [
			at(1, 'Strike in Beirut kills commander Naim Qassem, officials say'),
			at(2, 'Mourners gather for Naim Qassem in the capital'),
			at(3, 'What the death of Naim Qassem means for the region')
		];
		const names = risingNames([...usual, ...recent, ...news], NOW).map((r) => r.name);
		expect(names).toContain('Naim Qassem');
		expect(names).not.toContain('Qassem');
		expect(names).not.toContain('Trump');
	});

	it('ignores ordinary words and names only one outlet uses', () => {
		const news = [1, 2, 3].flatMap((h) => [
			at(h, 'Court sets record penalty for the bank'),
			at(h, 'Our interview with Jane Example about her book', 'One outlet')
		]);
		expect(risingNames([...usual, ...recent, ...news], NOW)).toEqual([]);
	});

	it('does not take part of a name for a name', () => {
		const news = [
			at(1, 'Agents say Secret Service failed to act in time'),
			at(2, 'Director of the Secret Service resigns over breach'),
			at(3, 'Files reveal secret talks between generals')
		];
		const names = risingNames([...usual, ...recent, ...news], NOW).map((r) => r.name);
		expect(names).not.toContain('Secret');
	});

	it('says nothing without earlier headlines to compare with', () => {
		expect(risingNames(recent, NOW)).toEqual([]);
	});
});

describe('countryPairs', () => {
	it('counts stories for each pair, in either order', () => {
		const pairs = countryPairs([
			{ countries: ['RUS', 'UKR'], serious: true },
			{ countries: ['UKR', 'RUS'], serious: false },
			{ countries: ['USA', 'CUB'], serious: true },
			{ countries: ['FRA'], serious: true },
			{ countries: ['A', 'B', 'C', 'D', 'E'], serious: true }
		]);
		expect(pairs).toEqual([
			{ a: 'RUS', b: 'UKR', stories: 2, serious: 1 },
			{ a: 'CUB', b: 'USA', stories: 1, serious: 1 }
		]);
	});
});
