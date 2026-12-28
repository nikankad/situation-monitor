/** Reads GDELT's newest event files in the browser. Each covers 15 minutes and is about 30 KB. */

import { countEvents, noCounts, parseStamp, placesIn, stampOf } from './gdelt';
import type { DayCounts, EventPlace } from './types';
import { unzip } from './unzip';

const SOURCE = 'https://storage.googleapis.com/data.gdeltproject.org/gdeltv2';
const SLOT = 15 * 60 * 1000;
const DAY_OF_SLOTS = 96;
const AT_ONCE = 6;

export interface Slot {
	slot: number;
	counts: DayCounts;
	places: EventPlace[];
}

async function get(name: string): Promise<Response> {
	const response = await fetch(`${SOURCE}/${name}`, { signal: AbortSignal.timeout(20_000) });
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response;
}

/** Every file published after `last`, up to a day of them. Files that fail are left out. */
export async function readNewEvents(last: number): Promise<Slot[]> {
	const pointer = await (await get('lastupdate.txt')).text();
	const newest = parseStamp(pointer.match(/(\d{14})\.export/)?.[1] ?? '');
	const wanted: number[] = [];
	for (let slot = newest; slot > last && wanted.length < DAY_OF_SLOTS; slot -= SLOT) {
		wanted.push(slot);
	}
	const found: Slot[] = [];
	const worker = async () => {
		for (let slot = wanted.pop(); slot !== undefined; slot = wanted.pop()) {
			try {
				const zip = await (await get(`${stampOf(slot)}.export.CSV.zip`)).arrayBuffer();
				const file = await unzip(new Uint8Array(zip));
				found.push({ slot, counts: countEvents(file, noCounts()), places: placesIn(file, slot) });
			} catch {
				// A missing quarter of an hour changes the day's count very little
			}
		}
	};
	await Promise.all(Array.from({ length: AT_ONCE }, worker));
	return found;
}
