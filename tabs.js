const palette = {
  blue: "#88b8ff", cyan: "#67dce4", green: "#91da9c", yellow: "#f6cd7d",
  red: "#f08b78", orange: "#ffa268", pink: "#efa6c4", purple: "#bfabff", grey: "#acb9bd",
};
const paths = {
  tabs: "M7 3h12q2 0 2 2v12 M3 7h14v14H3z M3 11h14",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12",
  expand: "M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5",
  doc: "M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6",
  sheet: "M3 4h18v16H3zM3 9h18M3 14h18M9 9v11M15 9v11",
  globe: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M3 12h18M12 3q-8 9 0 18 8-9 0-18",
  back: "M20 12H4m7-7-7 7 7 7",
};
const icon = name => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const escape = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const access = { permissions: ["tabs", "tabGroups"] };
const captureAccess = { ...access, origins: ["<all_urls>"] };
const api = globalThis.chrome;
const live = Boolean(api?.runtime?.id && api.tabs);
const bucket = (items, key) => {
  const groups = new Map();
  for (const item of items) {
    const k = key(item);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(item);
  }
  return groups;
};

function describe(tab, groups, current) {
  const url = new URL(tab.url);
  const g = groups.get(tab.groupId);
  const feishu = /(^|\.)(feishu\.cn|larksuite\.com)$/.test(url.hostname);
  const kind = feishu ? ({docx:"文档",sheets:"表格",wiki:"知识库",base:"多维表格",minutes:"妙记"}[url.pathname.split("/")[1]] || "页面") : "";
  return {
    ...tab, title: (tab.title || url.hostname).replace(/\s*[-|–]\s*飞书(云文档)?$/, ""),
    site: url.hostname || url.protocol, origin: url.origin, web: /^https?:$/.test(url.protocol),
    kind: kind ? "飞书" + kind : url.hostname || url.protocol,
    icon: kind.includes("表格") ? "sheet" : kind ? "doc" : "globe",
    group: g ? g.title || "未命名组" : "未分组", color: palette[g?.color] || palette.grey,
    key: tab.windowId + "-" + tab.groupId, here: tab.windowId === current,
  };
}

export function createTabManager(dock) {
  const root = document.createElement("dialog");
  root.className = "tm-host";
  const dockHome = dock?.parentNode;
  const dockNext = dock?.nextSibling;
  root.setAttribute("aria-label", "标签页管理");
  root.innerHTML = `
    <div class="tm">
    <header>
      <div class="tm-top">
        <button data-action="close">${icon("back")} 返回篝火</button>
        <h1>${icon("tabs")} 标签页管理</h1>
        <label>${icon("search")}<input type="search" aria-label="搜索标签页" placeholder="搜索标题、网址、分组或已读取的正文" autocomplete="off"><kbd>⌘ K</kbd></label>
      </div>
      <nav aria-label="窗口"></nav>
    </header>
    <div class="tm-layout">
      <aside><div class="tm-rail"></div><button data-action="privacy">预览与正文设置</button><small class="tm-status"></small></aside>
      <section class="tm-main">
        <div class="tm-tools">
          <div class="tm-scopes"></div>
          <select aria-label="排序与分组"><option value="group">按原有分组</option><option value="recent">最近访问</option><option value="site">按网站</option></select>
          <button data-view="grid" aria-label="缩略图" title="缩略图">${icon("grid")}</button>
          <button data-view="list" aria-label="列表" title="列表">${icon("list")}</button>
          <button data-action="privacy" class="tm-mobile">设置</button>
        </div>
        <div class="tm-results"></div>
      </section>
    </div>
    <div class="tm-note" role="status" hidden></div>
    <dialog class="tm-popup" aria-label="页面预览与设置"></dialog>
    </div>`;
  document.body.append(root);
  const el = s => root.querySelector(s);
  const input = el("input"), results = el(".tm-results"), popup = el("dialog"), sort = el("select");
  let tabs = [], win = 0, group = "", scope = "all", view = "grid", visible = [], selected = 0;
  let granted = false, capturing = false, cacheBytes = 0, revision = 0, previewId, scan = 0;
  let noteTimer, refreshTimer;
  const folded = new Set(), windows = new Map();
  const name = id => "窗口 " + windows.get(id);
  const dot = t => `<i style="background:${t.color}"></i>`;
  const pressed = yes => `aria-pressed="${yes}"`;
  function note(msg) {
    const box = el(".tm-note");
    box.textContent = msg;
    box.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => box.hidden = true, 3600);
  }
  async function refresh() {
    if (!root.open || document.hidden) return;
    const ticket = ++revision;
    try {
      const allowed = live && await api.permissions.contains(access);
      const [all, groups, current, pref, permitted] = allowed ? await Promise.all([
        api.tabs.query({windowType:"normal"}), api.tabGroups.query({}), api.windows.getCurrent(), api.storage.local.get("autoTabPreview"), api.permissions.contains(captureAccess),
      ]) : [[], [], {}, {}];
      const active = Boolean(permitted && pref.autoTabPreview);
      const [cache, size] = active ? await Promise.all([
        api.storage.session.get(all.filter(t=>!t.incognito).map(t=>"shot:"+t.id)),
        api.storage.session.getBytesInUse(null),
      ]) : [{},0];
      if (ticket !== revision) return;
      granted = allowed;
      capturing = active;
      cacheBytes = size;
      const known = new Map(groups.map(g => [g.id,g]));
      const previous = new Map(tabs.map(t => [t.id,t]));
      tabs = all.filter(t => !t.incognito && t.url && !t.url.startsWith(api.runtime.getURL("")) && !/^chrome:\/\/newtab/.test(t.url))
        .map(t => {
          const old = previous.get(t.id), shot = cache["shot:" + t.id];
          return { ...describe(t, known, current.id), text: old?.url === t.url ? old.text : "",
            shot: capturing && shot?.url === t.url ? shot : null };
        }).sort((a,b) => Number(b.here)-Number(a.here) || a.windowId-b.windowId || a.index-b.index);
      for (const t of tabs) if (!windows.has(t.windowId)) windows.set(t.windowId, windows.size+1);
      if (!tabs.some(t => t.windowId === win)) win = 0;
      if (!tabs.some(t => t.key === group)) group = "";
      if (previewId) {
        const now = tabs.find(t => t.id === previewId);
        if (!now) popup.close();
        else if (now.shot?.at !== previous.get(previewId)?.shot?.at) preview(previewId);
      }
      render();
    } catch { note("无法获取标签页，请检查扩展权限。"); }
  }
  function later() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, 160);
  }
  const events = live ? [api.tabs.onCreated,api.tabs.onRemoved,api.tabs.onUpdated,api.tabs.onMoved,api.tabs.onAttached,
    api.tabGroups?.onUpdated, api.permissions.onRemoved, api.storage.session.onChanged].filter(Boolean) : [];
  function invalidate(id, change) {
    if (change.url || change.status === "loading") {
      const tab = tabs.find(t=>t.id===id);
      if (tab) tab.text="";
      if (previewId === id) popup.close();
    }
  }
  function clearText() {
    scan++;
    tabs.forEach(t=>t.text="");
    popup.close();
    render();
  }
  function preferenceChanged(changes) {
    if (changes.autoTabPreview) later();
  }
  function visibility() {
    if (!document.hidden) return refresh();
    revision++;
    // A managed new tab often stays open after jumping to a document.
    // Drop its decoded images and avoid background re-renders.
    results.replaceChildren();
    visible = [];
    for (const tab of tabs) tab.shot = null;
    if (previewId) popup.close();
  }
  function open() {
    if (root.open) return;
    // The rest of the document is inert while a modal is open. Move the
    // existing dock with its listeners into the dialog, and restore on exit.
    root.showModal();
    if (dock) root.append(dock);
    document.addEventListener("visibilitychange",visibility);
    if (live) api.storage.local.onChanged?.addListener(preferenceChanged);
    document.body.classList.add("tm-open");
    input.focus();
    if (live) {
      api.tabs.onUpdated?.addListener(invalidate);
      api.permissions.onRemoved?.addListener(clearText);
    }
    for (const event of events) event.addListener(later);
    refresh();
  }
  root.addEventListener("close", () => {
    if (root.open) return;
    if (dockHome) dockHome.insertBefore(dock, dockNext);
    if (live) {
      api.tabs.onUpdated?.removeListener(invalidate);
      api.permissions.onRemoved?.removeListener(clearText);
    }
    for (const event of events) event.removeListener(later);
    document.removeEventListener("visibilitychange",visibility);
    if (live) api.storage.local.onChanged?.removeListener(preferenceChanged);
    revision++; scan++;
    tabs = []; visible = []; windows.clear();
    el(".tm-rail").replaceChildren();
    el(".tm-scopes").replaceChildren();
    el("nav").replaceChildren();
    results.replaceChildren();
    input.value = ""; win = 0; group = ""; scope = "all"; folded.clear();
    document.body.classList.remove("tm-open");
  });
  function render(reset = false) {
    const q = input.value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const match = s => words.every(w => s.toLowerCase().includes(w));
    const highlight = s => {
      if (!words.length) return escape(s);
      const pattern = words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
      return s.split(new RegExp("(" + pattern + ")", "ig")).map((x,i) => i%2 ? "<mark>"+escape(x)+"</mark>" : escape(x)).join("");
    };
    const page = t => match([t.title,t.group,t.kind,t.url].join(" "));
    const body = t => t.text && match(t.text);
    const hits = tabs.filter(t => !q || (scope !== "body" && page(t)) || (scope !== "page" && body(t)));
    const byWindow = hits.filter(t => !win || win === t.windowId);
    const filtered = byWindow.filter(t => !group || t.key === group);
    const keys = [...new Set(tabs.map(t => t.windowId))];
    el("nav").innerHTML = [0,...keys].map(id => `<button data-win="${id}" ${pressed(win===id)}>${id ? name(id) : "全部窗口"}${tabs.some(t=>t.windowId===id && t.here) ? "<small>当前</small>" : ""}<b>${hits.filter(t=>!id||id===t.windowId).length}</b></button>`).join("");
    const rail = bucket(tabs.filter(t => !win || win === t.windowId), t => t.key);
    el(".tm-rail").innerHTML = `<h4>Chrome 标签组</h4><button data-group="" ${pressed(!group)}>全部标签页<b>${byWindow.length}</b></button>` +
      [...rail].map(([k,[t]]) => `<button data-group="${k}" ${pressed(group===k)} title="${escape(t.group)} · ${name(t.windowId)}">${dot(t)}<span>${escape(t.group)}</span>${!win && keys.length>1 ? "<small>窗"+windows.get(t.windowId)+"</small>" : ""}<b>${byWindow.filter(x=>x.key===k).length}</b></button>`).join("");
    el(".tm-status").textContent = capturing
      ? "预览 " + tabs.filter(t=>t.shot).length + " 张 · " + (cacheBytes/1048576).toFixed(1) + " MiB"
      : "自动预览已关闭";
    el("aside [data-action]").hidden = !granted;
    el(".tm-scopes").innerHTML = q ? ["全部","页面","正文"].map((s,i) => {
      const key = ["all","page","body"][i];
      return `<button data-scope="${key}" ${pressed(key===scope)}>${s}</button>`;
    }).join("") + `<small>${filtered.length} 项</small>` : `<strong>${group ? escape(rail.get(group)?.[0].group || "") : win ? name(win) : "全部标签页"}</strong><small>${filtered.length} 个页面</small>`;
    root.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === view));
    sort.disabled = Boolean(q);
    let html = "";
    visible = [];
    const prompt = granted && !capturing ? '<div class="tm-offer">授权所有网站后，访问网页时自动生成缩略图，无需读取正文。<button data-action="enable">开启自动预览</button></div>' : "";
    const card = (t, snippet) => {
      visible.push(t);
      let text = "";
      if (snippet) {
        const start = Math.max(0,t.text.toLowerCase().indexOf(words[0])-32);
        text = `<p>${start ? "…" : ""}${highlight(t.text.slice(start,start+145))}</p>`;
      }
      return `<article data-id="${t.id}">
        <button class="tm-jump" data-jump="${t.id}" title="${escape(t.title)}">
          <div class="tm-image">${t.shot ? '<img loading="lazy" alt="页面快照">' : `<div>${icon(t.icon)}<small>${escape(t.kind)}</small>${capturing ? "<small>"+(t.web ? "访问后生成预览" : "此页不支持截图")+"</small>" : ""}</div>`}</div>
          <div class="tm-info"><strong>${highlight(t.title)}</strong><small>${dot(t)}${escape(t.group)} · ${name(t.windowId)} · ${escape(t.site)}</small>${text}</div>
        </button>
        <button data-preview="${t.id}" title="放大预览" aria-label="预览 ${escape(t.title)}">${icon("expand")}</button>
      </article>`;
    };
    function section(list, title, key, color, snippet=false) {
      if (!list.length) return;
      const collapsed = folded.has(key);
      html += `<button class="tm-section" data-fold="${escape(key)}" aria-expanded="${!collapsed}">${collapsed?"▸":"▾"} ${color ? dot({color}) : ""}${escape(title)} <b>${list.length}</b></button>`;
      if (!collapsed) html += `<div class="tm-cards ${view==="list"||snippet?"compact":""}">${list.map(t=>card(t,snippet)).join("")}</div>`;
    }
    if (!granted) {
      html = live ? `<div class="tm-empty"><h2>跨窗口查找标签页</h2>读取页面标题、网址和标签组。自动预览需授权所有网站，<br>仅缓存访问时的可见区域，不自动读取正文。<br><button class="tm-primary" data-action="enable">授权并开启自动预览</button><br><button data-action="grant">仅查看标签页</button></div>` :
        '<div class="tm-empty">请在 Chrome 扩展的新标签页中使用此功能。网页预览无法访问浏览器标签。</div>';
    } else if (q) {
      if (scope !== "body") section(filtered.filter(page),"页面匹配","page");
      if (scope !== "page") section(filtered.filter(t=>body(t)&&(scope==="body"||!page(t))),"正文匹配","text",null,true);
    } else if (sort.value === "recent") {
      section(filtered.sort((a,b)=>b.lastAccessed-a.lastAccessed),"最近访问","recent");
    } else if (sort.value === "site") {
      for (const [site,items] of bucket(filtered,t=>t.site)) section(items,site,site);
    } else {
      for (const [id,items] of bucket(filtered,t=>t.windowId)) {
        if (!win) html += `<h3>${icon("tabs")}${name(id)} ${items[0].here ? "<small>当前</small>" : ""} <b>${items.length} 个页面</b></h3>`;
        for (const [k,list] of bucket(items,t=>t.key)) section(list,list[0].group,k,list[0].color);
      }
    }
    if (!html) html = '<div class="tm-empty">没有匹配的页面。<br><button data-action="reset">重置筛选</button></div>';
    if (granted && q && scope!=="page" && tabs.some(t=>t.web && !t.text))
      html += '<button class="tm-more" data-action="privacy">部分页面尚未读取正文，选择网站读取 →</button>';
    results.innerHTML = prompt + html;
    results.querySelectorAll("img").forEach(img => img.src = tabs.find(t=>t.id===Number(img.closest("article").dataset.id)).shot.src);
    if (reset) { results.scrollTop=0; selected=0; }
    select(selected,false);
  }
  function select(index, scroll=true) {
    selected = Math.max(0, Math.min(index,visible.length-1));
    results.querySelector(".chosen")?.classList.remove("chosen");
    const item = results.querySelector(`[data-id="${visible[selected]?.id}"]`);
    if (input.value || scroll) item?.classList.add("chosen");
    if (scroll) {
      item?.scrollIntoView({block:"nearest"});
    }
  }
  async function jump(id) {
    try {
      const t = await api.tabs.get(id);
      if (t.url !== tabs.find(x=>x.id===id)?.url) throw Error();
      const active = await api.tabs.update(id,{active:true});
      await api.windows.update(active.windowId,{focused:true});
      popup.close();
    } catch { note("页面已变化，请重新选择。"); refresh(); }
  }
  function preview(id) {
    const t = tabs.find(x=>x.id===id);
    if (!t) return;
    previewId=id;
    popup.innerHTML = `<div class="tm-row"><strong>${escape(t.title)}</strong><button data-action="dismiss" aria-label="关闭">✕</button></div>
      <small>${name(t.windowId)} · ${escape(t.group)} · ${escape(t.site)}</small>
      ${t.shot ? '<img alt="最近一次页面截图"><small>截图时间 '+new Date(t.shot.at).toLocaleString()+'</small>' : ""}
      <div class="tm-text"></div><div class="tm-row"><button data-action="prev">← 上一页</button><button data-action="next">下一页 →</button>
      <button class="tm-primary" data-jump="${id}">跳转到标签页 ↗</button></div>`;
    if (t.shot) popup.querySelector("img").src=t.shot.src;
    const text = popup.querySelector(".tm-text");
    text.textContent = t.text || (t.shot ? "" : !t.web ? "此页面不支持自动预览。" : capturing ? "尚未生成预览。跳转到该页面停留片刻，返回后即可查看。" : "点击「开启自动预览」，以后访问网页时会自动生成缩略图。");
    const q = input.value.trim().split(/\s+/)[0];
    const pos = q && t.text ? t.text.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (pos >= 0) {
      const mark = document.createElement("mark");
      mark.textContent = t.text.slice(pos,pos+q.length);
      text.replaceChildren(t.text.slice(0,pos),mark,t.text.slice(pos+q.length));
    }
    if (!popup.open) popup.showModal();
    popup.scrollTop=0;
    text.querySelector("mark")?.scrollIntoView({block:"nearest"});
  }
  function settings() {
    if (!granted) { note("请先允许访问标签页。"); return; }
    previewId=null;
    const sites = bucket(tabs.filter(t=>t.web),t=>t.origin);
    popup.innerHTML = `<div class="tm-row"><strong>预览与正文设置</strong><button data-action="dismiss" aria-label="关闭">✕</button></div>
      <h3>自动预览 · ${capturing ? "已开启" : "未开启"}</h3>
      <p>一次授权后，浏览普通网页时自动保存首次可见区域，可能包含敏感信息。Chrome 需要所有网站访问权限。不会切换后台标签，不读取全文。已打开的后台页面将在下次访问时补图。</p>
      <p>当前 ${tabs.filter(t=>t.shot).length} 张 · ${(cacheBytes/1048576).toFixed(2)} / 4 MiB。仅在内存保留，每页一张，关页或重启后清除。</p>
      <button data-action="capture">${capturing?"关闭并清除预览":"开启自动预览"}</button>
      <h3>按网站读取正文（可选）</h3>
      <p>授权后点击读取，仅提取所选网站当前已打开页面的可见文字，每页最多 6 万字。仅在本次管理界面内存中搜索，返回篝火即清除。网站授权可在 Chrome 扩展设置中撤销。动态文档、画布表格、未加载页面可能不完整。</p>
      <div class="tm-row"><select aria-label="选择网站">${[...sites].sort((a,b)=>b[1].length-a[1].length).map(([site,list])=>`<option value="${escape(site)}">${escape(site)} · ${list.length} 页</option>`).join("")}</select>
      <button data-action="scan" class="tm-primary" ${sites.size?"":"disabled"}>读取正文</button></div>
      <p role="status"></p>`;
    if (!popup.open) popup.showModal();
  }
  async function readSite(button) {
    const origin = popup.querySelector("select").value;
    const status = popup.querySelector('[role="status"]');
    const token = ++scan;
    button.disabled=true;
    try {
      const ok = await api.permissions.request({permissions:["scripting"],origins:[origin+"/*"]});
      if (!ok) { status.textContent="未授权，仍可按标题搜索。"; return; }
      const targets = tabs.filter(t=>t.origin===origin);
      let done=0, found=0;
      for (const t of targets) {
        if (token!==scan) return;
        let text="";
        try {
          const [frame] = await api.scripting.executeScript({
            target:{tabId:t.id},args:[t.url],
            func: expected => location.href===expected ? document.body?.innerText?.trim().slice(0,60000) : "",
          });
          text=frame.result||"";
        } catch { /* Restricted or unloaded page. */ }
        if (token!==scan) return;
        const now=tabs.find(x=>x.id===t.id && x.url===t.url);
        if (now) now.text=text;
        if (now && text) found++;
        status.textContent=`已检查 ${++done}/${targets.length} 页，读取成功 ${found} 页`;
      }
      render();
    } catch { status.textContent="读取失败，请检查网站权限。"; }
    finally { button.disabled=false; }
  }
  async function toggleCapture(enable) {
    try {
      if (enable && !await api.permissions.request(captureAccess)) {
        if (popup.open) popup.querySelector('[role="status"]').textContent="未授权，自动预览保持关闭。";
        else note("未授权，自动预览保持关闭。");
        return;
      }
      if (!await api.runtime.sendMessage({type:"tabPreview",enable})) throw Error();
      if (!enable) await api.permissions.remove({origins:captureAccess.origins});
      await refresh();
      if (popup.open && !previewId) settings();
      else if (enable) note("已开启。访问网页后会自动生成预览。");
    } catch {
      const status = popup.querySelector('[role="status"]');
      if (status) status.textContent="无法更改自动预览，请检查扩展权限。";
      else note("无法更改自动预览，请检查扩展权限。");
    }
  }
  function change() { folded.clear(); render(true); }
  input.addEventListener("input",()=>{ if(!input.value) scope="all"; change(); });
  sort.addEventListener("change",change);
  popup.addEventListener("close",()=>{ previewId=null; popup.replaceChildren(); input.focus(); });
  root.addEventListener("click", async e => {
    const btn=e.target.closest("button");
    if (!btn || dock?.contains(btn)) return;
    const d=btn.dataset;
    if (d.jump) return jump(Number(d.jump));
    if (d.preview) return preview(Number(d.preview));
    if (d.win) { win=Number(d.win); group=""; }
    if ("group" in d) group=d.group;
    if (d.view) view=d.view;
    if (d.scope) scope=d.scope;
    if (d.fold) {
      if (folded.has(d.fold)) folded.delete(d.fold); else folded.add(d.fold);
      return render();
    }
    switch(d.action) {
      case "close": return root.close();
      case "dismiss": return popup.close();
      case "privacy": return settings();
      case "capture": return toggleCapture(!capturing);
      case "enable": return toggleCapture(true);
      case "scan": return readSite(btn);
      case "next": case "prev": return cycle(d.action==="next"?1:-1);
      case "grant":
        try { if (await api.permissions.request(access)) return refresh(); } catch {}
        return note("未授权，标签页管理尚未启用。");
      case "reset": win=0; group=""; input.value=""; scope="all"; break;
    }
    change();
  });
  function cycle(step) {
    const i=visible.findIndex(t=>t.id===previewId);
    if (visible.length) preview(visible[(i+step+visible.length)%visible.length].id);
  }
  root.addEventListener("keydown",e=>{
    e.stopPropagation();
    if(e.isComposing) return;
    if(popup.open) {
      if (previewId && ["ArrowLeft","ArrowRight"].includes(e.key)) {
        e.preventDefault(); cycle(e.key==="ArrowLeft"?-1:1);
      }
      return;
    }
    if ((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k") { e.preventDefault(); input.focus(); input.select(); }
    if(e.target===input && visible.length) {
      if(e.key==="Enter") { e.preventDefault(); jump(visible[selected].id); }
      if(["ArrowDown","ArrowUp"].includes(e.key)) { e.preventDefault(); select(selected+(e.key==="ArrowDown"?1:-1)); }
    }
    if(e.key===" " && e.target.dataset.jump) { e.preventDefault(); preview(Number(e.target.dataset.jump)); }
  });
  return {open, close: () => root.close(), get isOpen() { return root.open; }};
}
