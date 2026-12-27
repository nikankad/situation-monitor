/** Compares the last 24 hours with what is usual, from the 90-day history. */

import type { History } from './types';

/** Days that count as "usual" */
const NORM = 30;
/** Fewer events than this is too few to call a change. */
const MIN_EVENTS = 8;

export type Trend = 'far above' | 'above' | 'usual' | 'below';

export interface Comparison {
	/** Events in the last 24 hours */
	now: number;
	/** Events a usual day of the same amount of news would bring */
	usual: number;
	trend: Trend;
}

export type EventKind = 'conflict' | 'protest';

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
		const events = codes.reduce((sum, c) => sum + (history[kind][c]?.[i] ?? 0), 0);
		return total > 0 ? (1000 * events) / total : 0;
	});
}

/** The last 24 hours against the median of the 30 days before. Null without enough history. */
export function compare(
	history: History | null,
	kind: EventKind,
	codes: string[]
): Comparison | null {
	if (!history?.now || history.now.total === 0 || history.days.length < NORM / 2) return null;
	const { now } = history;
	const events = codes.reduce((sum, c) => sum + (now[kind][c] ?? 0), 0);
	const shares = dailyShare(history, kind, codes).slice(-NORM);
	const usualShare = median(shares);
	const scale = now.total / 1000;
	const usual = usualShare * scale;
	// How far days normally stray from the median, never less than chance alone would give
	const stray = 1.5 * median(shares.map((s) => Math.abs(s - usualShare))) * scale;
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

const number = new Intl.NumberFormat('en-US');

/** "about 7 times the usual 27" */
export function describeComparison({ now, usual, trend }: Comparison): string {
	const typical = `the usual ${number.format(usual)}`;
	const difference = Math.abs(now - usual);
	if (trend === 'usual') {
		if (difference <= Math.max(3, usual * 0.1)) return `close to ${typical}`;
		const share = usual >= 20 ? `${Math.round((100 * difference) / usual)}% ` : '';
		return `${share}${now > usual ? 'above' : 'below'} ${typical} but within the normal range`;
	}
	if (trend === 'below') return `down from ${typical}`;
	if (usual < 1) return 'where there are usually none';
	const times = now / usual;
	if (times < 1.75) return `up from ${typical}`;
	return times < 2.5 ? `about twice ${typical}` : `about ${Math.round(times)} times ${typical}`;
}
