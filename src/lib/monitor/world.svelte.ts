/** Everything the monitor shows, worked out from the live headlines and the other sources. */

import { FINNHUB_API_KEY } from '$lib/config';
import { OUTLETS } from '$lib/config/outlets';
import { fetchAdvice, levelsOf, type AdvicePages } from './advice';
import { archive } from './archive.svelte';
import { listOf, topicOpening } from './briefing';
import { fetchDayLog, type LoggedEvent } from './daylog';
import {
	ago,
	clock,
	count,
	groupStories,
	hasPublishTime,
	hourlyCounts,
	lastDay,
	sum,
	WINDOW,
	type Story
} from './derive';
import { fetchDisasters, type Disaster } from './disasters';
import { forYou, type Pick } from './foryou';
import { live } from './live.svelte';
import { preferences } from './preferences.svelte';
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
import { aboutWorld, isSerious, tagsFor, withTags, type WorldStory } from './tags';
import type { StoryItem } from './types';
import { startVisit, stillHere } from './visits';
import { assignStories } from './stories';
import { matchesStory, matchesText, placesOf, rowOf, type Topic, type TopicFields } from './topics';
import { myTopics } from './topics.svelte';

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

/** A topic with the stories it matched in the last 24 hours. */
export interface TopicView {
	topic: Topic;
	/** Newest first */
	stories: WorldStory[];
	items: StoryItem[];
	sources: string[];
	hourly: number[];
	/** Headlines in the last 6 hours, and in the 6 before */
	recent: number;
	previous: number;
	/** Countries it is about */
	places: string[];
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
	private everyStory: WorldStory[] = $derived(groupStories(this.news, live.now).map(withTags));
	/** The ones about world affairs. */
	private worldStories: WorldStory[] = $derived(
		this.everyStory.filter((s) => s.items.some((i) => aboutWorld(i)))
	);

	/**
	 * Stories on any of the reader's topics, with what a search for each topic added. Kept apart
	 * from the rest, so that following a topic doesn't make it look bigger in the world's news.
	 */
	private topicStories: WorldStory[] = $derived.by(() => {
		const { items: topics, found } = myTopics;
		const matching = (list: WorldStory[]) =>
			list.filter((s) => topics.some((t) => matchesStory(t, s)));
		const own = matching(this.everyStory);
		const items = own.flatMap((s) => s.items as StoryItem[]);
		const known = new Set(items.flatMap((i) => [i.link, `${i.source} ${i.title.toLowerCase()}`]));
		const extra = lastDay(found, live.now).filter((i) => {
			const copy = `${i.source} ${i.title.toLowerCase()}`;
			if (known.has(i.link) || known.has(copy)) return false;
			known.add(i.link).add(copy);
			return true;
		});
		if (extra.length === 0) return own;
		const all = [...items, ...extra];
		const ids = assignStories(all, (i) => i.story);
		return matching(
			groupStories(
				all.map((i) => ({ ...i, story: ids.get(i.id) })),
				live.now
			).map(withTags)
		);
	});
	/** Each of the reader's topics, in their order. */
	mine: TopicView[] = $derived(
		myTopics.items.map((topic) => {
			const stories = this.topicStories
				.filter((s) => matchesStory(topic, s))
				.sort((a, b) => b.lastSeen - a.lastSeen);
			const { items, sources, hourly, recent, previous } = rowOf(topic, stories, live.now);
			return {
				topic,
				stories,
				items,
				sources,
				hourly,
				recent,
				previous,
				places: placesOf(topic, stories)
			};
		})
	);
	/** The topics the site is limited to, or none for all news. */
	focus: TopicView[] = $derived(this.mine.filter((v) => myTopics.isShown(v.topic.id)));
	focused: boolean = $derived(this.focus.length > 0);
	/** "Chips and Sudan" */
	focusName: string = $derived(listOf(this.focus.map((v) => v.topic.name)));
	/** Countries the shown topics are about, for what has a place but no headline */
	focusPlaces: string[] = $derived([...new Set(this.focus.flatMap((v) => v.places))]);

	/** Whether a text says what one of the topics shown asks for. */
	matches(text: string, countries: string[]): boolean {
		return !this.focused || this.focus.some((v) => matchesText(v.topic, text, countries));
	}

	/** Whether something other than a story, such as an alert, belongs with the topics shown. */
	relevant(text: string, countries: string[]): boolean {
		return countries.some((c) => this.focusPlaces.includes(c)) || this.matches(text, countries);
	}

	/** Stories that a topic would match, to try one out before saving it. */
	tryOut(topic: TopicFields): WorldStory[] {
		return this.everyStory.filter((s) => matchesStory(topic, s));
	}

	/*
	 * From here on, everything is about the topics shown. A chosen topic counts as it is, even if
	 * it isn't about world affairs.
	 */
	allStories: WorldStory[] = $derived(
		this.focused
			? this.topicStories.filter((s) => this.focus.some((v) => matchesStory(v.topic, s)))
			: this.everyStory
	);
	stories: WorldStory[] = $derived(this.focused ? this.allStories : this.worldStories);
	/** The stories in the order this reader is likely to want them, each with the reasons why. */
	forYou: Pick[] = $derived.by(() => {
		// Stories on topics are grouped apart from the rest, so the same headline can be in both
		const followed = new Set(this.topicStories.flatMap((s) => s.items.map((i) => i.id)));
		const pool = this.focused
			? this.stories
			: [
					...this.topicStories,
					...this.worldStories.filter((s) => !s.items.some((i) => followed.has(i.id)))
				];
		return forYou(
			pool,
			{
				...preferences.current,
				read: preferences.read,
				topicsOf: (s) => myTopics.items.filter((t) => matchesStory(t, s)).map((t) => t.name)
			},
			live.now
		);
	});
	/** Their headlines. */
	headlines: StoryItem[] = $derived(this.stories.flatMap((s) => s.items));
	latest: WorldStory[] = $derived([...this.stories].sort((a, b) => b.lastSeen - a.lastSeen));
	outlets: number = $derived(new Set(this.headlines.map((i) => i.source)).size);
	/** What the topics shown add up to, in sentences */
	focusOpening: string[] = $derived.by(() => {
		const hourly = hourlyCounts(this.headlines.filter(hasPublishTime), live.now);
		return topicOpening(this.focusName, this.stories, {
			outlets: this.outlets,
			recent: sum(hourly.slice(-WINDOW)),
			previous: sum(hourly.slice(-2 * WINDOW, -WINDOW))
		});
	});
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

	private rate(stories: WorldStory[]): CountryRow[] {
		return rateCountries({
			stories,
			advice: levelsOf(this.advice),
			disasters: this.disasters,
			history: archive.history,
			articles: archive.latest?.countries,
			now: live.now
		});
	}
	private rated: CountryRow[] = $derived(this.rate(this.worldStories));
	/** Topics limit the headlines of a country, but not its watch level: that is about all news. */
	rows: CountryRow[] = $derived.by(() => {
		if (!this.focused) return this.rated;
		const levels = new Map(this.rated.map((r) => [r.code, r]));
		return this.rate(this.stories)
			.map((r) => {
				const { level, reasons } = levels.get(r.code)!;
				return { ...r, level, reasons };
			})
			.sort((a, b) => b.headlines - a.headlines || b.level - a.level);
	});

	byCode: Map<string, CountryRow> = $derived(new Map(this.rows.map((r) => [r.code, r])));

	/** Names in all of the news, to make topics from. */
	suggested: TopicRow[] = $derived(
		this.focused
			? topicRows(
					this.worldStories
						.flatMap((s) => s.items as StoryItem[])
						.filter((i) => !i.archived || outletNamed(i.source)),
					live.now
				)
			: this.topics
	);
	busiest: CountryRow[] = $derived(
		this.rated.filter((r) => r.headlines > 0).sort((a, b) => b.headlines - a.headlines)
	);
	/** New headlines for the map to point out. */
	arrivals: StoryItem[] = $derived(
		this.focused
			? live.arrivals.filter((i) => this.matches(i.title, tagsFor(i.title).countries))
			: live.arrivals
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
			setInterval(() => void myTopics.search(), 5 * MINUTE),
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
