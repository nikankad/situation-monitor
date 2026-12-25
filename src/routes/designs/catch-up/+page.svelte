<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { CatchUp, LiveDesign } from '$lib/designs';
	import { startVisit, stillHere } from '$lib/designs/visits';

	let since = $state<number | undefined>();

	onMount(() => {
		if (page.url.searchParams.has('sample')) {
			since = Date.now() - 5 * 60 * 60 * 1000;
			return;
		}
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

<LiveDesign needsFresh>
	{#snippet children(props)}
		<CatchUp {...props} {since} />
	{/snippet}
</LiveDesign>
