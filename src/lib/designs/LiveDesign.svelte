<!--
	Loads live data and hands it to a design.
-->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { FINNHUB_API_KEY } from '$lib/config/api';
	import { clock } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import type { DesignProps } from '$lib/monitor/types';

	interface Props {
		children: Snippet<[DesignProps]>;
		/** Say where the data came from under the design. */
		note?: boolean;
	}

	let { children, note = true }: Props = $props();

	onMount(() => live.start());

	const outlets = $derived(new Set(live.news.map((i) => i.source)).size);
</script>

{#if live.ready}
	{@render children({
		news: live.news,
		markets: live.markets,
		predictions: live.predictions,
		contracts: live.contracts,
		now: live.now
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
			Topics are names that several outlets use. Earlier hours may be undercounted, because some feeds
			only list their newest items.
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
