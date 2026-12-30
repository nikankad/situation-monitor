import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Notifier } from './notify.svelte';
import type { Topic } from './topics';
import type { WorldStory } from './tags';

const shown: string[] = [];
const topic: Topic = { id: 't1', name: 'Ukraine', words: [], not: [], countries: ['UKR'] };

const story = (title: string, age = 0) =>
	({
		id: title,
		title,
		sources: ['BBC'],
		lastSeen: Date.now() - age,
		items: [{ link: `https://example.com/${title}` }]
	}) as unknown as WorldStory;

beforeEach(() => {
	shown.length = 0;
	vi.stubGlobal(
		'Notification',
		class {
			static permission = 'granted';
			static requestPermission = async () => 'granted';
			constructor(title: string) {
				shown.push(title);
			}
		}
	);
});
afterEach(() => vi.unstubAllGlobals());

async function started(first: WorldStory[]): Promise<Notifier> {
	const notifier = new Notifier();
	await notifier.turnOn();
	notifier.check([{ topic, stories: [] }], false);
	notifier.check([{ topic, stories: first }], true);
	return notifier;
}

it('announces a new story once, but not the ones there at the start', async () => {
	const notifier = await started([story('a')]);
	const stories = [story('b'), story('a')];
	notifier.check([{ topic, stories }], true);
	notifier.check([{ topic, stories }], true);
	expect(shown).toEqual(['b']);
});

it('announces the first match of a topic that had none', async () => {
	const notifier = await started([]);
	notifier.check([{ topic, stories: [story('a')] }], true);
	expect(shown).toEqual(['a']);
});

it('skips old stories and matches of a newly added topic', async () => {
	const notifier = await started([]);
	notifier.check([{ topic, stories: [story('old', 5 * 60 * 60 * 1000)] }], true);
	notifier.check([{ topic: { ...topic, id: 't2' }, stories: [story('b')] }], true);
	expect(shown).toEqual([]);
});

it('sums up many at once and stops when turned off', async () => {
	const notifier = await started([]);
	notifier.check([{ topic, stories: ['a', 'b', 'c', 'd'].map((t) => story(t)) }], true);
	notifier.turnOff();
	notifier.check([{ topic, stories: [story('e')] }], true);
	expect(shown).toEqual(['4 new stories on your topics']);
});
