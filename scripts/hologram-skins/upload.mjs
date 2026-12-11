import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';

const run = promisify(execFile);

const { values } = parseArgs({
  options: {
    dir: { type: 'string', default: '.cache/hologram-skins' },
    bucket: { type: 'string', default: 'neocom-snapshots' },
    prefix: { type: 'string', default: 'hologram-skins/v2' },
    'dry-run': { type: 'boolean', default: false },
  },
});

const dir = resolve(values.dir);

function put(key, file, contentType, cacheControl) {
  return run(
    'npx',
    [
      '-y',
      'wrangler@4',
      'r2',
      'object',
      'put',
      `${values.bucket}/${key}`,
      '--remote',
      '--file',
      file,
      '--content-type',
      contentType,
      '--cache-control',
      cacheControl,
    ],
    { maxBuffer: 2 ** 24 }
  );
}

const listed = async (folder) =>
  (
    await readdir(join(dir, folder), { withFileTypes: true }).catch((error) => {
      if (folder !== 'sets' && error.code === 'ENOENT') return [];
      throw error;
    })
  )
    .filter((entry) => entry.name.endsWith('.webp'))
    .map((entry) => `${folder}/${entry.name}`);
const names = [...(await listed('sets')), ...(await listed('decals')), ...(await listed('planes'))];
const queue = [...names];
let uploaded = 0;
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
      const there =
        !values['dry-run'] &&
        (await fetch(`https://data.neocomdesk.com/${values.prefix}/${name}`, {
          method: 'HEAD',
        })
          .then((response) => response.ok)
          .catch(() => false));
      if (!values['dry-run'] && !there) {
        await put(
          `${values.prefix}/${name}`,
          join(dir, name),
          'image/webp',
          'public, max-age=31536000, immutable'
        );
      }
      uploaded++;
      if (uploaded % 25 === 0) console.log(`${uploaded} of ${names.length}`);
    }
  })
);

if (!values['dry-run']) {
  await put(
    `${values.prefix}/skins.json`,
    join(dir, 'skins.json'),
    'application/json',
    'public, max-age=300'
  );
}
console.log(
  `${values['dry-run'] ? 'would upload' : 'uploaded'} ${uploaded} files and skins.json to ${values.bucket}/${values.prefix}/`
);
