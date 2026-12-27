import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Include the font licenses and runtime dependencies alongside the static bundle.
const { packages } = JSON.parse(await readFile('package-lock.json', 'utf8'));
const notices = [];
for (const [dir, pkg] of Object.entries(packages)) {
  if (!dir || (pkg.dev && dir !== 'node_modules/tailwindcss')) continue;
  const name = dir.split('node_modules/').at(-1);
  if (name.startsWith('@types/')) continue;
  const license = (await readdir(dir)).find((file) => /^licen[cs]e(\.(md|txt))?$/i.test(file));
  if (!license) throw new Error('Missing license for ' + name);
  const text = await readFile(join(dir, license), 'utf8');
  notices.push(name + ' ' + pkg.version + '\n\n' + text.trim());
}
await writeFile('dist/THIRD_PARTY_NOTICES.txt', notices.join('\n\n----\n\n') + '\n');
