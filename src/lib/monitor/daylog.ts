/**
 * Wikipedia's "Portal:Current events": a daily list of world events written by volunteers, each
 * with the outlets that reported it. Open to browsers, text under CC BY-SA 4.0.
 */

export interface LoggedEvent {
	id: string;
	/** Start of the UTC day it is listed under */
	day: number;
	/** Wikipedia's heading, for example "Armed conflicts and attacks" */
	category: string;
	/** Larger story it belongs to, for example "Sudanese civil war" */
	topic: string;
	text: string;
	sources: Array<{ name: string; url: string }>;
}

const DAY = 24 * 60 * 60 * 1000;
const MONTHS =
	'January February March April May June July August September October November December'.split(
		' '
	);

export function pageFor(day: number): string {
	const d = new Date(day);
	return `Portal:Current_events/${d.getUTCFullYear()}_${MONTHS[d.getUTCMonth()]}_${d.getUTCDate()}`;
}

const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** Text of a list item without the lists inside it. */
function ownText(item: Element, keepSources = true): string {
	const copy = item.cloneNode(true) as Element;
	copy.querySelectorAll('ul, sup').forEach((el) => el.remove());
	if (!keepSources) copy.querySelectorAll('a.external').forEach((el) => el.remove());
	return clean(copy.textContent);
}

export function parseDayLog(html: string, day: number): LoggedEvent[] {
	const doc = new DOMParser().parseFromString(html, 'text/html');
	const content = doc.querySelector('.current-events-content') ?? doc.body;
	const events: LoggedEvent[] = [];
	let category = '';

	const read = (list: Element, topic: string) => {
		for (const item of list.querySelectorAll(':scope > li')) {
			const inner = item.querySelectorAll(':scope > ul');
			if (inner.length > 0) {
				for (const next of inner) read(next, ownText(item));
				continue;
			}
			const text = ownText(item, false);
			// Links without a source are headings that never got an entry
			const sources = [...item.querySelectorAll('a.external')]
				.map((a) => ({
					name: clean(a.textContent).replace(/^\(|\)$/g, ''),
					url: a.getAttribute('href') ?? ''
				}))
				.filter((s) => s.name && /^https?:\/\//.test(s.url));
			if (!text || sources.length === 0) continue;
			events.push({ id: `${day}-${events.length}`, day, category, topic, text, sources });
		}
	};

	for (const block of content.children) {
		if (block.tagName === 'UL') read(block, '');
		else if (block.querySelector('ul')) {
			for (const list of block.querySelectorAll('ul')) {
				if (!list.parentElement?.closest('ul')) read(list, '');
			}
		} else category = clean(block.textContent) || category;
	}
	return events;
}

/** Events of the last few days, newest day first. Throws if no day could be read. */
export async function fetchDayLog(now: number, days = 3): Promise<LoggedEvent[]> {
	const today = Math.floor(now / DAY) * DAY;
	const events: LoggedEvent[] = [];
	let answered = false;
	// One at a time; Wikipedia asks for no parallel requests
	for (let i = 0; i < days; i++) {
		const day = today - i * DAY;
		const query = new URLSearchParams({
			action: 'parse',
			prop: 'text',
			format: 'json',
			formatversion: '2',
			origin: '*',
			page: pageFor(day)
		});
		const response = await fetch(`https://en.wikipedia.org/w/api.php?${query}`);
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const data = (await response.json()) as { parse?: { text?: string } };
		answered = true;
		// Today's page doesn't exist until someone starts it
		if (data.parse?.text) events.push(...parseDayLog(data.parse.text, day));
	}
	if (!answered) throw new Error('No answer');
	return events;
}
