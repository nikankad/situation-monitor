/** What the reader wants more or less of. Works without an account; kept in this browser. */

import type { Opened } from './foryou';
import { cleanProfile, subjectsOf, type Order, type Profile } from './profile';
import { tagsFor, type WorldStory } from './tags';
import type { StoryItem } from './types';

const KEY = 'monitor_preferences_v1';
/** Which stories were opened. Never leaves this browser. */
const READ = 'monitor_opened_v1';
const DAY = 24 * 60 * 60 * 1000;

export type Preferences = Pick<Profile, 'taste' | 'hidden' | 'learn' | 'opened' | 'order'>;

function load(key: string): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null');
	} catch {
		return null;
	}
}

function save(key: string, value: unknown): void {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Storage is full or blocked; this lasts until the page closes
	}
}

const only = ({ taste, hidden, learn, opened, order }: Profile): Preferences => ({
	taste,
	hidden,
	learn,
	opened,
	order
});

const inBrowser = typeof localStorage !== 'undefined';

function loadRead(): Record<string, Opened> {
	const saved = (load(READ) ?? {}) as Record<string, Opened>;
	const recent = Object.entries(saved).filter(([, o]) => Date.now() - o?.at < 2 * DAY);
	return Object.fromEntries(recent);
}

class MyPreferences {
	current = $state.raw<Preferences>(only(cleanProfile(inBrowser ? load(KEY) : null)));
	/** Stories opened in the last two days, by address, so that For you can move them down */
	read = $state.raw<Record<string, Opened>>(inBrowser ? loadRead() : {});

	private set(change: Partial<Preferences>): void {
		this.current = { ...this.current, ...change };
		save(KEY, this.current);
	}

	/** Take over what another device saved. */
	replace(profile: Profile): void {
		if (JSON.stringify(only(profile)) !== JSON.stringify(this.current)) this.set(only(profile));
	}

	/** Ask for more (1) or less (-1) of a subject. Asking twice takes it back. */
	want(subject: string, much: 1 | -1): void {
		const { [subject]: now, ...rest } = this.current.taste;
		this.set({ taste: now === much ? rest : { ...rest, [subject]: much } });
	}

	forget(subject: string): void {
		this.set({
			taste: Object.fromEntries(Object.entries(this.current.taste).filter(([k]) => k !== subject))
		});
	}

	hide(outlet: string): void {
		this.set({ hidden: { ...this.current.hidden, [outlet]: true } });
	}

	show(outlet: string): void {
		this.set({
			hidden: Object.fromEntries(Object.entries(this.current.hidden).filter(([k]) => k !== outlet))
		});
	}

	set order(order: Order) {
		this.set({ order });
	}

	/** Turning it off also forgets what was learned. */
	set learn(learn: boolean) {
		this.set({ learn, opened: {} });
	}

	/** The reader opened a story, or one headline outside a story. */
	open(what: WorldStory | StoryItem): void {
		const items = 'items' in what ? what.items : [what];
		const opened: Opened = { at: Date.now(), outlets: 'items' in what ? what.outlets : 1 };
		const again = items.some((i) => this.read[i.link]);
		this.read = { ...this.read, ...Object.fromEntries(items.map((i) => [i.link, opened])) };
		save(READ, this.read);
		if (!this.current.learn || again) return;
		const counts = { ...this.current.opened };
		for (const s of subjectsOf('items' in what ? what : tagsFor(what.title))) {
			counts[s] = (counts[s] ?? 0) + 1;
		}
		this.set({ opened: counts });
	}

	/** Leave nothing behind in this browser. */
	clear(): void {
		this.current = only(cleanProfile(null));
		this.read = {};
		try {
			localStorage.removeItem(KEY);
			localStorage.removeItem(READ);
		} catch {
			// Storage is blocked, so nothing was kept
		}
	}
}

export const preferences = new MyPreferences();
