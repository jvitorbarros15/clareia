import fs from 'node:fs/promises';
import path from 'node:path';
import {CAROUSEL_MAX, OUT_OF_SCOPE, TOPICS} from './news.ts';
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

export async function readNewsPublication(root: string, now = Date.now()): Promise<{news: Publication} | {reason: string}> {
  let newest;
  try {
    const entries = await fs.readdir(root, {withFileTypes: true});
    newest = entries.filter(entry => entry.isDirectory() && entry.name.startsWith('news-')).map(entry => entry.name).sort().at(-1);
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
  // Crime and court headlines name people; they reach the home only after the owner lists their URL in approved.json.
  let approved = new Set<string>();
  try {
    const list: unknown = JSON.parse(await fs.readFile(path.join(root, newest, 'approved.json'), 'utf8'));
    if (Array.isArray(list)) approved = new Set(list.filter(nonempty));
  } catch {}
  const items = run.items.flatMap(publicItem).filter((item: NewsItem) => item.topic !== 'justica' || approved.has(item.url)).slice(0, CAROUSEL_MAX);
  if (items.length < 2) return {reason: 'menos de 2 itens válidos'};
  return {news: {generatedAt: run.generatedAt, items}};
}
