<script lang="ts">
	import type { Prediction } from '$lib/api';

	interface Props {
		predictions: Prediction[];
	}

	let { predictions }: Props = $props();

	/** "yes" reads better in lower case after a number; names keep their capitals. */
	const answer = (title: string) => (/^(yes|no)$/i.test(title) ? title.toLowerCase() : title);
</script>

<ul class="odds">
	{#each predictions as prediction (prediction.id)}
		{@const lead = prediction.outcomes[0]}
		{#if lead}
			<li>
				<a href={prediction.url}>{prediction.question}</a>
				<div class="row">
					<div class="track"><div class="fill" style="width: {lead.price * 100}%"></div></div>
					<span class="value">{Math.round(lead.price * 100)}% {answer(lead.title)}</span>
				</div>
			</li>
		{/if}
	{/each}
</ul>

<style>
	.odds {
		display: grid;
		gap: 14px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 14px;
		line-height: 1.35;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 6px;
	}

	.track {
		flex: 1;
		height: 6px;
		border-radius: 3px;
		background: var(--track);
		overflow: hidden;
	}

	.fill {
		height: 100%;
		background: var(--bar);
	}

	.value {
		min-width: 60px;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
</style>
