import { describe, expect, it } from 'vitest';
import { containsAlertKeyword, detectRegion } from './keywords';
import { getNewsCoordinates } from './map';
import { mentions } from './match';

describe('keyword matching', () => {
	it.each([
		['Software maker wins award', 'war'],
		['Museum opens new wing', 'eu'],
		['Tell us your story', 'us'],
		['Indianapolis marathon', 'india'],
		['Couple find lost ring', 'coup']
	])('%s does not mention %s', (title, keyword) => {
		expect(mentions(title, keyword)).toBe(false);
	});

	it.each([
		['Two wars at once', 'war'],
		['US and China talk', 'us'],
		['China urges U.S. to wait', 'us'],
		['Iranian officials respond', 'iran'],
		['Missiles hit port', 'missile'],
		['Cyberattack on bank', 'cyber']
	])('%s mentions %s', (title, keyword) => {
		expect(mentions(title, keyword)).toBe(true);
	});

	it('fixes alerts, regions and places', () => {
		expect(containsAlertKeyword('Software award').isAlert).toBe(false);
		expect(detectRegion('Museum of resilience')).toBeNull();
		expect(getNewsCoordinates('Why the US waits')?.region).toBe('usa');
	});
});
