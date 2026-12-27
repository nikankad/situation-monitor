/** The files the collector publishes and the site reads. See src/collector/. */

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
	/** Hostile events between two countries each day, busiest pairs first */
	pairs: Array<{ a: string; b: string; days: number[] }>;
	/** The same counts for the 24 hours up to `at` */
	now?: DayCounts & { at: number };
}

export interface DayCounts {
	total: number;
	conflict: Record<string, number>;
	protest: Record<string, number>;
	pairs: Record<string, number>;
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
