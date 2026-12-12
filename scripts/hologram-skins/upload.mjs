import { execFile } from 'node:child_process';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';
import { skinFiles } from '../lib/hologramUpload.mjs';

const run = promisify(execFile);

const { values } = parseArgs({
  options: {
    dir: { type: 'string', default: '.cache/hologram-skins' },
    bucket: { type: 'string', default: 'neocom-snapshots' },
    prefix: { type: 'string', default: 'hologram-skins/v3' },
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

const names = await skinFiles(dir);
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
          name.endsWith('.hull') ? 'application/octet-stream' : 'image/webp',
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
    `${values.prefix}/ships.json`,
    join(dir, 'ships.json'),
    'application/json',
    'public, max-age=300'
  );
  await put(
    `${values.prefix}/skins.json`,
    join(dir, 'skins.json'),
    'application/json',
    'public, max-age=300'
  );
}
console.log(
  `${values['dry-run'] ? 'would upload' : 'uploaded'} ${uploaded} files, ships.json and skins.json to ${values.bucket}/${values.prefix}/`
);
