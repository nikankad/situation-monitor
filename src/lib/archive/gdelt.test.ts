import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unzip } from '../../collector/zip';
import { countEvents, decodeEntities, noCounts, parseArticles, parseStamp, stampOf } from './gdelt';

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
			pairs: { 'RUS-UKR': 2, 'CHN-USA': 1 }
		});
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

	it('unzips a file whose header leaves out the sizes', () => {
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
		expect(unzip(Buffer.concat([local, name, body, central, end]))).toBe('hello\tworld');
		expect(() => unzip(Buffer.from('not a zip'))).toThrow();
	});
});
