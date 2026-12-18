const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
const list = JSON.parse(fs.readFileSync("dist/sources.json","utf8"));
assert.equal(list.catalogVersion,2);
assert.deepEqual(list.sources.map(x=>x.id).sort(),["en.baetoon","en.mangaball","en.mangadot"]);
for (const source of list.sources) {
  assert.equal(source.environment,"jsc");
  assert.match(source.path,/^[a-z0-9.-]+$/);
  const file=path.join("dist","sources",source.path+".stt");
  assert.ok(fs.statSync(file).size>100,file+" is missing or empty");
  console.log(file+" ("+fs.statSync(file).size+" bytes)");
}
