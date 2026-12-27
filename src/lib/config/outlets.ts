/**
 * News outlets on Bluesky, whose public stream carries each post as it is published.
 *
 * Accounts are listed by their permanent id. Each one's name on Bluesky, in the comment, is the
 * outlet's own web address or carries Bluesky's verified mark, so none is an impostor's. All write
 * in English, because countries and kinds of event are read from English headlines.
 */

import type { NewsCategory } from '$lib/types';

export interface Outlet {
	name: string;
	category: NewsCategory;
	/** Covers much besides world affairs, so its headlines need stronger signs of being about them */
	strict: boolean;
}

const group = (
	category: NewsCategory,
	strict: boolean,
	accounts: Record<string, string>
): Array<[string, Outlet]> =>
	Object.entries(accounts).map(([did, name]) => [did, { name, category, strict }]);

export const OUTLETS: ReadonlyMap<string, Outlet> = new Map([
	// World news
	...group('politics', false, {
		'did:plc:jbvnehrrdqoulco4rf5gxg5r': 'Reuters', // reuters.com
		'did:plc:a67zdrt4nl2tv2qojpngogbq': 'AP', // apnews.com
		'did:plc:vovinwhtulbsx4mwfw26r5ni': 'The Guardian', // theguardian.com
		'did:plc:2lofqead276vtc5647ye7sl2': 'Al Jazeera', // aljazeera.com
		'did:plc:klknudxgybzgrr4nkyjm2owg': 'The Times', // thetimes.com
		'did:plc:bak7f4b3jsiqlpyo6o4ejaji': 'Politico Europe', // politico.eu
		'did:plc:6uybbvnd3pfjh5oztjngzdss': 'Euronews', // euronews.com
		'did:plc:npdxsw4zvih4gcyqppoql7qk': 'Rapporteur', // rapporteur.com
		'did:plc:xnmkjaouspdzqv4hzvvcf3j3': 'EUobserver', // euobserver.com
		'did:plc:chrnwu7dgtrbnqjboekecqrg': 'Nikkei Asia', // asia.nikkei.com
		'did:plc:rddeinqb45gzem3n3zyma7im': 'The Japan Times', // japantimes.co.jp
		'did:plc:ayvwywv74nznrdd5nxera5wa': 'Hong Kong Free Press', // hongkongfp.com
		'did:plc:xta63iqnrhi7tzp7y7b2mppi': 'The Diplomat', // thediplomat.com
		'did:plc:4d3enxq3fk4ukwwupihczbjg': 'The National', // thenationalnews.com
		'did:plc:pcqzb7h2f5f3hyxvjuphjvdm': 'The Times of Israel', // timesofisrael.com
		'did:plc:yazbevg3wkzp5llnzb44tqgh': 'The Kyiv Independent', // kyivindependent.com
		'did:plc:gzqhucwylp2oah35ra76oyju': 'Kyiv Post', // kyivpost.com
		'did:plc:miwyf5eoyo33nj2y4gzilfc5': 'Ukrainska Pravda', // pravda.ua
		'did:plc:dfbxu43srqkd2xplm2qborth': 'The Moscow Times', // themoscowtimes.com
		'did:plc:kpkqu7odzhelr2idxytethe7': 'Meduza', // meduza.io
		'did:plc:lysaow3f2tl5mp65wfphmv6q': 'The Insider', // theins.press
		'did:plc:jzgxfxf3qkwfqbsnah2dikkm': 'Civil Georgia', // civil.ge
		'did:plc:ppd3ypfty6f2rlonrydgsjgj': 'China Digital Times', // chinadigitaltimes.net
		'did:plc:m5mauk2a3xu2j5nbjbzifm4z': 'Foreign Policy', // foreignpolicy.com
		'did:plc:572hutetu6rfcrof4jyzm6xi': 'Channel 4 News' // channel4news.bsky.social
	}),
	// General news
	...group('politics', true, {
		'did:plc:eclio37ymobqex2ncko63h4r': 'The New York Times', // nytimes.com
		'did:plc:k5nskatzhyxersjilvtnz4lh': 'The Washington Post', // washingtonpost.com
		'did:plc:i3fhjvvkbmirhyu4aeihhrnv': 'The Wall Street Journal', // wsj.com
		'did:plc:dzezcmpb3fhcpns4n4xm4ur5': 'CNN', // cnn.com
		'did:plc:ln72v57ivz2g46uqf4xxqiuh': 'NPR', // npr.org
		'did:plc:dtwphuxvtvimwtra5yh4ujt4': 'PBS News', // pbsnews.org
		'did:plc:3bxtpdpr73tf7tldv5q4oyqc': 'CBS News', // cbsnews.com
		'did:plc:wmho6q2uiyktkam3jsvrms3s': 'NBC News', // nbcnews.com
		'did:plc:2h5oj7dfciesiknuazc3s3mo': 'USA Today', // usatoday.com
		'did:plc:d2jith367s6ybc3ldsusgdae': 'Los Angeles Times', // latimes.com
		'did:plc:yf6hctt2ug3qyfty4in64yob': 'Politico', // politico.com
		'did:plc:longoqrn76dzlzuczatyu6np': 'The Hill', // thehill.com
		'did:plc:f6avy7jkujdhusski5n64joj': 'Axios', // axios.com
		'did:plc:2jwxoziacifmtqa5felhqms6': 'Semafor', // semafor.com
		'did:plc:aonrplpou355iyrtvtimbj2q': 'Newsweek', // newsweek.com
		'did:plc:nyxviptfyic2lvuorkr5yy3y': 'The Atlantic', // theatlantic.com
		'did:plc:vtwv2edeyhasfqgd53x5yius': 'The Intercept', // theintercept.com
		'did:plc:k4jt6heuiamymgi46yeuxtpt': 'ProPublica', // propublica.org
		'did:plc:yc54nj2zlnqrdotewpkbrauy': 'The Independent', // the-independent.com
		'did:plc:465tbrqfeduj3lhludc6nbog': 'The Irish Times', // irishtimes.com
		'did:plc:ilo5g7lh5xvh7ppgl7xqygpk': 'RTÉ', // rte.ie
		'did:plc:g46lsajb4yjsxnpzut7al6cg': 'The Brussels Times', // brusselstimes.com
		'did:plc:frsmpfsvbef2aljdjzekylih': 'NL Times', // nltimes.nl
		'did:plc:ppvk7zgqniviafvy46nl6op3': 'The Hindu', // thehindu.com
		'did:plc:7v6ep3lckb5f2uaw62b4khev': 'ABC Australia', // news.abc.net.au
		'did:plc:y3xrmnwvkvsq4tqcsgwch4na': 'The Globe and Mail', // theglobeandmail.com
		'did:plc:w5pxbmkjntxfw6mt4emennhv': 'Toronto Star', // thestar.com
		'did:plc:dl733qoamovlx7pxkcymfbvi': 'Global News', // globalnews.ca
		'did:plc:g2syplhduvniqojxe2qpc4uh': 'The Conversation' // uk.theconversation.com
	}),
	// Business
	...group('finance', true, {
		'did:plc:uewxgchsjy4kmtu7dcxa77us': 'Bloomberg', // bloomberg.com
		'did:plc:5u54z2qgkq43dh2nzwzdbbhb': 'FT', // financialtimes.com
		'did:plc:mhzk3blh4pfxo3fqh2meowbb': 'The Economist', // economist.com
		'did:plc:m7ks2xhfuku7errrtfjux2lg': 'CNBC', // cnbc.com
		'did:plc:mkvth2qwl7mohbagow7macxl': 'MarketWatch', // marketwatch.com
		'did:plc:azsiq6a5plbpa7ekw7pdrnum': 'Business Insider', // businessinsider.com
		'did:plc:cl7awuutp2yyt7umofer4djk': 'Fortune' // fortune.com
	}),
	// Technology and climate
	...group('tech', true, {
		'did:plc:vtpyqvwce4x6gpa5dcizqecy': 'TechCrunch', // techcrunch.com
		'did:plc:7exlcsle4mjfhu3wnhcgizz6': 'The Verge', // theverge.com
		'did:plc:inz4fkbbp7ms3ixufw6xuvdi': 'Wired', // wired.com
		'did:plc:wld6fad6xsm4tz4kfkoikun2': 'Ars Technica', // arstechnica.com
		'did:plc:vcepp6trx4vpe5ourxso4tjl': '404 Media', // 404media.co
		'did:plc:hbdc3q6k5lforao5vyuarvsp': 'Rest of World', // restofworld.org
		'did:plc:kbdifeeymt5ppkl4gtq3i7be': 'BleepingComputer', // bleepingcomputer.com
		'did:plc:2d6kuvaoa7qi6bq5cwq4isee': 'Carbon Brief', // carbonbrief.org
		'did:plc:zme3usssbyhtqtg2rsilkeh4': 'Inside Climate News' // insideclimatenews.org
	}),
	// Security and foreign policy
	...group('intel', false, {
		'did:plc:pc2h3k5a3adhg7lkkcfkwhvc': 'Foreign Affairs', // foreignaffairs.com
		'did:plc:mxrblrevl3divnsgg47t7r7n': 'Chatham House', // chathamhouse.org
		'did:plc:vqzg7mjoyhvdtkgjv35dtphc': 'CSIS', // csis.org
		'did:plc:i2ocrgqnywxn43uruiffjhlt': 'ECFR', // ecfr.eu
		'did:plc:wry3kwhzw56muq77e663zaz3': 'CFR', // cfr.org
		'did:plc:xs7gq62ft7xnqwmh65zfo7jw': 'Crisis Group', // crisisgroup.org
		'did:plc:36xnjtopl7jqs3zjeghj262l': 'Carnegie Endowment', // carnegieendowment.org
		'did:plc:t2drzqtqmdficodc46imon5c': 'Brookings', // brookings.edu
		'did:plc:qc3bqymjhgder6axrkongmf4': 'SIPRI', // sipri.org
		'did:plc:4crytqwvj4ehonipglqe5ctf': 'Bulletin of the Atomic Scientists', // thebulletin.org
		'did:plc:bj6a7q7sbqu2vil6bviysjgg': 'Lawfare', // lawfaremedia.org
		'did:plc:a74tjogmmhz5w2skcog54ssv': 'Just Security', // justsecurity.org
		'did:plc:xjwthfz6kxrtd7r2gvuk5x7o': 'The War Zone', // twz.com
		'did:plc:qzjsm2iv42oqnysezs75ru3o': 'US Naval Institute', // usni.org
		'did:plc:ji4gwgftlixz67y5rpcjulk7': 'Breaking Defense', // breakingdefense.com
		'did:plc:e4on4qb5rhlr56fb4lgvjoc3': 'InSight Crime', // insightcrime.org
		'did:plc:sb54dpdfefflykmf5bcfvr7t': 'Bellingcat', // bellingcat.com
		'did:plc:qnhy4hutfhm2lyx4geipgoer': 'ICIJ', // icij.org
		'did:plc:axqfxntrrgfanh4pguuhsknp': 'OCCRP' // occrp.org
	}),
	// International bodies and aid groups
	...group('gov', true, {
		'did:plc:univ47kzorwxjih3lqzrnwmv': 'WHO', // who.int
		'did:plc:vo3sufoyxt7t4lrif7gdwy53': 'UN OCHA', // unocha.org
		'did:plc:t3wq4mb3cifph6ywthtpgaoc': 'UNHCR', // unhcr.org
		'did:plc:tx44repcjwmqnl4ivni5kqve': 'World Food Programme', // wfp.org
		'did:plc:u6pdhna63su3sqjlqnxf566e': 'Red Cross', // icrc.org
		'did:plc:5g6il2qthux3wa4wscq52opv': 'MSF', // msf.org
		'did:plc:n5ygsvktcea43nu54t3sv2ic': 'Human Rights Watch', // hrw.org
		'did:plc:2i2ayysyi5ejqdzon2a6rais': 'Amnesty International', // amnesty.org
		'did:plc:oxo226vi7t2btjokm2buusoy': 'European Commission' // ec.europa.eu
	})
]);
