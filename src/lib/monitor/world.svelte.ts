/** Everything the monitor shows, worked out from the live headlines and the other sources. */

import { FINNHUB_API_KEY } from '$lib/config';
import { mentions } from '$lib/config/match';
import { OUTLETS } from '$lib/config/outlets';
import { fetchAdvice, levelsOf, type AdvicePages } from './advice';
import { archive } from './archive.svelte';
import { fetchDayLog, type LoggedEvent } from './daylog';
import { ago, clock, count, groupStories, hasPublishTime, lastDay, type Story } from './derive';
import { fetchDisasters, type Disaster } from './disasters';
import { live } from './live.svelte';
import { fetchCurrencies, type Currency } from './prices';
import { rateCountries, type CountryRow } from './rate';
import { fetchOutbreaks, fetchQuakes, type Outbreak, type Quake } from './signals';
import {
	countryPairs,
	risingNames,
	topicRows,
	type Pair,
	type RisingName,
	type TopicRow
} from './trends';
import type { SignalName } from '$lib/archive/types';
import { outletNamed } from '$lib/config/directory';
import { findSituations, type Situation } from './situations';
import { aboutWorld, isSerious, withTags, type WorldStory } from './tags';
import type { StoryItem } from './types';
import { startVisit, stillHere } from './visits';
import { splitWords, watchList, type Watched } from './watch.svelte';

const MINUTE = 60 * 1000;
/** Pages of travel advice to read in one round, for when there is no copy to start from */
const MAX_ADVICE = 60;

export interface SourceStatus {
	name: string;
	detail: string;
	state: 'ok' | 'waiting' | 'down' | 'off';
}

/** What the collector reads besides news, and after how many hours a copy is too old */
const SIGNAL_SOURCES: Array<{ key: SignalName; name: string; detail: string; hours: number }> = [
	{ key: 'fires', name: 'Fires and heat', detail: 'NASA satellites', hours: 12 },
	{ key: 'aircraft', name: 'Military aircraft', detail: 'adsb.lol, volunteers', hours: 4 },
	{ key: 'shipping', name: 'Shipping routes', detail: 'IMF PortWatch', hours: 48 },
	{ key: 'advice', name: 'US travel advice', detail: 'US State Department', hours: 12 },
	{ key: 'sanctions', name: 'US sanctions', detail: 'US Federal Register', hours: 12 },
	{
		key: 'deaths',
		name: 'Deaths in conflict',
		detail: 'Uppsala Conflict Data Program, once a month',
		hours: 72
	},
	{ key: 'facts', name: 'Country figures', detail: 'World Bank, yearly', hours: 24 * 14 },
	{ key: 'outages', name: 'Internet outages', detail: 'Cloudflare Radar', hours: 6 }
];

export function matchesWatch(story: WorldStory, watched: Watched): boolean {
	if (watched.kind === 'country') return story.countries.includes(watched.value);
	const words = splitWords(watched.value);
	return story.items.some((i) => words.some((w) => mentions(i.title, w)));
}

class World {
	/** Checked against GOV.UK in this browser. Until then, what the collector read. */
	private checkedAdvice = $state.raw<AdvicePages | null>(null);
	advice: AdvicePages = $derived(this.checkedAdvice ?? archive.signals?.ukAdvice ?? {});
	disasters = $state.raw<Disaster[]>([]);
	dayLog = $state.raw<LoggedEvent[]>([]);
	quakes = $state.raw<Quake[]>([]);
	outbreaks = $state.raw<Outbreak[]>([]);
	currencies = $state.raw<Currency[]>([]);
	/** When the reader's last visit ended; undefined on a first visit. */
	since = $state<number | undefined>();

	private adviceState = $state<SourceStatus['state']>('waiting');
	private disasterState = $state<SourceStatus['state']>('waiting');
	private logState = $state<SourceStatus['state']>('waiting');
	private quakeState = $state<SourceStatus['state']>('waiting');
	private outbreakState = $state<SourceStatus['state']>('waiting');
	private currencyState = $state<SourceStatus['state']>('waiting');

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
	/** Every headline about world affairs, newest first. */
	feed: StoryItem[] = $derived(
		this.headlines.filter(hasPublishTime).sort((a, b) => b.timestamp - a.timestamp)
	);
	/** What the stories add up to, most serious first. */
	situations: Situation[] = $derived(findSituations(this.stories, archive.history));
	/** Reprints on small sites push up whatever their agency sent, so only known outlets count. */
	private known: StoryItem[] = $derived(
		this.feed.filter((i) => !i.archived || outletNamed(i.source))
	);
	rising: RisingName[] = $derived(risingNames(this.known, live.now));
	/** What the headlines are about, besides countries. Read from them, not from a list. */
	topics: TopicRow[] = $derived(topicRows(this.known, live.now));
	pairs: Pair[] = $derived(
		countryPairs(
			this.stories.map((s) => ({
				countries: s.countries,
				serious: isSerious(s)
			}))
		)
	);

	rows: CountryRow[] = $derived(
		rateCountries({
			stories: this.stories,
			advice: levelsOf(this.advice),
			disasters: this.disasters,
			history: archive.history,
			articles: archive.latest?.countries,
			now: live.now
		})
	);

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
		const advised = Object.keys(this.advice).length;
		const adviceRead = archive.signals?.fetched.ukAdvice;
		const loaded = (count: number): SourceStatus['state'] =>
			count > 0 ? 'ok' : live.miscLoaded ? 'down' : 'waiting';
		return [
			{
				name: 'Live headlines',
				detail: `${OUTLETS.size} outlets, streamed through Bluesky`,
				state: live.stream === 'live' ? 'ok' : live.stream === 'down' ? 'down' : 'waiting'
			},
			{
				name: 'World news archive',
				detail: archive.latest
					? `${count(archive.latest.outlets)} outlets in ${archive.latest.languages.length} languages, through GDELT. Up to ${clock(archive.latest.at)}`
					: archive.state === 'off'
						? 'The collector has not been set up'
						: 'Every outlet that GDELT reads',
				state: archive.state
			},
			{
				name: 'News feeds',
				detail: feeds.length ? `${up} of ${feeds.length} feeds answered` : 'Loading',
				state: up > 0 ? 'ok' : live.ready && feeds.length ? 'down' : 'waiting'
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
				name: 'Earthquakes',
				detail: `US Geological Survey, ${this.quakes.length} this week`,
				state: this.quakeState
			},
			{
				name: 'Disease outbreaks',
				detail: `World Health Organization, ${this.outbreaks.length} recent notices`,
				state: this.outbreakState
			},
			{
				name: 'Exchange rates',
				detail: 'European Central Bank, once every working day',
				state: this.currencyState
			},
			{
				name: 'UK travel advice',
				detail:
					advised === 0
						? 'UK government'
						: this.checkedAdvice || !adviceRead
							? `UK government, ${advised} countries`
							: `UK government, ${advised} countries. Read ${ago(adviceRead)}`,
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
				name: 'Gold, silver and crypto prices',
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
			},
			...SIGNAL_SOURCES.map(({ key, name, detail, hours }): SourceStatus => {
				const at = archive.signals?.fetched[key];
				return {
					name,
					detail: at ? `${detail}. Read ${ago(at)}` : detail,
					state: at
						? live.now - at < hours * 60 * MINUTE
							? 'ok'
							: 'down'
						: key === 'outages'
							? 'off'
							: archive.signals
								? 'down'
								: archive.state === 'ok'
									? 'waiting'
									: archive.state
				};
			})
		];
	});

	/** Start every source. Returns a function that stops them. */
	start(): () => void {
		const stopLive = live.start();
		this.since = startVisit();
		void archive.load().then(() => this.loadAdvice());
		void this.loadDisasters();
		void this.loadSlow();
		const timers = [
			setInterval(() => void archive.load(), 10 * MINUTE),
			setInterval(() => void this.loadDisasters(), 15 * MINUTE),
			setInterval(() => void this.loadSlow(), 60 * MINUTE),
			setInterval(() => void this.loadAdvice(), 60 * MINUTE),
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
		try {
			this.quakes = await fetchQuakes();
			this.quakeState = 'ok';
		} catch {
			this.quakeState = 'down';
		}
	}

	/** After the collector's copy, so that only pages newer than that are read. */
	private async loadAdvice(): Promise<void> {
		try {
			this.checkedAdvice = await fetchAdvice(this.advice, MAX_ADVICE);
			this.adviceState = 'ok';
		} catch {
			this.adviceState = 'down';
		}
	}

	/** Sources that change a few times a day. */
	private async loadSlow(): Promise<void> {
		await Promise.all([
			fetchDayLog(Date.now())
				.then((events) => {
					this.dayLog = events;
					this.logState = 'ok';
				})
				.catch(() => (this.logState = 'down')),
			fetchOutbreaks()
				.then((found) => {
					this.outbreaks = found;
					this.outbreakState = 'ok';
				})
				.catch(() => (this.outbreakState = 'down')),
			fetchCurrencies(Date.now())
				.then((found) => {
					this.currencies = found;
					this.currencyState = 'ok';
				})
				.catch(() => (this.currencyState = 'down'))
		]);
	}
}

export const world = new World();
