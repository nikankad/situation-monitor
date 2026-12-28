/**
 * What moved in the last 30 days. Some of it can be read back from data with dates in it. Watch
 * levels and the levels of travel advice can't, so each run writes down the ones that changed.
 */

import { compare, pastTrends } from '$lib/archive/baseline';
import { headlinesFrom } from '$lib/archive/load';
import type { Change, History, Latest, Route, Signals } from '$lib/archive/types';
import { ADVICE_TEXT, fetchAdvice, type AdviceLevels } from '$lib/monitor/advice';
import { COUNTRIES, country } from '$lib/monitor/countries';
import { groupStories } from '$lib/monitor/derive';
import { fetchDisasters, type Disaster } from '$lib/monitor/disasters';
import { LEVEL_NAMES, type WatchLevel } from '$lib/monitor/level';
import { rateCountries, type CountryRow } from '$lib/monitor/rate';
import { US_ADVICE } from '$lib/monitor/signs';
import { nameOf } from '$lib/monitor/situations';
import { aboutWorld, withTags } from '$lib/monitor/tags';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const KEEP = 30 * DAY;
/** A level that moves back within this time was noise, not a change. */
const SETTLE = 3 * HOUR;
const VIOLENCE_DAYS = 21;
/** Smaller jumps than this, in reports a day, are too easily one event told many ways. */
const MIN_REPORTS = 30;
const MIN_THREATS = 20;
/** A route is worth a line when it gains or loses this much of its usual traffic. */
const SHIPPING_SWING = 0.3;
const MIN_SHIPS = 5;

export interface ChangeState {
	/** Since when the collector has kept watch levels */
	since: number;
	levels: Record<string, { level: WatchLevel; next?: WatchLevel; at?: number }>;
	uk: AdviceLevels;
	us: Record<string, number>;
	/** Changes that can't be worked out again later */
	log: Change[];
}

const name = (code: string) => country(code)?.name ?? code;

/** Writes down levels that have held for a few hours. */
export function trackLevels(state: ChangeState, rows: CountryRow[], now: number): void {
	for (const { code, level, reasons } of rows) {
		const known = state.levels[code];
		if (!known) state.levels[code] = { level };
		else if (known.level === level) state.levels[code] = { level };
		else if (known.next !== level) state.levels[code] = { ...known, next: level, at: now };
		else if (now - known.at! >= SETTLE) {
			state.levels[code] = { level };
			state.log.push({
				id: `level-${code}-${known.at}`,
				time: known.at!,
				kind: 'level',
				countries: [code],
				title: `${name(code)} went from ${LEVEL_NAMES[known.level]} to ${LEVEL_NAMES[level]}`,
				detail: reasons.join('. '),
				worse: level > known.level
			});
		}
	}
}

export function trackAdvice(
	state: ChangeState,
	uk: AdviceLevels | null,
	us: Signals['advice'],
	now: number
): void {
	for (const [code, level] of Object.entries(uk ?? {})) {
		const before = state.uk[code];
		if (before !== undefined && before !== level) {
			state.log.push({
				id: `uk-${code}-${now}`,
				time: now,
				kind: 'advice',
				countries: [code],
				title: `The UK ${level > before ? 'raised' : 'lowered'} its travel warning for ${nameOf([code], true)}`,
				detail: `Now: ${ADVICE_TEXT[level].toLowerCase()}. Before: ${ADVICE_TEXT[before].toLowerCase()}.`,
				link: `https://www.gov.uk/foreign-travel-advice/${country(code)?.adviceSlug ?? ''}`,
				worse: level > before
			});
		}
		state.uk[code] = level;
	}
	for (const [code, { level, why, link, updated }] of Object.entries(us)) {
		const before = state.us[code];
		if (before !== undefined && before !== level) {
			state.log.push({
				id: `us-${code}-${updated}`,
				time: now,
				kind: 'advice',
				countries: [code],
				title: `The US ${level > before ? 'raised' : 'lowered'} its travel warning for ${nameOf([code], true)}`,
				detail: `Now: ${US_ADVICE[level].toLowerCase()}. Before: ${US_ADVICE[before].toLowerCase()}. ${why}`,
				link,
				worse: level > before
			});
		}
		state.us[code] = level;
	}
}

/** Advice that was issued again. Which level it had before is known only from now on. */
function advisories(us: Signals['advice'], log: Change[], from: number): Change[] {
	const told = new Set(log.map((c) => c.id));
	return Object.entries(us)
		.filter(([code, a]) => a.updated > from && !told.has(`us-${code}-${a.updated}`))
		.map(([code, a]) => ({
			id: `us-${code}-${a.updated}`,
			time: a.updated,
			kind: 'advice',
			countries: [code],
			title: `The US updated its travel advice for ${nameOf([code], true)}`,
			detail: `Level ${a.level} of 4. ${a.why}`,
			link: a.link,
			worse: null
		}));
}

/** Days on which reports of violence, or of threats, jumped or went back to usual. */
export function violence(history: History): Change[] {
	const from = Math.max(0, history.days.length - VIOLENCE_DAYS - 1);
	const { now } = history;
	return COUNTRIES.flatMap(({ code }): Change[] => {
		const latest = compare(history, 'conflict', [code]);
		const days = pastTrends(history, [code], from).map((trend, i) => ({
			trend,
			key: history.days[from + i],
			time: Date.parse(history.days[from + i]) + DAY - 1,
			violence: history.conflict[code]?.[from + i] ?? 0,
			threats: history.threat?.[code]?.[from + i] ?? 0
		}));
		if (now && latest) {
			days.push({
				trend: latest.trend,
				key: 'now',
				time: now.at,
				violence: latest.now,
				threats: latest.threats?.now ?? 0
			});
		}
		const place = nameOf([code], true);
		const found: Change[] = [];
		let loud: 'violence' | 'threats' | null = null;
		let calm = 0;
		days.forEach((d, i) => {
			const next =
				d.trend === 'far above' && d.violence >= MIN_REPORTS
					? 'violence'
					: d.trend === 'threats' && d.threats >= MIN_THREATS
						? 'threats'
						: null;
			const shared = { time: d.time, kind: 'violence' as const, countries: [code] };
			if (next) {
				calm = 0;
				const started = loud !== next && i > 0;
				loud = next;
				if (!started) return;
				const usual = next === 'threats' ? latest?.threats?.usual : latest?.usual;
				found.push({
					...shared,
					id: `violence-${code}-${d.key}`,
					title:
						next === 'threats'
							? `Reports of threats involving ${place} rose`
							: `Reports of violence in ${place} rose sharply`,
					detail:
						d.key === 'now' ? `${d[next]} in 24 hours, usually ${usual}.` : `${d[next]} that day.`,
					worse: true
				});
			} else if (loud && d.trend !== 'above' && d.trend !== 'far above' && ++calm === 2) {
				found.push({
					...shared,
					id: `calm-${code}-${d.key}`,
					title: `Reports of ${loud} ${loud === 'threats' ? 'involving' : 'in'} ${place} are back to usual`,
					worse: false
				});
				loud = null;
			}
		});
		return found;
	});
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

/** Weeks in which traffic through a route left its usual range or came back. */
export function shippingChanges(routes: Route[]): Change[] {
	return routes.flatMap((r) => {
		const found: Change[] = [];
		let off = 0;
		for (let end = r.ships.length - 21; end <= r.ships.length; end++) {
			if (end < 45) continue;
			const week = mean(r.ships.slice(end - 7, end));
			const usual = mean(r.ships.slice(Math.max(0, end - 67), end - 7));
			if (usual < MIN_SHIPS) continue;
			const swing = week / usual - 1;
			const state = Math.abs(swing) >= SHIPPING_SWING ? Math.sign(swing) : 0;
			// Between the two, it keeps the state it had
			if (state === off || (state === 0 && Math.abs(swing) > SHIPPING_SWING / 2)) continue;
			off = state;
			const time = Date.parse(r.until) - (r.ships.length - end) * DAY;
			found.push({
				id: `ships-${r.id}-${time}`,
				time,
				kind: 'shipping',
				countries: [],
				title:
					state === 0
						? `Ship traffic through the ${r.name} is back to usual`
						: `Ship traffic through the ${r.name} ${state > 0 ? 'rose' : 'fell'} by ${Math.round(Math.abs(swing) * 100)}%`,
				detail: `${week.toFixed(0)} ships a day that week, against ${usual.toFixed(0)} in the two months before.`,
				worse: state === 0 ? null : state < 0
			});
		}
		return found;
	});
}

const SANCTION_TITLES = {
	added: 'The US added names to its sanctions list',
	removed: 'The US took names off its sanctions list',
	updated: 'The US updated entries on its sanctions list'
};

function sanctions({ sanctions: notices }: Signals): Change[] {
	return notices.map((n) => ({
		id: `sanctions-${n.id}`,
		time: n.time,
		kind: 'sanctions',
		countries: n.countries,
		title: n.action === 'rule' ? n.title : SANCTION_TITLES[n.action],
		detail:
			n.countries.length > 0
				? `The notice names ${nameOf(n.countries.slice(0, 6), true)}.`
				: undefined,
		link: n.link,
		worse: null
	}));
}

function outages({ outages: list }: Signals): Change[] {
	return (list ?? []).flatMap((o) => {
		const where = o.countries.length > 0 ? ` in ${nameOf(o.countries, true)}` : '';
		const one = (end: boolean): Change => ({
			id: `outage-${o.id}${end ? '-end' : ''}`,
			time: end ? o.to! : o.from,
			kind: 'outage',
			countries: o.countries,
			title: `Internet outage${where}${end ? ' ended' : ''}`,
			detail: [o.cause, o.scope].filter(Boolean).join('. '),
			link: o.link,
			worse: !end
		});
		return o.to ? [one(false), one(true)] : [one(false)];
	});
}

function trackDisasters(state: ChangeState, disasters: Disaster[]): void {
	const told = new Set(state.log.map((c) => c.id));
	for (const d of disasters) {
		const id = `disaster-${d.id}-${d.alert}`;
		if (d.alert === 'Green' || told.has(id)) continue;
		state.log.push({
			id,
			time: d.from,
			kind: 'disaster',
			countries: d.countries.filter((c) => country(c)),
			title: `${d.alert} alert: ${d.title}`,
			detail: d.detail,
			link: d.url,
			worse: true
		});
	}
}

export async function collectChanges(
	before: ChangeState | undefined,
	{ latest, history }: { latest: Latest; history: History },
	signals: Signals,
	now = Date.now()
): Promise<{ state: ChangeState; changes: Change[]; since: number }> {
	const state: ChangeState = before ?? { since: now, levels: {}, uk: {}, us: {}, log: [] };
	const [uk, disasters] = await Promise.all([
		fetchAdvice().catch(() => null),
		fetchDisasters().catch(() => null)
	]);
	trackAdvice(state, uk, signals.advice, now);
	// Without every source the levels would drop, which isn't a change in the world
	if (uk && disasters) {
		const stories = groupStories(headlinesFrom(latest), latest.at)
			.map(withTags)
			.filter((s) => s.items.some((i) => aboutWorld(i)));
		trackLevels(
			state,
			rateCountries({ stories, advice: uk, disasters, history, now: latest.at }),
			now
		);
	}
	trackDisasters(state, disasters ?? []);
	const from = now - KEEP;
	state.log = state.log.filter((c) => c.time > from);
	const changes = [
		...state.log,
		...advisories(signals.advice, state.log, from),
		...violence(history),
		...shippingChanges(signals.shipping),
		...sanctions(signals),
		...outages(signals)
	]
		.filter((c) => c.time > from)
		.sort((a, b) => b.time - a.time);
	return { state, changes, since: state.since };
}
