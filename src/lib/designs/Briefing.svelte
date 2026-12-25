<!--
	Design A: Briefing. A ranked reading page.
	Answers "what matters most right now?" Stories are merged across outlets and ordered by
	how many outlets carry them; numbers sit in a side column.
-->
<script lang="ts">
	import { timeAgo } from '$lib/utils';
	import type { NewsCategory } from '$lib/types';
	import HourBars from './HourBars.svelte';
	import MarketTable from './MarketTable.svelte';
	import OddsList from './OddsList.svelte';
	import { clock, formatMillions, groupStories, hourLabel, topicRows } from './derive';
	import type { DesignProps } from './types';

	let { news, markets, predictions, contracts, now, sample = false }: DesignProps = $props();

	const CATEGORIES: Array<{ id: NewsCategory | 'all'; label: string }> = [
		{ id: 'all', label: 'All' },
		{ id: 'politics', label: 'Politics' },
		{ id: 'finance', label: 'Finance' },
		{ id: 'gov', label: 'Government' },
		{ id: 'tech', label: 'Tech' },
		{ id: 'ai', label: 'AI' },
		{ id: 'intel', label: 'Intel' }
	];

	let category = $state<NewsCategory | 'all'>('all');

	const shown = $derived(category === 'all' ? news : news.filter((i) => i.category === category));
	const stories = $derived(
		groupStories(shown, now).sort(
			(a, b) => b.recentOutlets - a.recentOutlets || b.lastSeen - a.lastSeen
		)
	);
	const lead = $derived(stories[0]);
	const rest = $derived(stories.slice(1, 11));
	const restMax = $derived(Math.max(1, ...rest.flatMap((s) => s.hourly)));

	const topics = $derived(topicRows(news, now));
	const mover = $derived(
		[...topics].sort((a, b) => b.recent - b.previous - (a.recent - a.previous))[0]
	);
	const outletCount = $derived(new Set(news.map((i) => i.source)).size);
</script>

<div class="briefing">
	<header>
		<p class="brand">Situation Monitor</p>
		<nav aria-label="Category">
			{#each CATEGORIES as c (c.id)}
				<button aria-pressed={category === c.id} onclick={() => (category = c.id)}>{c.label}</button
				>
			{/each}
		</nav>
		<p class="stamp">{sample ? 'Sample data, ' : ''}{clock(now)}</p>
	</header>

	{#if mover && mover.recent > mover.previous}
		<p class="summary">
			<strong>{mover.name}</strong> is moving fastest, with {mover.recent} headlines in the last 6 hours
			against {mover.previous} in the 6 before.
			<span
				>{news.length} headlines from {outletCount} outlets since {hourLabel(0, now)} yesterday.</span
			>
		</p>
	{/if}

	<div class="columns">
		<main>
			{#if lead}
				<article class="lead">
					<h1><a href={lead.items[0].link}>{lead.title}</a></h1>
					<p class="meta">
						{#if lead.isAlert}<span class="alert">Alert</span>{/if}
						<span>{lead.recentOutlets} outlets in 6 hours</span>
						<span>first seen {clock(lead.firstSeen)}</span>
						<span>latest {timeAgo(lead.lastSeen)} ago</span>
					</p>
					<p class="caption">Headlines per hour, peak {Math.max(...lead.hourly)}</p>
					<HourBars values={lead.hourly} {now} height={88} />
					<div class="axis">
						<span>{hourLabel(0, now)}</span>
						<span>{hourLabel(12, now)}</span>
						<span>Now</span>
					</div>
					<p class="outlets">Carried by {lead.sources.join(', ')}</p>
				</article>
			{:else}
				<p class="empty">No headlines in this category yet.</p>
			{/if}

			<p class="caption">Ranked by outlets carrying the story in the last 6 hours</p>
			<ol class="stories">
				{#each rest as story (story.id)}
					<li>
						<div class="count">
							<b>{story.recentOutlets}</b>
							<span>{story.recentOutlets === 1 ? 'outlet' : 'outlets'}</span>
						</div>
						<div class="body">
							<h2><a href={story.items[0].link}>{story.title}</a></h2>
							<p class="meta">
								{#if story.isAlert}<span class="alert">Alert</span>{/if}
								<span>{story.items[0].source}</span>
								<span>{timeAgo(story.lastSeen)} ago</span>
							</p>
						</div>
						<div class="spark">
							<HourBars values={story.hourly} {now} max={restMax} height={32} />
						</div>
					</li>
				{/each}
			</ol>
		</main>

		<aside>
			<section>
				<h3>Topics, last 6 hours</h3>
				<ul class="topics">
					{#each topics.slice(0, 7) as topic (topic.id)}
						{@const change = topic.recent - topic.previous}
						<li>
							<span>{topic.name}</span>
							<b>{topic.recent}</b>
							<span class="change">
								{change > 0 ? `up ${change}` : change < 0 ? `down ${-change}` : 'same'}
							</span>
						</li>
					{/each}
				</ul>
			</section>
			<section>
				<h3>Markets</h3>
				<MarketTable {markets} />
			</section>
			<section>
				<h3>Prediction markets</h3>
				<OddsList {predictions} />
			</section>
			<section>
				<h3>Largest new contracts</h3>
				<ul class="contracts">
					{#each contracts.slice(0, 5) as contract (contract.id)}
						<li>
							<a href={contract.url}>{contract.description}</a>
							<b>{formatMillions(contract.amount)}</b>
							<span>{contract.subAgency}, {contract.vendor}</span>
						</li>
					{/each}
				</ul>
			</section>
		</aside>
	</div>
</div>

<style>
	.briefing {
		--surface: #f7f8fa;
		--ink: #12161c;
		--ink-2: #56606e;
		--rule: #d9dee5;
		--track: #d9dee5;
		--bar: #1f5fbf;
		--bar-quiet: #a9bfdf;
		--up: #17693a;
		--down: #b3261e;
		--alert: #b3261e;

		min-height: 100vh;
		box-sizing: border-box;
		padding: 0 clamp(16px, 4vw, 56px) 64px;
		background: var(--surface);
		color: var(--ink);
		font:
			400 16px/1.45 'Libre Franklin',
			'Franklin Gothic Medium',
			Arial,
			sans-serif;
	}

	h1,
	h2,
	h3,
	p,
	ul,
	ol {
		margin: 0;
		padding: 0;
	}

	ul,
	ol {
		list-style: none;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 32px;
		padding: 12px 0;
		border-bottom: 2px solid var(--ink);
	}

	.brand {
		font-size: 18px;
		font-weight: 800;
		letter-spacing: -0.01em;
	}

	nav {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
	}

	nav button {
		min-height: 44px;
		padding: 0 12px;
		border: 0;
		background: none;
		color: var(--ink-2);
		font: inherit;
		font-size: 15px;
		cursor: pointer;
	}

	nav button:hover,
	nav button[aria-pressed='true'] {
		color: var(--ink);
	}

	nav button[aria-pressed='true'] {
		font-weight: 700;
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 6px;
	}

	:is(button, a):focus-visible {
		outline: 2px solid var(--bar);
		outline-offset: 2px;
	}

	.stamp {
		color: var(--ink-2);
		font-size: 14px;
	}

	.summary {
		max-width: 900px;
		padding: 24px 0 32px;
		font-size: 20px;
		line-height: 1.4;
		text-wrap: pretty;
	}

	.summary span {
		color: var(--ink-2);
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 380px;
		gap: 64px;
	}

	.lead {
		padding-bottom: 32px;
	}

	h1 {
		max-width: 20em;
		margin-bottom: 14px;
		font-size: clamp(30px, 3.4vw, 46px);
		font-weight: 800;
		line-height: 1.08;
		letter-spacing: -0.025em;
		text-wrap: balance;
	}

	.lead .meta {
		margin-bottom: 24px;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		color: var(--ink-2);
		font-size: 14px;
	}

	.alert {
		color: var(--alert);
		font-weight: 700;
	}

	.caption {
		padding-bottom: 8px;
		color: var(--ink-2);
		font-size: 14px;
	}

	.axis {
		display: flex;
		justify-content: space-between;
		padding-top: 6px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.outlets {
		padding-top: 14px;
		color: var(--ink-2);
		font-size: 14px;
	}

	.stories li {
		display: grid;
		grid-template-columns: 64px minmax(0, 1fr) 160px;
		align-items: center;
		gap: 20px;
		padding: 16px 0;
		border-top: 1px solid var(--rule);
	}

	.count b {
		display: block;
		font-size: 26px;
		font-weight: 700;
		line-height: 1;
	}

	.count span {
		color: var(--ink-2);
		font-size: 13px;
	}

	h2 {
		margin-bottom: 4px;
		font-size: 19px;
		font-weight: 650;
		line-height: 1.28;
		letter-spacing: -0.01em;
		text-wrap: pretty;
	}

	aside {
		display: grid;
		align-content: start;
		gap: 36px;
	}

	h3 {
		margin-bottom: 12px;
		font-size: 16px;
		font-weight: 750;
	}

	.topics li {
		display: grid;
		grid-template-columns: 1fr 32px 64px;
		padding: 7px 0;
		border-bottom: 1px solid var(--rule);
		font-size: 15px;
	}

	.topics b,
	.change {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.change {
		color: var(--ink-2);
	}

	.contracts li {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0 12px;
		padding: 8px 0;
		border-bottom: 1px solid var(--rule);
		font-size: 14px;
	}

	.contracts span {
		color: var(--ink-2);
	}

	.empty {
		padding: 48px 0;
		color: var(--ink-2);
	}

	@media (max-width: 1000px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
			gap: 40px;
		}
	}

	@media (max-width: 600px) {
		nav {
			order: 1;
			flex: 1 0 100%;
			flex-wrap: nowrap;
			margin-left: -12px;
			overflow-x: auto;
		}

		.stamp {
			margin-left: auto;
		}

		.stories li {
			grid-template-columns: 52px minmax(0, 1fr);
			gap: 12px;
		}

		.spark {
			display: none;
		}
	}
</style>
