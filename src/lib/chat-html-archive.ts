import { writeZipArchive } from './editor/zipArchive';

// Keep source files out of the inline media path. The recipient gets a
// download-only ZIP containing the exact original bytes and one flat entry.
export async function archiveHtml(file: File, signal: AbortSignal): Promise<File> {
  const name = file.name.replace(/[\\/:\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/^\.+/, '_');
  const parts: BlobPart[] = [];
  await writeZipArchive([{
    name,
    size: file.size,
    read: async (start, size) => new Uint8Array(await file.slice(start, start + size).arrayBuffer()),
  }], bytes => { parts.push(new Uint8Array(bytes)); }, signal);
  return new File(parts, name + '.zip', { type: 'application/zip' });
}
