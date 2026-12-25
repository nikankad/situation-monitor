<script lang="ts">
	import { TopicBoard, LiveDesign } from '$lib/designs';
</script>

<svelte:head>
	<title>Topic board design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Archivo:wght@400..700&display=swap"
	/>
</svelte:head>

<LiveDesign>
	{#snippet children(props)}
		<TopicBoard {...props} />
	{/snippet}
</LiveDesign>
