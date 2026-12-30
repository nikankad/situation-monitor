<!-- The day written up as one story: what leads it, chapter by chapter, and what else stands out. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { describeComparison } from '$lib/archive/baseline';
	import { archive } from '$lib/monitor/archive.svelte';
	import {
		asText,
		marketsFor,
		opening,
		topicsAsText,
		unusualCountries,
		violenceSentence
	} from '$lib/monitor/briefing';
	import { findCountries } from '$lib/monitor/countries';
	import { ago, clock, count, formatChange, movers } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import type { Prediction } from '$lib/api';
	import { chance, outcomesOf } from '$lib/monitor/odds';
	import { groupEvents, type Situation } from '$lib/monitor/situations';
	import { matchesText } from '$lib/monitor/topics';
	import EventItem from '$lib/monitor/ui/EventItem.svelte';
	import TrendTag from '$lib/monitor/ui/TrendTag.svelte';
	import WrittenAnalysis from '$lib/monitor/ui/WrittenAnalysis.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const CHAPTERS = 8;
	const EVENTS = 4;

	const TOPIC_EVENTS = 6;

	/** While the site shows only the reader's topics, each of them is a chapter */
	const topics = $derived(
		world.focus.map(({ topic, stories }) => ({
			id: topic.id,
			name: topic.name,
			events: groupEvents([...stories]),
			odds: live.predictions
				.filter((p) => matchesText(topic, p.question, findCountries(p.question)))
				.slice(0, 3)
		}))
	);
	const chapters = $derived(
		world.situations
			// One country's own affairs, without fighting, belong under Elsewhere
			.filter((s) => s.serious > 0.4 && (s.stories.length > 2 || s.events[0].outlets > 9))
			.slice(0, CHAPTERS)
	);
	const lede = $derived(world.focused ? world.focusOpening : opening(chapters, archive.history));
	const covered = $derived(new Set(chapters.flatMap((s) => s.countries)));
	const unusual = $derived(
		unusualCountries(archive.history, covered).filter((u) => u.trend !== 'below')
	);
	const easing = $derived(
		unusualCountries(archive.history, new Set()).filter((u) => u.trend === 'below')
	);
	/** Widely carried stories that none of the chapters covers */
	const elsewhere = $derived.by(() => {
		const told = new Set(chapters.flatMap((s) => s.stories.map((x) => x.id)));
		return world.situations
			.map((s) => s.events[0])
			.filter((e) => !told.has(e.id) && e.outlets > 4)
			.sort((a, b) => b.outlets - a.outlets)
			.slice(0, 10);
	});
	const disasters = $derived(world.disasters.filter((d) => d.alert !== 'Green').slice(0, 5));
	const outbreaks = $derived(world.outbreaks.slice(0, 3));
	const moves = $derived(movers(live.markets).slice(0, 4));
	const date = $derived(
		new Date(live.now).toLocaleDateString('en-GB', {
			weekday: 'long',
			day: 'numeric',
			month: 'long'
		})
	);

	let copied = $state(false);
	async function copy() {
		try {
			await navigator.clipboard.writeText(
				world.focused
					? topicsAsText(topics, lede, live.now, page.url.origin + page.url.pathname)
					: asText(chapters, archive.history, live.now, page.url.origin + page.url.pathname)
			);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
		}
	}

	/** What more than one outlet reports, if there is any */
	const shown = (s: Situation) =>
		s.events.filter((e, i) => i === 0 || e.outlets > 1).slice(0, EVENTS);
	const odds = (s: Situation) => marketsFor(s, live.predictions).slice(0, 2);
</script>

<div class="page briefing">
	<header>
		<h1>{world.focused ? world.focusName : 'The world'} on {date}</h1>
		<p class="meta">
			{#if archive.latest && !world.focused}
				<span
					>Drawn from {count(archive.latest.articles)} articles by {count(archive.latest.outlets)} outlets
					in {archive.latest.languages.length} languages</span
				>
			{:else}
				<span>Drawn from {count(world.headlines.length)} headlines by {world.outlets} outlets</span>
			{/if}
			<span>Updated {clock(live.now)}</span>
		</p>
		{#if lede.length > 0}
			<p class="lede">{lede.join(' ')}</p>
			<div class="actions">
				<button class="button" onclick={copy}>{copied ? 'Copied' : 'Copy as text'}</button>
				<button class="button" onclick={() => window.print()}>Print</button>
			</div>
		{/if}
	</header>

	{#if world.focused}
		{#each topics as t (t.id)}
			<section class="chapter" aria-label={t.name}>
				<div class="title"><h2>{t.name}</h2></div>
				{#each t.events.slice(0, TOPIC_EVENTS) as event, i (event.id)}
					<EventItem {event} large={i === 0} />
				{:else}
					<p class="empty">
						{live.ready ? 'No headline in the last 24 hours.' : 'Reading the news…'}
					</p>
				{/each}
				{#each t.odds as p (p.id)}{@render bet(p)}{/each}
				{#if t.events.length > TOPIC_EVENTS && topics.length === 1}
					<p class="more"><a href="{base}/stories">All {t.events.length} developments</a></p>
				{/if}
			</section>
		{/each}
	{:else}
		{@render everything()}
	{/if}

	<p class="note">
		Software groups the headlines and counts the events, so expect some mistakes. Read the linked
		reports before relying on anything here. <a href="{base}/about">How this works</a>
	</p>
</div>

{#snippet bet(p: Prediction)}
	{@const top = outcomesOf(p)[0]}
	{#if top}
		<p class="odds">
			Bettors: <a href={p.url} target="_blank" rel="noopener noreferrer">{p.question}</a>
			{top.title}, {chance(top.price)}
		</p>
	{/if}
{/snippet}

{#snippet everything()}
	{#if archive.analysis}
		<WrittenAnalysis analysis={archive.analysis} />
	{/if}

	{#if chapters.length === 0}
		<p class="empty">{live.ready ? 'No world news has arrived yet.' : 'Reading the news…'}</p>
	{/if}

	{#each chapters as s (s.id)}
		{@const sentence = violenceSentence(s)}
		<section class="chapter" aria-label={s.name}>
			<div class="title">
				<h2><a href="{base}/situation?id={s.id}">{s.name}</a></h2>
				{#if s.violence && sentence}<TrendTag trend={s.violence.trend} />{/if}
			</div>
			{#if sentence}<p class="sentence">{sentence}</p>{/if}
			{#each shown(s) as event, i (event.id)}
				<EventItem {event} large={i === 0} />
			{/each}
			{#each odds(s) as p (p.id)}{@render bet(p)}{/each}
			<p class="more">
				<a href="{base}/situation?id={s.id}"
					>{s.events.length > EVENTS
						? `All ${s.events.length} developments, and how each side reports them`
						: 'How each side reports it'}</a
				>
			</p>
		</section>
	{/each}

	{#if elsewhere.length > 0}
		<section class="chapter" aria-label="Elsewhere">
			<h2>Elsewhere</h2>
			{#each elsewhere as event (event.id)}<EventItem {event} />{/each}
		</section>
	{/if}

	{#if unusual.length > 0 || easing.length > 0}
		<section class="chapter" aria-label="Out of the ordinary">
			<h2>Out of the ordinary</h2>
			<p class="sentence">
				Reports of violence in 24 hours, in places the chapters above don't cover.
			</p>
			<ul class="list">
				{#each unusual.slice(0, 6) as u (u.code)}
					<li>
						<a href="{base}/?country={u.code}">{u.name}</a>
						<TrendTag trend={u.trend} />
						<span>{u.now} reports, {describeComparison(u)}</span>
					</li>
				{/each}
				{#each easing.slice(0, 3) as u (u.code)}
					<li>
						<a href="{base}/?country={u.code}">{u.name}</a>
						<TrendTag trend={u.trend} />
						<span>{u.now} reports, {describeComparison(u)}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if disasters.length + outbreaks.length > 0}
		<section class="chapter" aria-label="Disasters and disease">
			<h2>Disasters and disease</h2>
			<ul class="list">
				{#each disasters as d (d.id)}
					<li>
						<a href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a>
						<span>{d.alert} alert, started {ago(d.from)}</span>
					</li>
				{/each}
				{#each outbreaks as o (o.id)}
					<li>
						<a href={o.url} target="_blank" rel="noopener noreferrer"
							>{o.disease}{o.where ? `, ${o.where}` : ''}</a
						>
						<span>WHO notice, {ago(o.time)}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if moves.length > 0}
		<section class="chapter" aria-label="Markets">
			<h2>Markets</h2>
			<ul class="list">
				{#each moves as m (m.symbol)}
					<li>
						<a href="{base}/markets">{m.name}</a><span
							>{formatChange(m.changePercent)} in 24 hours</span
						>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/snippet}

<style>
	.page.briefing {
		max-width: 780px;
	}

	.briefing h1 {
		font-size: 34px;
		letter-spacing: -0.03em;
	}

	header .meta {
		margin-top: 8px;
	}

	.lede {
		margin-top: 20px;
		font-size: 19px;
		line-height: 1.5;
		text-wrap: pretty;
	}

	.actions {
		display: flex;
		gap: 8px;
		margin-top: 18px;
	}

	.chapter {
		margin-top: 44px;
		padding-top: 22px;
		border-top: 1px solid var(--line-2);
	}

	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 4px 16px;
	}

	.briefing h2 {
		font-size: 24px;
		letter-spacing: -0.02em;
	}

	.sentence {
		margin-top: 6px;
		color: var(--ink-2);
	}

	.odds {
		padding-top: 12px;
		color: var(--ink-2);
	}

	.odds a {
		color: var(--ink);
	}

	.more {
		padding-top: 14px;
	}

	.more a,
	.note a {
		color: var(--accent);
	}

	.list {
		margin-top: 8px;
	}

	.list li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 2px 14px;
		padding: 10px 0;
		border-bottom: 1px solid var(--line);
	}

	.list span:last-child {
		margin-left: auto;
		color: var(--ink-3);
		font-size: 13px;
	}

	.note {
		margin-top: 44px;
		color: var(--ink-3);
		font-size: 13px;
	}

	@media (max-width: 760px) {
		.briefing h1 {
			font-size: 28px;
		}

		.lede {
			font-size: 17px;
		}
	}

	@media print {
		.actions,
		.more {
			display: none;
		}

		.chapter {
			break-inside: avoid;
		}
	}
</style>
