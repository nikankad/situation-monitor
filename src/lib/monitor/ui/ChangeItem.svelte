<!-- One change, marked as worse, better or neither by shape as well as color. -->
<script lang="ts">
	import type { Change } from '$lib/archive/types';
	import { country } from '../countries';
	import { ago } from '../derive';

	interface Props {
		change: Change;
		oncountry?: (code: string) => void;
		/** Leave out the detail, for narrow lists */
		brief?: boolean;
	}

	let { change, oncountry, brief = false }: Props = $props();

	const mark = $derived(change.worse === null ? 'other' : change.worse ? 'worse' : 'better');
	const SHAPES = {
		worse: 'M6 2l5 8H1z',
		better: 'M6 10L1 2h10z',
		other: 'M6 2.5L9.5 6 6 9.5 2.5 6z'
	};
	const NAMES = { worse: 'Worse', better: 'Better', other: 'Changed' };
</script>

<div class="change">
	<svg viewBox="0 0 12 12" width="12" height="12" class={mark} role="img" aria-label={NAMES[mark]}>
		<path d={SHAPES[mark]} />
	</svg>
	<div>
		<p class="title">
			{#if change.link}
				<a href={change.link} target="_blank" rel="noopener noreferrer">{change.title}</a>
			{:else if change.countries.length === 1 && oncountry}
				<button onclick={() => oncountry(change.countries[0])}>{change.title}</button>
			{:else}
				{change.title}
			{/if}
		</p>
		{#if change.detail && !brief}<p class="detail">{change.detail}</p>{/if}
		<p class="meta">
			<span>{ago(change.time)}</span>
			{#if oncountry && !brief}
				{#each change.countries.slice(0, 6) as code (code)}
					<button onclick={() => oncountry(code)}>{country(code)?.name}</button>
				{/each}
			{/if}
		</p>
	</div>
</div>

<style>
	.change {
		display: grid;
		grid-template-columns: 12px minmax(0, 1fr);
		gap: 12px;
		padding: 11px 0;
		border-bottom: 1px solid var(--line);
	}

	svg {
		margin-top: 5px;
		fill: var(--ink-3);
	}

	.worse {
		fill: var(--signal);
	}

	.better {
		fill: var(--up);
	}

	.title {
		font-weight: 500;
	}

	button {
		text-align: left;
	}

	button:hover {
		text-decoration: underline;
	}

	.detail {
		color: var(--ink-2);
		max-width: 75ch;
	}

	.meta {
		margin-top: 2px;
	}
</style>
