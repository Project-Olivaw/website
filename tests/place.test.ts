import sharp, { type Sharp } from 'sharp';
import { describe, expect, it } from 'vitest';
import { traces } from '../scripts/lib/place';

const picture = (): Sharp => sharp({ create: { width: 8, height: 8, channels: 3, background: '#f95b16' } }).jpeg();

describe('places in pictures and videos', () => {
  it('finds the GPS block of a photo', async () => {
    const photo = await picture().withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 2/1 3/1' } }).toBuffer();
    expect(traces(photo)).toContain('EXIF GPS');
  });
  it('is quiet about a photo that only names its camera', async () => {
    expect(traces(await picture().withExif({ IFD0: { Make: 'Somebody' } }).toBuffer())).toEqual([]);
    expect(traces(await picture().toBuffer())).toEqual([]);
  });
  it('finds what a phone writes into a video', () => {
    expect(traces(Buffer.from('....moov....com.apple.quicktime.location.ISO6709....'))).toHaveLength(1);
    expect(traces(Buffer.from('....moov....\xa9xyz....', 'latin1'))).toHaveLength(1);
  });
});
