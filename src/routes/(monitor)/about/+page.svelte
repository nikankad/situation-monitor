<!-- Where the data comes from, how it is worked out, and what it can't tell you. -->
<script lang="ts">
	import { archive } from '$lib/monitor/archive.svelte';
	import { OUTLETS } from '$lib/config/outlets';
	import { ago, count } from '$lib/monitor/derive';
	import { world } from '$lib/monitor/world.svelte';

	const STATES = {
		ok: 'Working',
		waiting: 'Waiting',
		down: 'Not answering',
		off: 'Not set up'
	} as const;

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
		together. It is free, has no ads and doesn't track you. What you follow is saved only in your
		browser.
	</p>

	<h2>Where the news comes from</h2>
	<p>
		{#if archive.latest}
			In the last 24 hours it counted {count(archive.latest.articles)} articles by {count(
				archive.latest.outlets
			)} outlets in {archive.latest.languages.length} languages, most of them {languages
				.slice(0, 6)
				.join(', ')}. That count was made {ago(archive.latest.at)}.
		{/if}
		The worldwide count comes from <a href="https://www.gdeltproject.org/">GDELT</a>, a public index
		of online news. On top of that, {OUTLETS.size} outlets' own posts arrive within seconds of being published,
		and news feeds are checked every five minutes.
	</p>
	<p>
		Headlines shown here are in English. Articles in other languages count toward the totals and the
		comparisons with what is usual.
	</p>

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
			<b>Compared with usual.</b> GDELT's software turns news reports into a list of events. The site
			counts the violent ones and compares the last 24 hours with the 30 days before, allowing for quiet
			news days such as weekends.
		</li>
	</ol>

	<h2>Watch levels</h2>
	<p>
		A country's level adds up points for UK travel advice, disaster alerts, the number of conflict
		stories, and violence above its usual level. Every country lists the reasons for its level. It
		is a guide to where to look first, not a forecast.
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
		BY-SA 4.0.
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
