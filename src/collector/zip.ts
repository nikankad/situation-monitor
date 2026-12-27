import { inflateRawSync } from 'node:zlib';

/** Text of the first file in a zip archive. GDELT's hold exactly one. */
export function unzip(data: Buffer): string {
	// Sizes are in the directory at the end; the header in front of the file may leave them out
	const end = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
	if (end < 0) throw new Error('Not a zip file');
	const directory = data.readUInt32LE(end + 16);
	const method = data.readUInt16LE(directory + 10);
	const size = data.readUInt32LE(directory + 20);
	const header = data.readUInt32LE(directory + 42);
	const start = header + 30 + data.readUInt16LE(header + 26) + data.readUInt16LE(header + 28);
	const body = data.subarray(start, start + size);
	return (method === 0 ? body : inflateRawSync(body)).toString('utf8');
}
