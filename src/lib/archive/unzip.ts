/** Text of the first file in a zip archive. GDELT's hold exactly one. Works in browsers and Node. */
export async function unzip(data: Uint8Array): Promise<string> {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	// Sizes are in the directory at the end; the header in front of the file may leave them out
	let end = data.length - 22;
	while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
	if (end < 0) throw new Error('Not a zip file');
	const directory = view.getUint32(end + 16, true);
	const method = view.getUint16(directory + 10, true);
	const size = view.getUint32(directory + 20, true);
	const header = view.getUint32(directory + 42, true);
	const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
	const body = data.slice(start, start + size);
	if (method === 0) return new TextDecoder().decode(body);
	const inflated = new Response(body).body!.pipeThrough(new DecompressionStream('deflate-raw'));
	return new Response(inflated).text();
}
