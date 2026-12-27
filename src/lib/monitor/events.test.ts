import { describe, expect, it } from 'vitest';
import type { NewsCategory } from '$lib/types';
import { findCountries } from './countries';
import { isWorldAffairs, kindsOf } from './events';

const about = (title: string, category: NewsCategory) =>
	isWorldAffairs(
		title,
		category === 'tech' || category === 'finance',
		findCountries(title),
		kindsOf(title)
	);

describe('kindsOf', () => {
	it.each([
		['Chad says 56 soldiers killed in Boko Haram attack', 'conflict'],
		['Israeli attacks on Gaza kill at least four Palestinians', 'conflict'],
		['Thousands protest in Bangladesh', 'unrest'],
		['Ebola death toll surpasses 7,000 in DR Congo', 'humanitarian'],
		['IAEA inspectors denied access', 'nuclear'],
		['Hackers hit water utility', 'cyber'],
		['Foreign ministers meet for talks', 'diplomacy']
	])('%s is %s', (title, kind) => {
		expect(kindsOf(title)).toContain(kind);
	});

	it('does not read "software award" as conflict', () => {
		expect(kindsOf('Software company wins award')).toEqual([]);
		expect(kindsOf('Heart attacks in winter')).toEqual([]);
	});
});

describe('isWorldAffairs', () => {
	it.each<[string, NewsCategory]>([
		['Iraq tightens security near embassy', 'politics'],
		['What the Middle East needs in 2027', 'politics'],
		['Ransomware gang hits hospitals', 'tech'],
		['Oil jumps as Iran blockade tightens', 'finance']
	])('keeps "%s"', (title, category) => {
		expect(about(title, category)).toBe(true);
	});

	it.each<[string, NewsCategory]>([
		['Do You Need the Apple Pencil for Your iPhone Duo?', 'tech'],
		['Best Puffer Jacket (2026)', 'tech'],
		['Manchester United vs Nottingham Forest: Premier League prediction', 'politics'],
		['Masters in Business with Charley Ellis', 'finance']
	])('drops "%s"', (title, category) => {
		expect(about(title, category)).toBe(false);
	});
});

describe('strikes', () => {
	it('tells attacks from labor strikes', () => {
		expect(kindsOf('Russia strikes Ukraine power stations')).toContain('conflict');
		expect(kindsOf('Israeli strikes kill nine')).toContain('conflict');
		expect(kindsOf('Rail workers plan strikes over pay')).not.toContain('conflict');
	});
});
