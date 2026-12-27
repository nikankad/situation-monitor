import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Analysis } from '$lib/archive/types';
import { analyze } from './analyze';
import { collect } from './collect';

export async function run(folder: string): Promise<void> {
	const file = join(folder, 'analysis.json');
	const last = await readFile(file, 'utf8')
		.then((text) => JSON.parse(text) as Analysis | null)
		.catch(() => null);
	const { latest, history, past } = await collect(folder);
	await writeFile(file, JSON.stringify(await analyze(last, latest, history, past)));
}
