<script lang="ts">
	import { LEVEL_NAMES, type WatchLevel } from '../level';

	let { level }: { level: WatchLevel } = $props();
</script>

<span class="tag l{level}">
	<span class="pips" aria-hidden="true">
		{#each [1, 2, 3] as step (step)}<i class:on={level >= step}></i>{/each}
	</span>
	{LEVEL_NAMES[level]}
</span>

<style>
	.tag {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-size: 13px;
		white-space: nowrap;
	}

	.l0 {
		color: var(--ink-3);
	}

	.pips {
		display: inline-flex;
		align-items: end;
		gap: 2px;
	}

	i {
		width: 4px;
		height: 6px;
		border-radius: 1px;
		background: var(--line-2);
	}

	i:nth-child(2) {
		height: 9px;
	}

	i:nth-child(3) {
		height: 12px;
	}

	.on {
		background: var(--signal);
	}
</style>
