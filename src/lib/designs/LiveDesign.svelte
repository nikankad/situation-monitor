<!--
	Loads live data and hands it to a design. Add ?sample to the address for made-up data.
-->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { FINNHUB_API_KEY } from '$lib/config/api';
	import { clock, historyEnd } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import { sampleNews, SAMPLE_CONTRACTS, SAMPLE_MARKETS, SAMPLE_PREDICTIONS } from './sample';
	import type { DesignProps } from '$lib/monitor/types';

	interface Props {
		children: Snippet<[DesignProps]>;
		/** The design reads as "right now", so it needs recent topic counts or none. */
		needsFresh?: boolean;
		/** Say where the data came from under the design. */
		note?: boolean;
	}

	let { children, needsFresh = false, note = true }: Props = $props();

	const sample = $derived(page.url.searchParams.has('sample'));
	const sampleNow = Date.now();

	onMount(() => (sample ? undefined : live.start()));

	const history = $derived(needsFresh ? live.freshHistory : live.history);
	const outlets = $derived(new Set(live.news.map((i) => i.source)).size);
</script>

{#if sample}
	{@render children({
		news: sampleNews(sampleNow),
		markets: SAMPLE_MARKETS,
		predictions: SAMPLE_PREDICTIONS,
		contracts: SAMPLE_CONTRACTS,
		now: sampleNow,
		sample: true
	})}
{:else if live.ready}
	{@render children({
		news: live.news,
		markets: live.markets,
		predictions: live.predictions,
		contracts: live.contracts,
		now: live.now,
		history
	})}
	{#if note}
		<p class="note">
			{#if live.updated}
				{live.news.length} headlines from {outlets} outlets in the last 2 days, updated {clock(
					live.updated
				)}.
			{:else if live.news.length > 0}
				Showing saved headlines. The feeds didn’t answer; trying again every 5 minutes.
			{:else}
				The news feeds didn’t answer. Trying again every 5 minutes.
			{/if}
			{#if history}
				Topic counts are worldwide articles from GDELT, up to {clock(
					historyEnd(history, live.now)
				)}.
			{:else}
				Topic counts are headlines in these feeds. Earlier hours may be undercounted, because some
				feeds only list their newest items.
			{/if}
			{#if live.marketsLoaded && !FINNHUB_API_KEY}
				Stock and commodity prices need a Finnhub key.
			{/if}
		</p>
	{/if}
{:else}
	<p class="loading" role="status">Loading headlines…</p>
{/if}

<style>
	.note,
	.loading {
		margin: 0;
		padding: 16px 24px;
		background: #f4f5f7;
		color: #4a5160;
		font:
			400 13px/1.5 system-ui,
			sans-serif;
	}

	.loading {
		display: grid;
		min-height: 100vh;
		place-items: center;
		font-size: 18px;
	}
</style>
