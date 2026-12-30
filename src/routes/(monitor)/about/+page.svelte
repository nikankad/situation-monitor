<!-- Where the data comes from, how it is worked out, and what it can't tell you. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { HAS_ACCOUNTS } from '$lib/monitor/account.svelte';
	import { archive } from '$lib/monitor/archive.svelte';
	import { OUTLETS } from '$lib/config/outlets';
	import { compare } from '$lib/archive/baseline';
	import { COUNTRIES } from '$lib/monitor/countries';
	import { clock, count } from '$lib/monitor/derive';
	import { world } from '$lib/monitor/world.svelte';

	const STATES = {
		ok: 'Working',
		waiting: 'Waiting',
		down: 'Not answering',
		off: 'Not set up'
	} as const;

	const EVERYWHERE = COUNTRIES.map((c) => c.code);
	const world90 = $derived(compare(archive.history, 'conflict', EVERYWHERE));

	const language = new Intl.DisplayNames('en', { type: 'language' });
	function nameLanguage(code: string): string {
		try {
			return language.of(code) ?? code;
		} catch {
			return code;
		}
	}
	const languages = $derived(
		archive.latest?.languages.slice(0, 12).map(([code]) => nameLanguage(code)) ?? []
	);
</script>

<div class="page about">
	<h1>How this works</h1>
	<p class="lede">
		Situation Monitor reads the world's news as it is published and shows how the pieces fit
		together. It is free, has no ads and doesn't track you. What you follow is saved in your
		browser, and in your account if you make one.
	</p>

	<h2>Where the news comes from</h2>
	<p>
		{#if archive.latest}
			In the 24 hours to {clock(archive.latest.at)} it counted {count(archive.latest.articles)} articles
			by {count(archive.latest.outlets)} outlets in {archive.latest.languages.length} languages, most
			of them {languages.slice(0, 6).join(', ')}.
		{/if}
		The worldwide count comes from <a href="https://www.gdeltproject.org/">GDELT</a>, a public index
		of online news. On top of that, {OUTLETS.size} outlets' own posts arrive within seconds of being published,
		and news feeds are checked every five minutes.
	</p>
	<p>
		Headlines shown here are in English. Articles in other languages count toward the totals and the
		comparisons with what is usual.
	</p>

	<h2 id="counting">How the numbers and sentences are made</h2>
	<p>
		No sentence about the news here is written in advance. The site counts, compares and fills in
		the result every time the counts change, which is every 15 minutes while a page is open.
		{#if world90}
			Right now it has {count(world90.now)} reports of violence from the last 24 hours, against
			{count(world90.usual)} on a usual day{#if archive.countedTo}, counted up to {clock(
					archive.countedTo
				)}{/if}.
		{/if}
	</p>
	<p>
		GDELT's software reads each article and files what happened, where, under one of 20 kinds.
		Fighting, assault and mass violence count here as violence. “Usual” is the middle value of the
		last 30 days, allowing for quiet news days such as weekends. “Far above” means at least twice
		that and well outside the normal ups and downs.
	</p>
	<p>
		That software often files talk of an attack as an attack. So where threats outnumber violence,
		the site says threats are up and doesn't count it as violence.
	</p>

	<h2 id="fixed">What is fixed and what is live</h2>
	<p>
		Everything said about the news comes from recent headlines and the sources below, read again as
		they change. The site has no list of topics, hotspots or people to watch: a topic appears on the
		Trends page because at least three outlets named it in the last 24 hours, and goes when they
		stop. The only other topics are the ones you make yourself. When a source doesn't answer, the
		site shows its last copy with the time it was read, or leaves that part out.
	</p>
	<p>
		Some things are set by hand, because the headlines can't be read without them: where each
		country is and what it is called, which words mark a headline as conflict, politics or another
		kind, which outlets to follow and who owns them, and the rules behind the watch levels.
	</p>

	<h2 id="topics">Your own topics</h2>
	<p>
		On <a href="{base}/my-topics">My topics</a> you choose words and countries to follow. Select topics
		in the bar under the menu, and headlines, stories, situations, the briefing and trends are about those
		alone. The map, alerts and changes keep to what mentions them or the countries they are about. Watch
		levels and counts of violence always cover all news.
	</p>
	<p>
		Topics are matched against English headlines of the last 24 hours, not whole articles. To find
		more headlines, your browser sends a topic's words to GDELT's search.
	</p>

	<h2>What it shows besides news</h2>
	<ul class="limits">
		<li>
			<b>Deaths in conflict</b> come from researchers at Uppsala University, who check each event. They
			publish once a month, and use the best estimate they can support.
		</li>
		<li>
			<b>Shipping</b> comes from the IMF, which counts ships from their own signals. It runs about a week
			behind.
		</li>
		<li>
			<b>Military aircraft</b> are picked up by volunteers with receivers. Those that switch off their
			signal don't appear.
		</li>
		<li>
			<b>Fires and heat</b> come from a NASA satellite that passes about twice a day. Places that are
			always hot, such as gas flares, are left out.
		</li>
		<li>
			<b>Travel advice and sanctions</b> come from the UK and US governments. The UK's is checked in your
			browser every hour.
		</li>
		<li>
			<b>Country figures</b>, such as population, come from the World Bank every three days. It
			publishes them once a year, so each shows its year.
		</li>
	</ul>

	<h2>How a situation is put together</h2>
	<ol>
		<li>
			<b>Stories.</b> Headlines that share enough uncommon words, published within a day of each other,
			become one story.
		</li>
		<li>
			<b>Situations.</b> Countries that keep appearing in the same stories become one situation. Stories
			then go to the situation that covers most of the countries they name.
		</li>
		<li>
			<b>Order.</b> Situations with fighting, unrest or nuclear matters come first, then those most outlets
			wrote up in their own words. Reprints of one agency text count for little.
		</li>
		<li>
			<b>Compared with usual.</b> Each situation shows how reports of violence there compare with a usual
			day.
		</li>
	</ol>

	<h2>Watch levels</h2>
	<p>
		A country's level adds up points for UK travel advice, disaster alerts, the number of conflict
		stories, and reports of violence above a usual day. Every country lists the reasons for its
		level. It is a guide to where to look first, not a forecast.
	</p>

	<h2 id="foryou">The For you order</h2>
	<p>
		For you starts from your topics, what you asked for more or less of, how many outlets wrote
		their own report, how fast a story grows, how serious it is and how old it is. It moves down
		stories you opened, keeps one country or outlet from filling the list, and after three stories
		in a row on your topics it adds one from outside them. The steps are modelled on <a
			href="https://github.com/xai-org/x-algorithm">the feed X published</a
		>, but it doesn't guess what will make you react, and every story says why it is there. The
		order is worked out in your browser.
	</p>

	<h2 id="accounts">Accounts</h2>
	{#if HAS_ACCOUNTS}
		<p>
			You don't need one. An account keeps the same things on all your devices: your topics, what
			you asked for more or less of, the outlets you hid, the order you picked and when you last had
			the site open. If you turn on learning, it also keeps how often you opened news on each
			country and kind of event, but never which stories.
		</p>
		<p>
			Besides that it holds the name you chose, the public half of your passkeys, and Google's
			number for you if you sign in that way. It has no password and no email address. Keys for AI
			services stay in your browser. You can download or delete everything on
			<a href="{base}/account">your account page</a>. Deleting is immediate, though Cloudflare,
			which runs the site, can hold a copy in its automatic backups for up to 30 days. It also
			handles every request and may keep technical logs of its own.
		</p>
	{:else}
		<p>
			This copy of the site has no accounts. Your topics and settings are saved in this browser and
			nowhere else.
		</p>
	{/if}

	<h2>Asking AI</h2>
	<p>
		“Ask AI” sends your question to an AI service you connect, together with what this site shows at
		that moment: the situations, numbered headlines, counts and signals. The model is told to answer
		from those and to cite them, and each citation links to the report. It reads headlines, not
		whole articles, and it can still be wrong.
	</p>
	<p>
		Your browser talks to that service directly. This site never receives your sign-in, your
		questions or the answers.
	</p>

	<h2>What it can't tell you</h2>
	<ul class="limits">
		<li>
			<b>Whether a report is true.</b> It shows who says what. Outlets marked “government-run” are owned
			and directed by a government.
		</li>
		<li>
			<b>Exact numbers.</b> One attack reported in different ways can count as several events, and some
			reports are misread. Trust the direction, not the digits.
		</li>
		<li>
			<b>What isn't reported.</b> Places with few journalists or little internet look calmer than they
			are.
		</li>
		<li>
			<b>What to do.</b> Don't use it for decisions about your safety. Follow your government's advice
			and local authorities.
		</li>
	</ul>
	{#if archive.analysis}
		<p>
			The analysis at the top of the briefing is written by an AI model from the same headlines. It
			links the reports it used, and it can be wrong.
		</p>
	{/if}

	<h2>Sources right now</h2>
	<ul class="sources">
		{#each world.sources as s (s.name)}
			<li>
				<div><b>{s.name}</b><span>{s.detail}</span></div>
				<span class={s.state}>{STATES[s.state]}</span>
			</li>
		{/each}
	</ul>
	<p class="credit">
		Travel advice contains public sector information licensed under the Open Government Licence
		v3.0. Country figures are from the World Bank, CC BY 4.0. Daily events are from Wikipedia, CC
		BY-SA 4.0. Deaths in conflict: Uppsala Conflict Data Program, UCDP Candidate Events Dataset, CC
		BY 4.0 (Hegre et al. 2020, Introducing the UCDP Candidate Events Dataset). Shipping: IMF
		PortWatch. Fires: NASA FIRMS. Aircraft: adsb.lol, Open Database License. Internet outages:
		Cloudflare Radar, CC BY-NC 4.0.
	</p>
</div>

<style>
	.page.about {
		max-width: 780px;
		font-size: 16px;
		line-height: 1.55;
	}

	.about h1 {
		font-size: 34px;
	}

	.lede {
		margin-top: 14px;
		font-size: 19px;
	}

	.about h2 {
		margin: 40px 0 10px;
		font-size: 22px;
	}

	p + p {
		margin-top: 12px;
	}

	p a {
		color: var(--accent);
	}

	ol {
		list-style: decimal;
		padding-left: 22px;
	}

	.limits {
		list-style: disc;
		padding-left: 22px;
	}

	ol li,
	.limits li {
		padding: 5px 0;
	}

	b {
		font-weight: 600;
	}

	.sources {
		font-size: 14px;
	}

	.sources li {
		display: flex;
		justify-content: space-between;
		gap: 20px;
		padding: 11px 0;
		border-bottom: 1px solid var(--line);
	}

	.sources div span {
		display: block;
		color: var(--ink-2);
	}

	.ok {
		color: var(--up);
	}

	.down {
		color: var(--down);
	}

	.waiting,
	.off,
	.credit {
		color: var(--ink-3);
	}

	.sources li > span {
		white-space: nowrap;
	}

	.credit {
		margin-top: 20px;
		font-size: 13px;
	}
</style>
