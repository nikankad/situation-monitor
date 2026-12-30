<script lang="ts">
	import { onMount } from 'svelte';
	import { CatchUp, LiveDesign } from '$lib/designs';
	import { startVisit, stillHere } from '$lib/monitor/visits';

	let since = $state<number | undefined>();

	onMount(() => {
		since = startVisit();
		const seen = () => {
			if (document.visibilityState === 'visible') stillHere();
		};
		const timer = setInterval(seen, 60 * 1000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head>
	<title>Catch-up design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400..800&display=swap"
	/>
</svelte:head>

<LiveDesign>
	{#snippet children(props)}
		<CatchUp {...props} {since} />
	{/snippet}
</LiveDesign>
