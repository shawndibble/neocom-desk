import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const REQUIRED_FOLDER = 'sets';
const FOLDERS = [
  REQUIRED_FOLDER,
  'decals',
  'planes',
  'effects',
  'occlusion',
  'hulls',
  'normals',
  'stances',
  'warps',
  'turrets',
  'paints',
];
const TYPES = {
  '.webp': 'image/webp',
  '.hull': 'application/octet-stream',
  '.json': 'application/json',
};
const EXTENSIONS = Object.keys(TYPES);

export const contentTypeOf = (name) => TYPES[name.slice(name.lastIndexOf('.'))];

export async function skinFiles(dir) {
  const names = [];
  for (const folder of FOLDERS) {
    const entries = await readdir(join(dir, folder), { withFileTypes: true }).catch((error) => {
      if (folder !== REQUIRED_FOLDER && error.code === 'ENOENT') return [];
      throw error;
    });
    for (const entry of entries)
      if (EXTENSIONS.some((extension) => entry.name.endsWith(extension)))
        names.push(`${folder}/${entry.name}`);
  }
  return names;
}
