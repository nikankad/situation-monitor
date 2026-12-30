<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { ADVICE_TEXT } from '$lib/monitor/advice';
	import { COUNTRIES } from '$lib/monitor/countries';
	import CountryPanel from '$lib/monitor/ui/CountryPanel.svelte';
	import LevelTag from '$lib/monitor/ui/LevelTag.svelte';
	import type { CountryRow } from '$lib/monitor/rate';
	import { world } from '$lib/monitor/world.svelte';

	const REGIONS = [...new Set(COUNTRIES.map((c) => c.region))].sort();
	const COLUMNS: Array<{ id: string; name: string; value: (r: CountryRow) => number | string }> = [
		{ id: 'name', name: 'Country', value: (r) => r.name },
		{ id: 'level', name: 'Watch level', value: (r) => r.level },
		{ id: 'headlines', name: 'Headlines', value: (r) => r.headlines },
		{ id: 'serious', name: 'Conflict stories', value: (r) => r.serious },
		{ id: 'advice', name: 'UK travel advice', value: (r) => r.advice ?? -1 }
	];

	let words = $state('');
	let region = $state('');
	let sort = $state('level');
	let ascending = $state(false);

	const code = $derived(page.url.searchParams.get('country'));
	const selected = $derived(code ? world.byCode.get(code) : undefined);
	const rows = $derived.by(() => {
		const q = words.trim().toLowerCase();
		const column = COLUMNS.find((c) => c.id === sort) ?? COLUMNS[1];
		const list = world.rows.filter(
			(r) => (!region || r.region === region) && (!q || r.name.toLowerCase().includes(q))
		);
		// world.rows is already ordered by level and news, which settles ties
		return list.sort((a, b) => {
			const [x, y] = [column.value(a), column.value(b)];
			const order = typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y);
			return ascending ? order : -order;
		});
	});

	function sortBy(id: string) {
		if (sort === id) ascending = !ascending;
		else {
			sort = id;
			ascending = id === 'name';
		}
	}
	const pick = (next: string | null) =>
		void goto(`${base}/countries${next && next !== code ? `?country=${next}` : ''}`, {
			keepFocus: true,
			noScroll: true
		});
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>Countries</h1>
			<p>
				Watch levels add up travel advice, disaster alerts, conflict stories and unusual reports of
				violence in the last 24 hours.
			</p>
		</div>
		<div class="tools">
			<input
				class="field"
				type="search"
				placeholder="Find a country"
				aria-label="Find a country"
				bind:value={words}
			/>
			<select class="field" aria-label="Region" bind:value={region}>
				<option value="">All regions</option>
				{#each REGIONS as name (name)}<option>{name}</option>{/each}
			</select>
		</div>
	</div>

	<div class="columns" class:open={selected}>
		<div class="scroll">
			<table>
				<thead>
					<tr>
						{#each COLUMNS as c (c.id)}
							{#if c.id === 'advice'}<th scope="col" class="day">Last 24 hours</th>{/if}
							<th
								scope="col"
								class={c.id}
								aria-sort={sort !== c.id ? undefined : ascending ? 'ascending' : 'descending'}
							>
								<button onclick={() => sortBy(c.id)}
									>{c.name}{sort === c.id ? (ascending ? ' ↑' : ' ↓') : ''}</button
								>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each rows as row (row.code)}
						<tr class:picked={row.code === code}>
							<th scope="row"><button onclick={() => pick(row.code)}>{row.name}</button></th>
							<td class="level"><LevelTag level={row.level} /></td>
							<td class="headlines">{row.headlines || '–'}</td>
							<td class="serious">{row.serious || '–'}</td>
							<td class="day" aria-hidden="true">
								{#if row.headlines > 0}
									<span class="bars">
										{#each row.hourly as n, i (i)}<i
												style="height: {(n / Math.max(3, ...row.hourly)) * 100}%"
											></i>{/each}
									</span>
								{/if}
							</td>
							<td class="advice">{row.advice === null ? '–' : ADVICE_TEXT[row.advice]}</td>
						</tr>
					{:else}
						<tr><td colspan="6" class="empty">No country matches.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if selected}
			<aside><CountryPanel row={selected} onclose={() => pick(null)} oncountry={pick} /></aside>
		{/if}
	</div>
</div>

<style>
	.day {
		width: 130px;
		padding-left: 28px;
	}

	.bars {
		display: grid;
		grid-template-columns: repeat(24, 1fr);
		align-items: end;
		gap: 1px;
		width: 102px;
		height: 20px;
	}

	.bars i {
		background: var(--news-3);
	}

	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.columns.open {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 400px;
		gap: 40px;
		align-items: start;
	}

	aside {
		position: sticky;
		top: calc(var(--top) + 24px);
		max-height: calc(100vh - var(--top) - 48px);
		overflow-y: auto;
		padding: 20px 24px;
		border-radius: var(--radius);
		background: var(--panel);
	}

	.scroll {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th,
	td {
		padding: 9px 20px 9px 0;
		border-bottom: 1px solid var(--line);
		font-weight: 400;
		text-align: left;
	}

	thead {
		color: var(--ink-2);
		font-size: 13px;
		white-space: nowrap;
	}

	button:hover {
		color: var(--ink);
	}

	tbody th button {
		font-size: 15px;
		text-align: left;
	}

	tbody th button:hover {
		text-decoration: underline;
	}

	.picked th button {
		font-weight: 600;
	}

	.headlines,
	.serious {
		text-align: right;
	}

	.advice {
		padding-left: 12px;
	}

	td.advice {
		color: var(--ink-2);
	}

	@media (max-width: 1100px) {
		.columns.open {
			display: flex;
			flex-direction: column-reverse;
			align-items: stretch;
		}

		aside {
			position: static;
			max-height: none;
		}
	}

	@media (max-width: 760px) {
		.tools > * {
			flex: 1;
			min-width: 0;
		}

		.tools {
			width: 100%;
		}

		.serious,
		.advice {
			display: none;
		}

		.headlines {
			padding-right: 0;
		}
	}
</style>
