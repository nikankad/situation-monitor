import type { Contract, Prediction } from '$lib/api';
import type { MarketItem, NewsItem } from '$lib/types';

/** Every design takes the same inputs, so they can be swapped for each other. */
export interface DesignProps {
	news: NewsItem[];
	markets: MarketItem[];
	predictions: Prediction[];
	contracts: Contract[];
	/** Time the charts end at, in ms. */
	now: number;
	/** Shows a "Sample data" label in the header. */
	sample?: boolean;
}
