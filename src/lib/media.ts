import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Whether a clip under public/ (e.g. "/projects/sway-hero.mp4") has a sound track, read from the
 * file itself at build time, so a new clip with sound is picked up without a flag in its project file.
 * Walks the MP4's boxes (moov > trak > mdia > hdlr) and looks for a track whose handler is "soun".
 * Anything it can't read counts as silent.
 */
export function hasSound(publicPath: string): boolean {
  let buf: Buffer;
  try {
    buf = readFileSync(join(process.cwd(), 'public', publicPath));
  } catch {
    return false;
  }
  const CONTAINERS = new Set(['moov', 'trak', 'mdia']);
  const walk = (start: number, end: number): boolean => {
    let at = start;
    while (at + 8 <= end) {
      let size = buf.readUInt32BE(at);
      const type = buf.toString('latin1', at + 4, at + 8);
      let head = 8;
      if (size === 1) {
        if (at + 16 > end) return false;
        size = Number(buf.readBigUInt64BE(at + 8));
        head = 16;
      } else if (size === 0) {
        size = end - at;
      }
      if (size < head || at + size > end) return false;
      // hdlr: version and flags (4 bytes), pre_defined (4), then the handler type.
      if (type === 'hdlr' && size >= head + 12 && buf.toString('latin1', at + head + 8, at + head + 12) === 'soun') return true;
      if (CONTAINERS.has(type) && walk(at + head, at + size)) return true;
      at += size;
    }
    return false;
  };
  return walk(0, buf.length);
}
