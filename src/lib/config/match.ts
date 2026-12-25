/**
 * Whole-word keyword matching, so "war" doesn't match "software" and "eu" doesn't match "museum".
 */

const patterns = new Map<string, RegExp>();

/** Places that contain another place's name */
const LOOKALIKES = /\b(?:Indiana(?:polis)?|New Mexico)\b/gi;

function patternFor(keyword: string): RegExp {
	const word = keyword.trim().toLowerCase();
	// "us" is also a pronoun, so it only counts in capitals
	if (word === 'us' || word === 'u.s.') return /\bUS\b|\bU\.S\./;

	const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	// Short words allow only plain endings ("wars"). Longer ones match as the start
	// of a word, which covers "iran" in "Iranian" and "cyber" in "cyberattack".
	const ending = word.length <= 3 || word === 'coup' ? 's?(?![a-z0-9])' : '';
	return new RegExp(`(?<![a-z0-9])${escaped}${ending}`, 'i');
}

export function mentions(text: string, keyword: string): boolean {
	if (!keyword.trim()) return false;
	let pattern = patterns.get(keyword);
	if (!pattern) {
		pattern = patternFor(keyword);
		patterns.set(keyword, pattern);
	}
	return pattern.test(text.replace(LOOKALIKES, ''));
}
