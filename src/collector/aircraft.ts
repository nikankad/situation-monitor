/** What military aircraft are for, and which country they are registered to. */

const ROLES: Array<[string, RegExp]> = [
	// Militaries fly the 767 and the A330 mostly as tankers
	['Tanker', /^(K35|KC|K46|B762|A332|MRTT|IL78)/],
	['Surveillance', /^(R135|E3|E2|E6|E7|E8|P8|P3|P1$|U2|Q4|Q9|MQ|RQ|GLF5S|SENT|BE20R|RC|EP3|A50)/],
	['Fighter or bomber', /^(F\d|B52|B1$|B2$|EUFI|RFAL|TYPH|SU\d|MG\d|A10|TOR|HAR|J\d)/],
	[
		'Helicopter',
		/^(H\d|UH|CH|AH|EH|NH|EC\d|AS\d|A139|A169|LYNX|PUMA|B06|B412|S61|S92|MI\d|V22|G2CA)/
	],
	[
		'Transport',
		/^(C2$|C5|C17|C130|C30J|C160|C390|C30J|A400|A124|IL76|AN\d|CN35|C27J|C295|B7\d|A3\d)/
	],
	['Trainer', /^(T\d|TEX2|HAWK|PC\d|TUCA|M346|L39|G12|G120|DA4)/]
];

/** Light aircraft of flying clubs on military airfields */
export const LIGHT = /^(C1[5-9]\d|C1[5-9][A-Z]|C2[01]\d|DA[24]\d|PA?\d\d[A-Z]?|SR2\d|GLID)$/;

export function roleOf(type: string): string {
	return ROLES.find(([, pattern]) => pattern.test(type))?.[0] ?? 'Other';
}

/** Blocks of aircraft addresses that ICAO gives each country: [first, last, country]. */
const BLOCKS: Array<[number, number, string]> = [
	[0x008000, 0x00ffff, 'ZAF'],
	[0x010000, 0x017fff, 'EGY'],
	[0x06a000, 0x06afff, 'QAT'],
	[0x0ac000, 0x0acfff, 'COL'],
	[0x0d0000, 0x0d7fff, 'MEX'],
	[0x100000, 0x1fffff, 'RUS'],
	[0x300000, 0x33ffff, 'ITA'],
	[0x340000, 0x37ffff, 'ESP'],
	[0x380000, 0x3bffff, 'FRA'],
	[0x3c0000, 0x3fffff, 'DEU'],
	[0x400000, 0x43ffff, 'GBR'],
	[0x440000, 0x447fff, 'AUT'],
	[0x448000, 0x44ffff, 'BEL'],
	[0x458000, 0x45ffff, 'DNK'],
	[0x460000, 0x467fff, 'FIN'],
	[0x468000, 0x46ffff, 'GRC'],
	[0x470000, 0x477fff, 'HUN'],
	[0x478000, 0x47ffff, 'NOR'],
	[0x480000, 0x487fff, 'NLD'],
	[0x488000, 0x48ffff, 'POL'],
	[0x490000, 0x497fff, 'PRT'],
	[0x498000, 0x49ffff, 'CZE'],
	[0x4a0000, 0x4a7fff, 'ROU'],
	[0x4a8000, 0x4affff, 'SWE'],
	[0x4b0000, 0x4b7fff, 'CHE'],
	[0x4b8000, 0x4bffff, 'TUR'],
	[0x4ca000, 0x4cafff, 'IRL'],
	[0x508000, 0x50ffff, 'UKR'],
	[0x710000, 0x717fff, 'SAU'],
	[0x718000, 0x71ffff, 'KOR'],
	[0x728000, 0x72ffff, 'IRQ'],
	[0x730000, 0x737fff, 'IRN'],
	[0x738000, 0x73ffff, 'ISR'],
	[0x740000, 0x747fff, 'JOR'],
	[0x750000, 0x757fff, 'MYS'],
	[0x758000, 0x75ffff, 'PHL'],
	[0x760000, 0x767fff, 'PAK'],
	[0x768000, 0x76ffff, 'SGP'],
	[0x780000, 0x7bffff, 'CHN'],
	[0x7c0000, 0x7fffff, 'AUS'],
	[0x800000, 0x83ffff, 'IND'],
	[0x840000, 0x87ffff, 'JPN'],
	[0x880000, 0x887fff, 'THA'],
	[0x896000, 0x896fff, 'ARE'],
	[0x8a0000, 0x8a7fff, 'IDN'],
	[0xa00000, 0xafffff, 'USA'],
	[0xc00000, 0xc3ffff, 'CAN'],
	[0xc80000, 0xc87fff, 'NZL'],
	[0xe00000, 0xe3ffff, 'ARG'],
	[0xe40000, 0xe7ffff, 'BRA']
];

export function registeredIn(address: string): string | null {
	const n = parseInt(address, 16);
	return BLOCKS.find(([first, last]) => n >= first && n <= last)?.[2] ?? null;
}
