import type { Outcome, Prediction } from '$lib/api/misc';

/** Outcomes to show, likeliest first. A yes or no question only needs its "Yes". */
export function outcomesOf(prediction: Prediction): Outcome[] {
	const yes = prediction.outcomes.find((o) => o.title === 'Yes');
	if (yes && prediction.outcomes.length === 2) return [yes];
	return [...prediction.outcomes].sort((a, b) => b.price - a.price);
}

export function chance(price: number): string {
	if (price > 0 && price < 0.01) return 'under 1%';
	if (price < 1 && price > 0.99) return 'over 99%';
	return `${Math.round(price * 100)}%`;
}
