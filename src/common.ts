import type { HttpClient, Chapter, ChapterPage, ContentRating, ContentStatus, ContentType, Credit, HomePage, Item, PagedItemList, SourceInfo, Tag } from "@suwatte/toolchain/types";

export type Row = Record<string, any>;
export const row = (v: unknown): Row => v && typeof v === "object" && !Array.isArray(v) ? v as Row : {};
export const rows = (v: unknown): Row[] => Array.isArray(v) ? v.map(row).filter(x => Object.keys(x).length > 0) : [];
export const str = (v: unknown): string => typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
export const id = (v: unknown): string => str(v);
export const pathId = (v: string): string => {
  if (!v || v.length > 300 || /[\/\\?#]/.test(v)) throw new Error("Invalid source identifier");
  return encodeURIComponent(v);
};
export const num = (v: unknown): number | undefined => {
  const n = str(v);
  return n && Number.isFinite(Number(n)) && Number(n) >= 0 ? Number(n) : undefined;
};
export function url(v: unknown, base: string): string {
  const value = str(v);
  if (!value) return "";
  try {
    const u = new URL(value, base + "/");
    return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password ? u.href : "";
  } catch { return ""; }
}
export const strings = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.map(x => str(row(x).name ?? row(x).title ?? x)).filter(Boolean);
  const s = str(v);
  if (!s) return [];
  if (s.startsWith("[")) try { return strings(JSON.parse(s)); } catch { /* plain text */ }
  return s.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
};
export const tags = (v: unknown): Tag[] => [...new Set(strings(v))].map(x => ({ id: x, title: x }));
export const credits = (authors: unknown, artists: unknown): Credit[] => [
  ...strings(authors).map(name => ({name,role:"Author"})),
  ...strings(artists).map(name => ({name,role:"Artist"}))
];
export const rating = (v: unknown): ContentRating => {
  const x = str(v).toLowerCase();
  if (/^(safe|everyone|general|all ages|g|0)$/.test(x)) return 0;
  if (/^(suggestive|teen|pg-13|1)$/.test(x)) return 1;
  if (/^(mature|adult|explicit|erotica|pornographic|hentai|18\+|r18|2)$/.test(x)) return 2;
  return 3;
};
export const hasAdult = (v: unknown): boolean => strings(v).some(x => /\b(adult|smut|hentai|erotica|ecchi|mature|sexual violence)\b|(?:^|\W)18\+(?:$|\W)/i.test(x));
export const status = (v: unknown): ContentStatus => {
  const x = str(v).toLowerCase();
  return /ongoing|releasing|publishing/.test(x) ? 1 : /complet|finish|ended/.test(x) ? 2 : /cancel|discontinued/.test(x) ? 3 : /hiatus|paused/.test(x) ? 4 : 0;
};
export const kind = (v: unknown): ContentType => {
  const x = str(v).toLowerCase();
  return /manhwa|^kr$|korean/.test(x) ? 2 : /manhua|^cn$|chinese/.test(x) ? 1 : 0;
};
export const sourceInfo = (id: string, name: string, website: string): SourceInfo => ({
  id, name, website, version: 1, languages: ["en"], rating: 3, minSupportedAppVersion: "7.2.1"
});
export const home = (): HomePage => ({feeds:[{id:"latest",title:"Latest updates",content:{list:{key:"latest",disableSorting:true}}}]});
export const pageResult = (items: Item[], meta: Row, page: number, rawCount: number, limit: number): PagedItemList => {
  const last = num(meta.total_pages ?? meta.totalPages ?? meta.last_page ?? meta.lastPage);
  return {items,isLastPage:last !== undefined ? page >= last : rawCount < limit};
};
export const date = (v: unknown): Date | undefined => {
  const s = str(v); if (!s) return;
  const d = new Date(s); return Number.isNaN(d.getTime()) ? undefined : d;
};
export function chapterList(items: Omit<Chapter,"index">[]): Chapter[] {
  const seen = new Set<string>();
  return items.filter(x => x.id && !seen.has(x.id) && !!seen.add(x.id))
    .sort((a,b) => b.number-a.number || (b.date?.getTime() ?? 0)-(a.date?.getTime() ?? 0))
    .map((x,index) => ({...x,index}));
}
export const providers = (v: unknown) => strings(v).map(name => ({id:name,name,links:[]}));
export function imagePages(v: unknown, base: string): ChapterPage[] {
  if (!Array.isArray(v)) throw new Error("The website did not return a page list");
  const pages = v.map(x => url(row(x).url ?? row(x).src ?? x,base)).filter(Boolean).map(url => ({url}));
  if (!pages.length) throw new Error("No publicly available pages were returned");
  return pages;
}
export class SiteError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export function client(base: string) {
  return new HttpClient({baseUrl:base,headers:{Accept:"application/json",Referer:base+"/"},timeout:25000,rateLimit:{permits:2,period:1},validateStatus:()=>true});
}
export async function checked(response: Awaited<ReturnType<HttpClient["get"]>>) {
  if (!response.ok) throw new SiteError(response.status,"Website request failed (HTTP "+response.status+")");
  return response;
}
export async function json(response: Awaited<ReturnType<HttpClient["get"]>>): Promise<any> {
  await checked(response);
  return response.json();
}
export function requireTitle(item: Row, field: string): Row {
  if (!str(item[field])) throw new Error("The website title response has changed");
  return item;
}
