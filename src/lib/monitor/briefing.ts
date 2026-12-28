/**
 * Writes the day up in words, from the situations, the history and the other sources. Every
 * sentence states something counted, so nothing here can be made up.
 */

import { compare, describeComparison, type Comparison, type Trend } from '$lib/archive/baseline';
import type { History, PastDay, PastStory } from '$lib/archive/types';
import type { Prediction } from '$lib/api/misc';
import { outletNamed } from '$lib/config/directory';
import { COUNTRIES, country, findCountries } from './countries';
import { count, hasPublishTime } from './derive';
import { nameOf, type Situation } from './situations';
import type { WorldStory } from './tags';
import type { StoryItem } from './types';

export const TREND_NAMES: Record<Trend, string> = {
	'far above': 'Sharply up',
	above: 'Up',
	usual: 'Steady',
	below: 'Easing',
	threats: 'Threats up'
};

/** "A", "A and B", or "A; B and C; and D" when the parts have an "and" of their own */
/** Fewer reports of threats than this don't belong in the opening. */
const MIN_THREATS = 30;

export function listOf(parts: string[]): string {
	if (parts.length < 2) return parts[0] ?? '';
	const nested = parts.some((p) => / and |, /.test(p));
	if (parts.length === 2) return parts.join(nested ? ', and ' : ' and ');
	const comma = nested ? '; ' : ', ';
	return `${parts.slice(0, -1).join(comma)}${nested ? ';' : ''} and ${parts.at(-1)}`;
}

const inText = (s: Situation) => nameOf(s.countries, true);
const NUMBERS = ['No', 'One', 'Two', 'Three'];

/** "1 report of violence" */
export const reportsOf = (n: number, what = 'violence') =>
	`${count(n)} ${n === 1 ? 'report' : 'reports'} of ${what}`;

/** Violence is worth a sentence where there is some, or where it has changed. */
export function violenceSentence(situation: Situation): string | null {
	const { violence } = situation;
	if (!violence || (violence.trend === 'usual' && (situation.serious < 0.4 || violence.now < 8))) {
		return null;
	}
	return `${reportsOf(violence.now)} there in 24 hours, ${describeComparison(violence)}.`;
}

/**
 * The opening paragraph: what dominates, and where violence or threats stand out. Each place comes
 * with its count and the usual one, so a reader can judge the claim.
 */
export function opening(situations: Situation[], history: History | null): string[] {
	const stories = (list: Situation[]) => list.reduce((sum, s) => sum + s.stories.length, 0);
	const total = stories(situations);
	if (total === 0) return [];
	const lead = situations.slice(0, 3);
	const sentences = [
		lead.length === 1
			? `One situation leads the day: ${inText(lead[0])}.`
			: `${NUMBERS[lead.length]} situations lead the day: ${listOf(lead.map(inText))}. Together they account for ${count(stories(lead))} of the ${count(total)} stories that name a country.`
	];
	const places = [
		...new Set(situations.slice(0, 12).flatMap((s) => s.countries.filter((c) => c !== 'USA')))
	].flatMap((code) => {
		const found = compare(history, 'conflict', [code]);
		return found ? [{ name: nameOf([code], true), ...found }] : [];
	});
	const against = (name: string, now: number, usual: number) =>
		`${name} (${count(now)} against ${count(usual)})`;
	const violent = places
		.filter((p) => p.trend === 'far above')
		.sort((a, b) => b.now - a.now)
		.slice(0, 4);
	if (violent.length > 0) {
		sentences.push(
			`Reports of violence in 24 hours are far above a usual day in ${listOf(violent.map((p) => against(p.name, p.now, p.usual)))}.`
		);
	}
	const threatened = places
		.flatMap((p) =>
			p.trend === 'threats' && p.threats && p.threats.now >= MIN_THREATS
				? [{ name: p.name, ...p.threats }]
				: []
		)
		.sort((a, b) => b.now - a.now)
		.slice(0, 3);
	if (threatened.length > 0) {
		sentences.push(
			`Threats, rather than attacks, are up around ${listOf(threatened.map((p) => against(p.name, p.now, p.usual)))}.`
		);
	}
	const world = compare(
		history,
		'conflict',
		COUNTRIES.map((c) => c.code)
	);
	if (world && world.trend !== 'usual') {
		sentences.push(`Worldwide, reports of violence are ${describeComparison(world)}.`);
	}
	return sentences;
}

/** Countries with unusual violence that none of the situations shown is about. */
export interface Unusual extends Comparison {
	code: string;
	name: string;
	/** What stands out: reports of violence, or of threats where those lead */
	stands: { now: number; usual: number };
}

export function unusualCountries(history: History | null, except: ReadonlySet<string>): Unusual[] {
	return COUNTRIES.filter((c) => !except.has(c.code))
		.flatMap((c) => {
			const found = compare(history, 'conflict', [c.code]);
			if (!found || found.trend === 'usual') return [];
			const stands = found.trend === 'threats' && found.threats ? found.threats : found;
			return [{ code: c.code, name: c.name, ...found, stands }];
		})
		.sort((a, b) => b.stands.now / (b.stands.usual + 1) - a.stands.now / (a.stands.usual + 1));
}

export interface Side {
	/** Home country of the outlets */
	code: string;
	name: string;
	/** Outlets heard from */
	outlets: number;
	reports: Array<StoryItem & { state: boolean }>;
	/** Whether the country is part of the situation */
	involved: boolean;
}

const REPORTS = 4;

/** The same events as told by outlets in different countries, those involved first. */
export function sidesOf(situation: Situation, limit = 8): Side[] {
	const sides = new Map<string, Array<StoryItem & { state: boolean }>>();
	for (const story of situation.stories) {
		for (const item of story.items) {
			const outlet = outletNamed(item.source);
			if (!outlet?.home) continue;
			const list = sides.get(outlet.home) ?? [];
			list.push({ ...item, state: outlet.state });
			sides.set(outlet.home, list);
		}
	}
	return [...sides]
		.map(([code, items]) => {
			// Different outlets first, then second reports from the same ones
			const seen = new Map<string, number>();
			const ranked = items
				.map((item, i) => {
					const turn = seen.get(item.source) ?? 0;
					seen.set(item.source, turn + 1);
					return { item, order: turn * 1000 + i };
				})
				.sort((a, b) => a.order - b.order);
			return {
				code,
				name: country(code)?.name ?? code,
				outlets: seen.size,
				reports: ranked.slice(0, REPORTS).map((r) => r.item),
				involved: situation.countries.includes(code)
			};
		})
		.sort((a, b) => Number(b.involved) - Number(a.involved) || b.outlets - a.outlets)
		.slice(0, limit);
}

/** The countries a situation is about. The United States is named in many it isn't central to. */
const core = (s: Situation) =>
	s.countries.length > 1 ? s.countries.filter((c) => c !== 'USA') : s.countries;

export function marketsFor(situation: Situation, predictions: Prediction[]): Prediction[] {
	const codes = core(situation);
	return predictions.filter((p) => {
		const named = findCountries(p.question);
		// A question about the United States and another country belongs to the other one
		return codes[0] === 'USA'
			? named.length === 1 && named[0] === 'USA'
			: named.some((c) => codes.includes(c));
	});
}

/** What led to today: the main stories of each past day, newest day first. */
export function earlier(
	situation: Situation,
	days: PastDay[],
	perDay = 3
): Array<{ day: string; stories: PastStory[] }> {
	const codes = core(situation);
	return days
		.map(({ day, stories }) => ({
			day,
			stories: stories
				.filter((s) => {
					const shared = s.countries.filter((c) => codes.includes(c)).length;
					return shared > 0 && shared >= s.countries.length / 2;
				})
				.slice(0, perDay)
		}))
		.filter((d) => d.stories.length > 0);
}

/** The newest report in a situation. */
export function newest(stories: WorldStory[]): StoryItem | undefined {
	return stories
		.flatMap((s) => s.items)
		.filter(hasPublishTime)
		.sort((a, b) => b.timestamp - a.timestamp)[0];
}

/** The briefing as plain text, to paste into a message. */
export function asText(
	situations: Situation[],
	history: History | null,
	now: number,
	link: string
): string {
	const date = new Date(now).toUTCString().replace(/:\d\d GMT$/, ' UTC');
	const chapters = situations.slice(0, 6).map((s) => {
		const sentence = violenceSentence(s);
		return [
			nameOf(s.countries).toUpperCase(),
			...(sentence ? [sentence] : []),
			...s.events.slice(0, 3).map((e) => `- ${e.title} (${e.stories[0].sources[0]})`)
		].join('\n');
	});
	return [`World briefing, ${date}`, opening(situations, history).join(' '), ...chapters, link]
		.filter(Boolean)
		.join('\n\n');
}
