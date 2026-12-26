<!--
	Design F: Wallboard. For a TV or spare monitor, read from across the room.
	Answers "do I need to look up?" The whole screen changes color with the busiest topic.
-->
<script lang="ts">
	import { clock, count, formatChange, topicRows } from '$lib/monitor/derive';
	import type { DesignProps } from '$lib/monitor/types';

	let { news, markets, now, history, sample = false }: DesignProps = $props();

	const topics = $derived(topicRows(news, now, history));
	const lead = $derived([...topics].sort((a, b) => b.pace - a.pace)[0]);
	const others = $derived(topics.filter((t) => t.id !== lead?.id).slice(0, 5));

	/** A few headlines are never a reason to change the room's color. */
	const MIN_COUNT = 5;

	/** Needs a jump in ratio that chance is unlikely to explain. */
	const level = $derived.by(() => {
		if (!lead || lead.recent < MIN_COUNT) return 'quiet';
		if (lead.ratio >= 2 && lead.pace >= 2.5) return 'surging';
		if (lead.ratio >= 1.25 && lead.pace >= 1.25) return 'rising';
		return 'quiet';
	});

	const LEVEL_TEXT = { quiet: 'Quiet', rising: 'Rising', surging: 'Surging' };
</script>

<div class="wall {level}">
	<header>
		<p class="level">{LEVEL_TEXT[level]}</p>
		<p>{sample ? 'Sample data' : ''}</p>
		<p class="time">{clock(now)}</p>
	</header>

	{#if lead}
		<main>
			<p class="number">{count(lead.recent)}</p>
			<div>
				<h1>{lead.name}</h1>
				<p class="compare">{lead.unit} in 6 hours, {count(lead.previous)} in the 6 before</p>
				{#if lead.items[0]}<p class="headline">{lead.items[0].title}</p>{/if}
			</div>
		</main>
	{/if}

	<ul class="others">
		{#each others as topic (topic.id)}
			{@const change = topic.recent - topic.previous}
			<li>
				<b>{count(topic.recent)}</b>
				<span>{topic.name}</span>
				<span
					>{change > 0
						? `up ${count(change)}`
						: change < 0
							? `down ${count(-change)}`
							: 'no change'}</span
				>
			</li>
		{/each}
	</ul>

	<ul class="markets">
		{#each markets.slice(0, 6) as item (item.symbol)}
			<li><span>{item.name}</span><b>{formatChange(item.changePercent)}</b></li>
		{/each}
	</ul>
</div>

<style>
	.wall {
		/* 1u is 1% of the screen width, capped by height so it fits any 16:9-ish screen */
		--u: min(1vw, 1.78vh);
		--ink: #160b06;

		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto auto;
		height: 100vh;
		box-sizing: border-box;
		padding: calc(2.4 * var(--u)) calc(3 * var(--u));
		overflow: hidden;
		background: var(--ground);
		color: var(--ink);
		font:
			500 calc(1.7 * var(--u)) / 1.15 'Barlow Condensed',
			'Arial Narrow',
			sans-serif;
	}

	.quiet {
		--ground: #8fc3b5;
	}

	.rising {
		--ground: #f5b83d;
	}

	.surging {
		--ground: #ff6b3d;
	}

	h1,
	p,
	ul {
		margin: 0;
		padding: 0;
	}

	ul {
		list-style: none;
	}

	header {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: baseline;
		gap: 0 calc(1 * var(--u));
	}

	.level,
	.time {
		font-size: calc(3.4 * var(--u));
		font-weight: 600;
		line-height: 1;
	}

	.time {
		text-align: right;
	}

	main {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: calc(3.5 * var(--u));
	}

	.number {
		font-size: calc(31 * var(--u));
		font-weight: 700;
		line-height: 0.76;
		letter-spacing: -0.04em;
	}

	h1 {
		font-size: calc(8.6 * var(--u));
		font-weight: 700;
		line-height: 0.92;
		letter-spacing: -0.015em;
	}

	.compare {
		padding: calc(1.7 * var(--u)) 0 calc(1.8 * var(--u));
		font-size: calc(2.5 * var(--u));
	}

	.headline {
		max-width: 24em;
		font-size: calc(2.9 * var(--u));
		font-weight: 600;
		line-height: 1.1;
		text-wrap: balance;
	}

	.others {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: calc(1.6 * var(--u));
		padding: calc(1.4 * var(--u)) 0;
		border-top: calc(0.25 * var(--u)) solid var(--ink);
	}

	.others b {
		display: block;
		font-size: calc(5.4 * var(--u));
		font-weight: 700;
		line-height: 1;
	}

	.others span {
		display: block;
		font-size: calc(1.8 * var(--u));
	}

	.markets {
		display: flex;
		justify-content: space-between;
		gap: calc(1.5 * var(--u));
		padding-top: calc(1.2 * var(--u));
		border-top: calc(0.1 * var(--u)) solid var(--ink);
		white-space: nowrap;
	}

	.markets b {
		margin-left: 0.3em;
		font-weight: 700;
	}

	/* On a phone the lines stack and the page scrolls */
	@media (max-width: 800px) {
		.wall {
			--u: 3.2vw;

			height: auto;
			min-height: 100vh;
			gap: 24px;
		}

		main {
			grid-template-columns: minmax(0, 1fr);
		}

		h1 {
			font-size: 15vw;
		}

		.others {
			grid-template-columns: 1fr 1fr;
		}

		.markets {
			flex-wrap: wrap;
		}
	}
</style>
