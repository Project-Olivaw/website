/** Finds traces of where a picture or a video was taken. The site never publishes a file that has one. */
import { readFile } from 'node:fs/promises';

/** Names under which cameras and phones write a place into MP4 and MOV files, and into XMP. */
const NAMES = ['com.apple.quicktime.location', '©xyz', 'loci', 'location-eng', 'exif:GPS', 'GPSLatitude', 'GPSCoordinates', 'GPS0', 'gpmd'];

export function traces(file: Uint8Array): string[] {
  const bytes = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
  const found = NAMES.filter((name) => (name === 'loci' || name === 'GPS0' || name === 'gpmd' ? box(bytes, name) : bytes.includes(Buffer.from(name, name.startsWith('©') ? 'latin1' : 'utf8'))));
  if (exifPlace(bytes)) found.push('EXIF GPS');
  return found;
}

export const tracesIn = async (path: string): Promise<string[]> => traces(await readFile(path));

/** Four letters are too short to look for anywhere: they count only as the name of a box in the index of a video. */
function box(bytes: Buffer, name: string): boolean {
  const index = bytes.indexOf('moov');
  if (index < 0) return false;
  const size = bytes.readUInt32BE(index - 4);
  return bytes.subarray(index, index + size).includes(name);
}

/** Reads the first directory of the EXIF block and looks for the pointer to the GPS block. */
function exifPlace(bytes: Buffer): boolean {
  for (const mark of ['II*\0', 'MM\0*']) {
    for (let at = bytes.indexOf(mark, 0, 'latin1'); at >= 0; at = bytes.indexOf(mark, at + 4, 'latin1')) {
      const little = mark[0] === 'I';
      const u16 = (i: number): number => (i + 2 > bytes.length ? 0 : little ? bytes.readUInt16LE(i) : bytes.readUInt16BE(i));
      const u32 = (i: number): number => (i + 4 > bytes.length ? 0 : little ? bytes.readUInt32LE(i) : bytes.readUInt32BE(i));
      const directory = at + u32(at + 4);
      const count = u16(directory);
      if (count > 200) continue;
      for (let i = 0; i < count; i++) if (u16(directory + 2 + i * 12) === 0x8825) return true;
    }
  }
  return false;
}
