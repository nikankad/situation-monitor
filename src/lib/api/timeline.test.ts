import { describe, expect, it } from 'vitest';
import { parseTimeline } from './timeline';

describe('parseTimeline', () => {
	it('reads a GDELT response', () => {
		// Trimmed from a real response
		const body =
			'{"query_details": {"title": "x", "date_resolution": "15m"}, "timeline": [ { "series": "Article Count", "data": [ { "date": "20261224T164500Z", "value": 12, "norm": 3105},{ "date": "20261225T120000Z", "value": 1, "norm": 2879}] }] }';
		expect(parseTimeline(body)).toEqual([
			{ time: Date.UTC(2026, 11, 24, 16, 45), count: 12, total: 3105 },
			{ time: Date.UTC(2026, 11, 25, 12, 0), count: 1, total: 2879 }
		]);
	});

	it('returns nothing for an empty answer and throws on plain text', () => {
		expect(parseTimeline('{}')).toEqual([]);
		expect(() => parseTimeline('Please limit requests')).toThrow();
	});
});
