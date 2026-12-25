<script lang="ts">
	import { Briefing, LiveDesign } from '$lib/designs';
</script>

<svelte:head>
	<title>Briefing design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Libre+Franklin:wght@400..800&display=swap"
	/>
</svelte:head>

<LiveDesign needsFresh>
	{#snippet children(props)}
		<Briefing {...props} />
	{/snippet}
</LiveDesign>
