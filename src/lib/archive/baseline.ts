/** Compares the last 24 hours with what is usual, from the 90-day history. */

import type { History } from './types';

/** Days that count as "usual" */
const NORM = 30;
/** Fewer events than this is too few to call a change. */
const MIN_EVENTS = 8;

/** `threats`: reports of threats are unusual and outnumber those of violence */
export type Trend = 'far above' | 'above' | 'usual' | 'below' | 'threats';

export interface Comparison {
	/** Events in the last 24 hours */
	now: number;
	/** Events a usual day of the same amount of news would bring */
	usual: number;
	trend: Trend;
	/** The same for threats and shows of force, given with violence */
	threats?: { now: number; usual: number };
}

export type EventKind = 'conflict' | 'protest' | 'threat';

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = sorted.length / 2;
	return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Events per 1,000 recorded worldwide, each day. Shares rather than counts, because weekends and
 * holidays bring half as much news.
 */
export function dailyShare(history: History, kind: EventKind, codes: string[]): number[] {
	return history.total.map((total, i) => {
		const events = codes.reduce((sum, c) => sum + (history[kind]?.[c]?.[i] ?? 0), 0);
		return total > 0 ? (1000 * events) / total : 0;
	});
}

/** Events on one day against the days before it. */
function grade(events: number, total: number, before: number[]): Comparison {
	const usualShare = median(before);
	const scale = total / 1000;
	const usual = usualShare * scale;
	// How far days normally stray from the median, never less than chance alone would give
	const stray = 1.5 * median(before.map((s) => Math.abs(s - usualShare))) * scale;
	const spread = Math.max(stray, Math.sqrt(usual + 1));
	const distance = (events - usual) / spread;
	const trend: Trend =
		events >= MIN_EVENTS && distance > 5 && events > usual * 2
			? 'far above'
			: events >= MIN_EVENTS && distance > 2.5 && events > usual * 1.4
				? 'above'
				: usual >= MIN_EVENTS && distance < -2 && events < usual * 0.6
					? 'below'
					: 'usual';
	return { now: events, usual: Math.round(usual), trend };
}

/**
 * GDELT files an article about a feared attack under attacks. Where threats outnumber violence,
 * the violence is mostly talk, so it isn't called a rise.
 */
function withThreats(violence: Comparison, threats: Comparison): Comparison {
	const talk = threats.now > violence.now && threats.now >= MIN_EVENTS;
	const unusual = threats.trend === 'above' || threats.trend === 'far above';
	return {
		...violence,
		threats: { now: threats.now, usual: threats.usual },
		trend: !talk ? violence.trend : unusual ? 'threats' : 'usual'
	};
}

/** The last 24 hours against the median of the 30 days before. Null without enough history. */
export function compare(
	history: History | null,
	kind: EventKind,
	codes: string[]
): Comparison | null {
	const now = history?.now;
	if (!now || now.total === 0 || history.days.length < NORM / 2) return null;
	const one = (k: EventKind) =>
		grade(
			codes.reduce((sum, c) => sum + (now[k]?.[c] ?? 0), 0),
			now.total,
			dailyShare(history, k, codes).slice(-NORM)
		);
	return kind === 'conflict' ? withThreats(one(kind), one('threat')) : one(kind);
}

/** The same for each past day that has enough days before it, by its place in `history.days`. */
export function pastTrends(history: History, codes: string[], from: number): Trend[] {
	const [conflict, threat] = (['conflict', 'threat'] as const).map((k) =>
		dailyShare(history, k, codes)
	);
	return history.days.slice(from).map((_, n) => {
		const i = from + n;
		const total = history.total[i];
		const one = (shares: number[]) =>
			grade(Math.round((shares[i] * total) / 1000), total, shares.slice(Math.max(0, i - NORM), i));
		return i < NORM / 2 || total === 0 ? 'usual' : withThreats(one(conflict), one(threat)).trend;
	});
}

const number = new Intl.NumberFormat('en-US');

/** "about 7 times the usual 27" */
export function describeComparison({ now, usual, trend, threats }: Comparison): string {
	const typical = `the usual ${number.format(usual)}`;
	if (trend === 'threats' && threats) {
		return `outnumbered by ${number.format(threats.now)} reports of threats and shows of force, usually ${number.format(threats.usual)}`;
	}
	if (trend === 'usual') {
		const close = Math.abs(now - usual) <= Math.max(3, usual * 0.1);
		return close ? `close to ${typical}` : `usually ${number.format(usual)}`;
	}
	if (trend === 'below') return `down from ${typical}`;
	if (usual < 1) return 'where there are usually none';
	const times = now / usual;
	if (times < 1.75) return `up from ${typical}`;
	return times < 2.5 ? `about twice ${typical}` : `about ${Math.round(times)} times ${typical}`;
}
