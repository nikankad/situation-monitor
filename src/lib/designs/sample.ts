/**
 * Sample data for the design previews in /designs.
 *
 * Every headline, outlet, price and probability here is made up. The shapes match what the
 * live app already fetches, so a design can switch to real data by swapping its inputs.
 */

import type { Contract, Prediction } from '$lib/api';
import type { MarketItem, NewsCategory, NewsItem } from '$lib/types';

const HOUR = 60 * 60 * 1000;

const OUTLETS = [
	'Meridian Wire',
	'Harbor Ledger',
	'Northline News',
	'Capital Dispatch',
	'Gulf Courier',
	'Baltic Bulletin',
	'Eastgate Daily',
	'Tech Relay',
	'Policy Desk',
	'Market Signal',
	'Southern Gazette',
	'Continental Post'
];

const ALERT_WORDS = /\b(strike|nuclear|sanctions|warnings?|ceasefire|delays)\b/i;

interface SampleTopic {
	category: NewsCategory;
	region?: string;
	/** Mentions per hour, oldest first. The last value is the current hour. */
	hourly: number[];
	headlines: string[];
}

const SAMPLE_TOPICS: SampleTopic[] = [
	{
		category: 'finance',
		region: 'MENA',
		hourly: [0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 2, 3, 3, 4, 5, 4],
		headlines: [
			'Shipping delays spread as carriers reroute around strait near Iran',
			'Insurers raise premiums as Gulf shipping faces longer delays off Iran',
			'Port congestion builds as tankers wait outside the Gulf'
		]
	},
	{
		category: 'politics',
		region: 'EUROPE',
		hourly: [2, 1, 1, 2, 1, 1, 2, 2, 1, 2, 3, 2, 2, 1, 2, 2, 3, 2, 2, 1, 2, 2, 1, 2],
		headlines: [
			'Ukraine grid operator reports overnight strike on two substations',
			'Talks on Ukraine ceasefire monitoring resume without agreement',
			'Ukraine and neighbours reopen rail freight corridor'
		]
	},
	{
		category: 'finance',
		region: 'APAC',
		hourly: [1, 0, 1, 0, 0, 1, 1, 0, 1, 2, 1, 2, 1, 2, 2, 1, 2, 2, 3, 2, 2, 3, 2, 3],
		headlines: [
			'New tariff schedule on machinery takes effect, China signals response',
			'Importers rush orders before tariff deadline',
			'Tariff relief for farm goods stalls in committee'
		]
	},
	{
		category: 'gov',
		region: 'MENA',
		hourly: [0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 2, 1, 2, 2, 2],
		headlines: [
			'Inspectors seek access to second Iran nuclear site',
			'Tehran says talks can continue if sanctions ease'
		]
	},
	{
		category: 'finance',
		region: 'AMERICAS',
		hourly: [1, 1, 0, 1, 2, 3, 4, 3, 2, 2, 1, 2, 1, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 0],
		headlines: [
			'Interest rate decision holds steady, Washington officials signal patience',
			'Bond yields slip after interest rate statement'
		]
	},
	{
		category: 'politics',
		region: 'MENA',
		hourly: [1, 2, 1, 1, 1, 2, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1],
		headlines: [
			'Aid convoys enter Gaza through reopened crossing',
			'Mediators in Israel and Gaza set date for next round of talks'
		]
	},
	{
		category: 'ai',
		region: 'EUROPE',
		hourly: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1],
		headlines: [
			'Draft AI safety rules would require incident reports within days',
			'AI regulation vote moves to next month'
		]
	},
	{
		category: 'intel',
		region: 'APAC',
		hourly: [1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
		headlines: [
			'Coast guards trade warnings in South China Sea',
			'Joint patrol schedule published for South China Sea'
		]
	},
	{
		category: 'tech',
		region: 'AMERICAS',
		hourly: [0, 1, 1, 0, 1, 2, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0],
		headlines: [
			'Chip designer announces layoffs in Washington state offices',
			'Second software maker confirms job cuts'
		]
	},
	{
		category: 'gov',
		region: 'AMERICAS',
		hourly: [1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0],
		headlines: [
			'Flood warnings extended across central United States',
			'Wildfire funding bill clears first reading'
		]
	},
	{
		category: 'finance',
		hourly: [0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0],
		headlines: [
			'Consumer price report due this week, economists expect small rise',
			'Food inflation eases for third month'
		]
	}
];

/** About 230 made-up headlines spread over the 24 hours before `now`. */
export function sampleNews(now: number): NewsItem[] {
	const items: NewsItem[] = [];
	SAMPLE_TOPICS.forEach((topic, t) => {
		// Smaller topics are carried by fewer outlets
		const outletPool = Math.max(3, OUTLETS.length - t);
		let n = 0;
		topic.hourly.forEach((count, h) => {
			for (let i = 0; i < count; i++) {
				const hoursAgo = topic.hourly.length - 1 - h;
				const minutes = (t * 17 + i * 13 + h * 7) % 56;
				// Favour the first headline so one story per topic clearly leads
				const title = topic.headlines[[0, 1, 0, 2, 0][n % 5] % topic.headlines.length];
				items.push({
					id: `sample-${t}-${n}`,
					title,
					link: `#sample-${t}-${n}`,
					timestamp: now - hoursAgo * HOUR - (minutes + 2) * 60 * 1000,
					source: OUTLETS[(t * 5 + (n % outletPool)) % OUTLETS.length],
					category: topic.category,
					isAlert: ALERT_WORDS.test(title),
					region: topic.region
				});
				n++;
			}
		});
	});
	return items.sort((a, b) => b.timestamp - a.timestamp);
}

function quote(
	symbol: string,
	name: string,
	type: MarketItem['type'],
	previousClose: number,
	low: number,
	high: number,
	price: number
): MarketItem {
	const change = price - previousClose;
	return {
		symbol,
		name,
		type,
		price,
		change,
		changePercent: (change / previousClose) * 100,
		low,
		high,
		previousClose
	};
}

export const SAMPLE_MARKETS: MarketItem[] = [
	quote('^GSPC', 'S&P 500', 'index', 500, 494.1, 501.2, 495.8),
	quote('^IXIC', 'NASDAQ', 'index', 400, 392.6, 401.9, 394.4),
	quote('^DJI', 'Dow Jones', 'index', 400, 398.2, 402.6, 401.2),
	quote('CL=F', 'Crude oil', 'commodity', 70, 69.8, 74.4, 73.9),
	quote('GC=F', 'Gold', 'commodity', 2500, 2496, 2539, 2531),
	quote('^VIX', 'VIX', 'commodity', 16, 15.9, 19.1, 18.6),
	quote('XLE', 'Energy sector', 'sector', 90, 89.7, 92.8, 92.3),
	quote('BTC', 'Bitcoin', 'crypto', 60000, 58900, 60400, 59340)
];

export const SAMPLE_PREDICTIONS: Prediction[] = [
	{
		id: 'p1',
		question: 'Gulf shipping lane fully open by month end?',
		volume: 2_400_000,
		url: '#sample',
		outcomes: [{ title: 'Yes', price: 0.34 }]
	},
	{
		id: 'p2',
		question: 'New tariff schedule paused within 30 days?',
		volume: 1_100_000,
		url: '#sample',
		outcomes: [{ title: 'Yes', price: 0.22 }]
	},
	{
		id: 'p3',
		question: 'Rate cut at the next meeting?',
		volume: 3_800_000,
		url: '#sample',
		outcomes: [{ title: 'Yes', price: 0.61 }]
	}
];

export const SAMPLE_CONTRACTS: Contract[] = [
	{
		id: 'c1',
		agency: 'Department of Defense',
		subAgency: 'Navy',
		description: 'Radar maintenance and spares',
		vendor: 'Example Systems Inc.',
		amount: 412_000_000,
		date: '2026-01-12',
		url: '#sample'
	},
	{
		id: 'c2',
		agency: 'Department of Energy',
		subAgency: 'Energy',
		description: 'Grid modelling services',
		vendor: 'Example Grid LLC',
		amount: 156_000_000,
		date: '2026-01-09',
		url: '#sample'
	},
	{
		id: 'c3',
		agency: 'Department of Homeland Security',
		subAgency: 'Coast Guard',
		description: 'Patrol vessel refit',
		vendor: 'Example Marine Co.',
		amount: 88_000_000,
		date: '2026-01-07',
		url: '#sample'
	}
];
