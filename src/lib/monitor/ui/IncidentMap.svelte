<!--
	Thousands of marks on a map that zooms to a city. Drawn on a canvas, because that many elements
	would be slow. The page lists the same marks beside it for keyboards and screen readers.
-->
<script lang="ts">
	import { geoNaturalEarth1, geoPath, select, zoom, zoomIdentity, type ZoomTransform } from 'd3';
	import type { Feature, Geometry } from 'geojson';
	import { onMount } from 'svelte';
	import { feature } from 'topojson-client';
	import type { GeometryCollection, Topology } from 'topojson-specification';
	import { COUNTRIES } from '../countries';
	import { LAYERS, type Mark } from '../marks';

	interface Props {
		marks: Mark[];
		selected: Mark | null;
		onselect: (mark: Mark | null) => void;
		/** Marks inside the frame, after each move */
		inview?: Mark[];
	}

	let { marks, selected, onselect, inview = $bindable([]) }: Props = $props();

	const MAX_ZOOM = 60;

	let width = $state(900);
	let height = $state(600);
	let canvas = $state<HTMLCanvasElement>();
	let shapes = $state.raw<Array<Feature<Geometry>>>([]);
	let view = $state.raw<ZoomTransform>(zoomIdentity);
	let hover = $state.raw<{ mark: Mark; x: number; y: number } | null>(null);

	onMount(async () => {
		const topology = (await import('world-atlas/countries-50m.json'))
			.default as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
		shapes = feature(topology, topology.objects.countries).features.filter(
			(f) => f.properties.name !== 'Antarctica'
		);
	});

	const projection = $derived(
		geoNaturalEarth1().fitExtent(
			[
				[8, 8],
				[Math.max(9, width - 8), Math.max(9, height - 8)]
			],
			{
				type: 'MultiPoint',
				coordinates: [
					[-165, 0],
					[178, 0],
					[10, 78],
					[10, -54]
				]
			}
		)
	);
	const land = $derived(
		new Path2D(geoPath(projection)({ type: 'FeatureCollection', features: shapes }) ?? '')
	);
	const names = $derived(
		COUNTRIES.map((c) => ({ name: c.name, at: projection([c.lon, c.lat])!, code: c.code }))
	);

	interface Spot {
		mark: Mark;
		x: number;
		y: number;
		/** Where it is on the unmoved map */
		at: [number, number];
	}
	// Large marks first, so that small ones stay on top
	const placed = $derived(
		marks
			.flatMap((mark): Array<Omit<Spot, 'x' | 'y'>> => {
				const at = projection([mark.lon, mark.lat]);
				return at ? [{ mark, at }] : [];
			})
			.sort(
				(a, b) =>
					Number(b.mark.layer === 'heat') - Number(a.mark.layer === 'heat') ||
					b.mark.size - a.mark.size
			)
	);
	const grow = $derived(Math.min(2.2, view.k ** 0.3) * (width < 600 ? 0.75 : 1));
	const spots = $derived(
		placed.flatMap(({ mark, at }): Spot[] => {
			const [x, y] = view.apply(at);
			return x < -20 || y < -20 || x > width + 20 || y > height + 20 ? [] : [{ mark, at, x, y }];
		})
	);

	let settle: ReturnType<typeof setTimeout>;
	$effect(() => {
		const visible = spots
			.filter((s) => s.x >= 0 && s.y >= 0 && s.x <= width && s.y <= height)
			.map((s) => s.mark);
		clearTimeout(settle);
		settle = setTimeout(() => (inview = visible), 120);
		return () => clearTimeout(settle);
	});

	function shape(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, r: number) {
		ctx.beginPath();
		if (kind === 'square') ctx.rect(x - r, y - r, 2 * r, 2 * r);
		else if (kind === 'diamond') {
			ctx.moveTo(x, y - r * 1.25);
			ctx.lineTo(x + r * 1.25, y);
			ctx.lineTo(x, y + r * 1.25);
			ctx.lineTo(x - r * 1.25, y);
			ctx.closePath();
		} else if (kind === 'triangle') {
			ctx.moveTo(x, y - r);
			ctx.lineTo(x + r, y + r * 0.8);
			ctx.lineTo(x - r, y + r * 0.8);
			ctx.closePath();
		} else ctx.arc(x, y, r, 0, 2 * Math.PI);
	}

	function plane(ctx: CanvasRenderingContext2D, { mark, x, y }: Spot, r: number) {
		const points = (mark.track ?? []).map(([lat, lon]) => view.apply(projection([lon, lat])!));
		const before = points.at(-2);
		if (before) {
			ctx.beginPath();
			points.forEach((p, i) => {
				// A flight across the edge of the map would draw a line through all of it
				const jump = i > 0 && Math.abs(p[0] - points[i - 1][0]) > (width * view.k) / 2;
				if (i === 0 || jump) ctx.moveTo(p[0], p[1]);
				else ctx.lineTo(p[0], p[1]);
			});
			ctx.globalAlpha = 0.45;
			ctx.lineWidth = 1.2;
			ctx.stroke();
			ctx.globalAlpha = 1;
		}
		ctx.save();
		ctx.translate(x, y);
		if (before) ctx.rotate(Math.atan2(y - before[1], x - before[0]) + Math.PI / 2);
		ctx.beginPath();
		ctx.moveTo(0, -r);
		ctx.lineTo(r * 0.75, r * 0.8);
		ctx.lineTo(0, r * 0.35);
		ctx.lineTo(-r * 0.75, r * 0.8);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	}

	function draw(ctx: CanvasRenderingContext2D) {
		const css = getComputedStyle(ctx.canvas);
		const color = (name: string) => css.getPropertyValue(name).trim();
		const ratio = devicePixelRatio || 1;
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		ctx.clearRect(0, 0, width, height);
		ctx.save();
		ctx.translate(view.x, view.y);
		ctx.scale(view.k, view.k);
		ctx.fillStyle = color('--land');
		ctx.fill(land);
		ctx.lineWidth = 0.8 / view.k;
		ctx.strokeStyle = color('--line-2');
		ctx.stroke(land);
		ctx.restore();

		for (const spot of spots) {
			const { mark, x, y } = spot;
			const style = LAYERS[mark.layer];
			const r = mark.size * grow;
			ctx.fillStyle = ctx.strokeStyle = style.color;
			if (style.shape === 'plane') {
				plane(ctx, spot, r);
				continue;
			}
			shape(ctx, style.shape, x, y, r);
			if (style.shape === 'ring' || mark.hollow) {
				ctx.lineWidth = 1.6;
				ctx.stroke();
			} else {
				ctx.globalAlpha = style.shape === 'circle' ? 0.55 : 0.85;
				ctx.fill();
				ctx.globalAlpha = 1;
				if (mark.layer !== 'heat') {
					ctx.lineWidth = 1;
					ctx.strokeStyle = color('--bg');
					ctx.stroke();
				}
			}
		}

		const taken: Array<[number, number, number, number]> = [];
		const write = (text: string, x: number, y: number, ink: string, size: number) => {
			ctx.font = `500 ${size}px 'Instrument Sans Variable', system-ui, sans-serif`;
			const half = ctx.measureText(text).width / 2 + 3;
			const box: (typeof taken)[number] = [x - half, y - size, x + half, y + 4];
			if (box[0] < 0 || box[2] > width || box[1] < 0 || box[3] > height) return;
			if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]))
				return;
			taken.push(box);
			ctx.textAlign = 'center';
			ctx.lineWidth = 3;
			ctx.strokeStyle = color('--bg');
			ctx.lineJoin = 'round';
			ctx.strokeText(text, x, y);
			ctx.fillStyle = color(ink);
			ctx.fillText(text, x, y);
		};
		for (const { mark, x, y } of spots
			.filter((s) => !['heat', 'aircraft'].includes(s.mark.layer))
			.slice(0, Math.round(10 * Math.min(6, view.k)))) {
			if (mark.layer !== 'disaster') write(mark.title, x, y - mark.size * grow - 5, '--ink', 12);
		}
		if (view.k > 2.5) {
			for (const { name, at } of names) {
				const [x, y] = view.apply(at);
				write(name, x, y, '--ink-3', 12);
			}
		}

		const ring = spots.find((s) => s.mark.id === (hover?.mark ?? selected)?.id);
		if (ring) {
			ctx.beginPath();
			ctx.arc(ring.x, ring.y, ring.mark.size * grow + 5, 0, 2 * Math.PI);
			ctx.lineWidth = 2;
			ctx.strokeStyle = color('--ink');
			ctx.stroke();
		}
	}

	$effect(() => {
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx) return;
		const ratio = devicePixelRatio || 1;
		if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
		if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
		draw(ctx);
	});

	/** The smallest mark under a point, or the nearest one a finger could have meant. */
	function markAt(e: MouseEvent): Spot | null {
		const box = canvas!.getBoundingClientRect();
		const [x, y] = [e.clientX - box.left, e.clientY - box.top];
		let best: Spot | null = null;
		let score = Infinity;
		for (const s of spots) {
			const r = s.mark.size * grow;
			const distance = Math.hypot(s.x - x, s.y - y);
			const own = distance <= r ? r : distance <= r + 7 ? r + 30 + distance : Infinity;
			if (own < score) [best, score] = [s, own];
		}
		return best;
	}

	const zoomer = $derived(
		zoom<HTMLCanvasElement, unknown>()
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
				hover = null;
			})
	);
	$effect(() => {
		if (canvas) select(canvas).call(zoomer);
	});

	function moveTo(transform: ZoomTransform) {
		if (!canvas) return;
		const target = select(canvas);
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			target.call(zoomer.transform, transform);
		} else target.transition().duration(500).call(zoomer.transform, transform);
	}

	export function showMark(mark: Mark) {
		const at = projection([mark.lon, mark.lat]);
		if (!at) return;
		const k = Math.max(view.k, 6);
		moveTo(zoomIdentity.translate(width / 2 - at[0] * k, height / 2 - at[1] * k).scale(k));
	}

	const zoomBy = (factor: number) => canvas && select(canvas).call(zoomer.scaleBy, factor);
</script>

<div class="map" bind:clientWidth={width} bind:clientHeight={height}>
	<canvas
		bind:this={canvas}
		class:over={hover !== null}
		aria-label="Map of incidents. The same places are in the list."
		onpointermove={(e) => {
			if (e.pointerType !== 'mouse' || e.buttons) return;
			const s = markAt(e);
			hover = s && { mark: s.mark, x: s.x, y: s.y };
		}}
		onpointerleave={() => (hover = null)}
		onclick={(e) => onselect(markAt(e)?.mark ?? null)}
	></canvas>
	{#if hover}
		<div
			class="tip"
			class:below={hover.y < 120}
			style="left: {Math.min(Math.max(hover.x, 140), width - 140)}px; top: {hover.y}px"
			aria-hidden="true"
		>
			<b>{hover.mark.title}</b>
			{#each hover.mark.lines as line (line)}<span>{line}</span>{/each}
		</div>
	{/if}
	<div class="zoom">
		<button aria-label="Zoom in" onclick={() => zoomBy(1.8)}>+</button>
		<button aria-label="Zoom out" onclick={() => zoomBy(1 / 1.8)}>−</button>
		<button class="whole" onclick={() => moveTo(zoomIdentity)} disabled={view.k === 1}
			>Whole map</button
		>
	</div>
</div>

<style>
	.map {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}

	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		cursor: grab;
		touch-action: pan-y;
	}

	canvas.over {
		cursor: pointer;
	}

	.tip {
		position: absolute;
		z-index: 3;
		display: grid;
		gap: 1px;
		width: max-content;
		max-width: 270px;
		padding: 8px 11px;
		border: 1px solid var(--line-2);
		border-radius: 8px;
		background: var(--raise);
		color: var(--ink-2);
		font-size: 13px;
		transform: translate(-50%, calc(-100% - 18px));
		pointer-events: none;
	}

	.tip.below {
		transform: translate(-50%, 22px);
	}

	.tip b {
		color: var(--ink);
		font-weight: 600;
	}

	.zoom {
		position: absolute;
		top: 14px;
		right: 14px;
		display: flex;
		gap: 1px;
		overflow: hidden;
		border: 1px solid var(--line-2);
		border-radius: 8px;
		background: var(--line-2);
	}

	.zoom button {
		min-width: 34px;
		height: 32px;
		background: var(--panel);
	}

	.zoom button:hover:not(:disabled) {
		background: var(--raise);
	}

	.zoom .whole {
		padding: 0 12px;
	}

	.zoom button:disabled {
		color: var(--ink-3);
		cursor: default;
	}
</style>
