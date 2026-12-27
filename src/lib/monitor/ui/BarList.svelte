<!-- Ranked bars with their values. `part` colors the share about conflict, unrest or nuclear. -->
<script lang="ts">
	import { count } from '../derive';

	interface Row {
		key: string;
		name: string;
		value: number;
		part?: number;
		/** Shown after the value, for example what was usual before */
		note?: string;
	}

	interface Props {
		rows: Row[];
		label: string;
		onpick?: (key: string) => void;
	}

	let { rows, label, onpick }: Props = $props();

	const max = $derived(Math.max(1, ...rows.map((r) => r.value)));
</script>

<ol aria-label={label}>
	{#each rows as row (row.key)}
		<li>
			{#if onpick}
				<button class="name" onclick={() => onpick(row.key)}>{row.name}</button>
			{:else}
				<span class="name">{row.name}</span>
			{/if}
			<span class="value"
				>{count(row.value)}{#if row.note}<span class="note">{row.note}</span>{/if}</span
			>
			<span class="track">
				{#if row.part}<i class="part" style="width: {(row.part / max) * 100}%"></i>{/if}
				<i style="width: {((row.value - (row.part ?? 0)) / max) * 100}%"></i>
			</span>
		</li>
	{/each}
</ol>

<style>
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 5px 12px;
		padding: 7px 0;
	}

	.name {
		overflow: hidden;
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	button.name:hover {
		text-decoration: underline;
	}

	.value {
		font-weight: 500;
	}

	.note {
		margin-left: 8px;
		color: var(--ink-3);
		font-weight: 400;
	}

	.track {
		grid-column: 1 / -1;
		display: flex;
		gap: 1px;
		height: 5px;
	}

	.track i {
		border-radius: 0 3px 3px 0;
		background: var(--news-3);
		transition: width 0.4s;
	}

	.track .part {
		background: var(--signal);
	}

	.track .part:not(:last-child) {
		border-radius: 0;
	}
</style>
