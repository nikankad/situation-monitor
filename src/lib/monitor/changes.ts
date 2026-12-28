/** Sorts and sums up the list of what changed. */

import type { Change, ChangeKind, PastDay } from '$lib/archive/types';
import type { WorldStory } from './tags';

export const CHANGE_KINDS: Record<ChangeKind, string> = {
	level: 'Watch levels',
	violence: 'Violence and threats',
	advice: 'Travel advice',
	sanctions: 'Sanctions',
	shipping: 'Shipping',
	disaster: 'Disasters',
	outage: 'Internet outages'
};

/** The day of a time, for a reader in this browser's time zone. */
export function dayName(time: number, now: number): string {
	const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
	const back = Math.round((start(now) - start(time)) / (24 * 60 * 60 * 1000));
	if (back <= 0) return 'Today';
	if (back === 1) return 'Yesterday';
	return new Date(time).toLocaleDateString('en-GB', {
		weekday: 'long',
		day: 'numeric',
		month: 'long'
	});
}

/** Newest first in, days newest first out. */
export function byDay(changes: Change[], now: number): Array<{ day: string; changes: Change[] }> {
	const days: Array<{ day: string; changes: Change[] }> = [];
	for (const change of changes) {
		const day = dayName(change.time, now);
		if (days.at(-1)?.day !== day) days.push({ day, changes: [] });
		days.at(-1)!.changes.push(change);
	}
	return days;
}

/** The newest change of each country, where that was for the worse. Newest first in and out. */
export function stillWorse(changes: Change[]): Array<{ code: string; change: Change }> {
	const settled = new Set<string>();
	const found: Array<{ code: string; change: Change }> = [];
	for (const change of changes) {
		if (change.worse === null) continue;
		for (const code of change.countries) {
			if (settled.has(code)) continue;
			settled.add(code);
			if (change.worse) found.push({ code, change });
		}
	}
	return found;
}

export interface Shift {
	code: string;
	/** Percent of the coverage of world news that names it, now and on an average day before */
	now: number;
	before: number;
}

/** Countries that gained or lost the most attention against the days before. */
export function attentionShifts(
	stories: WorldStory[],
	days: PastDay[]
): { gaining: Shift[]; losing: Shift[] } {
	const shares = (list: Array<{ countries: string[]; outlets: number }>) => {
		const total = list.reduce((sum, s) => sum + s.outlets, 0) || 1;
		const found = new Map<string, number>();
		for (const { countries, outlets } of list) {
			for (const c of countries) found.set(c, (found.get(c) ?? 0) + (100 * outlets) / total);
		}
		return found;
	};
	if (days.length < 3 || stories.length === 0) return { gaining: [], losing: [] };
	// Each past day keeps only its main stories, so compare with as many of today's
	const size = Math.round(days.reduce((sum, d) => sum + d.stories.length, 0) / days.length);
	const main = [...stories].sort((a, b) => b.outlets - a.outlets).slice(0, size);
	const now = shares(main);
	const past = days.map((d) => shares(d.stories));
	const codes = new Set([...now.keys(), ...past.flatMap((p) => [...p.keys()])]);
	const all = [...codes].map((code) => ({
		code,
		now: now.get(code) ?? 0,
		before: past.reduce((sum, p) => sum + (p.get(code) ?? 0), 0) / past.length
	}));
	const change = (s: Shift) => s.now - s.before;
	return {
		gaining: all
			.filter((s) => change(s) >= 1.5 && s.now > s.before * 1.4)
			.sort((a, b) => change(b) - change(a))
			.slice(0, 6),
		losing: all
			.filter((s) => change(s) <= -1.5 && s.now < s.before * 0.6)
			.sort((a, b) => change(a) - change(b))
			.slice(0, 6)
	};
}
