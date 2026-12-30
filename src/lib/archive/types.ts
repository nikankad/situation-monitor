/** The files the collector publishes and the site reads. See src/collector/. */

import type { AdvicePages } from '$lib/monitor/advice';

/** latest.json: the last 24 hours of the world's news, from every outlet GDELT reads. */
export interface Latest {
	/** When the newest news file was published, in ms */
	at: number;
	articles: number;
	outlets: number;
	/** Articles by language, ISO 639-2 code, most first */
	languages: Array<[string, number]>;
	/** Oldest hour first: [start in ms, articles, articles about armed conflict] */
	hours: Array<[number, number, number]>;
	/** By country: [articles, about armed conflict, mean tone from -100 to 100] */
	countries: Record<string, [number, number, number]>;
	stories: ArchivedStory[];
}

export interface ArchivedStory {
	/** How many outlets carried it, of which `articles` holds a few */
	outlets: number;
	/** How many different headlines they gave it */
	versions: number;
	/** [title, link, outlet's web address, time in ms] */
	articles: Array<[string, string, string, number]>;
}

/** history.json: events per day, from GDELT's daily files. */
export interface History {
	/** Oldest first, as YYYY-MM-DD in UTC */
	days: string[];
	/** Events recorded each day, of every kind and country */
	total: number[];
	/** Violent events each day, by country: assaults, fighting and mass violence */
	conflict: Record<string, number[]>;
	/** Protests each day, by country */
	protest: Record<string, number[]>;
	/** Threats and shows of force each day, by country */
	threat: Record<string, number[]>;
	/** Hostile events between two countries each day, busiest pairs first */
	pairs: Array<{ a: string; b: string; days: number[] }>;
	/** The same counts for the 24 hours up to `at` */
	now?: DayCounts & { at: number };
}

export interface DayCounts {
	total: number;
	conflict: Record<string, number>;
	protest: Record<string, number>;
	threat: Record<string, number>;
	pairs: Record<string, number>;
}

export type PlaceKind = 'violence' | 'protest' | 'threat';

/** Events of one kind in one city over the last 24 hours */
export interface EventPlace {
	name: string;
	code: string | null;
	lat: number;
	lon: number;
	kind: PlaceKind;
	events: number;
	articles: number;
	/** When the newest of them was reported */
	last: number;
	/** The report most outlets repeated, with its headline if it is in English */
	link: string;
	title?: string;
}

/** events.json: the last 24 hours of events, in steps of 15 minutes so a browser can add to them. */
export interface Events {
	slots: Array<[number, DayCounts]>;
	places: EventPlace[];
}

export type SignalName =
	| 'fires'
	| 'aircraft'
	| 'shipping'
	| 'advice'
	| 'sanctions'
	| 'deaths'
	| 'outages'
	| 'ukAdvice'
	| 'facts';

export type FactKey =
	'population' | 'gdp' | 'growth' | 'inflation' | 'military' | 'militaryShare' | 'refugees';
/** World Bank figures by country, each with the year it describes */
export type Facts = Record<string, Partial<Record<FactKey, [number, number]>>>;

/** signals.json: what satellites, ships, aircraft, governments and researchers show. */
export interface Signals {
	/** When each source last answered. Missing if it never has. */
	fetched: Partial<Record<SignalName, number>>;
	fires: Fires | null;
	aircraft: Aircraft[];
	shipping: Route[];
	/** US State Department advice by country */
	advice: Record<string, Advisory>;
	sanctions: SanctionNotice[];
	deaths: Deaths | null;
	/** Null without a Cloudflare token */
	outages: Outage[] | null;
	/** UK government advice by country. Missing in files from before it was collected. */
	ukAdvice?: AdvicePages;
	facts?: Facts;
}

export interface Fires {
	/** Detections in the last 24 hours and on a usual day, by country. Constant heat is left out. */
	countries: Record<string, [number, number]>;
	/** Squares of a quarter degree: [lat, lon, detections, strongest in megawatts] */
	cells: Array<[number, number, number, number]>;
}

export interface Aircraft {
	id: string;
	/** Type code, such as C17 */
	type: string;
	role: string;
	call: string;
	/** Country it is registered to */
	code: string | null;
	/** Feet; null on the ground or unknown */
	altitude: number | null;
	/** Oldest first: [time, lat, lon] */
	track: Array<[number, number, number]>;
}

export interface Route {
	id: string;
	name: string;
	lat: number;
	lon: number;
	/** Last day counted, YYYY-MM-DD */
	until: string;
	/** Ships a day, oldest first */
	ships: number[];
	/** Of which tankers */
	tankers: number[];
	/** Ships a day around the same dates a year earlier */
	yearAgo: number | null;
	/** Name of a disruption that PortWatch lists as ongoing */
	disruption: { since: number; text: string } | null;
}

export interface Advisory {
	/** 1 normal precautions, 2 increased caution, 3 reconsider travel, 4 do not travel */
	level: number;
	/** Its first sentence, which gives the reasons */
	why: string;
	updated: number;
	link: string;
}

export interface SanctionNotice {
	id: string;
	/** Date of publication in the Federal Register */
	time: number;
	action: 'added' | 'removed' | 'updated' | 'rule';
	title: string;
	text: string;
	/** Countries its text names */
	countries: string[];
	link: string;
}

export interface Deaths {
	/** The newest month counted, YYYY-MM */
	month: string;
	/** By country: [events, deaths, of which civilians, deaths the month before] */
	countries: Record<string, [number, number, number, number]>;
	/** Deadliest places: [name, country, lat, lon, deaths, events] */
	places: Array<[string, string | null, number, number, number, number]>;
}

export interface Outage {
	id: string;
	countries: string[];
	from: number;
	to: number | null;
	cause: string;
	scope: string;
	link: string;
}

export type ChangeKind =
	'level' | 'violence' | 'advice' | 'sanctions' | 'shipping' | 'disaster' | 'outage';

/** changes.json: what moved in the last 30 days, newest first. */
export interface Change {
	id: string;
	time: number;
	kind: ChangeKind;
	countries: string[];
	title: string;
	detail?: string;
	link?: string;
	/** Whether things got worse (true), better (false) or neither */
	worse: boolean | null;
}

/** days.json: the main stories of each past day, newest day first. */
export interface PastDay {
	day: string;
	stories: PastStory[];
}

export interface PastStory {
	title: string;
	link: string;
	source: string;
	outlets: number;
	countries: string[];
	time: number;
}

/** analysis.json: a briefing written by an AI model from the stories. Optional. */
export interface Analysis {
	at: number;
	headline: string;
	overview: string;
	sections: Array<{
		title: string;
		/** Countries it is about */
		countries: string[];
		text: string;
		/** What would change the picture */
		watch: string;
		/** Reports it rests on */
		sources: Array<{ title: string; link: string; source: string }>;
	}>;
	/** How separate events bear on each other */
	connections: string;
	uncertain: string;
}
