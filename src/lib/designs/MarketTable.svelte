<script lang="ts">
	import type { MarketItem } from '$lib/types';
	import { dayPosition, formatChange, formatPrice } from '$lib/monitor/derive';
	import DayRange from './DayRange.svelte';

	interface Props {
		markets: MarketItem[];
	}

	let { markets }: Props = $props();
</script>

<table class="markets">
	<thead>
		<tr>
			<th scope="col" style="width: 34%">Market</th>
			<th scope="col" class="num" style="width: 22%">Price</th>
			<th scope="col" class="num" style="width: 20%">Change</th>
			<th scope="col" style="width: 24%">Day range</th>
		</tr>
	</thead>
	<tbody>
		{#each markets as item (item.symbol)}
			<tr>
				<th scope="row">{item.name}</th>
				<td class="num">{formatPrice(item.price)}</td>
				<td class="num" class:up={item.changePercent > 0} class:down={item.changePercent < 0}>
					{formatChange(item.changePercent)}
				</td>
				<td><DayRange {item} /></td>
			</tr>
		{/each}
	</tbody>
</table>
{#if markets.some((m) => dayPosition(m, m.price) !== null)}
	<p class="key">Dot is the price now, tick is the previous close.</p>
{/if}

<style>
	.markets {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		table-layout: fixed;
		font-size: 14px;
	}

	th,
	td {
		padding: 7px 0;
		border-bottom: 1px solid var(--rule);
		text-align: left;
		font-weight: 400;
	}

	td:last-child,
	th:last-child {
		padding-left: 12px;
	}

	thead th {
		padding-top: 0;
		color: var(--ink-2);
		font-size: 13px;
	}

	.key {
		margin: 8px 0 0;
		color: var(--ink-2);
		font-size: 13px;
	}

	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.up {
		color: var(--up);
	}

	.down {
		color: var(--down);
	}
</style>
