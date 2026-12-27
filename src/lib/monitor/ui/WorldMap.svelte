<!-- World map. Color shows one measure per country; disasters and strategic sites sit on top. -->
<script lang="ts" module>
	export const MEASURES = {
		level: 'Watch level',
		news: 'Headlines',
		advice: 'Travel advice'
	} as const;
	export type Measure = keyof typeof MEASURES;
</script>

<script lang="ts">
	import {
		geoContains,
		geoNaturalEarth1,
		geoPath,
		select,
		zoom,
		zoomIdentity,
		type GeoPermissibleObjects,
		type ZoomTransform
	} from 'd3';
	import type { Feature, Geometry, Position } from 'geojson';
	import { onMount, untrack } from 'svelte';
	import { feature } from 'topojson-client';
	import type { GeometryCollection, Topology } from 'topojson-specification';
	import { CHOKEPOINTS, MILITARY_BASES, NUCLEAR_SITES } from '$lib/config/map';
	import { ADVICE_TEXT, type AdviceLevel } from '../advice';
	import { countryForShape } from '../countries';
	import type { Disaster } from '../disasters';
	import { LEVEL_NAMES, type WatchLevel } from '../level';
	import type { Pair } from '../trends';
	import type { StoryItem } from '../types';
	import { tagsFor } from '../tags';
	import { type CountryRow } from '../world.svelte';

	interface Props {
		rows: Map<string, CountryRow>;
		disasters: Disaster[];
		measure: Measure;
		showDisasters: boolean;
		showSites: boolean;
		/** Countries named in the same stories, to join with lines */
		pairs?: Pair[];
		/** Headlines that just came in, to point out where they are about */
		arrivals?: StoryItem[];
		selected: string | null;
		onselect: (code: string) => void;
	}

	let {
		rows,
		disasters,
		measure,
		showDisasters,
		showSites,
		pairs = [],
		arrivals = [],
		selected,
		onselect
	}: Props = $props();

	// Corners and edges of the area to show; leaves out Antarctica and the high Arctic
	const FRAME: GeoPermissibleObjects = {
		type: 'MultiPoint',
		coordinates: [
			[-165, 0],
			[178, 0],
			[10, 80],
			[10, -54]
		]
	};
	const SITES = [
		...CHOKEPOINTS.map((s) => ({ ...s, kind: 'Shipping route' })),
		...NUCLEAR_SITES.map((s) => ({ ...s, kind: 'Nuclear site' })),
		...MILITARY_BASES.map((s) => ({ ...s, kind: 'Military base' }))
	];
	const MAX_ZOOM = 12;

	let width = $state(900);
	let height = $state(560);
	let svg = $state<SVGSVGElement>();
	let shapes = $state.raw<Array<Feature<Geometry, { name?: string }>>>([]);
	let view = $state.raw<ZoomTransform>(zoomIdentity);
	let tip = $state<{ x: number; y: number; title: string; lines: string[] } | null>(null);

	/** The map data draws who controls Crimea. The UN recognizes it as part of Ukraine, so move it. */
	function withCrimea(features: typeof shapes): typeof shapes {
		const russia = features.find((f) => f.properties.name === 'Russia')?.geometry;
		const ukraine = features.find((f) => f.properties.name === 'Ukraine');
		if (russia?.type !== 'MultiPolygon' || ukraine?.geometry.type !== 'Polygon') return features;
		const isCrimea = (coordinates: Position[][]) =>
			geoContains({ type: 'Polygon', coordinates }, [34.3, 45.3]);
		const crimea = russia.coordinates.filter(isCrimea);
		russia.coordinates = russia.coordinates.filter((p) => !isCrimea(p));
		ukraine.geometry = {
			type: 'MultiPolygon',
			coordinates: [ukraine.geometry.coordinates, ...crimea]
		};
		return features;
	}

	onMount(async () => {
		const topology = (await import('world-atlas/countries-110m.json'))
			.default as unknown as Topology<{
			countries: GeometryCollection<{ name: string }>;
		}>;
		shapes = withCrimea(feature(topology, topology.objects.countries).features).filter(
			(f) => f.properties.name !== 'Antarctica'
		);
	});

	const projection = $derived(
		geoNaturalEarth1().fitExtent(
			[
				[8, 8],
				[Math.max(9, width - 8), Math.max(9, height - 8)]
			],
			FRAME
		)
	);
	const lands = $derived.by(() => {
		const path = geoPath(projection);
		return shapes.map((shape) => {
			const c = countryForShape(shape.id, shape.properties.name);
			return {
				key: `${shape.id}-${shape.properties.name}`,
				code: c?.code ?? null,
				name: c?.name ?? shape.properties.name ?? '',
				d: path(shape) ?? '',
				bounds: path.bounds(shape)
			};
		});
	});

	function newsStep(headlines: number): number {
		return headlines === 0 ? 0 : headlines < 5 ? 1 : headlines < 20 ? 2 : headlines < 80 ? 3 : 4;
	}

	function fill(row: CountryRow | undefined): string {
		if (!row) return 'var(--land)';
		const step =
			measure === 'level' ? row.level : measure === 'news' ? newsStep(row.headlines) : row.advice;
		return step === 0 ? 'var(--land)' : `var(--${measure}-${step})`;
	}

	const legend = $derived.by(() => {
		if (measure === 'news') return ['None', '1–4', '5–19', '20–79', '80+'];
		if (measure === 'level') return ([0, 1, 2, 3] as WatchLevel[]).map((l) => LEVEL_NAMES[l]);
		return [
			'No warning',
			'Some areas, essential only',
			'Some areas, avoid',
			'Essential only',
			'Avoid all'
		];
	});

	/** Names for the countries that matter most, skipping any that would overlap. */
	const labels = $derived.by(() => {
		const taken: Array<[number, number, number, number]> = [];
		const score = (r: CountryRow) =>
			r.code === selected ? 1e6 : r.level * 1000 + r.serious * 10 + r.headlines;
		const wanted = [...rows.values()]
			.filter((r) => r.headlines > 0 || r.code === selected)
			.sort((a, b) => score(b) - score(a))
			.slice(0, Math.round(14 * Math.min(4, view.k)));
		return wanted.flatMap((r) => {
			const at = projection([r.lon, r.lat]);
			if (!at) return [];
			const [x, y] = view.apply(at);
			const half = r.name.length * 3.6 + 4;
			const box: [number, number, number, number] = [x - half, y - 22, x + half, y - 4];
			if (box[0] < 0 || box[2] > width || box[1] < 0 || box[3] > height) return [];
			if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) {
				return [];
			}
			taken.push(box);
			return [{ code: r.code, name: r.name, x, y }];
		});
	});

	const pins = $derived(
		showDisasters
			? disasters
					.filter(
						(d) => d.alert !== 'Green' || d.type === 'Tropical cyclone' || d.type === 'Volcano'
					)
					.flatMap((d) => {
						const at = projection([d.lon, d.lat]);
						return at ? [{ ...d, at: view.apply(at) }] : [];
					})
			: []
	);
	const sites = $derived(
		showSites
			? SITES.flatMap((s) => {
					const at = projection([s.lon, s.lat]);
					return at ? [{ ...s, at: view.apply(at) }] : [];
				})
			: []
	);

	/** Curves between capitals, bent upward so lines in both directions stay apart. */
	const links = $derived(
		pairs.flatMap((p) => {
			const [a, b] = [rows.get(p.a), rows.get(p.b)];
			const from = a && projection([a.lon, a.lat]);
			const to = b && projection([b.lon, b.lat]);
			if (!from || !to) return [];
			const [x1, y1] = view.apply(from);
			const [x2, y2] = view.apply(to);
			const bend = Math.min(90, Math.hypot(x2 - x1, y2 - y1) * 0.25);
			return [
				{
					key: p.a + p.b,
					d: `M${x1},${y1}Q${(x1 + x2) / 2},${(y1 + y2) / 2 - bend} ${x2},${y2}`,
					width: Math.min(7, 1 + Math.sqrt(p.stories) * 1.1),
					serious: p.serious > p.stories / 2,
					title: `${a.name} and ${b.name}`,
					lines: [`In ${p.stories} stories together`, `${p.serious} about conflict or unrest`]
				}
			];
		})
	);

	/** A ring for each country in a new headline. It fades by itself after a few seconds. */
	const PULSE = 5000;
	let pulses = $state.raw<Array<{ key: string; lon: number; lat: number }>>([]);
	$effect(() => {
		const added = arrivals.slice(0, 6).flatMap((item) =>
			tagsFor(item.title).countries.flatMap((code) => {
				const row = rowsNow().get(code);
				return row ? [{ key: item.id + code, lon: row.lon, lat: row.lat }] : [];
			})
		);
		if (added.length === 0) return;
		pulses = added;
		const timer = setTimeout(() => (pulses = []), PULSE);
		return () => clearTimeout(timer);
	});
	// Only new headlines should start a pulse, not every change to the countries
	const rowsNow = () => untrack(() => rows);
	const rings = $derived(
		pulses.flatMap((p) => {
			const at = projection([p.lon, p.lat]);
			return at ? [{ key: p.key, at: view.apply(at) }] : [];
		})
	);

	const zoomer = $derived(
		zoom<SVGSVGElement, unknown>()
			.scaleExtent([1, MAX_ZOOM])
			.translateExtent([
				[0, 0],
				[width, height]
			])
			.extent([
				[0, 0],
				[width, height]
			])
			// The page keeps scrolling on a phone; two fingers move the map
			.filter((e: Event) => {
				if (e.type === 'touchstart') return (e as TouchEvent).touches.length > 1 || view.k > 1;
				return !(e as MouseEvent).button;
			})
			.on('zoom', (e: { transform: ZoomTransform }) => {
				view = e.transform;
				tip = null;
			})
	);

	$effect(() => {
		if (svg) select(svg).call(zoomer);
	});

	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	function moveTo(transform: ZoomTransform) {
		if (!svg) return;
		const target = select(svg);
		if (still()) target.call(zoomer.transform, transform);
		else target.transition().duration(600).call(zoomer.transform, transform);
	}

	function zoomBy(factor: number) {
		if (svg) select(svg).call(zoomer.scaleBy, factor);
	}

	// Bring a newly selected country into view
	let shown: string | null = null;
	$effect(() => {
		if (selected === shown || lands.length === 0) return;
		shown = selected;
		if (!selected) return moveTo(zoomIdentity);
		const row = rows.get(selected);
		const at = row && projection([row.lon, row.lat]);
		if (!at) return;
		const land = lands.find((l) => l.code === selected);
		// Countries that cross the edge of the map, or are too small to have a shape, use the capital
		const wide = land ? land.bounds[1][0] - land.bounds[0][0] : 0;
		const k = Math.min(6, Math.max(1.6, (width * 0.3) / Math.max(wide, 20)));
		moveTo(zoomIdentity.translate(width / 2 - at[0] * k, height / 2 - at[1] * k).scale(k));
	});

	function point(e: PointerEvent | FocusEvent, title: string, lines: string[]) {
		const box = svg?.getBoundingClientRect();
		if (!box) return;
		const spot = (e.currentTarget as Element).getBoundingClientRect();
		const [x, y] =
			'clientX' in e
				? [e.clientX - box.left, e.clientY - box.top]
				: [spot.left + spot.width / 2 - box.left, spot.top + spot.height / 2 - box.top];
		tip = { x: Math.min(Math.max(x, 110), width - 110), y, title, lines };
	}

	function describe(row: CountryRow | undefined): string[] {
		if (!row) return [];
		return [
			`Watch level: ${LEVEL_NAMES[row.level]}`,
			`${row.headlines} ${row.headlines === 1 ? 'headline' : 'headlines'} in 24 hours`,
			row.advice > 0 ? ADVICE_TEXT[row.advice as AdviceLevel] : ''
		].filter(Boolean);
	}
</script>

<div class="map" bind:clientWidth={width} bind:clientHeight={height}>
	<svg bind:this={svg} {width} {height} role="group" aria-label="World map">
		<g transform={view.toString()}>
			{#each lands as land (land.key)}
				{@const row = land.code ? rows.get(land.code) : undefined}
				<!-- Every country is also in the list beside the map, so shapes stay out of the tab order -->
				<path
					d={land.d}
					style="fill: {fill(row)}"
					class:selected={land.code !== null && land.code === selected}
					role="button"
					tabindex="-1"
					aria-label={land.name}
					onclick={() => land.code && onselect(land.code)}
					onkeydown={(e) => e.key === 'Enter' && land.code && onselect(land.code)}
					onpointermove={(e) => e.pointerType === 'mouse' && point(e, land.name, describe(row))}
					onpointerleave={() => (tip = null)}
				/>
			{/each}
		</g>
		{#each links as link (link.key)}
			<path
				class="link"
				class:serious={link.serious}
				d={link.d}
				stroke-width={link.width}
				role="img"
				aria-label="{link.title}, {link.lines[0]}"
				onpointermove={(e) => point(e, link.title, link.lines)}
				onpointerleave={() => (tip = null)}
			/>
		{/each}
		{#each rings as ring (ring.key)}
			<circle class="pulse" cx={ring.at[0]} cy={ring.at[1]} r="6" />
		{/each}
		{#each sites as site (site.name)}
			<g
				class="site"
				transform="translate({site.at[0]},{site.at[1]})"
				role="img"
				aria-label="{site.name}, {site.kind}"
				onpointermove={(e) => point(e, site.name, [site.kind, site.desc ?? ''])}
				onpointerleave={() => (tip = null)}
			>
				<circle r="12" class="hit" />
				<rect x="-4" y="-4" width="8" height="8" rx="1.5" />
			</g>
		{/each}
		{#each pins as pin (pin.id)}
			<a
				class="pin"
				href={pin.url}
				target="_blank"
				rel="noopener noreferrer"
				aria-label="{pin.title}, {pin.alert} alert"
				onpointermove={(e) => point(e, pin.title, [`${pin.alert} alert`, pin.detail])}
				onpointerleave={() => (tip = null)}
				onfocus={(e) => point(e, pin.title, [`${pin.alert} alert`, pin.detail])}
				onblur={() => (tip = null)}
			>
				<g transform="translate({pin.at[0]},{pin.at[1]})">
					<circle r="14" class="hit" />
					<path d="M0,-7L7,6H-7Z" class={pin.alert.toLowerCase()} />
				</g>
			</a>
		{/each}
		{#each labels as label (label.code)}
			<text x={label.x} y={label.y - 8} class:selected={label.code === selected}>{label.name}</text>
		{/each}
	</svg>

	{#if tip}
		<div
			class="tip"
			class:below={tip.y < 110}
			style="left: {tip.x}px; top: {tip.y}px"
			aria-hidden="true"
		>
			<b>{tip.title}</b>
			{#each tip.lines as line (line)}{#if line}<span>{line}</span>{/if}{/each}
		</div>
	{/if}

	<div class="zoom">
		<button aria-label="Zoom in" onclick={() => zoomBy(1.6)}>+</button>
		<button aria-label="Zoom out" onclick={() => zoomBy(1 / 1.6)}>−</button>
		<button class="whole" onclick={() => moveTo(zoomIdentity)} disabled={view.k === 1}>
			Whole map
		</button>
	</div>

	<ul class="legend" aria-label={MEASURES[measure]}>
		{#each legend as text, i (text)}
			<li>
				<i style="background: {i === 0 ? 'var(--land)' : `var(--${measure}-${i})`}"></i>{text}
			</li>
		{/each}
		{#if links.length > 0}<li><i class="line"></i>In the same stories</li>{/if}
		{#if pins.length > 0}<li><i class="triangle"></i>Disaster</li>{/if}
		{#if sites.length > 0}<li><i class="square"></i>Strategic site</li>{/if}
	</ul>
</div>

<style>
	.map {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}

	svg {
		position: absolute;
		inset: 0;
		cursor: grab;
		touch-action: pan-y;
	}

	svg:active {
		cursor: grabbing;
	}

	path[role='button'] {
		stroke: var(--bg);
		stroke-width: 0.7;
		vector-effect: non-scaling-stroke;
		cursor: pointer;
		transition: fill 0.3s;
		outline: none;
	}

	path[role='button']:hover {
		filter: brightness(1.35);
	}

	path.selected {
		stroke: var(--ink);
		stroke-width: 1.5;
	}

	text {
		fill: var(--ink);
		stroke: var(--bg);
		stroke-width: 3;
		stroke-opacity: 0.75;
		paint-order: stroke;
		font-size: 12px;
		text-anchor: middle;
		pointer-events: none;
	}

	text.selected {
		font-size: 14px;
		font-weight: 600;
	}

	.hit {
		fill: transparent;
	}

	.pin path {
		fill: #ffd76b;
		stroke: var(--bg);
		stroke-width: 1.5;
	}

	.pin path.green {
		fill: var(--ink-2);
	}

	.pin path.red {
		fill: #ff4d5e;
	}

	.link {
		fill: none;
		stroke: var(--accent);
		stroke-linecap: round;
		opacity: 0.5;
	}

	.link.serious {
		stroke: #ffb199;
	}

	.link:hover {
		opacity: 1;
	}

	.pulse {
		fill: none;
		stroke: var(--ink);
		stroke-width: 2;
		transform-box: fill-box;
		transform-origin: center;
		pointer-events: none;
		animation: pulse 1.6s ease-out 3 both;
	}

	@keyframes pulse {
		from {
			transform: scale(0.4);
			opacity: 1;
		}

		to {
			transform: scale(4.5);
			opacity: 0;
		}
	}

	.site rect {
		fill: var(--bg);
		stroke: var(--accent);
		stroke-width: 1.5;
	}

	.tip {
		position: absolute;
		z-index: 3;
		display: grid;
		gap: 1px;
		width: max-content;
		max-width: 260px;
		padding: 8px 11px;
		border: 1px solid var(--line-2);
		border-radius: 8px;
		background: var(--raise);
		color: var(--ink-2);
		font-size: 13px;
		transform: translate(-50%, calc(-100% - 14px));
		pointer-events: none;
	}

	.tip.below {
		transform: translate(-50%, 18px);
	}

	.tip b {
		color: var(--ink);
		font-weight: 600;
	}

	.zoom {
		position: absolute;
		right: 16px;
		bottom: 14px;
		display: flex;
		gap: 4px;
	}

	.zoom button {
		min-width: 32px;
		height: 32px;
		border: 1px solid var(--line-2);
		border-radius: 8px;
		background: var(--panel);
	}

	.zoom button:hover:not(:disabled) {
		background: var(--raise);
	}

	.zoom .whole {
		padding: 0 10px;
	}

	.zoom .whole:disabled {
		display: none;
	}

	.legend {
		position: absolute;
		left: 16px;
		bottom: 14px;
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
		max-width: calc(100% - 210px);
		padding: 6px 10px;
		border-radius: 8px;
		background: rgb(10 12 16 / 82%);
		color: var(--ink-2);
		font-size: 12px;
		pointer-events: none;
	}

	.legend li {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.legend i {
		width: 12px;
		height: 12px;
		border-radius: 3px;
	}

	.legend .triangle {
		background: #ffd76b;
		clip-path: polygon(50% 0, 100% 100%, 0 100%);
	}

	.legend .line {
		height: 3px;
		background: var(--accent);
	}

	.legend .square {
		width: 9px;
		height: 9px;
		border: 1.5px solid var(--accent);
	}

	@media (max-width: 760px) {
		.legend {
			left: 12px;
			max-width: calc(100% - 100px);
		}

		.zoom {
			right: 12px;
		}

		.zoom .whole {
			display: none;
		}
	}
</style>
