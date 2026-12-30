/**
 * The For you order. Its steps follow X's published feed (github.com/xai-org/x-algorithm): gather
 * stories the reader follows and ones they don't, drop what they hid, score, then keep any one
 * subject or outlet from filling the list. Unlike X, it doesn't guess what will get a reaction.
 * Every reason a story is high up is one the reader can see.
 */

import { count, hasPublishTime, type Story } from './derive';
import { subjectName, subjectsOf, type Profile } from './profile';
import { isSerious, type WorldStory } from './tags';

const HOUR = 60 * 60 * 1000;

/** A story the reader opened: when, and how many outlets had it then. Kept in this browser. */
export interface Opened {
	at: number;
	outlets: number;
}

export interface Pick {
	story: WorldStory;
	score: number;
	/** Why it is here, for the reader */
	reasons: string[];
}

export interface Reader {
	taste: Profile['taste'];
	hidden: Profile['hidden'];
	learn: boolean;
	opened: Profile['opened'];
	/** Names of the reader's topics that a story matches */
	topicsOf: (story: WorldStory) => string[];
	/** When the reader opened a story, by the address of any of its articles */
	read: Record<string, Opened>;
}

/** A story loses half its score in this many hours without a new report */
const HALF_LIFE = 8;
/** Stories opened on a subject before that means anything */
const ENOUGH = 5;
/** After this many stories in a row on the reader's topics, one from outside them */
const IN_A_ROW = 3;
const MANY_OUTLETS = 5;

/** Headlines in the last 3 hours, and in the 3 before. */
function pace(story: Story): { recent: number; before: number } {
	const total = (list: number[]) => list.reduce((a, b) => a + b, 0);
	return { recent: total(story.hourly.slice(-3)), before: total(story.hourly.slice(-6, -3)) };
}

/** The story without the outlets the reader hid; null if nothing is left. */
function withoutHidden(story: WorldStory, hidden: Reader['hidden']): WorldStory | null {
	if (!story.sources.some((s) => Object.hasOwn(hidden, s))) return story;
	const items = story.items.filter((i) => !Object.hasOwn(hidden, i.source));
	if (items.length === 0) return null;
	const sources = story.sources.filter((s) => !Object.hasOwn(hidden, s));
	return {
		...story,
		title: items[0].title,
		items,
		sources,
		outlets: story.outlets - (story.sources.length - sources.length)
	};
}

function scoreOf(story: WorldStory, reader: Reader, now: number): Pick & { followed: boolean } {
	const reasons: string[] = [];
	const topics = reader.topicsOf(story);
	const subjects = subjectsOf(story);
	const names = (list: string[]) => list.flatMap((s) => subjectName(s) ?? []).slice(0, 2);

	// Outlets with their own wording count, because reprints of one agency report don't confirm it
	let score = 1 + Math.log2(1 + Math.min(story.versions, story.outlets));
	if (isSerious(story)) score += 1;

	if (topics.length > 0) {
		score += 3 + Math.min(topics.length - 1, 2);
		reasons.push(`Matches ${topics.slice(0, 2).join(' and ')}`);
	}
	const wanted = subjects.filter((s) => reader.taste[s] === 1);
	if (wanted.length > 0) {
		score += 2 * wanted.length;
		reasons.push(`You asked for more on ${names(wanted).join(' and ')}`);
	}
	if (reader.learn) {
		const most = Math.max(...Object.values(reader.opened), 0);
		const opens = (s: string) => reader.opened[s] ?? 0;
		const often = subjects.filter(
			(s) => opens(s) >= ENOUGH && opens(s) >= most * 0.4 && !wanted.includes(s)
		);
		if (often.length > 0) {
			score += 1.5;
			reasons.push(`You often open news on ${names(often).join(' and ')}`);
		}
	}
	const { recent, before } = pace(story);
	if (recent >= 3 && recent >= 2 * before) {
		score += 1.5;
		reasons.push('Growing fast');
	}
	if (story.outlets >= MANY_OUTLETS) reasons.push(`${count(story.outlets)} outlets`);

	const age = Math.max(0, now - story.lastSeen) / HOUR;
	score *= 0.5 ** (age / HALF_LIFE);
	if (subjects.some((s) => reader.taste[s] === -1)) score *= 0.2;

	const opened = story.items.flatMap((i) => reader.read[i.link] ?? []).sort((a, b) => b.at - a.at);
	if (opened.length > 0) {
		const news = story.items.filter((i) => hasPublishTime(i) && i.timestamp > opened[0].at);
		const grown = story.outlets >= opened[0].outlets * 1.5 && news.length > 1;
		if (grown) reasons.unshift('More reports since you opened it');
		else score *= 0.2;
	}
	return { story, score, reasons, followed: topics.length > 0 || wanted.length > 0 };
}

export function forYou(stories: WorldStory[], reader: Reader, now: number, limit = 120): Pick[] {
	const waiting = stories
		.flatMap((s) => withoutHidden(s, reader.hidden) ?? [])
		.map((s) => scoreOf(s, reader, now))
		.sort((a, b) => b.score - a.score)
		.slice(0, limit * 2);

	// One at a time, each story counting for less the more its subject and outlet were shown already
	const picked: typeof waiting = [];
	const shown = new Map<string, number>();
	const keysOf = ({ story }: Pick) => [
		`about ${[...story.countries].sort().slice(0, 3).join()}`,
		`from ${story.items[0].source}`
	];
	const worth = (p: Pick) => {
		const [about, from] = keysOf(p).map((k) => shown.get(k) ?? 0);
		return p.score * Math.max(0.3, 0.75 ** about) * Math.max(0.5, 0.85 ** from);
	};
	while (picked.length < limit && waiting.length > 0) {
		const last = picked.slice(-IN_A_ROW);
		const outside = last.length === IN_A_ROW && last.every((p) => p.followed);
		let best = -1;
		for (const [i, p] of waiting.entries()) {
			if (outside && p.followed) continue;
			if (best < 0 || worth(p) > worth(waiting[best])) best = i;
		}
		const [next] = waiting.splice(Math.max(best, 0), 1);
		if (outside && !next.followed) next.reasons.unshift('Outside your topics');
		picked.push(next);
		for (const key of keysOf(next)) shown.set(key, (shown.get(key) ?? 0) + 1);
	}
	return picked.map(({ story, score, reasons }) => ({
		story,
		score,
		reasons: reasons.length > 0 ? reasons : ['In the news now']
	}));
}
