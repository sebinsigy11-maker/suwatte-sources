"use httpclient";
import type { Delegate, SourceConfiguration, SearchRequest, ItemListRequest, Item, Content } from "@suwatte/toolchain/types";
import { row, rows, str, id, pathId, num, url, strings, tags, credits, rating, status, kind, sourceInfo, home, pageResult, date, chapterList, providers, imagePages, client, checked, json, requireTitle, hasAdult } from "../../common.js";
const BASE = "https://mangadot.net";
const isAdult = (x: Record<string, any>) => x.is_blurworthy === true || x.is_blurworthy === 1 || rating(x.content_rating) === 2 || hasAdult(x.genres);
function item(x: Record<string,any>): Item {
  const key = id(x.manga_id ?? x.id);
  return {id:key,title:str(x.title),coverImage:url(x.photo,BASE),webUrl:BASE+"/manga/"+encodeURIComponent(key),rating:isAdult(x)?2:rating(x.content_rating)};
}
// Decode the site's public React Router data format without evaluating code.
export function decodeData(raw: string): unknown {
  const lines = raw.trim().split(/\r?\n/);
  const table: unknown[] = JSON.parse(lines[0]);
  if (!Array.isArray(table)) return table;
  const pending = new Map<number,number>();
  for (const line of lines.slice(1)) {
    const m = /^P(\d+):(.+)$/.exec(line);
    if (!m) continue;
    const value = JSON.parse(m[2]);
    if (Array.isArray(value)) { pending.set(Number(m[1]),table.length); table.push(...value); }
    else if (typeof value === "number") pending.set(Number(m[1]),value);
  }
  const active = new Set<number>();
  const cache = new Map<number,unknown>();
  function get(i: number): unknown {
    if (!Number.isInteger(i) || i < 0 || i >= table.length || active.has(i)) return undefined;
    if (cache.has(i)) return cache.get(i);
    active.add(i);
    const v = table[i]; let out: unknown;
    if (Array.isArray(v)) {
      if (v[0] === "P") out = get(pending.get(Number(v[1])) ?? -1);
      else if (v[0] === "Z") out = get(Number(v[1]));
      else out = v.map(x => typeof x === "number" ? get(x) : x);
    } else if (v && typeof v === "object") {
      const o: Record<string,unknown> = Object.create(null);
      for (const [k,x] of Object.entries(v)) {
        const name = k.startsWith("_") ? get(Number(k.slice(1))) : k;
        if (typeof name === "string" && !["__proto__","constructor","prototype"].includes(name)) o[name] = typeof x === "number" ? get(x) : x;
      }
      out = o;
    } else out = v;
    active.delete(i); cache.set(i,out); return out;
  }
  return get(0);
}
export default class MangaDot implements Delegate {
  static info = sourceInfo("en.mangadot","MangaDot",BASE);
  private api = client(BASE);
  getConfiguration(): SourceConfiguration { return {imageReferer:BASE+"/",urlHosts:["mangadot.net"]}; }
  async getHomePage() { return home(); }
  async getItemList(_request: ItemListRequest,page: number) { return this.getSearchResults({},page); }
  async getSearchResults(request: SearchRequest,page: number) {
    const query = request.query?.trim() ?? "";
    const data = row(await json(await this.api.get("/api/search",{params:{lang:"en",search:query,page,limit:56,adult:0,...(!query?{sortBy:"latest"}:{})}})));
    const list = rows(data.manga_list ?? data.results ?? data.mangaList);
    if (!Array.isArray(data.manga_list ?? data.results ?? data.mangaList)) throw new Error("MangaDot search response has changed");
    return pageResult(list.filter(x=>!isAdult(x)).map(item).filter(x=>x.id&&x.title),row(data.pagination ?? data),page,list.length,56);
  }
  async getContent(contentId: string): Promise<Content> {
    const key = pathId(contentId);
    const response = await checked(await this.api.get("/manga/"+key+".data",{params:{_routes:"pages/MangaDetailPage"},headers:{Accept:"text/x-script, application/json"}}));
    const root = row(decodeData(await response.text()));
    const data = row(row(root["pages/MangaDetailPage"]).data ?? root.data ?? root);
    const x = requireTitle(row(row(data.mangaData).manga ?? data.manga),"title");
    if (isAdult(x)) throw new Error("This title is excluded by the source's content filter");
    const i = item({...x,id:contentId});
    return {title:i.title,coverImage:i.coverImage??"",rating:i.rating,webUrl:i.webUrl,summary:str(x.description),status:status(x.status),contentType:kind(x.country_of_origin),genres:tags(x.genres),additionalTitles:strings(x.alt_titles),credits:credits(x.authors,x.artists)};
  }
  async getChapters(contentId: string) {
    const data = await json(await this.api.get("/api/manga/"+pathId(contentId)+"/chapters/list",{params:{lang:"en"}}));
    const list = Array.isArray(data)?data:row(data).chapters;
    if (!Array.isArray(list)) throw new Error("MangaDot chapter response has changed");
    return chapterList(rows(list).filter(x=>x.id && (!x.language || ["en","eng","english"].includes(str(x.language).toLowerCase())) && !x.is_locked && !x.locked).map(x=>{
      const source=x.source==="user"?"user":"scraper";
      return {id:source+":"+id(x.id),number:num(x.chapter_number)??-1,volume:num(x.volume_number),title:str(x.chapter_title)||undefined,language:"en",date:date(x.date_added),providers:providers(x.group_name??x.scanlator_name??x.groups),webUrl:BASE+"/chapter/"+encodeURIComponent(id(x.id))+"?source="+source};
    }));
  }
  async getChapterPages(_contentId: string,chapterId: string) {
    const match=/^(user|scraper):(.+)$/.exec(chapterId); if (!match) throw new Error("Unknown chapter");
    const segment=match[1]==="user"?"uploads":"chapters";
    const data=row(await json(await this.api.get("/api/"+segment+"/"+pathId(match[2])+"/images")));
    return imagePages(data.images,BASE);
  }
}
