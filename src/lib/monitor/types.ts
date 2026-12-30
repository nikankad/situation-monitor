import type { Contract, Prediction } from '$lib/api';
import type { MarketItem, NewsItem } from '$lib/types';

export type StoryItem = NewsItem & {
	/** The story it belongs to. Without one, headlines match on their text. */
	story?: string;
	/** The outlet marked it as breaking news */
	urgent?: boolean;
	/** From the archive: its story there, and how many outlets and wordings that has in all */
	archived?: { story: string; outlets: number; versions: number };
};

/** Every design takes the same inputs, so they can be swapped for each other. */
export interface DesignProps {
	news: StoryItem[];
	markets: MarketItem[];
	predictions: Prediction[];
	contracts: Contract[];
	/** Time the charts end at, in ms. */
	now: number;
}
