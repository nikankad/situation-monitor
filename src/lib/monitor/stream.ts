/**
 * The live feed: headlines from the outlets in config/outlets.ts, as they post them on Bluesky.
 *
 * Jetstream is Bluesky's public stream. It can start from a moment in the past, so a short gap
 * (a dropped connection, a closed laptop) is filled by asking for it again. Longer gaps come from
 * each outlet's own list of posts, which is quicker than replaying a whole day.
 */

import { OUTLETS } from '$lib/config/outlets';
import { withoutOutlet } from './stories';
import type { StoryItem } from './types';

const HOSTS = ['jetstream2.us-east.bsky.network', 'jetstream1.us-east.bsky.network'];
const API = 'https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed';
const PER_OUTLET = 60;
const AT_ONCE = 8;
/** Ask again for a few seconds already seen, so nothing falls between two connections. */
const OVERLAP = 5 * 1000;
const MAX_WAIT = 60 * 1000;
/** Some outlet posts every few minutes, so a longer silence means the connection has died. */
const SILENCE = 10 * 60 * 1000;
const MAX_LENGTH = 180;

export interface PostRecord {
	text?: string;
	createdAt?: string;
	langs?: string[];
	reply?: unknown;
	embed?: { external?: { title?: string; uri?: string } };
	facets?: Array<{ features?: Array<{ uri?: string }> }>;
}

const URGENT = /^[^\p{L}\p{N}]*(⚡|🔴|🚨|breaking\b|urgent\b|just in\b)/iu;
const LABEL =
	/^(breaking( news)?|urgent|just in|exclusive|update|watch|opinion|analysis)\s*[:|–—-]\s*/i;
const ADDRESS = /(https?:\/\/\S+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S*)/gi;

function tidy(text: string): string {
	return text
		.replace(ADDRESS, '')
		.replace(/,?\s*@[\w.-]+/g, '')
		.replace(/#(?=\p{L})/gu, '')
		.replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
		.replace(/^[^\p{L}\p{N}“"'‘$€£¥]+/u, '')
		.replace(LABEL, '')
		.replace(/\s+/g, ' ')
		.replace(/[\s:,|–—\p{Extended_Pictographic}\ufe0f-]+$/u, '')
		.trim();
}

const words = (text: string) => text.split(' ').length;

/** The linked article's headline, or the start of the post when it has none. */
export function headlineOf(record: PostRecord): string | null {
	const linked = tidy(withoutOutlet((record.embed?.external?.title ?? '').split('\n')[0]));
	if (words(linked) >= 3) return linked;
	const line = (record.text ?? '')
		.split('\n')
		.map(tidy)
		.find((l) => words(l) >= 4);
	if (!line) return null;
	if (line.length <= MAX_LENGTH) return line;
	const sentence = line.match(/^.{40,}?[.!?](?=\s+[\p{Lu}“"])/u)?.[0];
	if (sentence && sentence.length <= MAX_LENGTH) return sentence;
	return `${line.slice(0, MAX_LENGTH - 1).replace(/\s+\S*$/, '')}…`;
}

/** One post as a headline, or null if it isn't one: a reply, another language, a stranger. */
export function toHeadline(
	did: string,
	key: string,
	record: PostRecord,
	now: number
): StoryItem | null {
	const outlet = OUTLETS.get(did);
	if (!outlet || record.reply) return null;
	if (record.langs?.length && !record.langs.some((l) => l.startsWith('en'))) return null;
	const title = headlineOf(record);
	const posted = Date.parse(record.createdAt ?? '');
	if (!title || title === outlet.name || Number.isNaN(posted)) return null;

	const linked = [
		record.embed?.external?.uri,
		...(record.facets ?? []).flatMap((f) => (f.features ?? []).map((x) => x.uri))
	].find((uri) => /^https?:\/\//i.test(uri ?? ''));
	// The time is the poster's own, so don't let a wrong clock put a headline in the future
	const timestamp = Math.min(posted, now);
	return {
		id: `sky-${key}`,
		title,
		link: linked ?? `https://bsky.app/profile/${did}/post/${key}`,
		pubDate: new Date(timestamp).toISOString(),
		timestamp,
		source: outlet.name,
		category: outlet.category,
		urgent: URGENT.test(record.text ?? '') || undefined
	};
}

interface FeedEntry {
	reason?: unknown;
	post: { uri: string; author: { did: string }; record: PostRecord };
}

/** Recent headlines of every outlet, handed over in batches as they arrive. */
export async function fetchBacklog(onbatch: (items: StoryItem[]) => void): Promise<number> {
	const queue = [...OUTLETS.keys()];
	let answered = 0;
	const worker = async () => {
		for (let did = queue.shift(); did; did = queue.shift()) {
			try {
				const query = `actor=${did}&limit=${PER_OUTLET}&filter=posts_no_replies`;
				const response = await fetch(`${API}?${query}`);
				if (!response.ok) continue;
				const { feed } = (await response.json()) as { feed: FeedEntry[] };
				answered++;
				const now = Date.now();
				onbatch(
					feed
						.filter((e) => !e.reason)
						.map(({ post }) =>
							toHeadline(post.author.did, post.uri.split('/').at(-1)!, post.record, now)
						)
						.filter((i) => i !== null)
				);
			} catch {
				// One outlet missing doesn't matter; the stream still brings its new posts
			}
		}
	};
	await Promise.all(Array.from({ length: AT_ONCE }, worker));
	return answered;
}

export type StreamState = 'connecting' | 'live' | 'down';

interface StreamEvent {
	did: string;
	time_us: number;
	commit?: { operation: string; rkey: string; record?: PostRecord };
}

/** Follow the stream from `since`. Reconnects by itself; returns a function that stops it. */
export function openStream(
	since: number,
	onitem: (item: StoryItem) => void,
	onstate: (state: StreamState) => void
): () => void {
	let socket: WebSocket | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let seen = since;
	let failures = 0;
	let stopped = false;
	let idle: ReturnType<typeof setTimeout> | undefined;

	const connect = () => {
		if (stopped) return;
		const query = new URLSearchParams([
			['wantedCollections', 'app.bsky.feed.post'],
			...[...OUTLETS.keys()].map((did) => ['wantedDids', did]),
			['cursor', String((seen - OVERLAP) * 1000)]
		]);
		const opened = Date.now();
		const current = new WebSocket(`wss://${HOSTS[failures % HOSTS.length]}/subscribe?${query}`);
		socket = current;
		const listen = () => {
			clearTimeout(idle);
			idle = setTimeout(() => current.close(), SILENCE);
		};
		listen();
		socket.onopen = () => {
			failures = 0;
			onstate('live');
		};
		socket.onmessage = (message) => {
			listen();
			const event = JSON.parse(message.data as string) as StreamEvent;
			seen = Math.max(seen, event.time_us / 1000);
			if (event.commit?.operation !== 'create' || !event.commit.record) return;
			const item = toHeadline(event.did, event.commit.rkey, event.commit.record, Date.now());
			if (item) onitem(item);
		};
		socket.onclose = () => {
			clearTimeout(idle);
			if (stopped) return;
			// A connection that held for a while and dropped is normal; try again at once
			if (Date.now() - opened < MAX_WAIT) failures++;
			onstate(failures > 2 ? 'down' : 'connecting');
			timer = setTimeout(connect, Math.min(MAX_WAIT, 1000 * 2 ** failures));
		};
	};
	onstate('connecting');
	connect();
	return () => {
		stopped = true;
		clearTimeout(timer);
		clearTimeout(idle);
		socket?.close();
	};
}
