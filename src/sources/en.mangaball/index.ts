"use httpclient";
import type { Delegate, SourceConfiguration, SearchRequest, ItemListRequest, Item, Content } from "@suwatte/toolchain/types";
import { row, rows, str, id, pathId, num, url, strings, tags, credits, rating, status, kind, sourceInfo, home, pageResult, date, chapterList, providers, imagePages, client, json, requireTitle, hasAdult } from "../../common.js";
const BASE="https://mangaball.net";
const COVER="https://bulbasaur.poke-black-and-white.net/covers";
function cover(x: Record<string,any>): string {
  const image=row(x.image); const cover=row(image.cover);
  return url(str(cover.path??cover.file??image.file??image.cdn_mangadex??image.cdn_mangaupdate??image.cdn_mangaupdates).replace(/\\/g,"/"),COVER);
}
const adult=(x:Record<string,any>)=>rating(x.content_rating??x.rating)===2||hasAdult(x.tags);
function item(x:Record<string,any>):Item {
  const key=id(x.id);
  return {id:key,title:str(x.name),coverImage:cover(x),webUrl:BASE+"/title-detail/"+encodeURIComponent(key),rating:adult(x)?2:rating(x.content_rating??x.rating)};
}
export default class MangaBall implements Delegate {
  static info=sourceInfo("en.mangaball","MangaBall",BASE);
  private api=client(BASE);
  getConfiguration():SourceConfiguration{return {imageReferer:BASE+"/",urlHosts:["mangaball.net"]};}
  async getHomePage(){return home();}
  async getItemList(_request:ItemListRequest,page:number){return this.getSearchResults({},page);}
  async getSearchResults(request:SearchRequest,page:number){
    const query=request.query?.trim()??"";
    const data=row(await json(await this.api.get("/api/v1/title/search-advanced",{params:{page,limit:24,tag_mode:"AND",adult_mode:"no_18",chapterLanguage:"en",...(query?{keyword:query}:{sort_by:"lastupdate",sort_order:"desc"})}})));
    if(!Array.isArray(data.data))throw new Error("MangaBall search response has changed");
    const list=rows(data.data);
    return pageResult(list.filter(x=>!adult(x)).map(item).filter(x=>x.id&&x.title),row(data.pagination),page,list.length,24);
  }
  async getContent(contentId:string):Promise<Content>{
    const x=requireTitle(row(row(await json(await this.api.get("/api/v1/title/detail/"+pathId(contentId)))).data),"name");
    if(adult(x))throw new Error("This title is excluded by the source's content filter");
    const i=item(x);
    return {title:i.title,coverImage:i.coverImage??"",rating:i.rating,webUrl:i.webUrl,summary:Array.isArray(x.description)?x.description.map(str).join("\n"):str(x.description),status:status(x.status),contentType:kind(x.type),genres:tags(x.tags),additionalTitles:strings(x.alternateName),credits:credits(x.author,x.artist)};
  }
  async getChapters(contentId:string){
    const data=row(await json(await this.api.post("/api/v1/chapter/chapter-listing-by-title-id",{title_id:contentId},{headers:{"Content-Type":"application/json"}})));
    if(!Array.isArray(data.data))throw new Error("MangaBall chapter response has changed");
    return chapterList(rows(data.data).filter(x=>x.id&&(!x.lang||["en","eng","english"].includes(str(x.lang).toLowerCase()))&&!x.is_locked&&!x.locked).map(x=>({id:id(x.id),number:num(x.number)??-1,volume:num(x.volume),title:str(x.name)||undefined,language:"en",date:date(x.created_at),providers:providers(row(x.group).name),webUrl:BASE+"/chapter-detail/"+encodeURIComponent(id(x.id))})));
  }
  async getChapterPages(_contentId:string,chapterId:string){
    const data=row(await json(await this.api.get("/api/v1/chapter-detail",{params:{chapter_id:chapterId}})));
    return imagePages(row(row(data.data).chapter).pages,BASE);
  }
}
