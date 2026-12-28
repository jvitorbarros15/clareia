import fs from 'node:fs/promises';
import path from 'node:path';
import {CAROUSEL_MAX, OUT_OF_SCOPE, TOPICS, TOPIC_MAX, needsApproval} from './news.ts';
import type {Topic} from './news.ts';

type NewsItem = {
  topic: Exclude<Topic, 'fora-do-escopo'>;
  title: string;
  outlet: string;
  url: string;
  publishedAt: string;
  outlets: string[];
};
type Publication = {generatedAt: string; items: NewsItem[]};

const topics = new Set<unknown>(TOPICS.filter(topic => topic !== OUT_OF_SCOPE));
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const dated = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));
const https = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('https://') && URL.canParse(value);

function publicItem(value: unknown): NewsItem[] {
  if (!value || typeof value !== 'object') return [];
  const {topic, title, outlet, url, publishedAt, outlets} = value as Partial<NewsItem>;
  if (!topic || !topics.has(topic) || !nonempty(title) || !nonempty(outlet) || !https(url) || !dated(publishedAt)
    || !Array.isArray(outlets) || !outlets.every(nonempty) || new Set(outlets).size < 2) return [];
  return [{topic, title, outlet, url, publishedAt, outlets}];
}

export async function readBlocked(root: string): Promise<string[]> {
  let text;
  try {
    text = await fs.readFile(path.join(root, 'blocked.json'), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const list: unknown = JSON.parse(text);
  if (!Array.isArray(list) || !list.every(nonempty)) throw new Error('blocked.json não é uma lista de URLs');
  return list;
}

type Clustered = {url?: unknown; sources?: unknown};
// Every address of one story: the item shown and the other outlets that covered it.
export function storyUrls(value: unknown): string[] {
  const {url, sources} = (value ?? {}) as Clustered;
  return [url, ...Array.isArray(sources) ? sources.map(source => (source as Clustered | null)?.url) : []].filter(nonempty);
}
async function newestFolder(root: string): Promise<string | undefined> {
  const entries = await fs.readdir(root, {withFileTypes: true});
  return entries.filter(entry => entry.isDirectory() && entry.name.startsWith('news-')).map(entry => entry.name).sort().at(-1);
}
export async function newestStories(root: string): Promise<string[][]> {
  try {
    const newest = await newestFolder(root), run = newest && JSON.parse(await fs.readFile(path.join(root, newest, 'carousel.json'), 'utf8'));
    return Array.isArray(run?.items) ? run.items.map(storyUrls) : [];
  } catch {
    return [];
  }
}

export async function readNewsPublication(root: string, now = Date.now()): Promise<{news: Publication} | {reason: string}> {
  let newest;
  try {
    newest = await newestFolder(root);
  } catch (error) {
    return {reason: (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'nenhuma pasta de coleta' : 'pasta de coleta ilegível'};
  }
  if (!newest) return {reason: 'nenhuma pasta de coleta'};

  let run;
  try {
    run = JSON.parse(await fs.readFile(path.join(root, newest, 'carousel.json'), 'utf8'));
  } catch {
    return {reason: 'carousel.json ilegível ou inválido'};
  }
  if (!dated(run?.generatedAt) || !Array.isArray(run?.items)) return {reason: 'carousel.json inválido'};
  if (now - Date.parse(run.generatedAt) > 72 * 3600e3) return {reason: 'coleta com mais de 72 h'};
  // Headlines about crime, courts, accusations and opinion name people; they reach the home only after the owner lists their URL
  // in approved.json at the root of the collections, which outlives each new collection folder.
  let approved = new Set<string>();
  try {
    const list: unknown = JSON.parse(await fs.readFile(path.join(root, 'approved.json'), 'utf8'));
    if (Array.isArray(list)) approved = new Set(list.filter(nonempty));
    else console.warn('approved.json não é uma lista de URLs; nenhuma notícia de crime ou tribunal será publicada');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('approved.json ilegível; nenhuma notícia de crime ou tribunal será publicada');
  }
  // URLs the owner took off the air. If the list cannot be read, nothing is published.
  let blocked = new Set<string>();
  try {
    blocked = new Set(await readBlocked(root));
  } catch {
    return {reason: 'blocked.json ilegível ou inválido'};
  }
  const held = (item: NewsItem) => (item.topic === 'justica' || needsApproval(item.title, item.url)) && !approved.has(item.url);
  const perTopic = new Map<string, number>();
  const items = run.items.filter((raw: unknown) => !storyUrls(raw).some(url => blocked.has(url))).flatMap(publicItem).filter((item: NewsItem) => {
    if (held(item)) return false;
    const count = perTopic.get(item.topic) ?? 0;
    perTopic.set(item.topic, count + 1);
    return count < TOPIC_MAX;
  }).slice(0, CAROUSEL_MAX);
  if (items.length < 2) return {reason: 'menos de 2 itens válidos'};
  return {news: {generatedAt: run.generatedAt, items}};
}
