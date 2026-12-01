import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {ROUTES,resolveRoute,routeURL,categoryPath,lessonPath} from '../src/routes.js';
import {TECHNIQUES,FOUNDATIONS,GROUNDWORK_GROUPS} from '../src/curriculum.js';
import {GROUND_LESSONS} from '../src/ground-lessons.js';
test('published lessons use Japanese romanization under their parent category',()=>{
 for(const t of TECHNIQUES){const path=lessonPath(t.id);assert.equal(path,`/katame-waza/shime-waza/${t.roman.toLowerCase()}`);assert.equal(resolveRoute(path).parent,'/katame-waza/shime-waza')}
 assert.equal(lessonPath('belt'),'/basics/belt');assert.equal(categoryPath('katame'),'/katame-waza');
 assert.equal(lessonPath('baemilgi'),'/basics/hindu-push-up');
 for(const t of FOUNDATIONS.filter(t=>!t.available))assert.equal(lessonPath(t.id),undefined);
 for(const g of GROUNDWORK_GROUPS)assert.equal(resolveRoute('/katame-waza/'+g.id).group,g.id);
});
test('routes resolve exact paths, trailing slashes and local build prefixes',()=>{
 assert.equal(resolveRoute('/').screen,'home');assert.equal(resolveRoute('/index.html').screen,'home');
 assert.equal(resolveRoute('/basics/belt/').lesson,'belt');assert.equal(resolveRoute('/dist/basics/belt','/dist/').lesson,'belt');
 assert.equal(resolveRoute('/dist/index.html','/dist/').screen,'home');
 for(const path of ['/basics/unknown','/basics/breakfall','/src/missing.js','/katame','/basics/belt/more'])assert.equal(resolveRoute(path),null);
 assert.equal(resolveRoute('/dist-other/basics','/dist/'),null);
 assert.equal(routeURL('/basics/belt','/dist/','?lang=en'),'/dist/basics/belt?lang=en');
});
test('every published subpage has an exact production rewrite and valid parent',()=>{
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url)));
 assert.deepEqual(config.rewrites.map(r=>r.source).sort(),ROUTES.filter(r=>r.path!=='/').map(r=>r.path).sort());
 for(const r of config.rewrites)assert.equal(r.destination,'/'+(resolveRoute(r.source).document||'index.html'));
 for(const r of ROUTES.filter(r=>r.parent))assert.ok(resolveRoute(r.parent));
 assert.equal(new Set(ROUTES.map(r=>r.path)).size,ROUTES.length);
});

test('joint locks publish the Juji-gatame demo and hide the archived lesson',()=>{
 const jointLocks=GROUND_LESSONS.filter(lesson=>lesson.group==='kansetsu-waza');
 assert.equal(jointLocks.length,1);
 assert.equal(jointLocks[0].name,'팔가로누워꺾기');
 assert.equal(jointLocks[0].demoOnly,true);
 assert.equal(lessonPath('juji-gatame'),'/katame-waza/kansetsu-waza/juji-gatame');
 assert.equal(resolveRoute(lessonPath('juji-gatame')).parent,'/katame-waza/kansetsu-waza');
 assert.equal(resolveRoute('/katame-waza/kansetsu-waza/ude-garami'),null);
 assert.equal(lessonPath('ude-garami'),undefined);
 assert.equal(resolveRoute('/katame-waza/osaekomi-waza/kesa-gatame').lesson,'kesa-gatame');
});

test('the pin menu keeps Kesa-gatame first and publishes the three new demonstrations',()=>{
 const holds=GROUND_LESSONS.filter(lesson=>lesson.group==='osaekomi-waza');
 assert.deepEqual(holds.map(lesson=>lesson.name),['곁누르기','곁고쳐누르기','가로누르기','세로누르기']);
 assert.deepEqual(holds.map(lesson=>!!lesson.demoOnly),[false,true,true,true]);
 for(const {id} of holds)assert.equal(lessonPath(id),'/katame-waza/osaekomi-waza/'+id);
});
