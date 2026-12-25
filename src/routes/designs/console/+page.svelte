<script lang="ts">
	import { Console, LiveDesign } from '$lib/designs';
</script>

<svelte:head>
	<title>Console design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&display=swap"
	/>
</svelte:head>

<LiveDesign>
	{#snippet children(props)}
		<Console {...props} />
	{/snippet}
</LiveDesign>
