<script lang="ts">
	import { Coverage } from '$lib/designs';
	import {
		sampleNews,
		SAMPLE_CONTRACTS,
		SAMPLE_MARKETS,
		SAMPLE_PREDICTIONS
	} from '$lib/designs/sample';

	const now = Date.now();
</script>

<svelte:head>
	<title>Coverage design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400..700&display=swap"
	/>
</svelte:head>

<Coverage
	news={sampleNews(now)}
	markets={SAMPLE_MARKETS}
	predictions={SAMPLE_PREDICTIONS}
	contracts={SAMPLE_CONTRACTS}
	{now}
	sample
/>
