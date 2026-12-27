// Writes llms.txt (an index) and llms-full.txt (all English pages as Markdown)
// into dist/ after `astro build`, so that AI assistants can read the docs
// without parsing HTML. See https://llmstxt.org
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const media = JSON.parse(
  readFileSync(new URL('../src/data/media.json', import.meta.url), 'utf8'),
);
const SITE = 'https://docs.cosmiclms.app';
const root = fileURLToPath(new URL('../src/content/docs/', import.meta.url));
const out = process.argv[2] ?? fileURLToPath(new URL('../dist/', import.meta.url));

// Same sections and order as the sidebar in astro.config.mjs.
const SECTIONS = [
  ['getting-started', 'Getting started'],
  ['guide', 'Teacher and school owner guide'],
  ['students', 'For students'],
  ['self-hosting', 'Self-hosting'],
  ['developers', 'Developers'],
  ['legal', 'Legal and security'],
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

// Screenshots, clips and schemes are components. Here they become plain text.
function describe(kind, name) {
  const item = media[`${kind.toLowerCase()}s`]?.[name];
  if (!item) throw new Error(`Unknown media: <${kind} name="${name}" />`);
  if (kind === 'Flow') return `> ${item.en}`;
  const lines =
    kind === 'Clip'
      ? [`Video: ${item.caption.en}`, ...item.steps.en]
      : [`Screenshot: ${item.alt.en}.`, ...item.pins.map((pin) => pin.text.en)];
  return lines.map((line, i) => (i ? `> ${i}. ${line}` : `> ${line}\n>`)).join('\n');
}

function plain(body) {
  return body
    .replace(/^import .* from '.*';\n/gm, '')
    .replace(/^<(Clip|Shot|Flow) name="([\w-]+)".*\/>$/gm, (_, kind, name) => describe(kind, name));
}

function readPage(file) {
  const text = readFileSync(file, 'utf8');
  const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  if (!front) throw new Error(`No frontmatter: ${file}`);
  const field = (name) =>
    new RegExp(`^${name}:\\s*"?(.*?)"?\\s*$`, 'm').exec(front)?.[1] ?? '';
  const slug = relative(root, file).replace(/\.mdx?$/, '');
  return {
    title: field('title'),
    description: field('description'),
    order: Number(/^\s+order:\s*(\d+)/m.exec(front)?.[1] ?? 999),
    url: `${SITE}/${slug}/`,
    // Absolute links keep working when the text is read outside the site.
    body: plain(body).trim().replaceAll('](/', `](${SITE}/`),
  };
}

if (!existsSync(out)) {
  console.error(`Output folder not found: ${out}. Run "astro build" first.`);
  process.exit(1);
}

const intro = [
  '# Cosmic LMS',
  '',
  '> Open-core learning platform for online schools: courses, homework review, progress and certificates. Available as a hosted service (Cosmic Cloud, https://app.cosmiclms.app) and as a self-hosted Community Edition (Docker).',
  '',
];
const index = [
  ...intro,
  `The full text of these pages is in ${SITE}/llms-full.txt. The same pages in Russian are under ${SITE}/ru/.`,
  '',
];
const full = [...intro];
let count = 0;

for (const [dir, label] of SECTIONS) {
  const pages = walk(join(root, dir))
    .filter((file) => /\.mdx?$/.test(file))
    .map(readPage)
    .sort((a, b) => a.order - b.order || a.url.localeCompare(b.url));
  index.push(`## ${label}`, '');
  for (const page of pages) {
    index.push(`- [${page.title}](${page.url}): ${page.description}`);
    full.push('---', '', `# ${page.title}`, '', `Source: ${page.url}`, '', page.body, '');
    count += 1;
  }
  index.push('');
}

writeFileSync(join(out, 'llms.txt'), index.join('\n'));
writeFileSync(join(out, 'llms-full.txt'), full.join('\n'));
console.log(`llms.txt: ${count} pages`);
