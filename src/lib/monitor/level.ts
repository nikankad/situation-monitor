/**
 * Watch level: a rule of thumb for where to look first, not a prediction. Every point comes with
 * the reason for it, and the reasons are shown next to the level.
 */

import { ADVICE_TEXT, type AdviceLevel } from './advice';
import type { Disaster } from './disasters';

export type WatchLevel = 0 | 1 | 2 | 3;

export const LEVEL_NAMES: Record<WatchLevel, string> = {
	0: 'Normal',
	1: 'Elevated',
	2: 'High',
	3: 'Critical'
};

export interface LevelInput {
	advice: AdviceLevel;
	/** Separate stories about conflict, unrest or nuclear matters in the last 24 hours */
	seriousStories: number;
	/** Whether two or more outlets carried one of them */
	confirmed: boolean;
	disasters: Disaster[];
}

const ADVICE_POINTS: Record<AdviceLevel, number> = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 4 };

export function watchLevel(input: LevelInput): { level: WatchLevel; reasons: string[] } {
	const { advice, seriousStories, confirmed, disasters } = input;
	const reasons: string[] = [];
	let news = 0;
	let onTheGround = 0;

	if (advice > 0) {
		onTheGround += ADVICE_POINTS[advice];
		reasons.push(`UK travel advice: ${ADVICE_TEXT[advice].toLowerCase()}`);
	}
	const worst = disasters.find((d) => d.alert !== 'Green');
	if (worst) {
		onTheGround += worst.alert === 'Red' ? 4 : 1;
		reasons.push(`${worst.alert} disaster alert: ${worst.title}`);
	}
	if (seriousStories > 0) {
		news += seriousStories >= 15 ? 4 : seriousStories >= 8 ? 3 : seriousStories >= 4 ? 2 : 1;
		reasons.push(
			`${seriousStories} conflict, unrest or nuclear ${seriousStories === 1 ? 'story' : 'stories'} in 24 hours`
		);
	}
	if (confirmed) {
		news += 1;
		reasons.push('Reported by more than one outlet');
	}

	const points = news + onTheGround;
	let level: WatchLevel = points >= 6 ? 3 : points >= 4 ? 2 : points >= 2 ? 1 : 0;
	// A few reports, however widely carried, aren't enough for the top level
	if (level === 3 && seriousStories < 4 && worst?.alert !== 'Red') level = 2;
	// Capitals are named in stories about wars elsewhere, so news alone never goes past Elevated
	if (onTheGround === 0 && level > 1) level = 1;
	return { level, reasons };
}
