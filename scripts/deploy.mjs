/**
 * Put the built site on Cloudflare: `npm run build && npm run deploy`. Needs CLOUDFLARE_API_TOKEN
 * and CLOUDFLARE_ACCOUNT_ID, or `npx wrangler login`. The first run creates the database.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const DATABASE = 'situation-monitor-accounts';
/** Written with the database's id in it, and not committed */
const CONFIG = 'wrangler.deploy.json';

function wrangler(args, { input, quiet = false } = {}) {
	const { status, stdout } = spawnSync('npx', ['wrangler', ...args], {
		input,
		encoding: 'utf8',
		stdio: [input === undefined ? 'inherit' : 'pipe', quiet ? 'pipe' : 'inherit', 'inherit']
	});
	if (status !== 0) {
		if (stdout) console.error(stdout);
		process.exit(status ?? 1);
	}
	return stdout;
}

function databaseId() {
	const all = JSON.parse(wrangler(['d1', 'list', '--json'], { quiet: true }));
	return all.find((d) => d.name === DATABASE)?.uuid;
}

let id = databaseId();
if (!id) {
	wrangler(['d1', 'create', DATABASE], { quiet: true });
	id = databaseId();
}
if (!id) throw new Error(`The database ${DATABASE} could not be found or created`);

const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
config.d1_databases[0].database_id = id;
writeFileSync(CONFIG, JSON.stringify(config, null, '\t'));

wrangler(['d1', 'migrations', 'apply', DATABASE, '--remote', '--config', CONFIG]);
wrangler(['deploy', '--config', CONFIG]);

// Signing in with Google is offered only once both are there
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
	wrangler(['secret', 'bulk', '--config', CONFIG], {
		input: JSON.stringify({ GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET })
	});
}
