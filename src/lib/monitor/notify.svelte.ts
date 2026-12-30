/** Browser notifications for new stories on the reader's topics, while a tab with the monitor is open. */

import type { Topic } from './topics';
import type { WorldStory } from './tags';

const KEY = 'monitor_notify_v1';
/** More than this at once arrive as one summary. */
const MAX_SEPARATE = 3;
/** A slower source can add an old story late. That isn't worth interrupting for. */
const RECENT = 2 * 60 * 60 * 1000;

export class Notifier {
	readonly supported = typeof Notification !== 'undefined';
	on = $state(
		typeof Notification !== 'undefined' &&
			Notification.permission === 'granted' &&
			localStorage.getItem(KEY) === 'on'
	);
	private seen = new Set<string>();
	private loaded = false;

	async turnOn(): Promise<void> {
		if (!this.supported) return;
		this.on = (await Notification.requestPermission()) === 'granted';
		localStorage.setItem(KEY, this.on ? 'on' : 'off');
	}

	turnOff(): void {
		this.on = false;
		localStorage.setItem(KEY, 'off');
	}

	/**
	 * Notify about matches that weren't there before. Until the feeds have `loaded` once, matches
	 * are only remembered: they fill the list and aren't news to the reader.
	 */
	check(topics: Array<{ topic: Topic; stories: WorldStory[] }>, loaded: boolean): void {
		const wasLoaded = this.loaded;
		this.loaded = loaded;
		const fresh: WorldStory[] = [];
		for (const { topic, stories } of topics) {
			// Everything already matching a new or changed topic is old news
			const key = JSON.stringify(topic);
			const known = this.seen.has(key);
			this.seen.add(key);
			for (const story of stories) {
				const isNew = !story.items.some((i) => this.seen.has(i.link));
				const recent = Date.now() - story.lastSeen < RECENT;
				if (isNew && known && wasLoaded && recent) fresh.push(story);
				story.items.forEach((i) => this.seen.add(i.link));
			}
		}
		if (!this.on || fresh.length === 0) return;
		if (fresh.length > MAX_SEPARATE) {
			new Notification(`${fresh.length} new stories on your topics`, { body: fresh[0].title });
		} else {
			for (const story of fresh) {
				new Notification(story.title, { body: story.sources.join(', '), tag: story.id });
			}
		}
	}
}

export const notifier = new Notifier();
