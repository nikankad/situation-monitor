import { describe, expect, it } from 'vitest';
import { cleanProfile, emptyProfile, mergeProfiles, sameProfile, type Profile } from './profile';
import type { Topic } from './topics';

const topic = (id: string, words = [id]): Topic => ({
	id,
	name: id,
	words,
	not: [],
	countries: []
});
const profile = (change: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), ...change });

describe('cleanProfile', () => {
	it('keeps what belongs and drops the rest', () => {
		const clean = cleanProfile({
			topics: [topic('oil'), { id: '<b>', name: 'x' }, { id: 'oil', name: 'again' }, null, 7],
			taste: { 'c:SDN': 1, 'k:conflict': -1, 'c:XXX': 1, 'k:toString': 1, 'k:cyber': 5 },
			hidden: { BBC: true, Other: 'yes' },
			learn: 'true',
			opened: { 'c:SDN': 3.7, 'k:cyber': -2, nonsense: 9 },
			order: 'sideways',
			seen: 5,
			extra: 'x'
		});
		expect(clean).toEqual(
			profile({
				topics: [topic('oil')],
				taste: { 'c:SDN': 1, 'k:conflict': -1 },
				hidden: { BBC: true },
				opened: { 'c:SDN': 3 },
				seen: 5
			})
		);
	});

	it('makes an empty profile out of nothing usable', () => {
		for (const input of [null, undefined, 'x', 3, []]) {
			expect(cleanProfile(input)).toEqual(emptyProfile());
		}
	});
});

describe('mergeProfiles', () => {
	it('keeps what each device added', () => {
		const base = profile({ topics: [topic('a')] });
		const merged = mergeProfiles(
			base,
			profile({ topics: [topic('a'), topic('b')], taste: { 'c:SDN': 1 } }),
			profile({ topics: [topic('a'), topic('c')], hidden: { BBC: true }, learn: true })
		);
		expect(merged.topics.map((t) => t.id)).toEqual(['a', 'c', 'b']);
		expect(merged).toMatchObject({ taste: { 'c:SDN': 1 }, hidden: { BBC: true }, learn: true });
	});

	it('does not bring back what either device removed', () => {
		const base = profile({
			topics: [topic('a'), topic('b'), topic('c')],
			taste: { 'c:SDN': 1, 'k:cyber': -1 }
		});
		const merged = mergeProfiles(
			base,
			profile({ topics: [topic('b'), topic('c')], taste: { 'k:cyber': -1 } }),
			profile({ topics: [topic('a'), topic('b')], taste: { 'c:SDN': 1 } })
		);
		expect(merged.topics.map((t) => t.id)).toEqual(['b']);
		expect(merged.taste).toEqual({});
	});

	it('takes an edit, and a new order made on one side', () => {
		const base = profile({ topics: [topic('a'), topic('b')] });
		const edited = profile({ topics: [topic('b'), topic('a', ['new'])] });
		expect(mergeProfiles(base, edited, base).topics).toEqual(edited.topics);
		expect(mergeProfiles(base, base, edited).topics).toEqual(edited.topics);
	});

	it('joins the same topic made on two devices before signing in', () => {
		const merged = mergeProfiles(
			emptyProfile(),
			profile({ topics: [topic('x1', ['oil'])] }),
			profile({ topics: [topic('x2', ['oil'])] })
		);
		expect(merged.topics.map((t) => t.id)).toEqual(['x2']);
	});

	it('adds up opened stories instead of picking one count', () => {
		const at = (n: number) => profile({ opened: { 'c:SDN': n } });
		expect(mergeProfiles(at(10), at(12), at(15)).opened).toEqual({ 'c:SDN': 17 });
		expect(mergeProfiles(at(10), profile(), at(10)).opened).toEqual({});
	});

	it('changes nothing when both sides agree', () => {
		const p = profile({ topics: [topic('a')], taste: { 'c:SDN': 1 }, order: 'you', seen: 9 });
		expect(sameProfile(mergeProfiles(p, p, p), p)).toBe(true);
	});
});
