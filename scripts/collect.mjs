// Collects the world's news into JSON files for the site: node scripts/collect.mjs <folder>
// The code is TypeScript shared with the site, so Vite loads it.
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const vite = await createServer({
	configFile: false,
	root,
	appType: 'custom',
	logLevel: 'error',
	server: { middlewareMode: true, hmr: false, watch: null, ws: false },
	optimizeDeps: { noDiscovery: true, include: [] },
	// tsconfig.json builds on a file SvelteKit writes, which a fresh checkout doesn't have
	esbuild: { tsconfigRaw: '{}' },
	resolve: { alias: { $lib: `${root}src/lib` } }
});
try {
	const { run } = await vite.ssrLoadModule('/src/collector/main.ts');
	await run(process.argv[2] ?? 'archive');
} finally {
	await vite.close();
}
