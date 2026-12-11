import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const REQUIRED_FOLDER = 'sets';
const FOLDERS = [REQUIRED_FOLDER, 'decals', 'planes', 'effects', 'occlusion'];

export async function skinFiles(dir) {
  const names = [];
  for (const folder of FOLDERS) {
    const entries = await readdir(join(dir, folder), { withFileTypes: true }).catch((error) => {
      if (folder !== REQUIRED_FOLDER && error.code === 'ENOENT') return [];
      throw error;
    });
    for (const entry of entries)
      if (entry.name.endsWith('.webp')) names.push(`${folder}/${entry.name}`);
  }
  return names;
}
