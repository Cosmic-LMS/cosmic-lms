// Verifies that every English page has a Russian counterpart and vice versa.
// English pages live in src/content/docs/, Russian ones in src/content/docs/ru/.
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../src/content/docs/', import.meta.url));

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const isPage = (f) => /\.(md|mdx)$/.test(f);
const all = walk(root).filter(isPage).map((f) => relative(root, f));
const ru = new Set(all.filter((f) => f.startsWith('ru/')).map((f) => f.slice(3)));
const en = new Set(all.filter((f) => !f.startsWith('ru/')));

const problems = [];
for (const f of en) if (!ru.has(f)) problems.push(`Missing Russian page: ru/${f}`);
for (const f of ru) if (!en.has(f)) problems.push(`Missing English page: ${f}`);

for (const f of all) {
  const text = readFileSync(join(root, f), 'utf8');
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '';
  if (!/^title:/m.test(fm)) problems.push(`No title in frontmatter: ${f}`);
  if (!/^description:/m.test(fm)) problems.push(`No description in frontmatter: ${f}`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`i18n parity OK: ${en.size} pages in each language`);
