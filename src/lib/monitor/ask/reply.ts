/**
 * Breaks an answer into pieces to draw. Models write light Markdown, and cite reports as [12].
 * Nothing becomes HTML, and only reports the site itself listed become links.
 */

export interface Ref {
	title: string;
	link: string;
	source: string;
}

export type Piece = { text: string; bold?: boolean } | { ref: Ref };

export interface Block {
	kind: 'text' | 'heading' | 'bullets' | 'numbers';
	/** One entry for text and headings, one for each item of a list */
	lines: Piece[][];
}

const TOKEN = /\*\*(.+?)\*\*|\[([^\]]+)\]\([^)]*\)|((?:\s*\[\d+(?:\s*,\s*\d+)*\])+)/g;

function pieces(line: string, refs: Ref[]): Piece[] {
	const found: Piece[] = [];
	const plain = (text: string, bold?: boolean) => {
		const clean = text.replace(/`/g, '');
		if (clean) found.push(bold ? { text: clean, bold } : { text: clean });
	};
	let from = 0;
	for (const match of line.matchAll(TOKEN)) {
		plain(line.slice(from, match.index));
		from = match.index + match[0].length;
		const [, bold, label, cited] = match;
		if (bold) {
			// Reports can be cited inside bold text as well
			for (const piece of pieces(bold, refs)) {
				if ('ref' in piece) found.push(piece);
				else plain(piece.text, true);
			}
		} else if (label) {
			plain(label);
		} else {
			const links = new Set<string>();
			for (const number of cited.match(/\d+/g) ?? []) {
				const ref = refs[Number(number) - 1];
				if (ref && !links.has(ref.link)) found.push({ ref });
				if (ref) links.add(ref.link);
			}
		}
	}
	plain(line.slice(from));
	return found;
}

export function parseReply(text: string, refs: Ref[]): Block[] {
	const blocks: Block[] = [];
	let open = null as Block | null;
	for (const raw of text.split('\n')) {
		const line = raw.trim();
		if (!line || /^([-*_])\1{2,}$/.test(line)) {
			// A blank line ends a paragraph, but models also leave them between list items
			if (open?.kind === 'text') open = null;
			continue;
		}
		const heading = /^#{1,6}\s+(.*)$/.exec(line);
		const bullet = /^[-*•]\s+(.*)$/.exec(line);
		const number = /^\d+[.)]\s+(.*)$/.exec(line);
		const kind = heading ? 'heading' : bullet ? 'bullets' : number ? 'numbers' : 'text';
		const content = pieces((heading ?? bullet ?? number)?.[1] ?? line, refs);
		if (open?.kind === kind && kind !== 'heading') {
			if (kind === 'text') open.lines[0].push({ text: ' ' }, ...content);
			else open.lines.push(content);
		} else {
			open = { kind, lines: [content] };
			blocks.push(open);
		}
	}
	return blocks;
}
