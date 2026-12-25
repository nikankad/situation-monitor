<script lang="ts">
	import { DayCurve } from '$lib/designs';
	import {
		sampleNews,
		SAMPLE_CONTRACTS,
		SAMPLE_MARKETS,
		SAMPLE_PREDICTIONS
	} from '$lib/designs/sample';

	const now = Date.now();
</script>

<svelte:head>
	<title>Day curve design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400..700&display=swap"
	/>
</svelte:head>

<DayCurve
	news={sampleNews(now)}
	markets={SAMPLE_MARKETS}
	predictions={SAMPLE_PREDICTIONS}
	contracts={SAMPLE_CONTRACTS}
	{now}
	sample
/>
