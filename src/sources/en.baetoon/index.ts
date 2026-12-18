"use httpclient";
import type { Delegate, SourceConfiguration, SearchRequest, ItemListRequest, Item, Content } from "@suwatte/toolchain/types";
import { row, rows, str, id, pathId, num, url, strings, tags, credits, rating, status, kind, sourceInfo, home, pageResult, date, chapterList, providers, imagePages, client, json, requireTitle, hasAdult } from "../../common.js";
const BASE="https://baetoon.com";
const adult=(x:Record<string,any>)=>x.adultContent===true||x.adultContent===1||x.isAdult===true||hasAdult(x.tags)||rating(x.contentRating)===2;
const key=(v:string)=>{if(!/^[a-f0-9]{24}$/i.test(v))throw new Error("Invalid BaeToon ID");return pathId(v);};
function item(x:Record<string,any>):Item{
  const i=id(x.id);const slug=str(x.slug);
  return {id:i,title:str(x.title),coverImage:url(x.coverNormal??x.cover??x.coverSmall,BASE),rating:adult(x)?2:rating(x.contentRating),webUrl:BASE+"/title-detail/"+(slug?encodeURIComponent(slug)+"-":"")+encodeURIComponent(i)};
}
export default class BaeToon implements Delegate{
  static info=sourceInfo("en.baetoon","BaeToon",BASE);
  private api=client(BASE);
  getConfiguration():SourceConfiguration{return {imageReferer:BASE+"/",urlHosts:["baetoon.com"]};}
  async getHomePage(){return home();}
  async getItemList(_request:ItemListRequest,page:number){return this.getSearchResults({},page);}
  async getSearchResults(request:SearchRequest,page:number){
    const data=row(await json(await this.api.get("/api/titles/search",{params:{page,limit:24,sort:"lastest-updates",...(request.query?.trim()?{text:request.query.trim()}:{})}})));
    if(!Array.isArray(data.data))throw new Error("BaeToon search response has changed");
    const list=rows(data.data);
    return pageResult(list.filter(x=>!adult(x)).map(item).filter(x=>/^[a-f0-9]{24}$/i.test(x.id)&&x.title),row(data.meta??data.pagination),page,list.length,24);
  }
  private async title(contentId:string){return requireTitle(row(row(await json(await this.api.get("/api/titles/"+key(contentId)))).data),"title");}
  async getContent(contentId:string):Promise<Content>{
    const x=await this.title(contentId);
    if(adult(x))throw new Error("This title is excluded by the source's content filter");
    const i=item(x);
    return {title:i.title,coverImage:i.coverImage??"",rating:i.rating,webUrl:i.webUrl,summary:str(x.description),status:status(x.status),contentType:kind(x.type),genres:tags(x.tags),additionalTitles:strings(x.alternativeNames),credits:credits(x.author,x.artist)};
  }
  async getChapters(contentId:string){
    const x=await this.title(contentId);if(adult(x))throw new Error("This title is excluded by the source's content filter");
    if(!Array.isArray(x.chapters))throw new Error("BaeToon chapter response has changed");
    return chapterList(rows(x.chapters).filter(c=>/^[a-f0-9]{24}$/i.test(id(c.id))&&c.pagesCount!==0&&!c.isLocked&&!c.locked&&!c.isPremium).map(c=>({id:id(c.id),number:num(c.number)??-1,title:str(c.title)||undefined,language:"en",date:date(c.datetime),providers:providers(c.group??c.scanlator),webUrl:BASE+"/chapter-detail/"+encodeURIComponent(id(c.id))})));
  }
  async getChapterPages(_contentId:string,chapterId:string){
    const data=row(await json(await this.api.get("/api/chapters/"+key(chapterId))));
    const c=row(data.data);
    if(c.isLocked||c.locked||c.isPremium)throw new Error("This chapter is locked");
    return imagePages(c.pages,BASE);
  }
}
