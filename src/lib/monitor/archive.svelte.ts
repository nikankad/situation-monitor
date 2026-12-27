/** The collector's files: a day of news from every outlet, history, and the written analysis. */

import { ARCHIVE_URL, fetchArchive, headlinesFrom } from '$lib/archive/load';
import type { Analysis, History, Latest, PastDay } from '$lib/archive/types';
import { live } from './live.svelte';

const HOUR = 60 * 60 * 1000;
/** Without a new file for this long, the collector has stopped. */
const STALE = 6 * HOUR;

class Archive {
	latest = $state.raw<Latest | null>(null);
	history = $state.raw<History | null>(null);
	days = $state.raw<PastDay[]>([]);
	analysis = $state.raw<Analysis | null>(null);
	state = $state<'ok' | 'waiting' | 'down' | 'off'>(ARCHIVE_URL ? 'waiting' : 'off');

	/** Load whatever is newer. Never throws: without the archive the site uses its live sources. */
	async load(): Promise<void> {
		if (!ARCHIVE_URL) return;
		try {
			const latest = await fetchArchive<Latest>('latest');
			if (latest.at !== this.latest?.at) {
				this.latest = latest;
				live.addArchive(headlinesFrom(latest));
				await this.loadRest();
			}
			this.state = Date.now() - latest.at > STALE ? 'down' : 'ok';
		} catch {
			this.state = 'down';
		}
	}

	private async loadRest(): Promise<void> {
		await Promise.allSettled([
			fetchArchive<History>('history').then((h) => (this.history = h)),
			fetchArchive<PastDay[]>('days').then((d) => (this.days = d)),
			// Only there when the collector has a key for the AI model
			fetchArchive<Analysis | null>('analysis').then((a) => (this.analysis = a))
		]);
	}
}

export const archive = new Archive();
