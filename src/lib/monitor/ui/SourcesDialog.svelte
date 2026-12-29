<!-- Where the data comes from and whether each source is answering. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { world } from '../world.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let dialog = $state<HTMLDialogElement>();
	const STATES = {
		ok: 'Working',
		waiting: 'Waiting',
		down: 'Not answering',
		off: 'Not set up'
	} as const;

	$effect(() => {
		if (open && dialog && !dialog.open) dialog.showModal();
		else if (!open && dialog?.open) dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	aria-label="Sources"
	onclose={() => (open = false)}
	onclick={(e) => e.target === dialog && (open = false)}
>
	<div class="box">
		<header>
			<h2>Sources</h2>
			<button onclick={() => (open = false)}>Close</button>
		</header>
		<ul>
			{#each world.sources as source (source.name)}
				<li>
					<div>
						<b>{source.name}</b>
						<p>{source.detail}</p>
					</div>
					<span class={source.state}>{STATES[source.state]}</span>
				</li>
			{/each}
		</ul>
		<p class="note">
			Watch levels are a rule of thumb for where to look first, not a forecast. They add up UK
			travel advice, disaster alerts, conflict stories and unusual reports of violence, and each
			country shows its reasons. Places and event types are read from headlines, so some will be
			wrong.
		</p>
		<p class="note">
			<a href="{base}/about" onclick={() => (open = false)}>How it all works</a>
			<a href="{base}/classic">Earlier dashboard</a>
		</p>
	</div>
</dialog>

<style>
	dialog {
		width: min(560px, calc(100vw - 32px));
		max-height: 84vh;
		margin: auto;
		padding: 0;
		border: 1px solid var(--line-2);
		border-radius: var(--radius);
		background: var(--panel);
		color: var(--ink);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 75%);
	}

	.box {
		padding: 20px 24px 24px;
	}

	header,
	li {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 20px;
	}

	header button {
		color: var(--ink-2);
	}

	h2 {
		font-size: 19px;
	}

	li {
		padding: 11px 0;
		border-bottom: 1px solid var(--line);
	}

	ul {
		margin-top: 10px;
	}

	b {
		font-weight: 500;
	}

	p,
	.off,
	.waiting {
		color: var(--ink-2);
	}

	li span {
		white-space: nowrap;
	}

	.ok {
		color: var(--up);
	}

	.down {
		color: var(--down);
	}

	.note {
		margin-top: 16px;
		font-size: 13px;
	}

	a {
		margin-right: 16px;
		color: var(--accent);
	}
</style>
