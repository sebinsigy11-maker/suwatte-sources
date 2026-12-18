const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
const { stripTypeScriptTypes } = require("node:module");
const temp = fs.mkdtempSync(path.join(os.tmpdir(),"suwatte-fixtures-"));
const files = ["common","sources/en.mangadot/index","sources/en.mangaball/index","sources/en.baetoon/index"];
for (const file of files) {
  const p = path.join(temp,file+".mjs");
  fs.mkdirSync(path.dirname(p),{recursive:true});
  fs.writeFileSync(p,stripTypeScriptTypes(fs.readFileSync(path.join(__dirname,"..","src",file+".ts"),"utf8")).replaceAll("../../common.js","../../common.mjs"));
}
const load = async name => (await import(pathToFileURL(path.join(temp,name+".mjs")))).default;
const fixtures = new Map();
const requests = [];
global.HttpClient = class {
  constructor(config) { this.base = config.baseUrl; }
  get(path,config) { return this.call("GET",path,config); }
  post(path,body,config) { return this.call("POST",path,config,body); }
  async call(method,path,config,body) {
    const key = this.base+" "+method+" "+path;
    requests.push({key,config,body});
    assert.ok(fixtures.has(key),"No fixture: "+key);
    const fixture = fixtures.get(key);
    const status = fixture.status ?? 200;
    return {status,ok:status>=200&&status<300,json:async()=>fixture.body,text:async()=>typeof fixture.body==="string"?fixture.body:JSON.stringify(fixture.body)};
  }
};
const put=(base,method,path,body,status=200)=>fixtures.set(base+" "+method+" "+path,{body,status});
const pic="https://example.org/page.jpg";
test("MangaDot: search, title, chapter and pages; adult and language filtering",async()=>{
  const base="https://mangadot.net", manga={id:12,title:"Fixture title",photo:"/cover.jpg",status:"ongoing",content_rating:"safe",genres:["Adventure"]};
  put(base,"GET","/api/search",{manga_list:[manga,{id:99,title:"Filtered",is_blurworthy:1}],pagination:{total_pages:2}});
  put(base,"GET","/manga/12.data",{"pages/MangaDetailPage":{data:{mangaData:{manga}}}});
  put(base,"GET","/api/manga/12/chapters/list",[{id:3,chapter_number:1,language:"en",source:"user"},{id:4,chapter_number:3,language:"ja"},{id:5,chapter_number:2,language:"en",source:"scraper"}]);
  put(base,"GET","/api/chapters/5/images",{images:[{url:pic}]});
  put(base,"GET","/api/uploads/3/images",{images:[{url:pic}]});
  const S=await load("sources/en.mangadot/index"); const s=new S();
  const search=await s.getSearchResults({query:"Fixture"},1); assert.equal(search.items.length,1); assert.equal(search.isLastPage,false);
  assert.equal((await s.getContent("12")).title,"Fixture title");
  const chapters=await s.getChapters("12");assert.deepEqual(chapters.map(c=>c.id),["scraper:5","user:3"]);
  assert.deepEqual(await s.getChapterPages("12",chapters[0].id),[{url:pic}]);
  assert.deepEqual(await s.getChapterPages("12",chapters[1].id),[{url:pic}]);
});
test("MangaDot: flattened data decoding",async()=>{
  const {decodeData}=await import(pathToFileURL(path.join(temp,"sources/en.mangadot/index.mjs")));
  assert.equal(decodeData(JSON.stringify([{"_1":2},"title","Fixture"])).title,"Fixture");
});
test("MangaBall: search, title, chapters, page list and request parameters",async()=>{
  const base="https://mangaball.net", manga={id:"one",slug:"fixture",name:"Fixture title",image:{cover:{path:"one\\cover.jpg"}},tags:[{name:"Action"}],description:["A","B"],status:"completed"};
  put(base,"GET","/api/v1/title/search-advanced",{data:[manga],pagination:{page:1,total_pages:1}});
  put(base,"GET","/api/v1/title/detail/one",{data:manga});
  put(base,"POST","/api/v1/chapter/chapter-listing-by-title-id",{data:[{id:"chapter",number:1,lang:"en"},{id:"foreign",number:2,lang:"ja"}]});
  put(base,"GET","/api/v1/chapter-detail",{data:{chapter:{pages:[pic]}}});
  const S=await load("sources/en.mangaball/index");const s=new S();
  const search=await s.getSearchResults({query:"Fixture"},1); assert.equal(search.items[0].coverImage,"https://bulbasaur.poke-black-and-white.net/covers/one/cover.jpg");
  assert.equal(search.isLastPage,true); assert.equal((await s.getContent("one")).status,2);
  assert.equal((await s.getChapters("one")).length,1); assert.deepEqual(await s.getChapterPages("one","chapter"),[{url:pic}]);
  assert.equal(requests.find(r=>r.key.includes("search-advanced")).config.params.adult_mode,"no_18");
  assert.deepEqual(requests.find(r=>r.key.includes("chapter-listing-by-title-id")).body,{title_id:"one"});
});
test("BaeToon: search, detail, chapters, locked-page rejection",async()=>{
  const base="https://baetoon.com", m="a".repeat(24), c="b".repeat(24), locked="c".repeat(24);
  const manga={id:m,slug:"fixture",title:"Fixture title",coverNormal:"/cover.jpg",tags:["Adventure"],chapters:[{id:c,number:1,pagesCount:3},{id:locked,number:2,isLocked:true}]};
  put(base,"GET","/api/titles/search",{data:[manga,{id:locked,title:"Filtered",tags:["adult"]}],meta:{totalPages:1}});
  put(base,"GET","/api/titles/"+m,{data:manga});
  put(base,"GET","/api/chapters/"+c,{data:{pages:[pic]}});
  put(base,"GET","/api/chapters/"+locked,{data:{isLocked:true,pages:[pic]}});
  const S=await load("sources/en.baetoon/index");const s=new S();
  assert.equal((await s.getSearchResults({},1)).items.length,1);assert.equal((await s.getContent(m)).title,"Fixture title");
  assert.equal((await s.getChapters(m)).length,1);assert.deepEqual(await s.getChapterPages(m,c),[{url:pic}]);
  await assert.rejects(s.getChapterPages(m,locked),/locked/);
  await assert.rejects(s.getContent("../bad"),/Invalid/);
});
test("HTTP access denial is reported without alternate requests",async()=>{
  const S=await load("sources/en.mangadot/index");const s=new S();
  put("https://mangadot.net","GET","/api/search",{},403);
  await assert.rejects(s.getSearchResults({},1),/HTTP 403/);
});
test.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
