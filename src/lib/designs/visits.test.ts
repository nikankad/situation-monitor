import { beforeEach, describe, expect, it } from 'vitest';
import { startVisit, stillHere } from './visits';

const MINUTE = 60 * 1000;

describe('visits', () => {
	beforeEach(() => localStorage.clear());

	it('returns the end of the previous visit', () => {
		expect(startVisit(0)).toBeUndefined();
		stillHere(10 * MINUTE);
		expect(startVisit(200 * MINUTE)).toBe(10 * MINUTE);
	});

	it('keeps the same answer after a reload', () => {
		startVisit(0);
		startVisit(200 * MINUTE);
		stillHere(210 * MINUTE);
		expect(startVisit(211 * MINUTE)).toBe(0);
	});
});
