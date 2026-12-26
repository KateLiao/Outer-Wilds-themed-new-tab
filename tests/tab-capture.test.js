import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source = readFileSync(new URL("../tab-capture.js",import.meta.url),"utf8");
function harness(local={}, session={}, quota=10*1024*1024) {
  const timers = new Set();
  const event = () => ({addListener(fn){this.fire=fn;}});
  const area = state => ({
    QUOTA_BYTES: quota,
    get: async k => k===null ? {...state} : {[k]:state[k]},
    set: async obj => Object.assign(state,obj),
    remove: async keys => [keys].flat().forEach(k=>delete state[k]),
    getBytesInUse: async () => JSON.stringify(state).length,
  });
  const page = {id:1, windowId:7, url:"https://example.org/a",active:true,status:"complete"};
  let count=0;
  const chrome = {
    permissions:{contains:async()=>true,onRemoved:event()},
    storage:{session:area(session),local:area(local),onChanged:event()},
    runtime:{id:"demo",onMessage:event(),onInstalled:event(),onStartup:event()},
    tabs:{
      onUpdated:event(),onActivated:event(),onRemoved:event(),onReplaced:event(),
      get:async()=>({...page}), query:async()=>[{...page}],
      captureVisibleTab:async()=>{count++;return "data:image/jpeg;base64,AA==";},
    },
  };
  vm.runInNewContext(source,{
    chrome, btoa, fetch:async()=>({blob:async()=>new Blob()}),
    createImageBitmap:async()=>({width:1600,height:900,close(){}}),
    OffscreenCanvas:class {
      constructor(width){this.width=width;}
      getContext(){return {drawImage(){}};}
      convertToBlob(options){return new Blob([new Uint8Array(this.width>500?50000:8000)],options);}
    },
    setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn),
  });
  return {chrome,page,local,session,count:()=>count,
    toggle:enable=>new Promise(resolve=>chrome.runtime.onMessage.fire({type:"tabPreview",enable},{id:"demo"},resolve)),
    activate:()=>chrome.tabs.onActivated.fire({tabId:page.id}),
    async flush(){
      for(let i=0;i<8;i++){
        await new Promise(resolve=>setImmediate(resolve));
        const batch=[...timers]; timers.clear();
        batch.forEach(fn=>fn());
      }
    },
  };
}

test("opt-in persists across restart, snapshots stay in session, busy pages downscale",async()=>{
  const h=harness();
  h.activate(); await h.flush(); assert.equal(h.count(),0);
  assert.equal(await h.toggle(true),true);
  await h.flush();
  assert.match(h.session["shot:1"].src,/^data:image\/webp/);
  assert.deepEqual(h.local,{autoTabPreview:true});
  h.activate();h.activate(); await h.flush();assert.equal(h.count(),1);
  const next=harness(h.local);
  assert.deepEqual(next.session,{});
  await next.chrome.runtime.onStartup.fire();await next.flush();
  assert.equal(next.count(),1);
  await next.toggle(false);
  assert.deepEqual(next.session,{});
  assert.deepEqual(next.local,{});
});

test("navigation, removal and permission revocation invalidate cached images",async()=>{
  const h=harness({autoTabPreview:true});
  h.activate();await h.flush();
  h.page.url="https://example.org/b";
  h.chrome.tabs.onUpdated.fire(1,{url:h.page.url},h.page);await h.flush();
  assert.equal(h.session["shot:1"].url,h.page.url);
  h.chrome.tabs.onRemoved.fire(1);await h.flush();assert.deepEqual(h.session,{});
  h.activate();await h.flush();
  h.chrome.permissions.onRemoved.fire({origins:["<all_urls>"]});await h.flush();
  assert.deepEqual(h.session,{});assert.deepEqual(h.local,{});
});

test("ignores private and internal pages, rejects capture during a tab switch",async()=>{
  const h=harness({autoTabPreview:true});
  h.page.incognito=true; h.activate();await h.flush();
  h.page.incognito=false;h.page.url="chrome://settings/";h.activate();await h.flush();
  assert.equal(h.count(),0);
  h.page.url="https://example.org";
  h.chrome.tabs.captureVisibleTab=async()=>{h.page.active=false;return "data:image/jpeg;base64,AA==";};
  h.activate(); await h.flush();assert.deepEqual(h.session,{});
});

test("evicts oldest thumbnails under byte and count limits",async()=>{
  const h=harness({autoTabPreview:true},{},48000);
  for(let id=1;id<=5;id++){h.page.id=id;h.activate();await h.flush();}
  assert.ok(h.session["shot:5"]);assert.ok(!h.session["shot:1"]);
  assert.ok(JSON.stringify(h.session).length<48000*.8);
  const cache=Object.fromEntries(Array.from({length:100},(_,i)=>["shot:"+(i+2),{at:i}]));
  const full=harness({autoTabPreview:true},cache);
  full.activate();await full.flush();
  assert.equal(Object.keys(cache).length,100);
  assert.ok(cache["shot:1"] && !cache["shot:2"]);
});
