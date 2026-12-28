<!-- How reports of violence compare with a usual day there. The arrow says it without color. -->
<script lang="ts">
	import type { Trend } from '$lib/archive/baseline';
	import { TREND_NAMES } from '../briefing';

	let { trend }: { trend: Trend } = $props();

	const ARROWS: Record<Trend, string> = {
		'far above': 'M2 9 6 3l4 6M2 13 6 7l4 6',
		above: 'M2 11 6 5l4 6',
		usual: 'M2 8h8',
		below: 'M2 5l4 6 4-6',
		threats: 'M6 3v6M6 12.5v.5'
	};
</script>

<span
	class="tag"
	class:hot={trend === 'far above' || trend === 'above' || trend === 'threats'}
	title="Reports of violence in 24 hours, against the last 30 days"
>
	<svg viewBox="0 0 12 16" width="11" height="14" aria-hidden="true"><path d={ARROWS[trend]} /></svg
	>{TREND_NAMES[trend]}
</span>

<style>
	.tag {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: var(--ink-2);
		font-size: 13px;
		white-space: nowrap;
	}

	.hot {
		color: var(--signal);
	}

	path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
