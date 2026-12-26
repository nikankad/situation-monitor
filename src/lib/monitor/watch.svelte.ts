/** What the reader follows: countries and words. Kept in this browser. */

const KEY = 'monitor_watch_v1';

export interface Watched {
	id: string;
	kind: 'country' | 'words';
	/** Country code, or the words separated by commas */
	value: string;
}

/** Bring over the custom monitors made on the earlier dashboard. */
function fromOldMonitors(): Watched[] {
	const old = JSON.parse(localStorage.getItem('customMonitors') ?? '[]') as Array<{
		id: string;
		keywords: string[];
	}>;
	return old.map((m) => ({ id: m.id, kind: 'words', value: m.keywords.join(', ') }));
}

function load(): Watched[] {
	try {
		const saved = localStorage.getItem(KEY);
		return saved ? (JSON.parse(saved) as Watched[]) : fromOldMonitors();
	} catch {
		return [];
	}
}

class WatchList {
	items = $state.raw<Watched[]>(typeof localStorage === 'undefined' ? [] : load());

	private save(items: Watched[]): void {
		this.items = items;
		try {
			localStorage.setItem(KEY, JSON.stringify(items));
		} catch {
			// Storage is blocked; the list lasts until the page closes
		}
	}

	hasCountry(code: string): boolean {
		return this.items.some((i) => i.kind === 'country' && i.value === code);
	}

	toggleCountry(code: string): void {
		if (this.hasCountry(code)) this.remove(`country-${code}`);
		else this.save([...this.items, { id: `country-${code}`, kind: 'country', value: code }]);
	}

	/** Returns false if there is nothing new to add. */
	addWords(text: string): boolean {
		const value = splitWords(text).join(', ');
		if (!value || this.items.some((i) => i.value.toLowerCase() === value.toLowerCase()))
			return false;
		this.save([...this.items, { id: `words-${Date.now()}`, kind: 'words', value }]);
		return true;
	}

	remove(id: string): void {
		this.save(this.items.filter((i) => i.id !== id));
	}
}

export function splitWords(text: string): string[] {
	return text
		.split(',')
		.map((w) => w.trim())
		.filter(Boolean);
}

export const watchList = new WatchList();
