/** Prices that need no key: exchange rates, gold, silver and crypto, with their recent past. */

import type { MarketItem } from '$lib/types';

const DAY = 24 * 60 * 60 * 1000;

const CURRENCIES: Record<string, string> = {
	EUR: 'Euro',
	GBP: 'British pound',
	JPY: 'Japanese yen',
	CNY: 'Chinese yuan',
	CHF: 'Swiss franc',
	INR: 'Indian rupee',
	KRW: 'South Korean won',
	ILS: 'Israeli shekel',
	TRY: 'Turkish lira',
	PLN: 'Polish zloty',
	HUF: 'Hungarian forint',
	ZAR: 'South African rand',
	BRL: 'Brazilian real',
	MXN: 'Mexican peso',
	IDR: 'Indonesian rupiah'
};

const COINS: Record<string, { name: string; type: 'crypto' | 'commodity' }> = {
	'pax-gold': { name: 'Gold, ounce', type: 'commodity' },
	'kinesis-silver': { name: 'Silver, ounce', type: 'commodity' },
	bitcoin: { name: 'Bitcoin', type: 'crypto' },
	ethereum: { name: 'Ethereum', type: 'crypto' },
	solana: { name: 'Solana', type: 'crypto' }
};

export interface Currency {
	code: string;
	name: string;
	/** Units for one US dollar */
	rate: number;
	/** Change in the currency's own value against the dollar over the period, in percent */
	change: number;
	/** Its value against the dollar, oldest first */
	history: number[];
	/** Day of the last rate */
	day: string;
}

interface RateSeries {
	rates: Record<string, Record<string, number>>;
}

export function parseRates(data: RateSeries): Currency[] {
	const days = Object.keys(data.rates).sort();
	return Object.entries(CURRENCIES)
		.flatMap(([code, name]) => {
			const rates = days.map((d) => data.rates[d][code]).filter((r) => r > 0);
			if (rates.length < 2) return [];
			// Fewer units per dollar means a stronger currency, so turn the rate over
			const history = rates.map((r) => 1 / r);
			const rate = rates[rates.length - 1];
			return [
				{ code, name, rate, change: (rates[0] / rate - 1) * 100, history, day: days.at(-1)! }
			];
		})
		.sort((a, b) => a.change - b.change);
}

/** Last 30 days of European Central Bank reference rates. */
export async function fetchCurrencies(now: number): Promise<Currency[]> {
	const from = new Date(now - 30 * DAY).toISOString().slice(0, 10);
	const symbols = Object.keys(CURRENCIES).join(',');
	const response = await fetch(
		`https://api.frankfurter.dev/v1/${from}..?base=USD&symbols=${symbols}`
	);
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return parseRates((await response.json()) as RateSeries);
}

interface CoinRow {
	id: string;
	symbol: string;
	current_price: number;
	price_change_24h: number | null;
	price_change_percentage_24h: number | null;
	high_24h: number | null;
	low_24h: number | null;
	sparkline_in_7d?: { price: number[] };
}

/**
 * The metal tokens trade so little that one odd sale shows as a spike the metal never had. The
 * middle value of five neighbors drops those and keeps real moves.
 */
function withoutSpikes(prices: number[]): number[] {
	return prices.map((_, i) => {
		const near = prices.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b);
		return near[Math.floor(near.length / 2)];
	});
}

export function parseCoins(rows: CoinRow[], now: number): MarketItem[] {
	const order = Object.keys(COINS);
	return rows
		.filter((r) => COINS[r.id] && r.current_price > 0)
		.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
		.map((r) => {
			const raw = r.sparkline_in_7d?.price ?? [];
			const week = COINS[r.id].type === 'commodity' ? withoutSpikes(raw) : raw;
			return {
				symbol: r.symbol.toUpperCase(),
				name: COINS[r.id].name,
				type: COINS[r.id].type,
				price: r.current_price,
				change: r.price_change_24h ?? 0,
				changePercent: r.price_change_percentage_24h ?? 0,
				high: r.high_24h ?? undefined,
				low: r.low_24h ?? undefined,
				history: week.map((price, i) => ({
					price,
					timestamp: now - ((week.length - 1 - i) * 7 * DAY) / week.length
				}))
			};
		});
}

/** Gold and silver come from tokens that each stand for an ounce of metal, so they trade all week. */
export async function fetchCoins(now: number): Promise<MarketItem[]> {
	const response = await fetch(
		`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&sparkline=true&ids=${Object.keys(COINS).join(',')}`
	);
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return parseCoins((await response.json()) as CoinRow[], now);
}
