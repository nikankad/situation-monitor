// Map configuration: colors, and where the seas and the places headlines name are

import { mentions } from './match';

export interface Ocean {
	name: string;
	lat: number;
	lon: number;
}

export interface RegionCenter {
	name: string;
	lat: number;
	lon: number;
	keywords: string[];
}

export const THREAT_COLORS = {
	critical: '#ff2d55',
	high: '#ff8a1f',
	elevated: '#ffd60a',
	low: '#3ddc84'
} as const;

export const OCEANS: Ocean[] = [
	{ name: 'ATLANTIC', lat: 25, lon: -40 },
	{ name: 'PACIFIC', lat: 0, lon: -150 },
	{ name: 'INDIAN', lat: -20, lon: 75 },
	{ name: 'ARCTIC', lat: 75, lon: 0 },
	{ name: 'SOUTHERN', lat: -60, lon: 0 }
];

export const REGION_CENTERS: RegionCenter[] = [
	// Specific countries/cities (highest priority - check first)
	{
		name: 'ukraine',
		lat: 49.0,
		lon: 32.0,
		keywords: ['ukraine', 'kyiv', 'kiev', 'zelensky', 'crimea', 'donbas', 'kherson', 'bakhmut']
	},
	{
		name: 'russia',
		lat: 55.75,
		lon: 37.6,
		keywords: ['russia', 'moscow', 'kremlin', 'putin', 'russian']
	},
	{
		name: 'china',
		lat: 35.0,
		lon: 105.0,
		keywords: ['china', 'beijing', 'chinese', 'xi jinping', 'ccp']
	},
	{ name: 'taiwan', lat: 23.5, lon: 121.0, keywords: ['taiwan', 'taipei', 'taiwanese', 'tsmc'] },
	{
		name: 'iran',
		lat: 32.0,
		lon: 53.0,
		keywords: ['iran', 'tehran', 'iranian', 'khamenei', 'irgc', 'persian']
	},
	{
		name: 'israel',
		lat: 31.5,
		lon: 35.0,
		keywords: ['israel', 'israeli', 'tel aviv', 'jerusalem', 'netanyahu', 'idf']
	},
	{ name: 'gaza', lat: 31.5, lon: 34.45, keywords: ['gaza', 'hamas', 'palestinian'] },
	{
		name: 'north_korea',
		lat: 40.0,
		lon: 127.0,
		keywords: ['north korea', 'pyongyang', 'kim jong', 'dprk']
	},
	{ name: 'south_korea', lat: 36.5, lon: 127.8, keywords: ['south korea', 'seoul', 'korean'] },
	{ name: 'japan', lat: 36.0, lon: 138.0, keywords: ['japan', 'tokyo', 'japanese'] },
	{ name: 'india', lat: 22.0, lon: 78.0, keywords: ['india', 'delhi', 'modi', 'indian'] },
	{ name: 'pakistan', lat: 30.0, lon: 70.0, keywords: ['pakistan', 'islamabad', 'pakistani'] },
	{ name: 'saudi', lat: 24.0, lon: 45.0, keywords: ['saudi', 'riyadh', 'mbs', 'arabia'] },
	{ name: 'syria', lat: 35.0, lon: 38.0, keywords: ['syria', 'syrian', 'damascus', 'assad'] },
	{ name: 'iraq', lat: 33.0, lon: 44.0, keywords: ['iraq', 'iraqi', 'baghdad'] },
	{ name: 'yemen', lat: 15.5, lon: 48.0, keywords: ['yemen', 'houthi', 'sanaa'] },
	{ name: 'lebanon', lat: 33.9, lon: 35.5, keywords: ['lebanon', 'beirut', 'hezbollah'] },
	{ name: 'turkey', lat: 39.0, lon: 35.0, keywords: ['turkey', 'turkish', 'ankara', 'erdogan'] },
	{ name: 'germany', lat: 51.0, lon: 10.0, keywords: ['germany', 'german', 'berlin', 'scholz'] },
	{ name: 'france', lat: 46.0, lon: 2.0, keywords: ['france', 'french', 'paris', 'macron'] },
	{ name: 'uk', lat: 54.0, lon: -2.0, keywords: ['britain', 'british', 'uk', 'london', 'england'] },
	{ name: 'poland', lat: 52.0, lon: 19.0, keywords: ['poland', 'polish', 'warsaw'] },
	{
		name: 'venezuela',
		lat: 8.0,
		lon: -66.0,
		keywords: ['venezuela', 'caracas', 'maduro', 'venezuelan']
	},
	{ name: 'brazil', lat: -14.0, lon: -51.0, keywords: ['brazil', 'brazilian', 'brasilia'] },
	{ name: 'mexico', lat: 23.0, lon: -102.0, keywords: ['mexico', 'mexican'] },
	{ name: 'canada', lat: 56.0, lon: -106.0, keywords: ['canada', 'canadian', 'ottawa', 'trudeau'] },
	{ name: 'greenland', lat: 72.0, lon: -40.0, keywords: ['greenland', 'nuuk', 'arctic'] },
	{ name: 'sudan', lat: 15.0, lon: 30.0, keywords: ['sudan', 'sudanese', 'khartoum'] },
	{ name: 'ethiopia', lat: 9.0, lon: 39.0, keywords: ['ethiopia', 'ethiopian', 'addis'] },
	{ name: 'somalia', lat: 5.0, lon: 46.0, keywords: ['somalia', 'somali', 'mogadishu'] },
	{ name: 'myanmar', lat: 21.0, lon: 96.0, keywords: ['myanmar', 'burma', 'burmese'] },
	{ name: 'philippines', lat: 13.0, lon: 122.0, keywords: ['philippines', 'filipino', 'manila'] },
	{ name: 'indonesia', lat: -2.0, lon: 118.0, keywords: ['indonesia', 'indonesian', 'jakarta'] },
	{
		name: 'australia',
		lat: -25.0,
		lon: 134.0,
		keywords: ['australia', 'australian', 'canberra', 'sydney']
	},
	{
		name: 'usa',
		lat: 39.0,
		lon: -98.0,
		keywords: [
			'united states',
			'u.s.',
			'us ',
			'america',
			'washington',
			'white house',
			'pentagon',
			'congress',
			'biden',
			'trump'
		]
	},

	// Regions (lower priority - fallback)
	{ name: 'europe', lat: 50.0, lon: 10.0, keywords: ['europe', 'european', 'eu ', 'nato'] },
	{ name: 'middle_east', lat: 29.0, lon: 42.0, keywords: ['middle east', 'mideast'] },
	{ name: 'asia', lat: 35.0, lon: 105.0, keywords: ['asia', 'asian'] },
	{ name: 'africa', lat: 0.0, lon: 20.0, keywords: ['africa', 'african', 'sahel'] },
	{ name: 'south_america', lat: -15.0, lon: -60.0, keywords: ['south america', 'latin america'] },

	// Strategic locations
	{
		name: 'south_china_sea',
		lat: 15.0,
		lon: 115.0,
		keywords: ['south china sea', 'spratly', 'paracel']
	},
	{ name: 'strait_hormuz', lat: 26.5, lon: 56.5, keywords: ['hormuz', 'persian gulf'] },
	{ name: 'red_sea', lat: 20.0, lon: 38.0, keywords: ['red sea', 'bab el-mandeb', 'suez'] },
	{ name: 'baltic', lat: 58.0, lon: 20.0, keywords: ['baltic', 'kaliningrad'] },
	{ name: 'black_sea', lat: 43.0, lon: 35.0, keywords: ['black sea', 'crimea', 'sevastopol'] }
];

// Get coordinates for a news item based on title keywords
export function getNewsCoordinates(
	title: string
): { lat: number; lon: number; region: string } | null {
	for (const region of REGION_CENTERS) {
		for (const keyword of region.keywords) {
			if (mentions(title, keyword)) {
				return { lat: region.lat, lon: region.lon, region: region.name };
			}
		}
	}

	return null;
}
