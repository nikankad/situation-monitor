/**
 * Well-known outlets: name, home country and whether a government runs them.
 *
 * Used to name outlets found by their web address and to compare how outlets in different
 * countries tell a story. "State" means the government owns it and sets its line, as media
 * freedom groups describe it. Publicly funded broadcasters with editorial independence, such as
 * the BBC, are not marked.
 */

export interface OutletInfo {
	name: string;
	/** ISO 3166 alpha-3 */
	home: string;
	state: boolean;
}

const HOMES: Record<string, string> = {
	USA:
		'apnews.com=AP|nytimes.com=The New York Times|washingtonpost.com=The Washington Post|wsj.com=The Wall Street Journal|cnn.com=CNN|' +
		'npr.org=NPR|pbs.org=PBS News|pbsnews.org=PBS News|techcrunch.com=TechCrunch|theverge.com=The Verge|wired.com=Wired|arstechnica.com=Ars Technica|404media.co=404 Media|bleepingcomputer.com=BleepingComputer|restofworld.org=Rest of World|carnegieendowment.org=Carnegie Endowment|icij.org=ICIJ|atlanticcouncil.org=Atlantic Council|technologyreview.com=MIT Tech Review|cisa.gov=CISA Advisories*|whitehouse.gov=White House*|cbsnews.com=CBS News|nbcnews.com=NBC News|abcnews.go.com=ABC News|foxnews.com=Fox News|usatoday.com=USA Today|' +
		'latimes.com=Los Angeles Times|politico.com=Politico|thehill.com=The Hill|axios.com=Axios|semafor.com=Semafor|newsweek.com=Newsweek|time.com=Time|' +
		'theatlantic.com=The Atlantic|theintercept.com=The Intercept|propublica.org=ProPublica|bloomberg.com=Bloomberg|cnbc.com=CNBC|marketwatch.com=MarketWatch|' +
		'businessinsider.com=Business Insider|fortune.com=Fortune|forbes.com=Forbes|upi.com=UPI|voanews.com=Voice of America|rferl.org=Radio Free Europe|' +
		'foreignpolicy.com=Foreign Policy|foreignaffairs.com=Foreign Affairs|thediplomat.com=The Diplomat|cfr.org=CFR|csis.org=CSIS|brookings.edu=Brookings|' +
		'twz.com=The War Zone|usni.org=US Naval Institute|breakingdefense.com=Breaking Defense|defenseone.com=Defense One|defensenews.com=Defense News|' +
		'warontherocks.com=War on the Rocks|thebulletin.org=Bulletin of the Atomic Scientists|lawfaremedia.org=Lawfare|justsecurity.org=Just Security|' +
		'miamiherald.com=Miami Herald|sfgate.com=SFGate|chicagotribune.com=Chicago Tribune|bostonglobe.com=The Boston Globe|csmonitor.com=The Christian Science Monitor|' +
		'nypost.com=New York Post|washingtontimes.com=The Washington Times|washingtonexaminer.com=Washington Examiner|dailykos.com=Daily Kos|breitbart.com=Breitbart',
	GBR:
		'reuters.com=Reuters|bbc.co.uk=BBC|bbc.com=BBC|theguardian.com=The Guardian|thetimes.com=The Times|thetimes.co.uk=The Times|telegraph.co.uk=The Telegraph|' +
		'independent.co.uk=The Independent|the-independent.com=The Independent|ft.com=FT|financialtimes.com=FT|carbonbrief.org=Carbon Brief|economist.com=The Economist|news.sky.com=Sky News|channel4.com=Channel 4 News|' +
		'middleeasteye.net=Middle East Eye|chathamhouse.org=Chatham House|dailymail.co.uk=Daily Mail|mirror.co.uk=The Mirror|express.co.uk=Daily Express|' +
		'standard.co.uk=The Standard|iranintl.com=Iran International|newarab.com=The New Arab|amnesty.org=Amnesty International',
	IRL: 'irishtimes.com=The Irish Times|rte.ie=RTÉ|independent.ie=Irish Independent|irishexaminer.com=Irish Examiner|thejournal.ie=The Journal',
	CAN: 'theglobeandmail.com=The Globe and Mail|thestar.com=Toronto Star|globalnews.ca=Global News|cbc.ca=CBC|ctvnews.ca=CTV News|nationalpost.com=National Post',
	AUS: 'abc.net.au=ABC Australia|smh.com.au=The Sydney Morning Herald|theage.com.au=The Age|news.com.au=News.com.au|theaustralian.com.au=The Australian|sbs.com.au=SBS|lowyinstitute.org=Lowy Institute',
	NZL: 'rnz.co.nz=RNZ|nzherald.co.nz=NZ Herald|stuff.co.nz=Stuff',
	FRA: 'france24.com=France 24|rfi.fr=RFI|euronews.com=Euronews|lemonde.fr=Le Monde',
	DEU: 'dw.com=DW|spiegel.de=Der Spiegel|ecfr.eu=ECFR|thelocal.de=The Local Germany',
	BEL: 'politico.eu=Politico Europe|euobserver.com=EUobserver|euractiv.com=Euractiv|brusselstimes.com=The Brussels Times|crisisgroup.org=Crisis Group|rapporteur.com=Rapporteur',
	NLD: 'nltimes.nl=NL Times|dutchnews.nl=DutchNews|bellingcat.com=Bellingcat|occrp.org=OCCRP',
	ITA: 'ansa.it=ANSA|wantedinrome.com=Wanted in Rome',
	ESP: 'elpais.com=El País|thelocal.es=The Local Spain',
	PRT: 'theportugalnews.com=The Portugal News',
	CHE: 'swissinfo.ch=Swissinfo',
	SWE: 'thelocal.se=The Local Sweden|sipri.org=SIPRI',
	NOR: 'newsinenglish.no=News in English Norway|thebarentsobserver.com=The Barents Observer',
	FIN: 'yle.fi=Yle|helsinkitimes.fi=Helsinki Times',
	DNK: 'thelocal.dk=The Local Denmark',
	EST: 'news.err.ee=ERR News',
	LVA: 'eng.lsm.lv=LSM|meduza.io=Meduza|theins.press=The Insider',
	LTU: 'lrt.lt=LRT',
	POL: 'notesfrompoland.com=Notes from Poland|tvpworld.com=TVP World|thefirstnews.com=The First News',
	CZE: 'english.radio.cz=Radio Prague',
	HUN: 'dailynewshungary.com=Daily News Hungary|hungarytoday.hu=Hungary Today',
	ROU: 'romania-insider.com=Romania Insider',
	BGR: 'novinite.com=Novinite|bta.bg=BTA',
	SRB: 'b92.net=B92|n1info.rs=N1 Serbia|balkaninsight.com=Balkan Insight',
	GRC: 'ekathimerini.com=Kathimerini|keeptalkinggreece.com=Keep Talking Greece',
	CYP: 'cyprus-mail.com=Cyprus Mail',
	UKR:
		'kyivindependent.com=The Kyiv Independent|kyivpost.com=Kyiv Post|pravda.com.ua=Ukrainska Pravda|pravda.ua=Ukrainska Pravda|ukrinform.net=Ukrinform*|unian.info=UNIAN|interfax.com.ua=Interfax-Ukraine|' +
		'euromaidanpress.com=Euromaidan Press',
	GEO: 'civil.ge=Civil Georgia|agenda.ge=Agenda.ge*',
	ARM: 'armenpress.am=Armenpress*|news.am=News.am',
	AZE: 'azernews.az=Azernews|trend.az=Trend|apa.az=APA|azertag.az=Azertac*',
	RUS: 'rt.com=RT*|tass.com=TASS*|sputniknews.com=Sputnik*|sputnikglobe.com=Sputnik*|themoscowtimes.com=The Moscow Times|interfax.com=Interfax|en.kremlin.ru=Kremlin*|pravda.ru=Pravda.ru',
	BLR: 'eng.belta.by=BelTA*',
	KAZ: 'astanatimes.com=The Astana Times*',
	CHN:
		'xinhuanet.com=Xinhua*|news.cn=Xinhua*|globaltimes.cn=Global Times*|chinadaily.com.cn=China Daily*|cgtn.com=CGTN*|ecns.cn=ECNS*|' +
		'peopledaily.com.cn=People’s Daily*|en.people.cn=People’s Daily*|scmp.com=South China Morning Post|hongkongfp.com=Hong Kong Free Press|chinadigitaltimes.net=China Digital Times',
	TWN: 'taipeitimes.com=Taipei Times|focustaiwan.tw=Focus Taiwan|taiwannews.com.tw=Taiwan News',
	JPN: 'japantimes.co.jp=The Japan Times|asia.nikkei.com=Nikkei Asia|kyodonews.net=Kyodo News|nhk.or.jp=NHK|asahi.com=The Asahi Shimbun|mainichi.jp=The Mainichi|japannews.yomiuri.co.jp=The Japan News',
	KOR: 'yna.co.kr=Yonhap|koreaherald.com=The Korea Herald|koreatimes.co.kr=The Korea Times|koreajoongangdaily.joins.com=Korea JoongAng Daily',
	PRK: 'kcna.kp=KCNA*|kcna.co.jp=KCNA*',
	IND:
		'thehindu.com=The Hindu|indiatimes.com=The Times of India|hindustantimes.com=Hindustan Times|indianexpress.com=The Indian Express|ndtv.com=NDTV|indiatoday.in=India Today|' +
		'thewire.in=The Wire|scroll.in=Scroll|aninews.in=ANI|deccanherald.com=Deccan Herald|livemint.com=Mint|wionews.com=WION|firstpost.com=Firstpost',
	PAK: 'dawn.com=Dawn|geo.tv=Geo News|tribune.com.pk=The Express Tribune|thenews.com.pk=The News International|pakistantoday.com.pk=Pakistan Today|nation.com.pk=The Nation|app.com.pk=APP*',
	BGD: 'thedailystar.net=The Daily Star|bdnews24.com=bdnews24|dhakatribune.com=Dhaka Tribune|prothomalo.com=Prothom Alo',
	LKA: 'dailymirror.lk=Daily Mirror|newsfirst.lk=News First|adaderana.lk=Ada Derana',
	NPL: 'kathmandupost.com=The Kathmandu Post',
	AFG: 'khaama.com=Khaama Press|tolonews.com=TOLOnews|ariananews.af=Ariana News|pajhwok.com=Pajhwok',
	SGP: 'straitstimes.com=The Straits Times|channelnewsasia.com=CNA',
	MYS: 'thestar.com.my=The Star|malaymail.com=Malay Mail|nst.com.my=New Straits Times|freemalaysiatoday.com=Free Malaysia Today|bernama.com=Bernama*',
	IDN: 'thejakartapost.com=The Jakarta Post|antaranews.com=Antara*|en.tempo.co=Tempo',
	PHL: 'rappler.com=Rappler|inquirer.net=Philippine Daily Inquirer|philstar.com=The Philippine Star|gmanetwork.com=GMA News|pna.gov.ph=PNA*',
	THA: 'bangkokpost.com=Bangkok Post|nationthailand.com=The Nation Thailand|irrawaddy.com=The Irrawaddy',
	VNM: 'vnexpress.net=VnExpress|vietnamnews.vn=Viet Nam News*|vietnamplus.vn=VietnamPlus*',
	KHM: 'phnompenhpost.com=The Phnom Penh Post|khmertimeskh.com=Khmer Times',
	MMR: 'myanmar-now.org=Myanmar Now',
	ISR: 'timesofisrael.com=The Times of Israel|jpost.com=The Jerusalem Post|haaretz.com=Haaretz|ynetnews.com=Ynet|israelnationalnews.com=Arutz Sheva|i24news.tv=i24NEWS|jns.org=JNS',
	PSE: 'wafa.ps=WAFA*|english.wafa.ps=WAFA*|maannews.net=Ma’an',
	LBN: 'naharnet.com=Naharnet|lorientlejour.com=L’Orient-Le Jour|today.lorientlejour.com=L’Orient Today|almanar.com.lb=Al-Manar|nna-leb.gov.lb=NNA*',
	SYR: 'sana.sy=SANA*|enabbaladi.net=Enab Baladi',
	IRQ: 'rudaw.net=Rudaw|kurdistan24.net=Kurdistan24|iraqinews.com=Iraqi News|shafaq.com=Shafaq News',
	IRN: 'presstv.ir=Press TV*|irna.ir=IRNA*|en.irna.ir=IRNA*|tehrantimes.com=Tehran Times*|mehrnews.com=Mehr*|tasnimnews.com=Tasnim*|farsnews.ir=Fars*|isna.ir=ISNA',
	SAU: 'arabnews.com=Arab News|saudigazette.com.sa=Saudi Gazette|spa.gov.sa=SPA*|english.alarabiya.net=Al Arabiya*|alarabiya.net=Al Arabiya*',
	ARE: 'thenationalnews.com=The National|gulfnews.com=Gulf News|khaleejtimes.com=Khaleej Times|wam.ae=WAM*',
	QAT: 'aljazeera.com=Al Jazeera|gulf-times.com=Gulf Times|thepeninsulaqatar.com=The Peninsula|qna.org.qa=QNA*',
	KWT: 'kuwaittimes.com=Kuwait Times|kuna.net.kw=KUNA*',
	OMN: 'timesofoman.com=Times of Oman',
	YEM: 'yemenonline.info=Yemen Online|saba.ye=Saba*',
	JOR: 'jordantimes.com=The Jordan Times|petra.gov.jo=Petra*',
	EGY: 'english.ahram.org.eg=Ahram Online*|egypttoday.com=Egypt Today|dailynewsegypt.com=Daily News Egypt|madamasr.com=Mada Masr',
	TUR: 'aa.com.tr=Anadolu*|dailysabah.com=Daily Sabah|hurriyetdailynews.com=Hürriyet Daily News|trtworld.com=TRT World*|turkishminute.com=Turkish Minute|bianet.org=Bianet',
	LBY: 'libyaherald.com=Libya Herald|libyaobserver.ly=The Libya Observer',
	MAR: 'moroccoworldnews.com=Morocco World News|hespress.com=Hespress',
	DZA: 'aps.dz=APS*',
	NGA:
		'premiumtimesng.com=Premium Times|punchng.com=Punch|vanguardngr.com=Vanguard|guardian.ng=The Guardian Nigeria|thisdaylive.com=ThisDay|dailytrust.com=Daily Trust|' +
		'channelstv.com=Channels TV|saharareporters.com=Sahara Reporters|thecable.ng=TheCable',
	GHA: 'ghanaweb.com=GhanaWeb|myjoyonline.com=MyJoyOnline|graphic.com.gh=Graphic Online|ghanamma.com=Ghanamma',
	KEN: 'nation.africa=Nation|the-star.co.ke=The Star Kenya|standardmedia.co.ke=The Standard Kenya|theeastafrican.co.ke=The EastAfrican|capitalfm.co.ke=Capital FM',
	UGA: 'monitor.co.ug=Daily Monitor|newvision.co.ug=New Vision*',
	TZA: 'thecitizen.co.tz=The Citizen|dailynews.co.tz=Daily News*',
	RWA: 'newtimes.co.rw=The New Times',
	ETH: 'addisstandard.com=Addis Standard|ena.et=ENA*|thereporterethiopia.com=The Reporter',
	SDN: 'sudantribune.com=Sudan Tribune|dabangasudan.org=Dabanga',
	SSD: 'radiotamazuj.org=Radio Tamazuj|eyeradio.org=Eye Radio',
	SOM: 'garoweonline.com=Garowe Online|hiiraan.com=Hiiraan Online|shabellemedia.com=Shabelle',
	ZAF: 'dailymaverick.co.za=Daily Maverick|news24.com=News24|iol.co.za=IOL|mg.co.za=Mail & Guardian|timeslive.co.za=TimesLIVE|ewn.co.za=EWN|issafrica.org=ISS Africa|allafrica.com=AllAfrica',
	ZWE: 'herald.co.zw=The Herald*|newzimbabwe.com=New Zimbabwe|thezimbabwemail.com=The Zimbabwe Mail',
	CMR: 'journalducameroun.com=Journal du Cameroun|mimimefoinfos.com=Mimi Mefo',
	SEN: 'dakaractu.com=Dakaractu',
	MEX: 'mexiconewsdaily.com=Mexico News Daily|insightcrime.org=InSight Crime',
	CUB: 'granma.cu=Granma*|en.granma.cu=Granma*|14ymedio.com=14ymedio|cubadebate.cu=Cubadebate*|plenglish.com=Prensa Latina*',
	VEN: 'telesurenglish.net=teleSUR*|venezuelanalysis.com=Venezuelanalysis|caracaschronicles.com=Caracas Chronicles',
	COL: 'colombiareports.com=Colombia Reports|thebogotapost.com=The Bogotá Post',
	BRA: 'brazilian.report=The Brazilian Report|agenciabrasil.ebc.com.br=Agência Brasil*|folha.uol.com.br=Folha de S.Paulo|riotimesonline.com=The Rio Times',
	ARG: 'batimes.com.ar=Buenos Aires Times|buenosairesherald.com=Buenos Aires Herald',
	URY: 'mercopress.com=MercoPress',
	HTI: 'haitiantimes.com=The Haitian Times',
	JAM: 'jamaicaobserver.com=Jamaica Observer|jamaica-gleaner.com=The Gleaner'
};

/** Outlets that call no single country home. */
const INTERNATIONAL =
	'news.un.org=UN News|reliefweb.int=ReliefWeb|who.int=WHO|unocha.org=UN OCHA|unhcr.org=UNHCR|wfp.org=World Food Programme|msf.org=MSF|hrw.org=Human Rights Watch|icrc.org=Red Cross|thenewhumanitarian.org=The New Humanitarian|globalvoices.org=Global Voices';

export const DIRECTORY: ReadonlyMap<string, OutletInfo> = new Map(
	[...Object.entries(HOMES), ['', INTERNATIONAL]].flatMap(([home, list]) =>
		list.split('|').map((entry): [string, OutletInfo] => {
			const [domain, label] = entry.split('=');
			const state = label.endsWith('*');
			return [domain, { name: state ? label.slice(0, -1) : label, home, state }];
		})
	)
);

const byName = new Map([...DIRECTORY.values()].map((o) => [o.name, o]));

/** The outlet at a web address, trying "news.example.com" and then "example.com". */
export function outletAt(domain: string): OutletInfo | undefined {
	for (let host = domain; host.includes('.'); host = host.slice(host.indexOf('.') + 1)) {
		const found = DIRECTORY.get(host);
		if (found) return found;
	}
	return undefined;
}

/** The outlet with this name, or the one at this address when the name is one. */
export function outletNamed(source: string): OutletInfo | undefined {
	return byName.get(source) ?? outletAt(source.toLowerCase());
}
