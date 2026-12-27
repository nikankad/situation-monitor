import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OUTLETS } from '$lib/config/outlets';
import { headlineOf, openStream, toHeadline, type StreamState } from './stream';
import type { StoryItem } from './types';

const NOW = Date.UTC(2026, 11, 27, 20);
const REUTERS = [...OUTLETS].find(([, o]) => o.name === 'Reuters')![0];
const linked = (title: string, text = 'Some post text here') => ({
	text,
	createdAt: '2026-12-27T19:30:00Z',
	embed: { external: { title, uri: 'https://example.com/a' } }
});

describe('headlineOf', () => {
	it.each([
		['Iran raises defence budget | The National', 'Iran raises defence budget'],
		[
			'Reversing cuts comes first, says Jeffries\n\npoliti.co/4BcLwT0',
			'Reversing cuts comes first, says Jeffries'
		]
	])('takes the linked title from "%s"', (title, expected) => {
		expect(headlineOf(linked(title))).toBe(expected);
	});

	it.each([
		[
			'Trump says he plans to ban transfers to Somalia. https://cnn.it/4jUQqha',
			'Trump says he plans to ban transfers to Somalia.'
		],
		[
			'A year since truce, bombs still threaten Cambodia\n\nasia.nikkei.com/opinion/a-yea...',
			'A year since truce, bombs still threaten Cambodia'
		],
		['⚡️BREAKING: Russia attacks Volyn Oblast 👉', 'Russia attacks Volyn Oblast'],
		['Cuba lessons ignored, @someone.bsky.social argues today', 'Cuba lessons ignored argues today']
	])('cleans up "%s"', (text, expected) => {
		expect(headlineOf({ text })).toBe(expected);
	});

	it('shortens a long post to its first sentence', () => {
		const first = 'Protesters blocked a central highway in Tel Aviv on Saturday.';
		expect(
			headlineOf({ text: `${first} ${'Critics say more of the same will follow. '.repeat(6)}` })
		).toBe(first);
	});

	it('finds nothing in a post without words', () => {
		expect(headlineOf({ text: '🎄 Merry Christmas' })).toBeNull();
	});
});

describe('toHeadline', () => {
	it('reads outlet, link and time', () => {
		expect(toHeadline(REUTERS, 'k1', linked('Houthis claim attack on station'), NOW)).toMatchObject(
			{
				id: 'sky-k1',
				source: 'Reuters',
				link: 'https://example.com/a',
				timestamp: Date.UTC(2026, 11, 27, 19, 30)
			}
		);
	});

	it('links to the post when there is no safe address', () => {
		const record = {
			...linked('Houthis claim attack on station'),
			embed: { external: { title: 'Houthis claim attack on station', uri: 'javascript:alert(1)' } }
		};
		expect(toHeadline(REUTERS, 'k1', record, NOW)?.link).toBe(
			`https://bsky.app/profile/${REUTERS}/post/k1`
		);
	});

	it('never dates a headline in the future', () => {
		const record = {
			...linked('Houthis claim attack on station'),
			createdAt: '2030-01-01T00:00:00Z'
		};
		expect(toHeadline(REUTERS, 'k1', record, NOW)?.timestamp).toBe(NOW);
	});

	it('skips strangers, replies and other languages', () => {
		const record = linked('Houthis claim attack on station');
		expect(toHeadline('did:plc:someone', 'k', record, NOW)).toBeNull();
		expect(toHeadline(REUTERS, 'k', { ...record, reply: {} }, NOW)).toBeNull();
		expect(toHeadline(REUTERS, 'k', { ...record, langs: ['fr'] }, NOW)).toBeNull();
		expect(toHeadline(REUTERS, 'k', { ...record, langs: ['en-AU'] }, NOW)).not.toBeNull();
	});
});

describe('openStream', () => {
	class FakeSocket {
		static all: FakeSocket[] = [];
		onopen?: () => void;
		onmessage?: (e: { data: string }) => void;
		onclose?: () => void;
		close = vi.fn();
		constructor(readonly url: string) {
			FakeSocket.all.push(this);
		}
	}
	const cursor = (s: FakeSocket) => Number(new URL(s.url).searchParams.get('cursor'));

	beforeEach(() => {
		FakeSocket.all = [];
		vi.useFakeTimers({ now: NOW });
		vi.stubGlobal('WebSocket', FakeSocket);
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('delivers headlines and picks up where it left off after a drop', () => {
		const items: StoryItem[] = [];
		const states: StreamState[] = [];
		const stop = openStream(
			NOW - 60_000,
			(i) => items.push(i),
			(s) => states.push(s)
		);
		const first = FakeSocket.all[0];
		expect(cursor(first)).toBe((NOW - 65_000) * 1000);
		first.onopen?.();
		first.onmessage?.({
			data: JSON.stringify({
				did: REUTERS,
				time_us: NOW * 1000,
				commit: {
					operation: 'create',
					rkey: 'k1',
					record: linked('Houthis claim attack on station')
				}
			})
		});
		first.onmessage?.({
			data: JSON.stringify({
				did: REUTERS,
				time_us: NOW * 1000,
				commit: { operation: 'delete', rkey: 'k0' }
			})
		});
		expect(items.map((i) => i.id)).toEqual(['sky-k1']);

		first.onclose?.();
		vi.advanceTimersByTime(3000);
		expect(FakeSocket.all).toHaveLength(2);
		expect(cursor(FakeSocket.all[1])).toBe((NOW - 5000) * 1000);

		stop();
		FakeSocket.all[1].onclose?.();
		vi.advanceTimersByTime(120_000);
		expect(FakeSocket.all).toHaveLength(2);
		expect(states).toEqual(['connecting', 'live', 'connecting']);
	});

	it('drops a connection that has gone silent', () => {
		openStream(
			NOW,
			() => {},
			() => {}
		);
		const [socket] = FakeSocket.all;
		socket.onopen?.();
		vi.advanceTimersByTime(9 * 60_000);
		socket.onmessage?.({ data: JSON.stringify({ did: REUTERS, time_us: 0 }) });
		vi.advanceTimersByTime(9 * 60_000);
		expect(socket.close).not.toHaveBeenCalled();
		vi.advanceTimersByTime(60_000);
		expect(socket.close).toHaveBeenCalledOnce();
	});

	it('says it is down after repeated failures and keeps trying', () => {
		const states: StreamState[] = [];
		openStream(
			NOW,
			() => {},
			(s) => states.push(s)
		);
		for (let i = 0; i < 4; i++) {
			FakeSocket.all.at(-1)!.onclose?.();
			vi.advanceTimersByTime(60_000);
		}
		expect(states.at(-1)).toBe('down');
		expect(FakeSocket.all).toHaveLength(5);
	});
});
