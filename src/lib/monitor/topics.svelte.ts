/**
 * The reader's own topics, and which of them the site shows right now. Kept in this browser, and
 * in the reader's account if they have one (account.svelte.ts).
 */

import { fetchGdeltTopic } from '$lib/api/news';
import { country } from './countries';
import { nameOutlets, tidyTitle } from './stories';
import {
	cleanTopic,
	MAX_TOPICS,
	sameTopic,
	searchFor,
	type Topic,
	type TopicFields
} from './topics';
import type { StoryItem } from './types';

const KEY = 'monitor_topics_v1';
const SHOWN = 'monitor_topics_shown_v1';
const FOUND = 'monitor_topics_found_v1';
/** The watchlist that topics replaced, and the custom monitors before it */
const WATCHLIST = 'monitor_watch_v1';
const MONITORS = 'customMonitors';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
/** GDELT takes one request every few seconds, so a search is good for this long. */
const SEARCH_EVERY = 30 * MINUTE;

function read<T>(key: string): T | null {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
	} catch {
		return null;
	}
}

function write(key: string, value: unknown): void {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Storage is full or blocked; the topics last until the page closes
	}
}

const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function load(): Topic[] {
	const withIds = (list: unknown): Topic[] =>
		(Array.isArray(list) ? list : []).flatMap((raw: { id?: unknown }) => {
			const topic = cleanTopic(raw);
			return topic ? [{ ...topic, id: typeof raw.id === 'string' ? raw.id : newId() }] : [];
		});
	const saved = read<unknown>(KEY);
	if (saved) return withIds(saved);
	const watched = read<Array<{ id: string; kind: string; value: string }>>(WATCHLIST);
	if (Array.isArray(watched)) {
		return withIds(
			watched.map(({ id, kind, value }) =>
				kind === 'country'
					? { id, name: country(value)?.name, countries: [value] }
					: { id, name: value, words: [value] }
			)
		);
	}
	const monitors = read<Array<{ id: string; name?: string; keywords: string[] }>>(MONITORS);
	return withIds(
		(Array.isArray(monitors) ? monitors : []).map((m) => ({ ...m, words: m.keywords }))
	);
}

const inBrowser = typeof localStorage !== 'undefined';

class MyTopics {
	items = $state.raw<Topic[]>(inBrowser ? load() : []);
	private shown = $state.raw<string[]>(inBrowser ? (read<string[]>(SHOWN) ?? []) : []);
	/** The topics the site is limited to. Empty means all news. */
	focus: Topic[] = $derived(this.items.filter((t) => this.shown.includes(t.id)));
	/** Changes when the site shows something else, so that lists can start afresh */
	focusKey: string = $derived(
		this.focus.map((t) => JSON.stringify([t.words, t.not, t.countries])).join()
	);

	private save(items: Topic[]): void {
		this.items = items;
		write(KEY, items);
	}

	/** Take over the topics another device saved. */
	replace(items: Topic[]): void {
		if (JSON.stringify(items) !== JSON.stringify(this.items)) this.save(items);
	}

	private show(ids: string[]): void {
		this.shown = ids;
		write(SHOWN, ids);
	}

	find(fields: TopicFields): Topic | undefined {
		return this.items.find((t) => sameTopic(t, fields));
	}

	/** Returns the topic, or null if there is one like it or no room. */
	add(input: Partial<TopicFields>): Topic | null {
		const fields = cleanTopic(input);
		if (!fields || this.find(fields) || this.items.length >= MAX_TOPICS) return null;
		const topic = { ...fields, id: newId() };
		this.save([...this.items, topic]);
		return topic;
	}

	/** Returns false if it would become the same as another topic. */
	change(id: string, input: TopicFields): boolean {
		const fields = cleanTopic(input);
		const twin = fields && this.find(fields);
		if (!fields || (twin && twin.id !== id)) return false;
		this.save(this.items.map((t) => (t.id === id ? { ...fields, id } : t)));
		return true;
	}

	remove(id: string): void {
		this.save(this.items.filter((t) => t.id !== id));
		this.show(this.shown.filter((s) => s !== id));
	}

	/** Swap with the one before it. The order is the one in the bar. */
	moveUp(id: string): void {
		const items = [...this.items];
		const at = items.findIndex((t) => t.id === id);
		if (at < 1) return;
		[items[at - 1], items[at]] = [items[at], items[at - 1]];
		this.save(items);
	}

	private countryFields = (code: string): TopicFields => ({
		name: country(code)?.name ?? code,
		words: [],
		not: [],
		countries: [code]
	});

	hasCountry(code: string): boolean {
		return this.find(this.countryFields(code)) !== undefined;
	}

	toggleCountry(code: string): void {
		const topic = this.find(this.countryFields(code));
		if (topic) this.remove(topic.id);
		else this.add(this.countryFields(code));
	}

	isShown(id: string): boolean {
		return this.shown.includes(id);
	}

	/** Add a topic to what the site shows, or take it out. */
	toggle(id: string): void {
		this.show(
			this.isShown(id) ? this.shown.filter((s) => s !== id) : [...this.focus.map((t) => t.id), id]
		);
	}

	showOnly(id: string): void {
		this.show([id]);
	}

	showAllNews(): void {
		this.show([]);
	}

	/** What a search of the world's outlets found for each topic, by the search used */
	private results = $state.raw<Record<string, { at: number; items: StoryItem[] }>>(
		inBrowser ? (read<Record<string, { at: number; items: StoryItem[] }>>(FOUND) ?? {}) : {}
	);
	private searching = false;

	found: StoryItem[] = $derived(
		this.items.flatMap((t) => this.results[searchFor(t) ?? '']?.items ?? [])
	);

	/** Look for more headlines on each topic. GDELT often refuses; the live headlines don't wait. */
	async search(): Promise<void> {
		if (this.searching) return;
		this.searching = true;
		const tried = new Set<string>();
		for (;;) {
			const next = this.items
				.map(searchFor)
				.find(
					(q) =>
						q !== null && !tried.has(q) && Date.now() - (this.results[q]?.at ?? 0) > SEARCH_EVERY
				);
			if (!next) break;
			tried.add(next);
			const items = await fetchGdeltTopic(next).catch(() => null);
			if (items) this.keep(next, items);
		}
		this.searching = false;
	}

	private keep(query: string, items: StoryItem[]): void {
		const wanted = new Set(this.items.map(searchFor));
		const kept = Object.entries(this.results).filter(([q]) => wanted.has(q));
		this.results = {
			...Object.fromEntries(kept),
			[query]: {
				at: Date.now(),
				items: nameOutlets(items)
					.filter((i) => Date.now() - i.timestamp < DAY)
					.map((i) => ({ ...i, title: tidyTitle(i.title) }))
			}
		};
		write(FOUND, this.results);
	}
}

export const myTopics = new MyTopics();
