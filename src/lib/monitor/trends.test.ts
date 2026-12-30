import { describe, expect, it } from 'vitest';
import { countryPairs, risingNames, topicRows } from './trends';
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

describe('topicRows', () => {
	const truce = [
		at(1, 'Envoys praise Geneva Accord as truce holds'),
		at(2, 'What the Geneva Accord means for farmers'),
		at(3, 'Rebels say the Geneva Accord is dead'),
		at(8, 'Rival leaders sign the Geneva Accord at last')
	];

	it('finds topics in the headlines, with nothing to look for', () => {
		const [topic, ...rest] = topicRows(truce, NOW);
		expect(rest).toEqual([]);
		expect(topic).toMatchObject({ name: 'Geneva Accord', recent: 3, previous: 1 });
		expect(topic.items).toHaveLength(4);
		expect(topicRows([], NOW)).toEqual([]);
	});

	it('lists one topic for names that come together', () => {
		const news = [1, 2, 3, 4].map((h) =>
			at(h, `Judge jails Jane Example over Acme fraud, day ${h}`)
		);
		expect(topicRows([...truce, ...news], NOW)).toHaveLength(2);
	});

	it('leaves out half a name whose other half stands for a country', () => {
		const news = [
			at(1, 'Senators question President Donald Trump over tariffs'),
			at(2, 'What President Donald Trump said about the tariffs'),
			at(3, 'Allies press President Donald Trump for answers')
		];
		expect(topicRows(news, NOW)).toEqual([]);
	});

	it('leaves countries and their parts to the country lists', () => {
		const news = [
			at(1, 'Fire in Hong Kong tower kills dozens'),
			at(2, 'Mourning in Hong Kong after tower fire'),
			at(3, 'Why the Hong Kong fire spread so fast')
		];
		expect(topicRows(news, NOW)).toEqual([]);
	});

	it('keeps a name with “of” together', () => {
		const news = [
			at(1, 'Tankers avoid the Strait of Hormuz again'),
			at(2, 'Ships return to Strait of Hormuz after warning'),
			at(3, 'Insurers raise prices for Strait of Hormuz trips')
		];
		expect(topicRows(news, NOW).map((t) => t.name)).toEqual(['Strait of Hormuz']);
	});

	it('leaves GDELT articles out of hourly counts but keeps their outlets', () => {
		const found = { ...at(2, 'Geneva Accord faces first test', 'Late'), id: 'gdelt-1' };
		const [topic] = topicRows([...truce, found], NOW);
		expect(topic.recent).toBe(3);
		expect(topic.sources).toContain('Late');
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
