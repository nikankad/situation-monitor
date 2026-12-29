<!-- Countries sized by how many headlines name them, in blocks by region, colored by watch level. -->
<script lang="ts">
	import { hierarchy, treemap, treemapSquarify } from 'd3';
	import { LEVEL_NAMES, type WatchLevel } from '../level';
	import type { CountryRow } from '../rate';

	interface Props {
		rows: CountryRow[];
		onpick: (code: string) => void;
	}

	interface Node {
		name: string;
		row?: CountryRow;
		children?: Node[];
	}

	let { rows, onpick }: Props = $props();

	let width = $state(900);
	const height = $derived(width < 600 ? 460 : 420);

	// Smaller screens get fewer countries, so the ones shown stay large enough to read
	const listed = $derived(
		rows.filter((r) => r.headlines > 0).slice(0, width < 600 ? 24 : width < 1000 ? 40 : 60)
	);

	const root = $derived.by(() => {
		const regions = new Map<string, Node[]>();
		for (const row of listed) {
			const list = regions.get(row.region) ?? [];
			list.push({ name: row.name, row });
			regions.set(row.region, list);
		}
		const data: Node = {
			name: 'World',
			children: [...regions].map(([name, children]) => ({ name, children }))
		};
		return treemap<Node>()
			.tile(treemapSquarify.ratio(1.4))
			.size([width, height])
			.paddingInner(2)
			.paddingTop((n) => (n.depth === 1 ? 20 : 0))
			.round(true)(
			hierarchy(data)
				.sum((d) => d.row?.headlines ?? 0)
				.sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
		);
	});

	const box = (n: { x0: number; y0: number; x1: number; y1: number }) =>
		`left: ${n.x0}px; top: ${n.y0}px; width: ${n.x1 - n.x0}px; height: ${n.y1 - n.y0}px;`;
	const LEVELS: WatchLevel[] = [0, 1, 2, 3];
</script>

<div class="map" bind:clientWidth={width} style="height: {height}px">
	{#each root.children ?? [] as region (region.data.name)}
		{#if region.x1 - region.x0 > 70}
			<span
				class="region"
				style="left: {region.x0}px; top: {region.y0}px; width: {region.x1 - region.x0}px"
				>{region.data.name}</span
			>
		{/if}
	{/each}
	{#each root.leaves() as leaf (leaf.data.row?.code ?? leaf.data.name)}
		{@const row = leaf.data.row}
		{#if row}
			{@const w = leaf.x1 - leaf.x0}
			{@const h = leaf.y1 - leaf.y0}
			<button
				class="tile l{row.level}"
				style={box(leaf)}
				title="{row.name}: {row.headlines} headlines, {row.serious} conflict stories. Watch level: {LEVEL_NAMES[
					row.level
				]}"
				aria-label="{row.name}, {row.headlines} headlines"
				onclick={() => onpick(row.code)}
			>
				{#if h > 20 && w > row.name.length * 7 + 14}<span>{row.name}</span>{/if}
				{#if h > 42 && w > 34}<b>{row.headlines}</b>{/if}
			</button>
		{/if}
	{/each}
</div>
<ul class="legend" aria-label="Watch level">
	{#each LEVELS as l (l)}<li><i class="l{l}"></i>{LEVEL_NAMES[l]}</li>{/each}
</ul>

<style>
	.map {
		position: relative;
		overflow: hidden;
	}

	.region {
		position: absolute;
		overflow: hidden;
		color: var(--ink-3);
		font-size: 12px;
		line-height: 20px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.tile {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: start;
		overflow: hidden;
		padding: 5px 7px;
		border-radius: var(--radius);
		font-size: 13px;
		line-height: 1.25;
		text-align: left;
		transition: filter 0.15s;
	}

	.tile:hover {
		filter: brightness(1.2);
	}

	.tile b {
		font-size: 18px;
		font-weight: 600;
	}

	.l0 {
		background: #242427;
	}

	.l1 {
		background: var(--level-1);
	}

	.l2 {
		background: var(--level-2);
	}

	.l3 {
		background: var(--level-3);
	}

	.tile.l3 {
		color: #1d0a04;
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
		margin-top: 10px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.legend i {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 6px;
		border-radius: var(--radius);
		vertical-align: -1px;
	}
</style>
