import cloudflare from '@sveltejs/adapter-cloudflare';
import pages from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** GitHub Pages can only serve files, so the copy built for it has no accounts. */
const forPages = process.env.VITE_GITHUB_PAGES === '1';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	kit: {
		adapter: forPages
			? pages({ pages: 'build', assets: 'build', fallback: 'app.html', strict: true })
			: cloudflare(),
		paths: {
			base: forPages ? '/situation-monitor' : ''
		},
		// Headlines come from strangers: even if one slipped through as markup, it could not run
		csp: {
			mode: 'hash',
			directives: {
				'script-src': ['self'],
				'object-src': ['none'],
				'base-uri': ['none']
			}
		},
		alias: {
			$lib: 'src/lib',
			$components: 'src/lib/components',
			$stores: 'src/lib/stores',
			$services: 'src/lib/services',
			$config: 'src/lib/config',
			$types: 'src/lib/types'
		}
	}
};

export default config;
