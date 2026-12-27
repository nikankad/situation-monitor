<!-- A small line showing the shape of a recent price, with its latest point marked. -->
<script lang="ts">
	interface Props {
		values: number[];
		label: string;
		width?: number;
		height?: number;
	}

	let { values, label, width = 96, height = 28 }: Props = $props();

	const PAD = 3;
	const points = $derived.by(() => {
		const low = Math.min(...values);
		const span = Math.max(...values) - low || 1;
		return values.map((v, i) => [
			PAD + (i / Math.max(1, values.length - 1)) * (width - 2 * PAD),
			height - PAD - ((v - low) / span) * (height - 2 * PAD)
		]);
	});
	const last = $derived(points.at(-1));
</script>

{#if last}
	<svg {width} {height} role="img" aria-label={label}>
		<polyline points={points.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')} />
		<circle cx={last[0]} cy={last[1]} r="2.5" />
	</svg>
{/if}

<style>
	svg {
		display: block;
		overflow: visible;
	}

	polyline {
		fill: none;
		stroke: var(--news-3);
		stroke-width: 1.5;
		stroke-linejoin: round;
	}

	circle {
		fill: var(--ink);
	}
</style>
