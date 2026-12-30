<!-- Overview: map in the middle, latest stories on the left, countries to watch on the right. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import {
		ago,
		clock,
		formatChange,
		formatPrice,
		hasPublishTime,
		hourBin,
		count,
		hourLabel,
		hourlyCounts
	} from '$lib/monitor/derive';
	import { SERIOUS, kindsOf } from '$lib/monitor/events';
	import { live } from '$lib/monitor/live.svelte';
	import { archive } from '$lib/monitor/archive.svelte';
	import { opening } from '$lib/monitor/briefing';
	import ChangeItem from '$lib/monitor/ui/ChangeItem.svelte';
	import CountryPanel from '$lib/monitor/ui/CountryPanel.svelte';
	import HourChart from '$lib/monitor/ui/HourChart.svelte';
	import LiveFeed from '$lib/monitor/ui/LiveFeed.svelte';
	import LevelTag from '$lib/monitor/ui/LevelTag.svelte';
	import SituationRow from '$lib/monitor/ui/SituationRow.svelte';
	import StoryItem from '$lib/monitor/ui/StoryItem.svelte';
	import WorldMap, { MEASURES, type Measure } from '$lib/monitor/ui/WorldMap.svelte';
	import type { CountryRow } from '$lib/monitor/rate';
	import { account } from '$lib/monitor/account.svelte';
	import { preferences } from '$lib/monitor/preferences.svelte';
	import { myTopics } from '$lib/monitor/topics.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const FEED = 40;

	/** Until the reader picks one: where the topics are in the news, or the watch levels */
	let picked = $state<Measure | null>(null);
	const measure = $derived(picked ?? (world.focused ? 'news' : 'level'));
	let showDisasters = $state(true);
	/** Until the reader picks one: their own order if they have an account */
	const order = $derived(preferences.current.order ?? (account.user ? 'you' : 'live'));
	let hour = $state<number | null>(null);
	let side = $state<'situations' | 'countries' | 'changes'>('situations');

	const code = $derived(page.url.searchParams.get('country'));
	const selected = $derived(code ? world.byCode.get(code) : undefined);

	function pick(next: string | null) {
		const query = next && next !== code ? `?country=${next}` : '';
		void goto(`${base}/${query}`, { keepFocus: true, noScroll: true });
	}

	const timed = $derived(world.headlines.filter(hasPublishTime));
	const total = $derived(hourlyCounts(timed, live.now));
	const serious = $derived(
		hourlyCounts(
			timed.filter((i) => kindsOf(i.title).some((k) => SERIOUS.has(k))),
			live.now
		)
	);
	const inHour = $derived(
		hour === null ? world.feed : world.feed.filter((i) => hourBin(i.timestamp, live.now) === hour)
	);
	const feed = $derived(
		world.stories.filter(
			(s) =>
				hour === null ||
				s.items.some((i) => hasPublishTime(i) && hourBin(i.timestamp, live.now) === hour)
		)
	);

	const watch = $derived(
		world.rows.filter((r) =>
			world.focused ? r.headlines > 0 : r.level > 0 && (r.headlines > 0 || r.level > 1)
		)
	);
	/** The headline behind a country's level, or the first other reason for it. */
	function why(row: CountryRow): string {
		const story =
			row.stories.find((s) => s.kinds.some((k) => SERIOUS.has(k))) ??
			(world.focused ? row.stories[0] : undefined);
		return story?.title ?? row.reasons[0] ?? '';
	}
	const alerts = $derived(
		world.disasters.filter((d) => d.alert !== 'Green' && world.relevant(d.title, d.countries))
	);
	const changes = $derived(
		archive.changes.filter((c) => world.relevant(`${c.title} ${c.detail ?? ''}`, c.countries))
	);

	const prices = $derived(live.markets.slice(0, 4));

	/** One outlet's single story about one country is news, but not yet a situation */
	const situations = $derived(
		world.situations
			.filter((s) => world.focused || s.countries.length > 1 || s.events[0].outlets > 1)
			.slice(0, 14)
	);
	const summary = $derived(
		world.focused ? world.focusOpening : opening(world.situations.slice(0, 12), archive.history)
	);
</script>

<div class="overview">
	<section class="feed" aria-label="Stories">
		<div class="head">
			<h2>{hour === null ? 'Headlines' : `Headlines from ${hourLabel(hour, live.now)}`}</h2>
			{#if hour !== null}
				<button class="clear" onclick={() => (hour = null)}>Show all</button>
			{:else}
				<div class="segments" role="group" aria-label="Order">
					<button aria-pressed={order === 'you'} onclick={() => (preferences.order = 'you')}
						>For you</button
					>
					<button aria-pressed={order === 'live'} onclick={() => (preferences.order = 'live')}
						>Live</button
					>
					<button aria-pressed={order === 'top'} onclick={() => (preferences.order = 'top')}
						>Top</button
					>
				</div>
			{/if}
		</div>
		{#if hour === null && order === 'you' && world.forYou.length > 0}
			{#each world.forYou.slice(0, FEED) as { story, reasons } (story.id)}
				<StoryItem {story} {reasons} oncountry={pick} />
			{/each}
			<p class="more"><a href="{base}/account#for-you">Change what is shown here</a></p>
		{:else if order !== 'top' && inHour.length > 0}
			{#key `${hour}|${myTopics.focusKey}`}<LiveFeed
					items={inHour}
					compact
					oncountry={pick}
				/>{/key}
		{:else}
			{#each feed.slice(0, FEED) as story (story.id)}
				<StoryItem {story} oncountry={pick} />
			{:else}
				<p class="empty">
					{live.ready && world.focused
						? 'No headline about this in the last 24 hours. New ones will show up here.'
						: live.ready
							? 'No headlines arrived. The news feeds may be down; the page keeps trying every five minutes.'
							: 'Loading headlines…'}
				</p>
			{/each}
			{#if feed.length > FEED}
				<p class="more"><a href="{base}/stories">All {feed.length} stories</a></p>
			{/if}
		{/if}
	</section>

	<section class="centre" aria-label="Map">
		<div class="lead">
			<h1>
				{summary[0]?.replace(/ Together.*$/, '') ??
					(live.ready ? 'No world news has arrived yet.' : 'Reading the news…')}
			</h1>
			<p>
				{#if summary[1]}{summary.slice(1).join(' ')}{/if}
				<a class="all" href="{base}/briefing">Read the briefing</a>
			</p>
			<p class="totals">
				{#if archive.latest && !world.focused}
					{count(archive.latest.articles)} articles by {count(archive.latest.outlets)} outlets in {archive
						.latest.languages.length} languages, 24 hours to {clock(archive.latest.at)}{:else}
					{count(world.headlines.length)} headlines from {world.outlets} outlets, last 24 hours{/if}{#if archive.countedTo}.
					Reports counted up to {clock(archive.countedTo)},
					<a class="all" href="{base}/about#counting">how</a>{/if}{#if world.newCount > 0}.
					{count(world.newCount)}
					{world.newCount === 1 ? 'story is' : 'stories are'} new since your last visit{/if}
			</p>
			{#if world.rising.length > 0}
				<p class="rising">
					On the rise
					{#each world.rising.slice(0, 7) as r (r.name)}
						<a
							href="{base}/stories?q={encodeURIComponent(r.name)}"
							title="{r.recent} headlines in 6 hours, from {r.outlets} outlets">{r.name}</a
						>
					{/each}
				</p>
			{/if}
		</div>
		<div class="controls">
			<div class="segments" role="group" aria-label="Color countries by">
				{#each Object.entries(MEASURES) as [key, name] (key)}
					<button aria-pressed={measure === key} onclick={() => (picked = key as Measure)}
						>{name}</button
					>
				{/each}
			</div>
			<label><input type="checkbox" bind:checked={showDisasters} />Disasters</label>
			<a class="all" href="{base}/map">Cities, ships, fires and aircraft</a>
		</div>
		<div class="map">
			<WorldMap
				rows={world.byCode}
				disasters={world.disasters}
				{measure}
				{showDisasters}
				arrivals={world.arrivals}
				selected={selected?.code ?? null}
				onselect={pick}
			/>
		</div>
		<div class="timeline">
			<p class="key">
				<span><i class="serious"></i>Conflict, unrest or nuclear</span>
				<span><i></i>Other headlines</span>
				<span class="hint">Select an hour to filter the stories</span>
			</p>
			<HourChart
				counts={total}
				marked={serious}
				now={live.now}
				height={52}
				picked={hour}
				onpick={(h) => (hour = hour === h ? null : h)}
				label="Headlines per hour"
			/>
		</div>
		{#if prices.length > 0}
			<a class="prices" href="{base}/markets">
				{#each prices as m (m.symbol)}
					<span>
						{m.name}
						<b>{formatPrice(m.price)}</b>
						<span class:up={m.changePercent > 0} class:down={m.changePercent < 0}
							>{formatChange(m.changePercent)}</span
						>
					</span>
				{/each}
			</a>
		{/if}
	</section>

	<section class="side" aria-label="Situations and countries">
		{#if selected}
			<CountryPanel row={selected} onclose={() => pick(null)} oncountry={pick} />
		{:else}
			<div class="head">
				<div class="segments" role="group" aria-label="Show">
					<button aria-pressed={side === 'situations'} onclick={() => (side = 'situations')}
						>Situations</button
					>
					<button aria-pressed={side === 'countries'} onclick={() => (side = 'countries')}
						>Countries</button
					>
					<button aria-pressed={side === 'changes'} onclick={() => (side = 'changes')}
						>Changes</button
					>
				</div>
				<a
					class="all"
					href="{base}/{side === 'situations'
						? 'briefing'
						: side === 'countries'
							? 'countries'
							: 'changes'}">All</a
				>
			</div>
			{#if side === 'situations'}
				<ol>
					{#each situations as s (s.id)}
						<li><SituationRow situation={s} /></li>
					{:else}
						<li class="empty">{live.ready ? 'Nothing to show yet.' : 'Reading the news…'}</li>
					{/each}
				</ol>
			{:else if side === 'changes'}
				{#each changes.slice(0, 20) as change (change.id)}
					<ChangeItem {change} oncountry={pick} brief />
				{:else}
					<p class="empty">
						{archive.state === 'waiting'
							? 'Loading…'
							: archive.changes.length > 0
								? 'Nothing about this has changed in the last month.'
								: 'The list of changes is not available.'}
					</p>
				{/each}
			{:else}
				<ol>
					{#each watch as row (row.code)}
						<li>
							<button class="row" onclick={() => pick(row.code)}>
								<span class="name">{row.name}</span>
								<LevelTag level={row.level} />
								<span class="why">{why(row)}</span>
							</button>
						</li>
					{/each}
				</ol>
			{/if}
			{#if alerts.length > 0}
				<h2 class="second">Disaster alerts</h2>
				<ul>
					{#each alerts.slice(0, 6) as d (d.id)}
						<li class="alert">
							<a href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a>
							<p class="meta"><span>{d.alert} alert</span><span>started {ago(d.from)}</span></p>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</section>
</div>

<style>
	.overview {
		display: grid;
		grid-template-columns: 340px minmax(0, 1fr) 340px;
		height: calc(100vh - var(--top));
		min-height: 640px;
	}

	.feed,
	.side {
		overflow-y: auto;
		padding: 16px 20px 32px;
		background: var(--panel);
	}

	.feed {
		border-right: 1px solid var(--line);
	}

	.side {
		border-left: 1px solid var(--line);
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 34px;
	}

	.clear,
	.all,
	.more a {
		color: var(--accent);
	}

	.more {
		padding-top: 14px;
	}

	.centre {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.lead {
		padding: 20px 24px 0;
	}

	.lead p {
		margin-top: 6px;
		color: var(--ink-2);
	}

	.lead .totals {
		color: var(--ink-3);
		font-size: 13px;
	}

	.lead .rising {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 8px;
		margin-top: 12px;
		max-height: 27px;
		overflow: hidden;
	}

	.rising a {
		padding: 2px 10px;
		border-radius: var(--radius);
		background: var(--raise);
		color: var(--ink);
		line-height: 22px;
	}

	.rising a:hover {
		background: var(--line-2);
		text-decoration: none;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 18px;
		padding: 14px 24px 0;
		color: var(--ink-2);
	}

	label {
		display: flex;
		align-items: center;
		gap: 7px;
		cursor: pointer;
	}

	label:hover {
		color: var(--ink);
	}

	input {
		width: 16px;
		height: 16px;
		margin: 0;
		accent-color: var(--accent);
	}

	.map {
		flex: 1;
		min-height: 240px;
	}

	.timeline {
		padding: 12px 24px 14px;
		border-top: 1px solid var(--line);
	}

	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 16px;
		margin-bottom: 8px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.key i {
		display: inline-block;
		width: 9px;
		height: 9px;
		margin-right: 6px;
		border-radius: 2px;
		background: var(--news-3);
	}

	.key .serious {
		background: var(--signal);
	}

	.hint {
		margin-left: auto;
		color: var(--ink-3);
	}

	.prices {
		display: flex;
		gap: 24px;
		overflow: hidden;
		padding: 10px 24px;
		border-top: 1px solid var(--line);
		color: var(--ink-2);
		white-space: nowrap;
	}

	.prices:hover {
		text-decoration: none;
		background: var(--panel);
	}

	.prices b {
		margin: 0 4px;
		color: var(--ink);
		font-weight: 500;
	}

	.up {
		color: var(--up);
	}

	.down {
		color: var(--down);
	}

	.row {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 3px 12px;
		width: 100%;
		padding: 12px 0;
		border-bottom: 1px solid var(--line);
		text-align: left;
	}

	.row:hover .name {
		text-decoration: underline;
	}

	.name {
		font-size: 15px;
		font-weight: 500;
	}

	.why {
		grid-column: 1 / -1;
		display: -webkit-box;
		overflow: hidden;
		color: var(--ink-2);
		font-size: 13px;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	.second {
		margin: 28px 0 4px;
	}

	.alert {
		padding: 11px 0;
		border-bottom: 1px solid var(--line);
	}

	@media (max-width: 1240px) {
		.overview {
			grid-template-columns: minmax(0, 1fr) 340px;
			height: auto;
		}

		.centre {
			grid-column: 1 / -1;
			grid-row: 1;
			height: calc(100vh - var(--top));
			min-height: 600px;
			border-bottom: 1px solid var(--line);
		}

		.feed,
		.side {
			overflow: visible;
		}
	}

	@media (max-width: 760px) {
		.overview {
			display: block;
			padding-bottom: 72px;
		}

		.centre {
			height: auto;
			min-height: 0;
		}

		.lead,
		.controls {
			padding-inline: 16px;
		}

		.lead h1 {
			font-size: 22px;
		}

		.map {
			flex: none;
			height: 250px;
			margin-top: 8px;
		}

		.timeline,
		.prices,
		.feed,
		.side {
			padding-inline: 16px;
		}

		.hint {
			display: none;
		}

		.feed,
		.side {
			border: 0;
			border-bottom: 1px solid var(--line);
		}

		/* The chosen country or the countries to watch come before the long list of stories */
		.overview {
			display: flex;
			flex-direction: column;
		}

		.side {
			order: 1;
		}

		/* The rest are one tap away under All countries */
		.side ol li:nth-child(n + 7) {
			display: none;
		}

		.feed {
			order: 2;
		}
	}
</style>
