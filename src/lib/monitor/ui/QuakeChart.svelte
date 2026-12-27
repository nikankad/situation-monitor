<!-- A week of earthquakes: time across, magnitude up, larger circles for stronger ones. -->
<script lang="ts">
	import type { Quake } from '../signals';

	interface Props {
		quakes: Quake[];
		now: number;
	}

	let { quakes, now }: Props = $props();

	const DAY = 24 * 60 * 60 * 1000;
	const HEIGHT = 200;
	const PAD = { left: 28, right: 14, top: 14, bottom: 24 };
	const LOWEST = 4.5;

	let width = $state(600);

	const highest = $derived(Math.max(7, ...quakes.map((q) => Math.ceil(q.magnitude))));
	const x = (time: number) =>
		PAD.left + (1 - (now - time) / (7 * DAY)) * (width - PAD.left - PAD.right);
	const y = (m: number) =>
		HEIGHT - PAD.bottom - ((m - LOWEST) / (highest - LOWEST)) * (HEIGHT - PAD.top - PAD.bottom);
	const lines = $derived(Array.from({ length: highest - 4 }, (_, i) => i + 5));
	const days = $derived(
		Array.from({ length: 7 }, (_, i) => {
			const start = new Date(now - (6 - i) * DAY);
			start.setHours(0, 0, 0, 0);
			return start.getTime();
		})
	);
	const dayName = (t: number) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short' });
	const strongest = $derived([...quakes].sort((a, b) => b.magnitude - a.magnitude).at(0));
</script>

<div bind:clientWidth={width}>
	<svg {width} height={HEIGHT} role="group" aria-label="Earthquakes this week by magnitude">
		{#each lines as m (m)}
			<line x1={PAD.left} x2={width - PAD.right} y1={y(m)} y2={y(m)} />
			<text x="0" y={y(m) + 4}>M{m}</text>
		{/each}
		{#each days as d (d)}
			{#if x(d) >= PAD.left}<text x={x(d)} y={HEIGHT - 4}>{dayName(d)}</text>{/if}
		{/each}
		{#each quakes as q (q.id)}
			<a
				href={q.url}
				target="_blank"
				rel="noopener noreferrer"
				aria-label="M{q.magnitude}, {q.place}"
			>
				<circle
					cx={x(q.time)}
					cy={y(q.magnitude)}
					r={2.5 + (q.magnitude - 4) ** 1.8}
					class:strong={q.magnitude >= 6}
				>
					<title>M{q.magnitude.toFixed(1)}, {q.place}</title>
				</circle>
			</a>
		{/each}
		{#if strongest}
			<text
				class="name"
				x={Math.min(Math.max(x(strongest.time), 120), width - 120)}
				y={Math.max(12, y(strongest.magnitude) - 6 - (strongest.magnitude - 4) ** 1.8)}
				>{strongest.place}</text
			>
		{/if}
	</svg>
</div>

<style>
	svg {
		display: block;
	}

	line {
		stroke: var(--line);
	}

	text {
		fill: var(--ink-3);
		font-size: 12px;
	}

	.name {
		fill: var(--ink);
		text-anchor: middle;
	}

	circle {
		fill: var(--news-3);
		fill-opacity: 0.55;
		stroke: var(--bg);
	}

	circle.strong {
		fill: #ffd76b;
		fill-opacity: 0.8;
	}

	circle:hover {
		fill-opacity: 1;
	}
</style>
