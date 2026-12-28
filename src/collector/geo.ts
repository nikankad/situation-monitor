/** Which country a point on land is in, from the same map data the site draws. */

import type { Position } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import atlas from 'world-atlas/countries-50m.json';
import { countryForShape } from '$lib/monitor/countries';

interface Land {
	code: string;
	box: [number, number, number, number];
	rings: Position[][];
}

let lands: Land[] | null = null;

function load(): Land[] {
	const topology = atlas as unknown as Topology<{
		countries: GeometryCollection<{ name: string }>;
	}>;
	return feature(topology, topology.objects.countries).features.flatMap((f): Land[] => {
		const code = countryForShape(f.id, f.properties.name)?.code;
		if (!code || !('coordinates' in f.geometry)) return [];
		const polygons = (
			f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
		) as Position[][][];
		return polygons.map((rings) => {
			const x = rings[0].map((p) => p[0]);
			const y = rings[0].map((p) => p[1]);
			return { code, rings, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] };
		});
	});
}

function inside(rings: Position[][], lon: number, lat: number): boolean {
	let odd = false;
	for (const ring of rings) {
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const [x1, y1] = ring[i];
			const [x2, y2] = ring[j];
			if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) odd = !odd;
		}
	}
	return odd;
}

export function countryAt(lat: number, lon: number): string | null {
	// The map data draws who controls Crimea. The UN recognizes it as part of Ukraine.
	if (lat > 44.3 && lat < 46.2 && lon > 32.4 && lon < 36.65) return 'UKR';
	lands ??= load();
	return (
		lands.find(
			({ box, rings }) =>
				lon >= box[0] && lat >= box[1] && lon <= box[2] && lat <= box[3] && inside(rings, lon, lat)
		)?.code ?? null
	);
}
