/** Reads the collector's files. */

import { outletAt } from '$lib/config/directory';
import type { StoryItem } from '$lib/monitor/types';
import type { ArchivedStory, Latest } from './types';

/**
 * Where the collector publishes its files. Builds of other copies of this repository set their own
 * (see .github/workflows/deploy.yml), and an empty one turns the archive off.
 */
export const ARCHIVE_URL: string = (
	import.meta.env.VITE_ARCHIVE_URL ??
	'https://raw.githubusercontent.com/nikankad/situation-monitor/data'
).replace(/\/$/, '');

export async function fetchArchive<T>(name: string): Promise<T> {
	const response = await fetch(`${ARCHIVE_URL}/${name}.json`, {
		signal: AbortSignal.timeout(30_000)
	});
	if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
	return (await response.json()) as T;
}

function toItems(story: ArchivedStory): StoryItem[] {
	const archived = {
		story: `gkg-${story.articles[0][1]}`,
		outlets: story.outlets,
		versions: story.versions
	};
	return story.articles.map(([title, link, domain, timestamp]) => ({
		id: `gkg-${link}`,
		title,
		link,
		pubDate: new Date(timestamp).toISOString(),
		timestamp,
		source: outletAt(domain)?.name ?? domain,
		category: 'politics',
		archived
	}));
}

/** The archive's headlines, in the form the rest of the site uses. */
export function headlinesFrom(latest: Latest): StoryItem[] {
	return latest.stories.flatMap(toItems);
}
