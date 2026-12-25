<script lang="ts">
	import { DayCurve, LiveDesign } from '$lib/designs';
</script>

<svelte:head>
	<title>Day curve design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400..700&display=swap"
	/>
</svelte:head>

<LiveDesign>
	{#snippet children(props)}
		<DayCurve {...props} />
	{/snippet}
</LiveDesign>
