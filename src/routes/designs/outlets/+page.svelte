<script lang="ts">
	import { Coverage, LiveDesign } from '$lib/designs';
</script>

<svelte:head>
	<title>Coverage design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400..700&display=swap"
	/>
</svelte:head>

<LiveDesign>
	{#snippet children(props)}
		<Coverage {...props} />
	{/snippet}
</LiveDesign>
