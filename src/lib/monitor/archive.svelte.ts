/**
 * The collector's files: a day of news from every outlet, history, what other sources show and
 * the written analysis. Between runs of the collector, the browser itself reads the newest event
 * files, so the counts keep moving even when the collector is late.
 */

import { ARCHIVE_URL, fetchArchive, headlinesFrom } from '$lib/archive/load';
import type {
	Analysis,
	Change,
	Events,
	EventPlace,
	History,
	Latest,
	PastDay,
	Signals
} from '$lib/archive/types';
import { mergePlaces, sumCounts } from '$lib/archive/gdelt';
import { readNewEvents } from '$lib/archive/newest';
import { live } from './live.svelte';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Without a new file for this long, the collector has stopped. */
const STALE = 3 * HOUR;
/** Slots of 15 minutes needed before a day's count can be compared with other days */
const ENOUGH = 90;

class Archive {
	latest = $state.raw<Latest | null>(null);
	private past = $state.raw<History | null>(null);
	private events = $state.raw<Events | null>(null);
	days = $state.raw<PastDay[]>([]);
	signals = $state.raw<Signals | null>(null);
	changes = $state.raw<Change[]>([]);
	/** Since when watch levels have been kept */
	changesSince = $state<number | null>(null);
	analysis = $state.raw<Analysis | null>(null);
	state = $state<'ok' | 'waiting' | 'down' | 'off'>(ARCHIVE_URL ? 'waiting' : 'off');

	private newestSlot: number | null = $derived(
		this.events?.slots.at(-1)?.[0] ?? this.past?.now?.at ?? null
	);
	/** Up to when events are counted. GDELT dates its files a few minutes ahead. */
	countedTo: number | null = $derived(
		this.newestSlot === null ? null : Math.min(this.newestSlot, live.now)
	);

	/** With the last 24 hours up to the newest file, wherever it was read */
	history: History | null = $derived.by(() => {
		const { past, events } = this;
		if (!past || !events || events.slots.length < ENOUGH) return past;
		const now = sumCounts(events.slots.map(([, counts]) => counts));
		const kept = new Set(past.pairs.map((p) => `${p.a}-${p.b}`));
		now.pairs = Object.fromEntries(Object.entries(now.pairs).filter(([pair]) => kept.has(pair)));
		return { ...past, now: { ...now, at: events.slots.at(-1)![0] } };
	});

	places: EventPlace[] = $derived(this.events?.places ?? []);

	/** Load whatever is newer. Never throws: without the archive the site uses its live sources. */
	async load(): Promise<void> {
		if (!ARCHIVE_URL) return;
		try {
			const latest = await fetchArchive<Latest>('latest');
			if (Date.now() - latest.at > DAY) throw new Error('Too old to be called today');
			if (latest.at !== this.latest?.at) {
				this.latest = latest;
				live.addArchive(headlinesFrom(latest));
				await this.loadRest();
			}
			this.state = Date.now() - latest.at > STALE ? 'down' : 'ok';
		} catch {
			this.state = 'down';
		}
		await this.readNewest();
	}

	private async loadRest(): Promise<void> {
		await Promise.allSettled([
			fetchArchive<History>('history').then((h) => (this.past = h)),
			fetchArchive<Events>('events').then((e) => {
				// Keep what the browser has read itself if that is newer
				if ((e.slots.at(-1)?.[0] ?? 0) > (this.events?.slots.at(-1)?.[0] ?? 0)) this.events = e;
			}),
			fetchArchive<PastDay[]>('days').then((d) => (this.days = d)),
			fetchArchive<Signals>('signals').then((s) => (this.signals = s)),
			fetchArchive<{ since: number; changes: Change[] }>('changes').then((c) => {
				this.changes = c.changes;
				this.changesSince = c.since;
			}),
			// Only there when the collector has a key for the AI model
			fetchArchive<Analysis | null>('analysis').then((a) => (this.analysis = a))
		]);
	}

	private async readNewest(): Promise<void> {
		const { events } = this;
		const last = events?.slots.at(-1)?.[0];
		if (!events || !last) return;
		const found = await readNewEvents(last).catch(() => []);
		if (found.length === 0) return;
		const from = Math.max(...found.map((f) => f.slot)) - DAY;
		this.events = {
			slots: [...events.slots, ...found.map((f): Events['slots'][number] => [f.slot, f.counts])]
				.filter(([slot]) => slot > from)
				.sort((a, b) => a[0] - b[0]),
			places: mergePlaces([...events.places, ...found.flatMap((f) => f.places)]).filter(
				(p) => p.last > from
			)
		};
	}
}

export const archive = new Archive();
