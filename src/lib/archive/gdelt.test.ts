import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
	countEvents,
	decodeEntities,
	mergePlaces,
	noCounts,
	parseArticles,
	parseStamp,
	placesIn,
	stampOf,
	sumCounts
} from './gdelt';
import { unzip } from './unzip';

function article(fields: Partial<Record<number, string>>): string {
	const row = Array.from({ length: 27 }, () => '');
	const defaults = {
		1: '20261227211500',
		3: 'www.example.com',
		4: 'https://www.example.com/a',
		9: '1#Italy#IT#IT#42.8#12.8#IT;4#Rome, Lazio, Italy#IT#IT07#41.9#12.5#-1;1#France#FR#FR#46#2#FR',
		15: '-4.5,1,2,3'
	};
	for (const [i, value] of Object.entries({ ...defaults, ...fields })) row[Number(i)] = value ?? '';
	return row.join('\t');
}

describe('parseArticles', () => {
	it('reads an English article', () => {
		const file = article({
			7: 'KILL;ARMEDCONFLICT;TAX',
			26: '<PAGE_PRECISEPUBTIMESTAMP>20261227200000</PAGE_PRECISEPUBTIMESTAMP><PAGE_TITLE>Talks &amp; truce  &#x2019;hold&#x2019;</PAGE_TITLE>'
		});
		expect(parseArticles(file)).toEqual([
			{
				title: 'Talks & truce ’hold’',
				link: 'https://www.example.com/a',
				domain: 'example.com',
				time: Date.UTC(2026, 11, 27, 20),
				language: 'eng',
				countries: ['ITA', 'FRA'],
				conflict: true,
				tone: -4.5
			}
		]);
	});

	it('keeps translated articles for counting, without their headline', () => {
		const [found] = parseArticles(
			article({ 25: 'srclc:spa;eng:Moses', 26: '<PAGE_TITLE>Hola</PAGE_TITLE>' })
		);
		expect(found).toMatchObject({ title: null, language: 'spa' });
	});

	it('leaves out old articles, links that are not web pages and broken rows', () => {
		const old = '<PAGE_PRECISEPUBTIMESTAMP>20261220000000</PAGE_PRECISEPUBTIMESTAMP>';
		const file = [article({ 26: old }), article({ 4: 'javascript:alert(1)' }), 'broken\trow'];
		expect(parseArticles(file.join('\n'))).toEqual([]);
	});

	it('never dates an article after it was seen', () => {
		const later = '<PAGE_PRECISEPUBTIMESTAMP>20261229000000</PAGE_PRECISEPUBTIMESTAMP>';
		expect(parseArticles(article({ 26: later }))[0].time).toBe(Date.UTC(2026, 11, 27, 21, 15));
	});
});

describe('countEvents', () => {
	const event = (columns: number, day: string, kind: string, a = '', b = '', place = 'UP') => {
		const row = Array.from({ length: columns }, () => '');
		row[1] = day;
		row[7] = a;
		row[17] = b;
		row[28] = kind;
		row[columns === 61 ? 53 : 51] = place;
		return row.join('\t');
	};

	it('counts violence, protests and hostile acts in both table layouts', () => {
		const file = [
			event(58, '20261226', '19', 'RUS', 'UKR'),
			event(61, '20261226', '20', 'UKR', 'RUS'),
			event(58, '20261226', '14', 'FRA', '', 'FR'),
			event(58, '20261226', '17', 'USA', 'CHN', 'US'),
			event(58, '20261226', '04', 'USA', 'CHN', 'US'),
			event(58, '20251226', '19', 'RUS', 'UKR')
		].join('\n');
		expect(countEvents(file, noCounts(), '20261226')).toEqual({
			total: 5,
			conflict: { UKR: 2 },
			protest: { FRA: 1 },
			threat: {},
			pairs: { 'RUS-UKR': 2, 'CHN-USA': 1 }
		});
	});
});

describe('places', () => {
	const LINK = 'https://example.com/a';
	const at = (name: string, fips: string, lat: number, lon: number, kind: string, type = '4') => {
		const row = Array.from({ length: 61 }, () => '');
		Object.assign(row, { 1: '20261227', 28: kind, 33: '3', 60: LINK });
		Object.assign(row, { 51: type, 52: name, 53: fips, 56: String(lat), 57: String(lon) });
		return row.join('\t');
	};
	const file = [
		at('Gaza, Israel (general), Israel', 'IS', 31.5, 34.4667, '19'),
		at('Gaza, Israel (general), Israel', 'IS', 31.5, 34.4667, '18'),
		at('Tel Aviv, Tel Aviv, Israel', 'IS', 32.0667, 34.7667, '14'),
		at('Havana, Ciudad De La Habana, Cuba', 'CU', 23.13, -82.36, '13'),
		at('Israel', 'IS', 31.5, 34.75, '19', '1')
	].join('\n');

	it('puts Gaza in the Palestinian territories, and only cities on the map', () => {
		expect(countEvents(file, noCounts())).toMatchObject({
			conflict: { PSE: 2, ISR: 1 },
			protest: { ISR: 1 },
			threat: { CUB: 1 }
		});
		const places = placesIn(file, 7, new Map([[LINK, 'Strikes hit Gaza']]));
		expect(places.map((p) => [p.name, p.code, p.kind, p.events, p.title])).toEqual([
			['Gaza', 'PSE', 'violence', 2, 'Strikes hit Gaza'],
			['Tel Aviv', 'ISR', 'protest', 1, undefined],
			['Havana', 'CUB', 'threat', 1, undefined]
		]);
	});

	it('adds up quarters of an hour', () => {
		const [one] = placesIn(file, 1);
		const [two] = placesIn(file, 2);
		expect(mergePlaces([one, two])).toMatchObject([{ events: 4, articles: 12, last: 2 }]);
		const counts = countEvents(file, noCounts());
		expect(sumCounts([counts, counts])).toMatchObject({ total: 10, conflict: { PSE: 4 } });
	});
});

describe('helpers', () => {
	it('reads and writes time stamps', () => {
		expect(stampOf(parseStamp('20261227211500'))).toBe('20261227211500');
		expect(parseStamp('soon')).toBeNaN();
	});

	it('leaves unknown entities alone', () => {
		expect(decodeEntities('A &madeup; B &#39;C&#39;')).toBe("A &madeup; B 'C'");
	});

	it('unzips a file whose header leaves out the sizes', async () => {
		const name = Buffer.from('a.csv');
		const body = deflateRawSync(Buffer.from('hello\tworld'));
		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(8, 8);
		local.writeUInt16LE(name.length, 26);
		const central = Buffer.alloc(46);
		central.writeUInt32LE(0x02014b50, 0);
		central.writeUInt16LE(8, 10);
		central.writeUInt32LE(body.length, 20);
		const end = Buffer.alloc(22);
		end.writeUInt32LE(0x06054b50, 0);
		end.writeUInt32LE(30 + name.length + body.length, 16);
		expect(await unzip(Buffer.concat([local, name, body, central, end]))).toBe('hello\tworld');
		await expect(unzip(Buffer.from('not a zip'))).rejects.toThrow();
	});
});
