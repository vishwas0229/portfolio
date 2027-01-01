const { test } = require("node:test");
const assert = require("node:assert/strict");
const { initialProfile, validateProfile } = require("../server/handlers/_shared/profile");
const { handler } = require("../server/handlers/profile");

test("the default profile round trips and uses the new Instagram address", () => {
  const data = initialProfile();
  assert.deepEqual(validateProfile(data), data);
  assert.equal(data.instagram, "https://www.instagram.com/__vishwas29/");
  assert.equal(validateProfile({ ...data, name:"  Rahul  ", instagram:"", photo:"" }).name, "Rahul");
});

test("the editor only accepts known profile content, valid lists and supported links", () => {
  const data = initialProfile();
  for (const invalid of [
    {name:" "}, {role:"x".repeat(61)}, {admin:true}, {showProjects:1}, {github:"not/a/user"},
    {photo:"data:text/html,hello"}, {cover:"/private/file.jpg"}, {x:"javascript:alert(1)"},
    {instagram:"https://instagram.com.invalid/user"}, {linkedin:"https://linkedin.com@invalid.example/user"},
    {skills:[{name:"JS",level:"Core",percent:101}]}, {education:[null]}, {extra:Array(31).fill({})}
  ]) assert.throws(() => validateProfile({...data, ...invalid}), {statusCode:422});
  const next = { ...data, skills:[], extra:[{title:"Languages", description:"English and Hindi"}], showGame:false };
  assert.deepEqual(validateProfile(next), next);
});

test("public profile updates require an authenticated administrator", async () => {
  const response = await handler({httpMethod:"PUT",headers:{},body:"{}"});
  assert.equal(response.statusCode,401);
  assert.equal(response.headers["cache-control"],"no-store");
});

test("missing database configuration keeps the defaults readable but non-editable", async () => {
  const previous = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const response = await handler({httpMethod:"GET",headers:{}});
    assert.equal(response.statusCode,200);
    assert.deepEqual(JSON.parse(response.body), {ok:true, data:initialProfile(), revision:null});
  } finally {
    if (previous !== undefined) process.env.DATABASE_URL = previous;
  }
});
