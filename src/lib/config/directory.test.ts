import { describe, expect, it } from 'vitest';
import { FIPS } from '$lib/archive/fips';
import { country } from '$lib/monitor/countries';
import { DIRECTORY, outletAt, outletNamed } from './directory';
import { OUTLETS } from './outlets';
import source from './outlets.ts?raw';

describe('directory', () => {
	it('names real countries', () => {
		const homes = [...DIRECTORY.values()].map((o) => o.home).filter(Boolean);
		expect(homes.filter((code) => !country(code))).toEqual([]);
	});

	it('uses the names the live stream uses, so an outlet counts once', () => {
		const accounts = [...source.matchAll(/'did:plc:\w+': (['"])(.+?)\1, \/\/ (\S+)/g)];
		expect(accounts.length).toBeGreaterThan(OUTLETS.size * 0.9);
		const differing = accounts
			.map(([, , name, domain]) => ({ name, domain, listed: outletAt(domain)?.name }))
			.filter((a) => a.listed && a.listed !== a.name);
		expect(differing).toEqual([]);
	});

	it('finds an outlet by any address under its own', () => {
		expect(outletAt('edition.cnn.com')?.name).toBe('CNN');
		expect(outletAt('notcnn.com')).toBeUndefined();
		expect(outletNamed('TASS')).toMatchObject({ home: 'RUS', state: true });
		expect(outletNamed('example.org')).toBeUndefined();
	});
});

describe('FIPS codes', () => {
	it('map to countries the site knows', () => {
		const unknown = [...FIPS.values()].filter((code) => !country(code));
		expect(unknown).toEqual([]);
	});
});
