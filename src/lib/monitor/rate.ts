/** Everything known about each country, with its watch level. Used by the site and the collector. */

import { compare, type Comparison } from '$lib/archive/baseline';
import type { History, Latest } from '$lib/archive/types';
import type { AdviceLevel, AdviceLevels } from './advice';
import { COUNTRIES, type Country } from './countries';
import { hasPublishTime, hourlyCounts } from './derive';
import type { Disaster } from './disasters';
import { watchLevel, type WatchLevel } from './level';
import { isSerious, tagsFor, type WorldStory } from './tags';

export interface CountryRow extends Country {
	stories: WorldStory[];
	headlines: number;
	hourly: number[];
	serious: number;
	/** Reports of violence in the last 24 hours against what is usual there */
	violence: Comparison | null;
	/** Articles that name it, in every language */
	articles: number;
	/** UK travel advice, or null where there is none */
	advice: AdviceLevel | null;
	disasters: Disaster[];
	level: WatchLevel;
	reasons: string[];
}

interface Known {
	stories: WorldStory[];
	advice: AdviceLevels;
	disasters: Disaster[];
	history: History | null;
	articles?: Latest['countries'];
	now: number;
}

/** Highest level first. */
export function rateCountries(known: Known): CountryRow[] {
	const stories = new Map<string, WorldStory[]>();
	for (const story of known.stories) {
		for (const code of story.countries) {
			const list = stories.get(code);
			if (list) list.push(story);
			else stories.set(code, [story]);
		}
	}
	return COUNTRIES.map((c) => {
		const own = stories.get(c.code) ?? [];
		const items = own
			.flatMap((s) => s.items)
			.filter((i) => tagsFor(i.title).countries.includes(c.code));
		const serious = own.filter((s) => isSerious(s));
		const disasters = known.disasters.filter((d) => d.countries.includes(c.code));
		const advice = known.advice[c.code] ?? null;
		const violence = compare(known.history, 'conflict', [c.code]);
		return {
			...c,
			stories: own,
			headlines: items.length,
			hourly: hourlyCounts(items.filter(hasPublishTime), known.now),
			serious: serious.length,
			advice,
			disasters,
			violence,
			articles: known.articles?.[c.code]?.[0] ?? 0,
			...watchLevel({
				advice: advice ?? 0,
				seriousStories: serious.length,
				confirmed: serious.some((s) => Math.min(s.versions, s.outlets) > 1),
				disasters,
				violence
			})
		};
	}).sort(
		(a, b) =>
			b.level - a.level ||
			b.serious - a.serious ||
			b.headlines - a.headlines ||
			(b.advice ?? 0) - (a.advice ?? 0)
	);
}
