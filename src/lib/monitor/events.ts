/** What kind of event a headline describes. A headline can be more than one kind, or none. */

export const KINDS = {
	conflict: 'Conflict',
	diplomacy: 'Diplomacy',
	politics: 'Politics',
	economy: 'Economy',
	unrest: 'Unrest',
	disaster: 'Disaster',
	cyber: 'Cyber',
	nuclear: 'Nuclear',
	humanitarian: 'Humanitarian'
} as const;

export type Kind = keyof typeof KINDS;

const PATTERNS: Record<Kind, RegExp> = {
	conflict:
		/\b(wars?|warfare|warplanes?|warships?|air ?strikes?|(Russian?|Israeli?|Ukrain\w+|US|U\.S\.|American|Iran\w*|Houthi|Saudi|Turk\w+|Pakistan\w*|drone|missile|deadly) strikes?|strikes? (on|in|near|hit|kill\w*|across|leave)|(?<!\b(heart|panic|shark|asthma|cyber|dog|bear|personal) )attack(s|ed|ing)?|military|army|air force|Hezbollah|Hizbullah|Hamas|Houthis?|Taliban|Islamic State|Boko Haram|missiles?|drones?|shelling|bomb(s|ed|ing|ings|er|ers)?|troops|offensive|invasion|invade[sd]?|cease-?fires?|truce|militants?|rebels?|insurgen\w+|jihadists?|terror\w*|hostages?|gunmen|frontlines?|artillery|blockade[sd]?|naval|military (action|operation|strike|base|aid|exercise|drill|buildup)s?|soldiers?|clash(es)?|ambush\w*|airspace|fighter jets?|assassinat\w+|killed in (an? )?(attack|strike|raid))\b/i,
	diplomacy:
		/\b(talks|summit|treaty|diploma\w+|ambassadors?|envoys?|foreign ministers?|negotiat\w+|peace (plan|deal|process|talks)|United Nations|UN Security Council|Security Council|NATO|G7|G20|BRICS|ASEAN|African Union|European Union|bilateral|state visit|recogni[sz]es?|accord|extradit\w+)\b/i,
	politics:
		/\b(elections?|electoral|ballots?|voters?|parliament\w*|prime minister|presidential|president|coalition|cabinet|referendum|impeach\w*|resigns?|resignation|opposition leader|constitution\w*|supreme court|coup|junta|inaugurat\w+|snap poll|legislat\w+|senate|congress)\b/i,
	economy:
		/\b(sanctions?|tariffs?|trade (war|deal|talks|ban)|export (ban|bill|control|curb)s?|embargo\w*|inflation|recession|central bank|interest rates?|currency|oil|crude|gas (pipeline|supply|prices?)|OPEC\+?|debt|default|IMF|World Bank|supply chains?|econom\w+|bonds?)\b/i,
	unrest:
		/\b(protest\w*|riots?|rioting|demonstrat(ion|ions|ors?)|unrest|crackdown|general strike|uprising|martial law|state of emergency|curfew|mass arrests?|dissidents?)\b/i,
	disaster:
		/\b(earthquakes?|quake|tsunami|hurricane|typhoon|cyclone|floods?|flooding|wildfires?|eruption|volcano\w*|landslides?|drought|heatwave|heat alert|storms?|tornado\w*|plane crash|derail\w*|capsiz\w*)\b/i,
	cyber:
		/\b(cyber\w*|hack(s|ed|ers?|ing)?|ransomware|data breach\w*|malware|spyware|phishing|zero-day|vulnerabilit\w+|undersea cables?|disinformation|deepfakes?)\b/i,
	nuclear:
		/\b(nuclear|uranium|enrich(ed|ment)|IAEA|ICBMs?|warheads?|ballistic|plutonium|non-?proliferation)\b/i,
	humanitarian:
		/\b(refugees?|asylum|migrants?|displaced|displacement|famine|starvation|malnutrition|humanitarian|aid (convoy|workers?|trucks?|groups?|agenc\w+)|Ebola|cholera|mpox|outbreak|genocide|war crimes?|human rights|UNHCR|Red Cross|Red Crescent)\b/i
};

export function kindsOf(title: string): Kind[] {
	return (Object.keys(PATTERNS) as Kind[]).filter((kind) => PATTERNS[kind].test(title));
}

const SPORT =
	/\b(NBA|NFL|MLB|NHL|UFC|FIFA|UEFA|Premier League|Champions League|World Cup|Olympics?|football(er|ers)?|cricket(er|ers)?|rugby|tennis|Formula 1|grand prix|striker|midfielder|goalkeeper|quarterback|T20|ODI|wickets?|innings|relegation|playoffs?|semi-?finals?|quarter-?finals?|touchdown|hat-trick|goal drought|Man(chester)? (United|City)|Super Bowl|yachts?|regatta|medal(s|ist)?|squad|world record|Grand Slam|marathon|Commanders|Chiefs)\b/i;
const REGION =
	/\b(Middle East|Europe|European|EU|Africa|African|Sahel|Asia|Asian|Indo-Pacific|Balkans?|Caucasus|Arctic|Latin America|Global South|NATO)\b/;

/**
 * Whether a headline is about world affairs. Outlets that cover little else count if they name a
 * place or a kind of event. The "strict" ones (business, technology, general news) need both, or
 * a cyber, nuclear or conflict story, because most of what they carry is about other things.
 */
export function isWorldAffairs(
	title: string,
	strict: boolean,
	countries: string[],
	kinds: Kind[]
): boolean {
	if (SPORT.test(title)) return false;
	const placed = countries.length > 0 || REGION.test(title);
	if (strict) {
		return (
			(placed && kinds.length > 0) ||
			kinds.some((k) => ['conflict', 'cyber', 'nuclear'].includes(k))
		);
	}
	return placed || kinds.length > 0;
}

/** Kinds that raise a country's watch level. */
export const SERIOUS: ReadonlySet<Kind> = new Set(['conflict', 'unrest', 'nuclear']);
