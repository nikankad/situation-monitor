/** Everything the monitor shows, worked out from the live headlines and the other sources. */

import { FINNHUB_API_KEY } from '$lib/config';
import { mentions } from '$lib/config/match';
import { fetchAdvice, SNAPSHOT_LEVELS, type AdviceLevel, type AdviceLevels } from './advice';
import { COUNTRIES, findCountries, type Country } from './countries';
import { fetchDayLog, type LoggedEvent } from './daylog';
import { groupStories, hasPublishTime, hourlyCounts, lastDay, type Story } from './derive';
import { fetchDisasters, type Disaster } from './disasters';
import { isWorldAffairs, kindsOf, SERIOUS, type Kind } from './events';
import { watchLevel, type WatchLevel } from './level';
import { live } from './live.svelte';
import type { StoryItem } from './types';
import { startVisit, stillHere } from './visits';
import { splitWords, watchList, type Watched } from './watch.svelte';

const MINUTE = 60 * 1000;

export interface WorldStory extends Story {
	countries: string[];
	kinds: Kind[];
}

export interface CountryRow extends Country {
	stories: WorldStory[];
	headlines: number;
	hourly: number[];
	serious: number;
	advice: AdviceLevel;
	disasters: Disaster[];
	level: WatchLevel;
	reasons: string[];
}

export interface SourceStatus {
	name: string;
	detail: string;
	state: 'ok' | 'waiting' | 'down' | 'off';
}

/** Tags for each title. Titles don't change, so one look at each is enough. */
const tags = new Map<string, { countries: string[]; kinds: Kind[] }>();

function tagsFor(title: string): { countries: string[]; kinds: Kind[] } {
	let found = tags.get(title);
	if (!found) {
		found = { countries: findCountries(title), kinds: kindsOf(title) };
		tags.set(title, found);
	}
	return found;
}

function aboutWorld(item: StoryItem): boolean {
	const { countries, kinds } = tagsFor(item.title);
	return isWorldAffairs(item.title, item.category, countries, kinds);
}

function withTags(story: Story): WorldStory {
	// The headline shown decides first, then what the other outlets' wordings add
	const all = story.items.map((i) => tagsFor(i.title));
	return {
		...story,
		countries: [...new Set(all.flatMap((t) => t.countries))],
		kinds: [...new Set(all.flatMap((t) => t.kinds))]
	};
}

export function matchesWatch(story: WorldStory, watched: Watched): boolean {
	if (watched.kind === 'country') return story.countries.includes(watched.value);
	const words = splitWords(watched.value);
	return story.items.some((i) => words.some((w) => mentions(i.title, w)));
}

class World {
	advice = $state.raw<AdviceLevels>(SNAPSHOT_LEVELS);
	disasters = $state.raw<Disaster[]>([]);
	dayLog = $state.raw<LoggedEvent[]>([]);
	/** When the reader's last visit ended; undefined on a first visit. */
	since = $state<number | undefined>();

	private adviceState = $state<SourceStatus['state']>('waiting');
	private disasterState = $state<SourceStatus['state']>('waiting');
	private logState = $state<SourceStatus['state']>('waiting');

	news: StoryItem[] = $derived(lastDay(live.news, live.now));
	/** Every story of the last 24 hours, most widely covered first. */
	allStories: WorldStory[] = $derived(groupStories(this.news, live.now).map(withTags));
	/** The ones about world affairs. */
	stories: WorldStory[] = $derived(
		this.allStories.filter((s) => s.items.some((i) => aboutWorld(i)))
	);
	/** Their headlines. */
	headlines: StoryItem[] = $derived(this.stories.flatMap((s) => s.items));
	latest: WorldStory[] = $derived([...this.stories].sort((a, b) => b.lastSeen - a.lastSeen));
	outlets: number = $derived(new Set(this.headlines.map((i) => i.source)).size);

	rows: CountryRow[] = $derived.by(() => {
		const stories = new Map<string, WorldStory[]>();
		for (const story of this.stories) {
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
			const serious = own.filter((s) => s.kinds.some((k) => SERIOUS.has(k)));
			const disasters = this.disasters.filter((d) => d.countries.includes(c.code));
			const advice = this.advice[c.code] ?? 0;
			return {
				...c,
				stories: own,
				headlines: items.length,
				hourly: hourlyCounts(items.filter(hasPublishTime), live.now),
				serious: serious.length,
				advice,
				disasters,
				...watchLevel({
					advice,
					seriousStories: serious.length,
					confirmed: serious.some((s) => Math.min(s.versions, s.sources.length) > 1),
					disasters
				})
			};
		}).sort(
			(a, b) =>
				b.level - a.level ||
				b.serious - a.serious ||
				b.headlines - a.headlines ||
				b.advice - a.advice
		);
	});

	byCode: Map<string, CountryRow> = $derived(new Map(this.rows.map((r) => [r.code, r])));

	watched = $derived(
		watchList.items.map((item) => ({
			item,
			stories: this.allStories
				.filter((s) => matchesWatch(s, item))
				.sort((a, b) => b.lastSeen - a.lastSeen)
		}))
	);

	isNew(story: Story): boolean {
		return this.since !== undefined && story.firstSeen > this.since;
	}

	newCount: number = $derived(this.stories.filter((s) => this.isNew(s)).length);

	sources: SourceStatus[] = $derived.by(() => {
		const feeds = Object.values(live.feeds);
		const up = feeds.filter((n) => n > 0).length;
		const topics = Object.keys(live.counts).length;
		const loaded = (count: number): SourceStatus['state'] =>
			count > 0 ? 'ok' : live.miscLoaded ? 'down' : 'waiting';
		return [
			{
				name: 'News feeds',
				detail: feeds.length ? `${up} of ${feeds.length} feeds answered` : 'Loading',
				state: up > 0 ? 'ok' : live.ready && feeds.length ? 'down' : 'waiting'
			},
			{
				name: 'GDELT worldwide news index',
				detail:
					topics > 0
						? `Hourly counts for ${topics} topics`
						: 'Often busy. Topics use the news feeds until it answers',
				state: topics > 0 ? 'ok' : 'waiting'
			},
			{
				name: 'Wikipedia current events',
				detail: this.dayLog.length ? `${this.dayLog.length} events in 3 days` : 'No events loaded',
				state: this.logState
			},
			{
				name: 'GDACS disaster alerts',
				detail: this.disasters.length
					? `${this.disasters.length} current events`
					: 'No events loaded',
				state: this.disasterState
			},
			{
				name: 'UK travel advice',
				detail:
					this.adviceState === 'down'
						? 'Showing the copy saved with the site'
						: 'Every country checked',
				state: this.adviceState
			},
			{
				name: 'Stock and commodity prices',
				detail: FINNHUB_API_KEY ? 'Finnhub' : 'Needs a Finnhub key',
				state: !FINNHUB_API_KEY
					? 'off'
					: live.markets.some((m) => m.type !== 'crypto')
						? 'ok'
						: live.marketsLoaded
							? 'down'
							: 'waiting'
			},
			{
				name: 'Crypto prices',
				detail: 'CoinGecko',
				state: live.markets.some((m) => m.type === 'crypto')
					? 'ok'
					: live.marketsLoaded
						? 'down'
						: 'waiting'
			},
			{
				name: 'Prediction markets',
				detail: `Polymarket, ${live.predictions.length} questions`,
				state: loaded(live.predictions.length)
			},
			{
				name: 'US government contracts',
				detail: `USAspending, ${live.contracts.length} awards`,
				state: loaded(live.contracts.length)
			}
		];
	});

	/** Start every source. Returns a function that stops them. */
	start(): () => void {
		const stopLive = live.start();
		this.since = startVisit();
		void this.loadDisasters();
		void this.loadSlow();
		const timers = [
			setInterval(() => void this.loadDisasters(), 15 * MINUTE),
			setInterval(() => void this.loadSlow(), 60 * MINUTE),
			setInterval(() => {
				if (document.visibilityState === 'visible') stillHere();
			}, MINUTE)
		];
		return () => {
			stopLive();
			timers.forEach(clearInterval);
		};
	}

	// A failed refresh keeps what an earlier one loaded
	private async loadDisasters(): Promise<void> {
		try {
			this.disasters = await fetchDisasters();
			this.disasterState = 'ok';
		} catch {
			this.disasterState = 'down';
		}
	}

	/** Sources that change a few times a day. */
	private async loadSlow(): Promise<void> {
		await Promise.all([
			fetchAdvice()
				.then((levels) => {
					this.advice = levels;
					this.adviceState = 'ok';
				})
				.catch(() => (this.adviceState = 'down')),
			fetchDayLog(Date.now())
				.then((events) => {
					this.dayLog = events;
					this.logState = 'ok';
				})
				.catch(() => (this.logState = 'down'))
		]);
	}
}

export const world = new World();
