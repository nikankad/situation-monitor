/**
 * Watch level: a rule of thumb for where to look first, not a prediction. Every point comes with
 * the reason for it, and the reasons are shown next to the level.
 */

import { describeComparison, type Comparison } from '$lib/archive/baseline';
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
	/** Violence against what is usual there. Known only with the news archive. */
	violence?: Comparison | null;
}

/** Stories needed for 2, 3 and 4 points. The archive brings in several times as many. */
const STEPS = [4, 8, 15];
const ARCHIVE_STEPS = [6, 15, 35];

/** Points needed for Critical, High and Elevated. With the archive nearly every country has news. */
const POINTS = [6, 4, 2];
const ARCHIVE_POINTS = [7, 5, 3];

const ADVICE_POINTS: Record<AdviceLevel, number> = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 4 };

export function watchLevel(input: LevelInput): { level: WatchLevel; reasons: string[] } {
	const { advice, seriousStories, confirmed, disasters, violence } = input;
	const steps = violence ? ARCHIVE_STEPS : STEPS;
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
		news += 1 + steps.filter((n) => seriousStories >= n).length;
		reasons.push(
			`${seriousStories} conflict, unrest or nuclear ${seriousStories === 1 ? 'story' : 'stories'} in 24 hours`
		);
	}
	if (confirmed) {
		news += 1;
		reasons.push('Reported by more than one outlet');
	}

	if (violence?.trend === 'above' || violence?.trend === 'far above') {
		news += violence.trend === 'above' ? 1 : 2;
		reasons.push(
			`${violence.now} reports of violence in 24 hours, ${describeComparison(violence)}`
		);
	}

	const points = news + onTheGround;
	const [critical, high, elevated] = violence ? ARCHIVE_POINTS : POINTS;
	let level: WatchLevel = 0;
	if (points >= critical) level = 3;
	else if (points >= high || onTheGround >= 4) level = 2;
	else if (points >= elevated || onTheGround >= 2) level = 1;
	// A few reports, however widely carried, aren't enough for the top level
	if (level === 3 && seriousStories < (violence ? 10 : 4) && worst?.alert !== 'Red') level = 2;
	// Capitals are named in stories about wars elsewhere, so news alone never goes past Elevated
	if (onTheGround === 0 && level > 1) level = 1;
	return { level, reasons };
}
