// Only the opt-in preference persists. Never persist images or page URLs to disk.
(() => {
  const session = chrome.storage.session;
  const permission = {permissions:["tabs","tabGroups"], origins:["<all_urls>"]};
  const budget = Math.min(4 * 1024 * 1024, Math.floor(session.QUOTA_BYTES * 0.8));
  const key = id => "shot:" + id;
  const pending = new Map();
  let epoch = 0, lastCapture = 0, queue = Promise.resolve(), index;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  // One writer for invalidation, capture and eviction. A service worker restart
  // rebuilds just the metadata in memory, without a second copy of the images.
  function serialize(work) {
    const job = queue.then(work);
    queue = job.catch(() => {});
    return job;
  }

  async function entries() {
    if (!index) {
      index = new Map(Object.entries(await session.get(null))
        .filter(([k]) => k.startsWith("shot:")).map(([k,v]) => [k,v.at]));
    }
    return index;
  }

  async function clear() {
    const items = await entries();
    await session.remove([...items.keys(), "captureTabs"]);
    items.clear();
  }

  function discard(id) {
    cancel(id);
    serialize(async () => {
      const items = await entries();
      if (items.has(key(id))) {
        await session.remove(key(id));
        items.delete(key(id));
      }
    });
  }

  async function enabled() {
    const {autoTabPreview} = await chrome.storage.local.get("autoTabPreview");
    return autoTabPreview === true && await chrome.permissions.contains(permission);
  }

  async function compress(dataUrl) {
    const image = await createImageBitmap(await (await fetch(dataUrl)).blob());
    try {
      // Preserve the viewport's aspect ratio. Downscale busy pages a second
      // time instead of discarding high-detail documents.
      for (const [width,quality] of [[640,0.72],[480,0.58],[320,0.46]]) {
        const scale = Math.min(1,width/image.width,width/image.height);
        const canvas = new OffscreenCanvas(Math.max(1,Math.round(image.width*scale)), Math.max(1,Math.round(image.height*scale)));
        canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
        const blob = await canvas.convertToBlob({type:"image/webp",quality});
        if (blob.size > 32*1024) continue;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = "";
        for (let i=0; i<bytes.length; i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
        return "data:" + blob.type + ";base64," + btoa(binary);
      }
    } finally { image.close(); }
  }

  async function store(id, shot) {
    const k = key(id);
    const items = await entries();
    const needed = (JSON.stringify(shot).length + k.length)*2 + 512;
    if (needed > budget) return;
    const oldest = [...items].sort((a,b)=>a[1]-b[1]).map(([name])=>name);
    while (items.size >= 100 || await session.getBytesInUse(null) + needed > budget) {
      const victim = oldest.shift();
      if (!victim) return;
      await session.remove(victim);
      items.delete(victim);
    }
    await session.set({[k]:shot});
    items.set(k, shot.at);
  }

  function cancel(id) {
    clearTimeout(pending.get(id)?.timer);
    pending.delete(id);
  }

  function eligible(tab) {
    return tab.active && !tab.incognito && !tab.pendingUrl && tab.status==="complete" && /^https?:\/\//.test(tab.url);
  }

  async function capture(id, task) {
    const valid = () => pending.get(id) === task && task.epoch === epoch;
    if (!valid() || !await enabled()) return;
    const tab = await chrome.tabs.get(id);
    if (!eligible(tab)) return;
    const existing = (await session.get(key(id)))[key(id)];
    if (existing?.url === tab.url) return; // Keep the first viewport, even after scrolling.
    const samePage = async () => {
      const now = await chrome.tabs.get(id);
      return valid() && eligible(now) && tab.windowId===now.windowId && tab.url===now.url;
    };
    // The Chrome API captures the active tab of a WINDOW. Recheck identity
    // around the asynchronous capture so a quick switch cannot mislabel it.
    const wait = lastCapture + 560 - Date.now();
    if (wait > 0) await sleep(wait);
    if (!await samePage()) return;
    lastCapture = Date.now();
    const data = await chrome.tabs.captureVisibleTab(tab.windowId,{format:"jpeg",quality:82});
    if (!await samePage()) return;
    const src = await compress(data);
    if (src && await samePage()) await store(id,{src,url:tab.url,at:Date.now()});
  }

  function schedule(id, retry=false) {
    cancel(id);
    const task = {epoch};
    pending.set(id,task);
    task.timer = setTimeout(() => {
      serialize(() => capture(id,task)).catch(() => {
        if (!retry && pending.get(id)===task) schedule(id,true);
      }).finally(() => {
        if (pending.get(id)===task) pending.delete(id);
      });
    },retry ? 1700 : 750);
  }

  async function seed() {
    if (!await enabled()) return;
    for (const tab of await chrome.tabs.query({active:true,windowType:"normal"})) {
      if (eligible(tab)) schedule(tab.id);
    }
  }

  async function stop() {
    epoch++;
    for (const id of pending.keys()) cancel(id);
    await chrome.storage.local.remove("autoTabPreview");
    await serialize(clear);
  }

  chrome.tabs.onActivated.addListener(({tabId})=>schedule(tabId));
  chrome.tabs.onUpdated.addListener((id,change,tab)=>{
    if (change.url || change.status==="loading") discard(id);
    if ((change.status==="complete" || change.url) && eligible(tab)) schedule(id);
  });
  chrome.tabs.onRemoved.addListener(discard);
  chrome.tabs.onReplaced.addListener((added,removed)=>{ discard(removed); schedule(added); });
  chrome.runtime.onStartup.addListener(seed);
  chrome.runtime.onInstalled.addListener(seed);
  chrome.permissions.onRemoved.addListener(change=>{
    if (change.origins?.includes("<all_urls>") || change.permissions?.some(p=>permission.permissions.includes(p))) stop();
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if (area==="sync" && changes.featureSettings && !changes.featureSettings.newValue?.enabledModuleIds?.includes("tabs")) stop();
  });
  chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
    if (sender.id!==chrome.runtime.id || sender.tab?.incognito || msg?.type!=="tabPreview") return;
    const update = async () => {
      if (msg.enable === false) await stop();
      else if (msg.enable === true) {
        if (!await chrome.permissions.contains(permission)) return false;
        await chrome.storage.local.set({autoTabPreview:true});
        await seed();
      }
      return true;
    };
    update().then(respond,()=>respond(false));
    return true;
  });
})();
