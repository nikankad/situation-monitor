/**
 * Remembers when this browser last had the page open, for the Catch-up design.
 */

const KEY = 'designs_last_visit_v1';
/** Coming back sooner than this counts as the same visit, so a reload doesn't reset the page. */
const SAME_VISIT = 30 * 60 * 1000;

interface Visits {
	/** End of the visit before this one. */
	since?: number;
	/** Last time the page was open. */
	seen: number;
}

function read(): Visits | null {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Visits | null;
	} catch {
		return null;
	}
}

function write(visits: Visits): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(visits));
	} catch {
		// Storage is blocked; every visit then looks like the first
	}
}

/** Record this visit and return when the last one ended, or undefined on a first visit. */
export function startVisit(now = Date.now()): number | undefined {
	const saved = read();
	const since = saved && now - saved.seen > SAME_VISIT ? saved.seen : saved?.since;
	write({ since, seen: now });
	return since;
}

/** Call while the page is open, so the visit ends when the reader really left. */
export function stillHere(now = Date.now()): void {
	write({ since: read()?.since, seen: now });
}
