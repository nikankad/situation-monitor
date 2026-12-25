<script lang="ts">
	import { Wallboard, LiveDesign } from '$lib/designs';
</script>

<svelte:head>
	<title>Wallboard design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&display=swap"
	/>
</svelte:head>

<LiveDesign needsFresh note={false}>
	{#snippet children(props)}
		<Wallboard {...props} />
	{/snippet}
</LiveDesign>
