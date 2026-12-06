// Downloads the category production norms (Banks & Connell, 2023; CC BY 4.0;
// https://osf.io/jgcu6/) used to tune POPULARITY_ALPHA. Saves the data files
// to scripts/questions/cache/norms/. Run with: npm run questions:norms
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'scripts/questions/cache/norms';
const UA = 'ZillionTriviaQuestionBuilder/1.0';
const MAX_BYTES = 30 * 1024 * 1024;

interface OsfItem {
  attributes: { kind: 'file' | 'folder'; name: string; size?: number; materialized_path: string };
  links: { download?: string };
  relationships?: { files?: { links: { related: { href: string } } } };
}

async function list(url: string): Promise<OsfItem[]> {
  const items: OsfItem[] = [];
  for (let next: string | null = url; next; ) {
    const res = await fetch(next, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`${res.status} for ${next}`);
    const body = (await res.json()) as { data: OsfItem[]; links: { next: string | null } };
    items.push(...body.data);
    next = body.links.next;
  }
  return items;
}

async function walk(url: string, depth = 0): Promise<void> {
  for (const item of await list(url)) {
    const a = item.attributes;
    if (a.kind === 'folder' && depth < 4) {
      const href = item.relationships?.files?.links.related.href;
      if (href) await walk(href, depth + 1);
    } else if (a.kind === 'file' && /\.(csv|tsv|txt|xlsx|md)$/i.test(a.name) && (a.size ?? 0) <= MAX_BYTES && item.links.download) {
      const res = await fetch(item.links.download, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`${res.status} downloading ${a.name}`);
      const path = `${OUT}${a.materialized_path}`.replace(/\/+/g, '/');
      mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true });
      writeFileSync(path, Buffer.from(await res.arrayBuffer()));
      console.log(`saved ${path} (${a.size} bytes)`);
    } else {
      console.log(`skipped ${a.materialized_path} (${a.kind}, ${a.size ?? 0} bytes)`);
    }
  }
}

/** Walks a project's own files, then its components (the data may live in either). */
async function walkNode(id: string, depth = 0): Promise<void> {
  console.log(`node ${id}`);
  await walk(`https://api.osf.io/v2/nodes/${id}/files/osfstorage/`);
  if (depth >= 2) return;
  const res = await fetch(`https://api.osf.io/v2/nodes/${id}/children/`, { headers: { 'User-Agent': UA } });
  if (!res.ok) return;
  const body = (await res.json()) as { data: { id: string; attributes: { title: string } }[] };
  for (const child of body.data) {
    console.log(`component ${child.id}: ${child.attributes.title}`);
    await walkNode(child.id, depth + 1);
  }
}

mkdirSync(OUT, { recursive: true });
await walkNode('jgcu6');
