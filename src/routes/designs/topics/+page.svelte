<script lang="ts">
	import { TopicBoard } from '$lib/designs';
	import {
		sampleNews,
		SAMPLE_CONTRACTS,
		SAMPLE_MARKETS,
		SAMPLE_PREDICTIONS
	} from '$lib/designs/sample';

	const now = Date.now();
</script>

<svelte:head>
	<title>Topic board design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Archivo:wght@400..700&display=swap"
	/>
</svelte:head>

<TopicBoard
	news={sampleNews(now)}
	markets={SAMPLE_MARKETS}
	predictions={SAMPLE_PREDICTIONS}
	contracts={SAMPLE_CONTRACTS}
	{now}
	sample
/>
