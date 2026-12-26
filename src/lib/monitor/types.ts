import type { Contract, Prediction } from '$lib/api';
import type { CoveragePoint } from '$lib/api/timeline';
import type { MarketItem, NewsItem } from '$lib/types';

/** A headline that knows which story it belongs to. Without one, headlines match on their text. */
export type StoryItem = NewsItem & { story?: string };

/** Worldwide article counts for each topic id. */
export type CoverageHistory = Record<string, CoveragePoint[]>;

/** Every design takes the same inputs, so they can be swapped for each other. */
export interface DesignProps {
	news: StoryItem[];
	markets: MarketItem[];
	predictions: Prediction[];
	contracts: Contract[];
	/** Topic counts from GDELT. Without it, topics are counted from `news`. */
	history?: CoverageHistory;
	/** Time the charts end at, in ms. */
	now: number;
	/** Shows a "Sample data" label in the header. */
	sample?: boolean;
}
