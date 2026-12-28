import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Analysis } from '$lib/archive/types';
import { analyze } from './analyze';
import { collectChanges } from './changes';
import { collect, save, saveState } from './collect';
import { collectSignals } from './signals';

export async function run(folder: string): Promise<void> {
	const last = await readFile(join(folder, 'analysis.json'), 'utf8')
		.then((text) => JSON.parse(text) as Analysis | null)
		.catch(() => null);
	const { latest, history, past, state } = await collect(folder);
	// The news is saved by now. Nothing that goes wrong from here on may lose it
	try {
		state.signals = await collectSignals(state.signals);
		const { data } = state.signals;
		await save(folder, 'signals.json', data);
		const {
			state: kept,
			changes,
			since
		} = await collectChanges(state.changes, { latest, history }, data);
		state.changes = kept;
		await save(folder, 'changes.json', { since, changes });
		console.log(
			`${Object.keys(data.fetched).join(', ')} read; ${changes.length} changes in 30 days`
		);
	} catch (error) {
		console.error('The other sources failed:', error);
	}
	await saveState(folder, state);
	await save(folder, 'analysis.json', await analyze(last, latest, history, past));
}
