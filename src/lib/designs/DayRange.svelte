<script lang="ts">
	import type { MarketItem } from '$lib/types';
	import { dayPosition, formatPrice } from '$lib/monitor/derive';

	interface Props {
		item: MarketItem;
	}

	let { item }: Props = $props();

	const price = $derived(dayPosition(item, item.price));
	const close = $derived(dayPosition(item, item.previousClose));
</script>

<!-- Low to high for the day. The tick is the previous close, the dot is the price now. -->
{#if price !== null}
	<div
		class="range"
		role="img"
		aria-label="Day range {formatPrice(item.low ?? NaN)} to {formatPrice(item.high ?? NaN)}"
		title="Low {formatPrice(item.low ?? NaN)}, high {formatPrice(item.high ?? NaN)}"
	>
		{#if close !== null}
			<span class="close" style="left: {close * 100}%"></span>
		{/if}
		<span class="price" style="left: {price * 100}%"></span>
	</div>
{/if}

<style>
	.range {
		position: relative;
		height: 12px;
		margin: 0 6px;
		background: linear-gradient(var(--track), var(--track)) center / 100% 3px no-repeat;
	}

	.close,
	.price {
		position: absolute;
		top: 50%;
		transform: translate(-50%, -50%);
	}

	.close {
		width: 2px;
		height: 10px;
		background: var(--ink-2);
	}

	.price {
		box-sizing: border-box;
		width: 12px;
		height: 12px;
		border: 2px solid var(--surface);
		border-radius: 50%;
		background: var(--ink);
	}
</style>
