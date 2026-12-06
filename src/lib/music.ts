import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { site } from '../data/site';

/**
 * The background track, or null when its file is not in public/ yet. Build-time only.
 * Until the MP3 is added, the site simply has no Mute button and no music credit.
 */
export const music = site.music && existsSync(join(process.cwd(), 'public', site.music.src)) ? site.music : null;
