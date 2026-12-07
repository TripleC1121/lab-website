/* 網站後台：編輯 content.json，並透過 GitHub API 發佈 */
(function () {
  const { esc } = Lab;
  const GH_KEY = 'lab603-github';
  let C = null;              // 目前編輯中的內容
  let pending = {};          // 新上傳尚未發佈的圖片 { path: dataURL }
  let remoteSha = null;      // 載入時 GitHub 上的 commit
  let dirty = false;
  let current = 'site';      // 目前開啟的區塊
  let LOCAL = null;          // 由「本機預覽.command」開啟時，可直接存回電腦的 site 資料夾

  /* ================= 小工具 ================= */
  const $ = (s, el = document) => el.querySelector(s);
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const bi = (zh = '', en = '') => ({ zh, en });
  const ensureBi = (o, k) => { if (!o[k] || typeof o[k] !== 'object') o[k] = bi(typeof o[k] === 'string' ? o[k] : ''); return o[k]; };

  function toast(msg, ms = 2600) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), ms);
  }

  function ghConf() { try { return JSON.parse(localStorage.getItem(GH_KEY) || '{}'); } catch (e) { return {}; } }
  function ghReady() { const g = ghConf(); return g.owner && g.repo && g.token; }

  let saveTimer;
  function changed() {
    dirty = true; updateStatus();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveDraft, 400);
  }
  function saveDraft() {
    try {
      localStorage.setItem(Lab.DRAFT_KEY, JSON.stringify({ content: C, pending, remoteSha, savedAt: new Date().toISOString(), dirty }));
    } catch (e) {
      toast('瀏覽器暫存空間已滿（圖片太多），請先發佈一次再繼續新增圖片。', 6000);
    }
  }
  function updateStatus() {
    const n = Object.keys(pending).length;
    if (LOCAL) {
      const up = LOCAL.gitPending ? `　·　<b class="warn">site 資料夾有 ${LOCAL.gitPending} 個變更尚未上傳到 GitHub（雙擊「上傳到GitHub.command」）</b>` : '';
      $('#status').innerHTML = `本機編輯模式（存到電腦的 site 資料夾）　·　${dirty ? `<b class="warn">有未儲存的修改${n ? `（含 ${n} 張新圖片）` : ''}</b>` : '<span class="ok">已儲存</span>'}${up}`;
      return;
    }
    const mode = ghReady() ? `GitHub：${ghConf().owner}/${ghConf().repo}` : '本機模式（未設定 GitHub）';
    $('#status').innerHTML = `${esc(mode)}　·　${dirty ? `<b class="warn">有未發佈的修改${n ? `（含 ${n} 張新圖片）` : ''}</b>` : '<span class="ok">已是最新</span>'}`;
  }

  function dialog(title, bodyHtml, okText = '確定') {
    const dlg = $('#dlg');
    $('#dlg-title').textContent = title;
    $('#dlg-body').innerHTML = bodyHtml;
    $('#dlg-ok').textContent = okText;
    dlg.showModal();
    return new Promise((res) => {
      dlg.onclose = () => res(dlg.returnValue === 'ok' ? $('#dlg-body') : null);
    });
  }
  const confirmBox = (msg) => dialog('請確認', `<p>${msg}</p>`).then((r) => !!r);

  /* ================= 表單元件 ================= */
  function field(label, input, hint) {
    const w = h(`<label class="field"><span class="lbl">${esc(label)}</span></label>`);
    w.appendChild(input);
    if (hint) w.appendChild(h(`<small class="hint">${hint}</small>`));
    return w;
  }

  function textInput(obj, key, { multiline = false, placeholder = '', rows = 3, onInput } = {}) {
    const el = multiline ? document.createElement('textarea') : document.createElement('input');
    if (multiline) el.rows = rows;
    el.value = obj[key] == null ? '' : obj[key];
    el.placeholder = placeholder;
    el.addEventListener('input', () => { obj[key] = el.value; changed(); onInput && onInput(el.value); });
    if (multiline) autoGrow(el);
    return el;
  }
  function autoGrow(el) {
    const fit = () => {
      if (!el.isConnected || !el.offsetParent) return;   // 還沒顯示在畫面上，等顯示後再調整
      el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 600) + 'px';
    };
    el.classList.add('grow');
    el.addEventListener('input', fit); el.addEventListener('fit', fit); el.addEventListener('focus', fit);
    requestAnimationFrame(fit);
  }

  /* 中英文並排欄位 */
  function biInput(obj, key, label, opts = {}) {
    const o = ensureBi(obj, key);
    const w = h(`<div class="field bi"><span class="lbl">${esc(label)}</span><div class="bi-row"></div></div>`);
    const row = $('.bi-row', w);
    ['zh', 'en'].forEach((lng) => {
      const box = h(`<div class="bi-col"><span class="tag ${lng}">${lng === 'zh' ? '中文' : 'English'}</span></div>`);
      const inp = textInput(o, lng, opts);
      if (lng === 'en' && !o.en && o.zh) inp.classList.add('missing');
      inp.addEventListener('input', () => inp.classList.toggle('missing', lng === 'en' && !o.en && !!o.zh));
      box.appendChild(inp); row.appendChild(box);
    });
    return w;
  }

  /* 每行一項的清單（例如教授頭銜） */
  function linesInput(obj, key, label) {
    const o = obj[key] || (obj[key] = { zh: [], en: [] });
    const w = h(`<div class="field bi"><span class="lbl">${esc(label)}　<small class="hint">每行一項</small></span><div class="bi-row"></div></div>`);
    ['zh', 'en'].forEach((lng) => {
      const box = h(`<div class="bi-col"><span class="tag ${lng}">${lng === 'zh' ? '中文' : 'English'}</span></div>`);
      const ta = document.createElement('textarea');
      ta.value = (o[lng] || []).join('\n');
      ta.addEventListener('input', () => { o[lng] = ta.value.split('\n').map((s) => s.trim()).filter(Boolean); changed(); });
      autoGrow(ta); box.appendChild(ta); $('.bi-row', w).appendChild(box);
    });
    return w;
  }

  /* 圖片欄位：選檔後自動縮小、暫存，發佈時一起上傳 */
  function imageInput(obj, key, label, { max = 1600, folder = 'uploads', keepPng = false } = {}) {
    const w = h(`<div class="field img-field"><span class="lbl">${esc(label)}</span>
      <div class="img-row"><div class="thumb"></div><div class="img-actions">
        <label class="btn ghost small">選擇圖片<input type="file" accept="image/*" hidden></label>
        <button type="button" class="ghost small danger-text">移除</button>
        <small class="hint path"></small></div></div></div>`);
    const paint = () => {
      const p = obj[key];
      $('.thumb', w).innerHTML = p ? `<img src="${esc(Lab.img(p))}" alt="">` : '<span>無圖片</span>';
      $('.path', w).textContent = p ? (pending[p] ? '新圖片（發佈時上傳）' : p) : '';
    };
    $('input', w).addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const { dataUrl, ext } = await shrink(f, max, keepPng);
        const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
        const base = f.name.replace(/\.[^.]+$/, '').replace(/[^\w一-鿿-]+/g, '-').slice(0, 40) || 'image';
        const path = `assets/img/${folder}/${stamp}-${base}.${ext}`;
        pending[path] = dataUrl;
        obj[key] = path; changed(); paint();
      } catch (err) { toast('圖片讀取失敗：' + err.message); }
      e.target.value = '';
    });
    $('button', w).onclick = () => { if (pending[obj[key]]) delete pending[obj[key]]; obj[key] = ''; changed(); paint(); };
    Lab.pending = pending;
    paint();
    return w;
  }

  async function shrink(file, max, keepPng) {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
    const ctx = cv.getContext('2d');
    const png = keepPng && file.type === 'image/png';
    if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    return { dataUrl: cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85), ext: png ? 'png' : 'jpg' };
  }

  /* 簡易所見即所得編輯器（研究內容） */
  function richInput(obj, lng, label) {
    const w = h(`<div class="field rich"><span class="lbl">${esc(label)}</span>
      <div class="rt-bar">
        <button type="button" data-cmd="bold"><b>B</b></button>
        <button type="button" data-cmd="italic"><i>I</i></button>
        <button type="button" data-cmd="formatBlock" data-arg="h3">小標題</button>
        <button type="button" data-cmd="formatBlock" data-arg="p">段落</button>
        <button type="button" data-cmd="insertUnorderedList">• 清單</button>
        <button type="button" data-cmd="insertOrderedList">1. 清單</button>
        <button type="button" data-cmd="link">連結</button>
        <label class="rt-img">插入圖片<input type="file" accept="image/*" hidden></label>
        <button type="button" data-cmd="removeFormat">清除格式</button>
        <button type="button" data-cmd="source" class="right">HTML 原始碼</button>
      </div>
      <div class="rt-area" contenteditable="true"></div>
      <textarea class="rt-src" hidden></textarea></div>`);
    const area = $('.rt-area', w), src = $('.rt-src', w);
    // 圖片：畫面上顯示實際圖（新圖片為暫存資料），data-path 記住要存回的路徑
    const show = (html) => Lab.safeHtml(html).replace(/src="([^"]+)"/g, (m, p) => `src="${Lab.img(p)}" data-path="${p}"`);
    area.innerHTML = show(obj[lng]);
    const sync = () => {
      area.querySelectorAll('img').forEach((im) => { if (!im.dataset.path) im.dataset.path = im.getAttribute('src'); });
      const clone = area.cloneNode(true);
      clone.querySelectorAll('img').forEach((im) => { im.setAttribute('src', im.dataset.path); im.removeAttribute('data-path'); });
      obj[lng] = Lab.safeHtml(clone.innerHTML); changed();
    };
    area.addEventListener('input', sync);
    $('.rt-bar', w).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const cmd = b.dataset.cmd;
      if (cmd === 'source') {
        if (src.hidden) { src.value = obj[lng] || ''; src.hidden = false; area.hidden = true; autoGrow(src); b.classList.add('on'); }
        else { obj[lng] = Lab.safeHtml(src.value); area.innerHTML = show(obj[lng]); src.hidden = true; area.hidden = false; b.classList.remove('on'); changed(); }
        return;
      }
      area.focus();
      if (cmd === 'link') { const u = prompt('連結網址 (https://...)'); if (u) document.execCommand('createLink', false, u); }
      else document.execCommand(cmd, false, b.dataset.arg ? `<${b.dataset.arg}>` : null);
      sync();
    });
    src.addEventListener('input', () => { obj[lng] = Lab.safeHtml(src.value); changed(); });
    $('.rt-img input', w).addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const { dataUrl, ext } = await shrink(f, 1600, false);
      const path = `assets/img/research/${Date.now().toString(36)}.${ext}`;
      pending[path] = dataUrl;
      area.focus();
      document.execCommand('insertHTML', false, `<p><img src="${dataUrl}" data-path="${path}"></p>`);
      sync(); e.target.value = '';
    });
    return w;
  }

  /* 通用清單編輯：拖曳／上下移動、隱藏、刪除、新增 */
  function listEditor(arr, { title, summary, render, create, addLabel = '新增一筆', addTop = false, hideable = true, deletable = true, extraActions, open = false }) {
    const w = h(`<section class="list-ed">${title ? `<h3>${esc(title)}</h3>` : ''}<div class="items"></div>
      ${create ? `<button type="button" class="ghost add">＋ ${esc(addLabel)}</button>` : ''}</section>`);
    const box = $('.items', w);
    let dragFrom = null;
    const paint = () => {
      box.innerHTML = '';
      if (!arr.length) box.appendChild(h('<p class="empty">目前沒有資料</p>'));
      arr.forEach((item, i) => {
        const card = h(`<div class="item ${item.hidden ? 'is-hidden' : ''}" draggable="false">
          <div class="item-head">
            <span class="handle" title="拖曳排序">⋮⋮</span>
            <span class="sum"></span>
            <span class="ops">
              <button type="button" class="icon" data-op="up" title="上移">↑</button>
              <button type="button" class="icon" data-op="down" title="下移">↓</button>
              ${hideable ? `<button type="button" class="icon" data-op="hide" title="在網站上隱藏／顯示">${item.hidden ? '顯示' : '隱藏'}</button>` : ''}
              ${deletable ? '<button type="button" class="icon danger-text" data-op="del" title="刪除">刪除</button>' : ''}
            </span>
          </div><div class="item-body" hidden></div></div>`);
        const sum = $('.sum', card);
        sum.innerHTML = summary(item, i) + (item.hidden ? ' <em class="badge">已隱藏</em>' : '');
        if (extraActions) extraActions(item, i, $('.ops', card), paint);
        const body = $('.item-body', card);
        const toggle = () => {
          if (body.hidden && !body.childNodes.length) render(item, body, () => { sum.innerHTML = summary(item, i) + (item.hidden ? ' <em class="badge">已隱藏</em>' : ''); });
          body.hidden = !body.hidden; card.classList.toggle('open', !body.hidden);
          if (!body.hidden) requestAnimationFrame(() => body.querySelectorAll('textarea.grow').forEach((t) => t.dispatchEvent(new Event('fit'))));
        };
        sum.onclick = toggle;
        if (open || item.__open) { delete item.__open; toggle(); }
        $('.ops', card).addEventListener('click', async (e) => {
          const op = e.target.dataset.op; if (!op) return;
          e.stopPropagation();
          if (op === 'up' && i > 0) { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); }
          else if (op === 'down' && i < arr.length - 1) { arr.splice(i + 1, 0, arr.splice(i, 1)[0]); }
          else if (op === 'hide') { item.hidden = !item.hidden; }
          else if (op === 'del') { if (!(await confirmBox('確定要刪除這一筆嗎？（發佈前都可以按「放棄修改」復原）'))) return; arr.splice(i, 1); }
          else return;
          changed(); paint();
        });
        const handle = $('.handle', card);
        handle.onmousedown = () => (card.draggable = true);
        card.ondragstart = (e) => { dragFrom = i; e.dataTransfer.effectAllowed = 'move'; card.classList.add('dragging'); };
        card.ondragend = () => { card.draggable = false; card.classList.remove('dragging'); };
        card.ondragover = (e) => { if (dragFrom !== null) { e.preventDefault(); card.classList.add('drop'); } };
        card.ondragleave = () => card.classList.remove('drop');
        card.ondrop = (e) => {
          e.preventDefault(); card.classList.remove('drop');
          if (dragFrom === null || dragFrom === i) return;
          arr.splice(i, 0, arr.splice(dragFrom, 1)[0]); dragFrom = null; changed(); paint();
        };
        box.appendChild(card);
      });
    };
    if (create) $('.add', w).onclick = () => { const it = create(); it.__open = true; addTop ? arr.unshift(it) : arr.push(it); changed(); paint(); };
    paint();
    w.repaint = paint;
    return w;
  }

  /* 教授分頁的表格編輯器（每個語言各自一份） */
  function tableEditor(tab) {
    tab.rows = tab.rows || { zh: [], en: [] };
    tab.columns = tab.columns || { zh: [], en: [] };
    let lng = 'zh';
    const w = h(`<div class="table-ed">
      <div class="seg"><button type="button" data-l="zh" class="on">中文內容</button><button type="button" data-l="en">English 內容</button></div>
      <div class="tbl-info hint"></div>
      <div class="tbl-tools">
        <button type="button" class="ghost small" data-t="addTop">＋ 新增到最上面</button>
        <button type="button" class="ghost small" data-t="addEnd">＋ 新增到最下面</button>
        <button type="button" class="ghost small" data-t="paste">批次貼上</button>
        <button type="button" class="ghost small" data-t="copy">從中文複製一份到英文</button>
        <input type="search" class="small" placeholder="篩選…">
      </div>
      <div class="tbl-wrap"></div></div>`);
    const wrap = $('.tbl-wrap', w);
    let filter = '';
    const cols = () => tab.columns[lng] && tab.columns[lng].length ? tab.columns[lng] : (tab.columns.zh || ['內容']);
    const paint = () => {
      w.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.l === lng));
      $('[data-t="copy"]', w).hidden = lng !== 'en';
      const rows = tab.rows[lng] = tab.rows[lng] || [];
      $('.tbl-info', w).textContent = lng === 'en' && !rows.length
        ? '英文目前沒有資料 → 英文網站會直接顯示中文內容。若要另外提供英文版本，可按「從中文複製一份到英文」後再修改。'
        : `共 ${rows.length} 筆。${tab.style === 'grouped' ? '第一欄（年份）相同的會自動歸在同一組。' : ''}可用 <b>…</b> 讓文字變粗體。`;
      const cs = cols();
      const t = h(`<table class="ed-table"><thead><tr><th class="n">#</th>${cs.map((c, ci) => `<th><input value="${esc(c)}" data-ci="${ci}" title="欄位名稱"></th>`).join('')}<th class="ops-col"></th></tr></thead><tbody></tbody></table>`);
      t.querySelectorAll('thead input').forEach((inp) => inp.oninput = () => {
        if (!tab.columns[lng] || !tab.columns[lng].length) tab.columns[lng] = cs.slice();
        tab.columns[lng][+inp.dataset.ci] = inp.value; changed();
      });
      const tb = $('tbody', t);
      rows.forEach((r, ri) => {
        if (filter && !r.join(' ').toLowerCase().includes(filter)) return;
        const tr = document.createElement('tr');
        tr.appendChild(h(`<td class="n">${ri + 1}</td>`));
        cs.forEach((_, ci) => {
          const td = document.createElement('td');
          const ta = document.createElement('textarea'); ta.rows = 1; ta.value = r[ci] || '';
          ta.oninput = () => { r[ci] = ta.value; changed(); };
          autoGrow(ta); td.appendChild(ta); tr.appendChild(td);
        });
        const ops = h(`<td class="ops-col"><button type="button" class="icon" data-o="up" title="上移">↑</button><button type="button" class="icon" data-o="down" title="下移">↓</button><button type="button" class="icon" data-o="ins" title="在下方插入">＋</button><button type="button" class="icon danger-text" data-o="del" title="刪除">✕</button></td>`);
        ops.onclick = async (e) => {
          const o = e.target.dataset.o; if (!o) return;
          if (o === 'up' && ri > 0) rows.splice(ri - 1, 0, rows.splice(ri, 1)[0]);
          else if (o === 'down' && ri < rows.length - 1) rows.splice(ri + 1, 0, rows.splice(ri, 1)[0]);
          else if (o === 'ins') rows.splice(ri + 1, 0, cs.map((_, ci) => (tab.style === 'grouped' && ci === 0 ? r[0] : '')));
          else if (o === 'del') { if (!(await confirmBox('刪除這一列？'))) return; rows.splice(ri, 1); }
          else return;
          changed(); paint();
        };
        tr.appendChild(ops); tb.appendChild(tr);
      });
      wrap.innerHTML = ''; wrap.appendChild(t);
      requestAnimationFrame(() => wrap.querySelectorAll('textarea.grow').forEach((x) => x.dispatchEvent(new Event('fit'))));
    };
    w.querySelector('.seg').onclick = (e) => { if (e.target.dataset.l) { lng = e.target.dataset.l; paint(); } };
    $('input[type=search]', w).oninput = (e) => { filter = e.target.value.trim().toLowerCase(); paint(); };
    $('.tbl-tools', w).addEventListener('click', async (e) => {
      const tt = e.target.dataset.t; if (!tt) return;
      const rows = tab.rows[lng] = tab.rows[lng] || [];
      const blank = () => cols().map((_, ci) => (tab.style === 'grouped' && ci === 0 ? String(new Date().getFullYear()) : ''));
      if (tt === 'addTop') rows.unshift(blank());
      if (tt === 'addEnd') rows.push(blank());
      if (tt === 'copy') { if (rows.length && !(await confirmBox('英文已有資料，要用中文內容覆蓋嗎？'))) return; tab.rows.en = JSON.parse(JSON.stringify(tab.rows.zh || [])); }
      if (tt === 'paste') {
        const body = await dialog('批次貼上', `<p class="hint">每行一筆。若有多個欄位，請用 Tab 分隔（可直接從 Excel 複製貼上）。目前欄位：${esc(cols().join(' ｜ '))}</p>
          <textarea id="paste-box" rows="10" style="width:100%"></textarea>
          <label><input type="radio" name="pos" value="top" checked> 加到最上面</label>　<label><input type="radio" name="pos" value="end"> 加到最下面</label>`, '加入');
        if (!body) return;
        const lines = $('#paste-box', body).value.split('\n').map((s) => s.trim()).filter(Boolean).map((l) => l.split('\t'));
        const top = $('input[name=pos]:checked', body).value === 'top';
        if (top) rows.unshift(...lines); else rows.push(...lines);
        toast(`已加入 ${lines.length} 筆`);
      }
      changed(); paint();
    });
    paint();
    return w;
  }

  /* ================= 各區塊 ================= */
  const S = {};

  S.site = {
    label: '網站基本資料', render(el) {
      const s = C.site;
      el.append(
        h('<p class="intro">網站名稱、首頁介紹文字、聯絡資訊與頁尾。</p>'),
        biInput(s, 'title', '實驗室名稱'),
        biInput(s, 'subtitle', '副標題（系所）'),
        imageInput(s, 'logo', 'Logo', { max: 400, folder: 'site', keepPng: true }),
        biInput(s, 'intro', '首頁介紹文字（選填，會顯示在輪播下方）', { multiline: true, rows: 4 }),
        h('<h3>聯絡資訊</h3>'),
        biInput(s, 'address', '地址'),
        field('電話', textInput(s, 'phone')),
        field('傳真', textInput(s, 'fax')),
        field('聯絡信箱', textInput(s, 'email')),
        biInput(s, 'contactPerson', '聯絡人（顯示在信箱旁）'),
        field('Google 地圖搜尋字（聯絡頁地圖，留空則不顯示）', textInput(s, 'mapQuery')),
        field('Facebook 粉專網址', textInput(s, 'facebook')),
        h('<h3>頁尾</h3>'),
        biInput(s, 'copyright', '版權單位名稱')
      );
    }
  };

  S.pages = {
    label: '頁面與選單', render(el) {
      el.append(h('<p class="intro">調整上方選單的順序、名稱，或暫時隱藏整個頁面。</p>'),
        listEditor(C.pages, {
          summary: (p) => `<b>${esc(p.label.zh)}</b> <span class="muted">${esc(p.label.en)}</span>`,
          render: (p, b, re) => b.append(biInput(p, 'label', '選單名稱', { onInput: re })),
          deletable: false, open: false
        }));
    }
  };

  S.slides = {
    label: '首頁輪播', render(el) {
      el.append(h('<p class="intro">首頁大圖輪播，依順序播放。點選項目展開編輯，可拖曳 ⋮⋮ 排序。</p>'),
        listEditor(C.slides, {
          summary: (s) => `<img class="mini" src="${esc(Lab.img(s.img))}" alt=""> ${esc(s.caption.zh || s.img.split('/').pop())}`,
          render: (s, b, re) => b.append(imageInput(s, 'img', '照片', { max: 1800, folder: 'slideshow' }), biInput(s, 'caption', '說明文字（選填）', { onInput: re })),
          create: () => ({ id: newId('s'), img: '', caption: bi(), hidden: false }),
          addLabel: '新增輪播照片', addTop: true
        }));
    }
  };

  function photoGroupSection(key, capKey, capLabel, folder, intro, itemNoun) {
    return {
      render(el) {
        el.append(h(`<p class="intro">${intro}</p>`), listEditor(C[key], {
          summary: (g) => `<b>${esc(g.name.zh)}</b> <span class="muted">${esc(g.name.en)}</span> <span class="count">${(g.items || []).length} 張</span>`,
          render: (g, b, re) => {
            g.items = g.items || [];
            b.append(
              biInput(g, 'name', '名稱', { onInput: re }),
              biInput(g, 'desc', '說明', { multiline: true }),
              imageInput(g, 'cover', '代表照片', { max: 1400, folder }),
              listEditor(g.items, {
                title: itemNoun,
                summary: (it) => `<img class="mini" src="${esc(Lab.img(it.img))}" alt=""> ${esc(it[capKey].zh)} <span class="muted">${esc(it[capKey].en)}</span>`,
                render: (it, bb, re2) => bb.append(imageInput(it, 'img', '照片', { max: 1400, folder }), biInput(it, capKey, capLabel, { onInput: re2 })),
                create: () => ({ id: newId('i'), img: '', [capKey]: bi() }), addLabel: '新增' + itemNoun, hideable: false
              })
            );
          },
          create: () => ({ id: newId('g'), name: bi('新分類'), desc: bi(), cover: '', items: [], hidden: false }),
          addLabel: '新增分類'
        }));
      }
    };
  }
  S.facility = Object.assign({ label: '實驗室設備' }, photoGroupSection('facility', 'name', '器材名稱', 'facility', '每一間實驗室一個項目，展開後可編輯說明與器材照片。', '器材'));
  S.gallery = Object.assign({ label: '研究照片' }, photoGroupSection('gallery', 'caption', '照片說明', 'gallery', '研究照片依主題分類。', '照片'));

  S.research = {
    label: '研究內容', render(el) {
      el.append(h('<p class="intro">每個研究主題一頁。內文可用工具列設定粗體、小標題、插入圖片。英文內文沒填時，英文網站會顯示中文內文。</p>'),
        listEditor(C.research, {
          summary: (r) => `<b>${esc(r.title.zh || '（無中文標題）')}</b> <span class="muted">${esc(r.title.en)}</span>${r.note ? ` <em class="badge info">${esc(r.note)}</em>` : ''}`,
          render: (r, b, re) => {
            r.body = r.body || bi();
            b.append(biInput(r, 'title', '標題', { onInput: re }), richInput(r.body, 'zh', '內文（中文）'), richInput(r.body, 'en', '內文（English）'));
          },
          create: () => ({ id: newId('r'), title: bi('新研究主題'), body: bi(), hidden: false }),
          addLabel: '新增研究主題', addTop: true
        }));
    }
  };

  S.professor = {
    label: '指導教授', render(el) {
      const P = C.professor;
      el.append(
        h('<p class="intro">教授個人資料。下方每個分頁（學經歷、論文…）都可新增、刪除、排序，也可以新增自訂分頁。</p>'),
        biInput(P, 'name', '姓名與職稱'),
        field('英文姓名（中文網頁顯示在姓名下方）', textInput(P, 'nameEn')),
        imageInput(P, 'photo', '照片', { max: 700, folder: 'members' }),
        linesInput(P, 'titles', '職稱／學會職務'),
        linesInput(P, 'interests', '研究領域'),
        listEditor(P.tabs, {
          title: '資料分頁',
          summary: (t) => `<b>${esc(t.label.zh)}</b> <span class="muted">${esc(t.label.en)}</span> <span class="count">${(t.rows.zh || []).length} 筆</span>`,
          render: (t, b, re) => {
            const sel = h(`<select><option value="table">表格</option><option value="numbered">編號清單</option><option value="grouped">依年份分組清單</option></select>`);
            sel.value = t.style || 'table';
            sel.onchange = () => { t.style = sel.value; changed(); };
            b.append(biInput(t, 'label', '分頁名稱', { onInput: re }), field('顯示方式', sel), biInput(t, 'note', '附註（選填，顯示在列表上方）'), tableEditor(t));
          },
          create: () => ({ id: newId('t'), label: bi('新分頁', 'New Tab'), style: 'numbered', columns: { zh: ['內容'], en: ['Item'] }, rows: { zh: [], en: [] }, hidden: false }),
          addLabel: '新增分頁'
        })
      );
    }
  };

  S.members = {
    label: '實驗室成員', render(el) {
      el.append(h('<p class="intro">目前在學成員。學生畢業時按「畢業 →」，填入級別與論文題目，就會自動移到「畢業校友」。沒有成員的組別在網站上不會顯示。</p>'));
      const groupsEd = listEditor(C.members, {
        summary: (g) => `<b>${esc(g.label.zh)}</b> <span class="muted">${esc(g.label.en)}</span> <span class="count">${g.people.length} 人</span>`,
        open: true,
        render: (g, b, re) => {
          const peopleEd = listEditor(g.people, {
            title: '成員',
            summary: (p) => `<img class="mini round" src="${esc(Lab.img(p.photo))}" alt=""> <b>${esc(p.name.zh)}</b> <span class="muted">${esc(p.name.en)}</span> <span class="muted">${esc(p.email)}</span>${!p.name.en ? ' <em class="badge warn">缺英文名</em>' : ''}`,
            render: (p, bb, re2) => {
              const move = h(`<select><option value="">— 移到其他組別 —</option>${C.members.filter((x) => x !== g).map((x) => `<option value="${x.id}">${esc(x.label.zh)}</option>`).join('')}</select>`);
              move.onchange = () => {
                const to = C.members.find((x) => x.id === move.value); if (!to) return;
                g.people.splice(g.people.indexOf(p), 1); to.people.push(p); changed(); groupsEd.repaint(); toast(`已移到「${to.label.zh}」`);
              };
              bb.append(biInput(p, 'name', '姓名', { onInput: re2 }), field('信箱', textInput(p, 'email', { onInput: re2 })),
                imageInput(p, 'photo', '照片', { max: 600, folder: 'members' }), biInput(p, 'note', '備註（選填，例如：碩二、研究主題）'), field('組別', move));
            },
            extraActions: (p, i, ops) => {
              const btn = h('<button type="button" class="icon grad" title="畢業，移到校友">畢業 →</button>');
              btn.onclick = (e) => { e.stopPropagation(); graduate(g, p); };
              ops.prepend(btn);
            },
            create: () => ({ id: newId('p'), name: bi(), email: '', photo: '', note: bi(), hidden: false }),
            addLabel: '新增成員'
          });
          b.append(biInput(g, 'label', '組別名稱', { onInput: re }), peopleEd);
        },
        create: () => ({ id: newId('mg'), label: bi('新組別'), people: [] }), addLabel: '新增組別', hideable: false
      });
      el.append(groupsEd);
    }
  };

  async function graduate(group, p) {
    const isPhd = /博士|ph\.?d/i.test(group.label.zh + group.label.en);
    const rocYear = new Date().getFullYear() - 1911 - (new Date().getMonth() < 7 ? 1 : 0);
    const guessYear = (() => { const m = /^[rd](\d{2})/i.exec(p.email || ''); return m ? String(+m[1] + 100) : String(rocYear); })();
    const body = await dialog(`${p.name.zh} 畢業`, `
      <label class="field"><span class="lbl">放到</span><select id="g-to">${C.alumni.map((a) => `<option value="${a.id}" ${(isPhd ? a.id === 'phd' : a.id === 'ms') ? 'selected' : ''}>${esc(a.label.zh)}</option>`).join('')}</select></label>
      <label class="field"><span class="lbl">級別（入學學年度，例：113）</span><input id="g-year" value="${esc(guessYear)}"></label>
      <label class="field"><span class="lbl">論文題目（中文）</span><textarea id="g-tz" rows="2"></textarea></label>
      <label class="field"><span class="lbl">論文題目（English）</span><textarea id="g-te" rows="2"></textarea></label>
      <label class="field"><span class="lbl">聯絡信箱（可改成畢業後的信箱）</span><input id="g-mail" value="${esc(p.email)}"></label>`, '移到校友');
    if (!body) return;
    const to = C.alumni.find((a) => a.id === $('#g-to', body).value);
    const rec = { id: newId('a'), year: $('#g-year', body).value.trim(), name: bi(p.name.zh, p.name.en), thesis: bi($('#g-tz', body).value.trim(), $('#g-te', body).value.trim()), email: $('#g-mail', body).value.trim() };
    const idx = to.people.findIndex((x) => +x.year <= +rec.year);
    to.people.splice(idx < 0 ? to.people.length : idx, 0, rec);
    group.people.splice(group.people.indexOf(p), 1);
    changed(); open('members'); toast(`${p.name.zh} 已移到「${to.label.zh}」`);
  }

  S.alumni = {
    label: '畢業校友', render(el) {
      el.append(h('<p class="intro">畢業校友名單。紅框代表英文欄位還沒填（英文網站會顯示中文）。</p>'));
      C.alumni.forEach((g) => {
        const sec = h(`<section class="alumni-ed"><div class="row-between"><h3>${esc(g.label.zh)}（${g.people.length} 人）</h3>
          <span><input type="search" class="small" placeholder="篩選…"> <button type="button" class="ghost small" data-a="sort">依級別排序</button> <button type="button" class="ghost small" data-a="add">＋ 新增</button></span></div>
          <div class="tbl-wrap"><table class="ed-table"><thead><tr><th>級別</th><th>姓名</th><th>Name</th><th>論文題目</th><th>Thesis</th><th>信箱</th><th></th></tr></thead><tbody></tbody></table></div></section>`);
        const tb = $('tbody', sec);
        let filter = '';
        const paint = () => {
          tb.innerHTML = '';
          g.people.forEach((p, i) => {
            if (filter && !JSON.stringify(p).toLowerCase().includes(filter)) return;
            const tr = document.createElement('tr');
            const cell = (obj, key, cls) => {
              const td = document.createElement('td'); const ta = document.createElement('textarea'); ta.rows = 1; ta.value = obj[key] || '';
              if (cls) ta.className = cls;
              const mark = () => ta.classList.toggle('missing', key === 'en' && !obj.en && !!obj.zh);
              ta.oninput = () => { obj[key] = ta.value; mark(); changed(); }; mark(); autoGrow(ta); td.appendChild(ta); return td;
            };
            tr.append(cell(p, 'year', 'yr'), cell(p.name, 'zh'), cell(p.name, 'en'), cell(p.thesis, 'zh'), cell(p.thesis, 'en'), cell(p, 'email'));
            const ops = h(`<td class="ops-col"><button type="button" class="icon" data-o="up">↑</button><button type="button" class="icon" data-o="down">↓</button><button type="button" class="icon danger-text" data-o="del">✕</button></td>`);
            ops.onclick = async (e) => {
              const o = e.target.dataset.o; if (!o) return;
              if (o === 'up' && i > 0) g.people.splice(i - 1, 0, g.people.splice(i, 1)[0]);
              else if (o === 'down' && i < g.people.length - 1) g.people.splice(i + 1, 0, g.people.splice(i, 1)[0]);
              else if (o === 'del') { if (!(await confirmBox(`刪除校友「${esc(p.name.zh)}」？`))) return; g.people.splice(i, 1); }
              else return;
              changed(); paint();
            };
            tr.appendChild(ops); tb.appendChild(tr);
          });
          requestAnimationFrame(() => tb.querySelectorAll('textarea.grow').forEach((x) => x.dispatchEvent(new Event('fit'))));
        };
        $('input[type=search]', sec).oninput = (e) => { filter = e.target.value.trim().toLowerCase(); paint(); };
        sec.addEventListener('click', (e) => {
          const a = e.target.dataset.a;
          if (a === 'sort') { g.people.sort((x, y) => (+y.year || 0) - (+x.year || 0)); changed(); paint(); toast('已依級別由新到舊排序'); }
          if (a === 'add') { g.people.unshift({ id: newId('a'), year: '', name: bi(), thesis: bi(), email: '' }); changed(); paint(); }
        });
        paint();
        el.appendChild(sec);
      });
    }
  };

  S.resources = {
    label: '資源連結', render(el) {
      el.append(h('<p class="intro">合作單位、學會、廠商等外部連結。Facebook 粉專網址在「網站基本資料」設定。</p>'),
        listEditor(C.resources, {
          summary: (g) => `<b>${esc(g.label.zh)}</b> <span class="muted">${esc(g.label.en)}</span> <span class="count">${g.links.length} 個連結</span>`,
          render: (g, b, re) => b.append(biInput(g, 'label', '分類名稱', { onInput: re }), listEditor(g.links, {
            title: '連結',
            summary: (l) => `${esc(l.name.zh)} <span class="muted">${esc(l.url)}</span>`,
            render: (l, bb, re2) => bb.append(biInput(l, 'name', '名稱', { onInput: re2 }), field('網址', textInput(l, 'url', { placeholder: 'https://', onInput: re2 }))),
            create: () => ({ id: newId('l'), name: bi(), url: 'https://' }), addLabel: '新增連結'
          })),
          create: () => ({ id: newId('rg'), label: bi('新分類'), links: [], hidden: false }), addLabel: '新增分類'
        }));
    }
  };

  /* 待填欄位檢查 */
  function todoList() {
    const out = [];
    const miss = (sec, where, o) => { if (o && o.zh && !String(o.en || '').trim()) out.push({ sec, where, what: '缺英文' }); };
    const s = C.site;
    ['title', 'subtitle', 'address', 'contactPerson', 'copyright'].forEach((k) => miss('site', '網站基本資料 › ' + k, s[k]));
    if (!s.intro || (!s.intro.zh && !s.intro.en)) out.push({ sec: 'site', where: '網站基本資料 › 首頁介紹文字', what: '尚未填寫（選填）' });
    if (!s.email) out.push({ sec: 'site', where: '網站基本資料 › 聯絡信箱', what: '尚未填寫' });
    C.slides.forEach((x, i) => { if (!x.caption.zh) out.push({ sec: 'slides', where: `首頁輪播 › 第 ${i + 1} 張（${x.img.split('/').pop()}）`, what: '沒有說明文字（選填）' }); });
    C.facility.forEach((f) => { miss('facility', `實驗室設備 › ${f.name.zh} › 名稱`, f.name); miss('facility', `實驗室設備 › ${f.name.zh} › 說明`, f.desc); f.items.forEach((it) => miss('facility', `實驗室設備 › ${f.name.zh} › ${it.name.zh}`, it.name)); });
    C.gallery.forEach((g) => { miss('gallery', `研究照片 › ${g.name.zh} › 名稱`, g.name); miss('gallery', `研究照片 › ${g.name.zh} › 說明`, g.desc); g.items.forEach((it) => miss('gallery', `研究照片 › ${g.name.zh} › ${it.caption.zh}`, it.caption)); });
    C.research.filter((r) => !r.hidden).forEach((r) => { miss('research', `研究內容 › ${r.title.zh} › 標題`, r.title); if (r.body.zh && !r.body.en) out.push({ sec: 'research', where: `研究內容 › ${r.title.zh} › 內文`, what: '缺英文' }); });
    C.professor.tabs.forEach((t) => { if ((t.rows.zh || []).length && !(t.rows.en || []).length && !['journals', 'conferences'].includes(t.id)) out.push({ sec: 'professor', where: `指導教授 › ${t.label.zh}`, what: '英文沒有資料（目前顯示中文）' }); });
    C.members.forEach((g) => g.people.forEach((p) => { miss('members', `實驗室成員 › ${p.name.zh} › 姓名`, p.name); if (!p.photo) out.push({ sec: 'members', where: `實驗室成員 › ${p.name.zh}`, what: '沒有照片' }); }));
    C.alumni.forEach((g) => g.people.forEach((p) => { miss('alumni', `${g.label.zh} › ${p.year} ${p.name.zh} › 姓名`, p.name); miss('alumni', `${g.label.zh} › ${p.year} ${p.name.zh} › 論文題目`, p.thesis); }));
    C.resources.forEach((g) => g.links.forEach((l) => miss('resources', `資源連結 › ${l.name.zh}`, l.name)));
    return out;
  }
  S.todo = {
    label: '待填欄位檢查', render(el) {
      const list = todoList();
      const by = {};
      list.forEach((x) => (by[x.sec] = by[x.sec] || []).push(x));
      el.append(h(`<p class="intro">自動列出還沒填的欄位（主要是英文翻譯）。英文沒填時，英文網站會先顯示中文，所以不會出現空白。共 <b>${list.length}</b> 項。</p>`));
      Object.keys(by).forEach((sec) => {
        const box = h(`<section class="todo"><h3><a href="#" data-go="${sec}">${esc(S[sec].label)}</a>（${by[sec].length}）</h3><ul></ul></section>`);
        by[sec].forEach((x) => $('ul', box).appendChild(h(`<li>${esc(x.where)}　<em>${esc(x.what)}</em></li>`)));
        el.appendChild(box);
      });
      el.onclick = (e) => { if (e.target.dataset.go) { e.preventDefault(); open(e.target.dataset.go); } };
    }
  };

  S.github = {
    label: '發佈設定', render(el) {
      const g = ghConf();
      const form = h(`<div>
        <p class="intro">網站放在 GitHub Pages。設定一次後，按右上角「發佈到網站」就會把修改存到 GitHub，約 1 分鐘後網站自動更新（HTTPS 憑證由 GitHub 自動續期，不用再手動更新）。<br>這些設定只存在這台電腦的瀏覽器裡，不會出現在網站上。</p>
        <label class="field"><span class="lbl">GitHub 帳號或組織名稱 (owner)</span><input id="gh-owner" placeholder="例如 ntubme603"></label>
        <label class="field"><span class="lbl">Repository 名稱</span><input id="gh-repo" placeholder="例如 lab-website"></label>
        <label class="field"><span class="lbl">分支 (branch)</span><input id="gh-branch" placeholder="main"></label>
        <label class="field"><span class="lbl">網站檔案所在資料夾（repo 根目錄就留空）</span><input id="gh-dir" placeholder=""></label>
        <label class="field"><span class="lbl">Personal Access Token</span><input id="gh-token" type="password" autocomplete="off" placeholder="github_pat_…">
          <small class="hint">請到 GitHub → Settings → Developer settings → Fine-grained tokens 建立，只授權這個 repository，權限 Contents 設為 Read and write。</small></label>
        <p><button type="button" class="primary" id="gh-save">儲存並測試連線</button>　<button type="button" class="ghost danger-text" id="gh-clear">清除這台電腦的設定</button></p>
        <div id="gh-result" class="hint"></div></div>`);
      $('#gh-owner', form).value = g.owner || ''; $('#gh-repo', form).value = g.repo || '';
      $('#gh-branch', form).value = g.branch || 'main'; $('#gh-dir', form).value = g.dir || ''; $('#gh-token', form).value = g.token || '';
      $('#gh-save', form).onclick = async () => {
        const conf = { owner: $('#gh-owner', form).value.trim(), repo: $('#gh-repo', form).value.trim(), branch: $('#gh-branch', form).value.trim() || 'main', dir: $('#gh-dir', form).value.trim().replace(/^\/|\/$/g, ''), token: $('#gh-token', form).value.trim() };
        localStorage.setItem(GH_KEY, JSON.stringify(conf));
        $('#gh-result', form).textContent = '測試中…';
        try {
          const r = await gh(`/repos/${conf.owner}/${conf.repo}`);
          if (!r.permissions || !r.permissions.push) throw new Error('連得上，但這個 token 沒有寫入權限');
          $('#gh-result', form).innerHTML = `<span class="ok">✓ 連線成功：${esc(r.full_name)}</span>`;
          updateStatus();
        } catch (e) { $('#gh-result', form).innerHTML = `<span class="warn">✕ ${esc(e.message)}</span>`; }
      };
      $('#gh-clear', form).onclick = () => { localStorage.removeItem(GH_KEY); open('github'); updateStatus(); };
      el.appendChild(form);
    }
  };

  const ORDER = ['site', 'pages', 'slides', 'facility', 'gallery', 'research', 'professor', 'members', 'alumni', 'resources', 'todo', 'github'];

  function open(key) {
    current = key;
    $('#sidenav').innerHTML = ORDER.map((k) => `<a href="#${k}" class="${k === key ? 'active' : ''} ${k === 'todo' ? 'sep' : ''}">${esc(S[k].label)}${k === 'todo' ? ` <span class="pill">${todoList().length}</span>` : ''}</a>`).join('');
    const ed = $('#editor');
    ed.innerHTML = `<h2>${esc(S[key].label)}</h2>`;
    ed.onclick = null;
    S[key].render(ed);
    ed.scrollTop = 0;
  }
  window.addEventListener('hashchange', () => { const k = location.hash.slice(1); if (S[k] && k !== current) open(k); });

  /* ================= GitHub ================= */
  async function gh(path, opts = {}) {
    const g = ghConf();
    const res = await fetch('https://api.github.com' + path, {
      ...opts,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${g.token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) }
    });
    if (!res.ok) {
      let msg = res.status + '';
      try { msg += ' ' + (await res.json()).message; } catch (e) {}
      if (res.status === 401) msg = 'Token 無效或已過期（401）';
      if (res.status === 404) msg = '找不到 repository 或沒有權限（404）';
      throw new Error(msg);
    }
    return res.status === 204 ? null : res.json();
  }
  const repoPath = (p) => { const d = ghConf().dir; return d ? `${d}/${p}` : p; };
  const b64utf8 = (str) => { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); };

  async function headSha() {
    const g = ghConf();
    const ref = await gh(`/repos/${g.owner}/${g.repo}/git/ref/heads/${g.branch || 'main'}`);
    return ref.object.sha;
  }

  async function loadRemote() {
    const g = ghConf();
    remoteSha = await headSha();
    // raw 格式可讀取超過 1MB 的檔案，回傳內容本身就是 JSON
    return gh(`/repos/${g.owner}/${g.repo}/contents/${repoPath('content.json')}?ref=${remoteSha}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
  }

  async function saveLocal() {
    const btn = $('#btn-publish'); btn.disabled = true; btn.textContent = '儲存中…';
    try {
      C.updated = new Date().toISOString().slice(0, 10);
      const used = usedPaths();
      const files = {}; Object.entries(pending).forEach(([p, d]) => { if (used.has(p)) files[p] = d; });
      const res = await fetch('/__save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: C, files }) });
      const r = await res.json();
      if (!r.ok) throw new Error(r.error || res.status);
      LOCAL.gitPending = r.gitPending;
      pending = {}; Lab.pending = pending; dirty = false;
      saveDraft(); updateStatus(); open(current);
      toast('✓ 已存到電腦的 site 資料夾。要更新線上網站，請雙擊「上傳到GitHub.command」。', 7000);
    } catch (e) {
      toast('儲存失敗：' + e.message, 8000);
    } finally { btn.disabled = false; btn.textContent = '儲存到本機'; }
  }

  async function publish() {
    if (LOCAL) return saveLocal();
    if (!ghReady()) {
      const ok = await confirmBox('尚未設定 GitHub，無法直接發佈。<br>要改為「下載 content.json 與新圖片」，再手動上傳嗎？');
      if (ok) downloadAll(); else open('github');
      return;
    }
    const body = await dialog('發佈到網站', `<p>將把目前的修改${Object.keys(pending).length ? `與 ${Object.keys(pending).length} 張新圖片` : ''}上傳到 GitHub，約 1 分鐘後網站更新。</p>
      <label class="field"><span class="lbl">這次修改的說明（選填）</span><input id="pub-msg" placeholder="例如：新增 115 級新生"></label>`, '發佈');
    if (!body) return;
    const msg = $('#pub-msg', body).value.trim() || '從後台更新網站內容';
    const g = ghConf();
    const btn = $('#btn-publish'); btn.disabled = true; btn.textContent = '發佈中…';
    try {
      const head = await headSha();
      if (remoteSha && head !== remoteSha) {
        const go = await confirmBox('GitHub 上的網站在你載入之後有被別人（或另一台電腦）更新過。<br>繼續發佈會用你目前的版本覆蓋 content.json，確定繼續？');
        if (!go) return;
      }
      const commit = await gh(`/repos/${g.owner}/${g.repo}/git/commits/${head}`);
      C.updated = new Date().toISOString().slice(0, 10);
      const tree = [];
      for (const [path, dataUrl] of Object.entries(pending)) {
        if (!usedPaths().has(path)) continue;
        const blob = await gh(`/repos/${g.owner}/${g.repo}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: dataUrl.split(',')[1], encoding: 'base64' }) });
        tree.push({ path: repoPath(path), mode: '100644', type: 'blob', sha: blob.sha });
      }
      const jblob = await gh(`/repos/${g.owner}/${g.repo}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: b64utf8(JSON.stringify(C, null, 2)), encoding: 'base64' }) });
      tree.push({ path: repoPath('content.json'), mode: '100644', type: 'blob', sha: jblob.sha });
      const newTree = await gh(`/repos/${g.owner}/${g.repo}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree }) });
      const newCommit = await gh(`/repos/${g.owner}/${g.repo}/git/commits`, { method: 'POST', body: JSON.stringify({ message: msg, tree: newTree.sha, parents: [head] }) });
      await gh(`/repos/${g.owner}/${g.repo}/git/refs/heads/${g.branch || 'main'}`, { method: 'PATCH', body: JSON.stringify({ sha: newCommit.sha }) });
      remoteSha = newCommit.sha; pending = {}; Lab.pending = pending; dirty = false;
      saveDraft(); updateStatus(); open(current);
      toast('✓ 已發佈！約 1 分鐘後網站會更新。', 5000);
    } catch (e) {
      toast('發佈失敗：' + e.message, 8000);
    } finally { btn.disabled = false; btn.textContent = '發佈到網站'; }
  }

  function usedPaths() {
    const s = JSON.stringify(C); const set = new Set();
    Object.keys(pending).forEach((p) => { if (s.includes(p)) set.add(p); });
    return set;
  }

  function download(name, href) { const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function downloadJson() {
    const blob = new Blob([JSON.stringify(C, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); download('content.json', url); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function downloadAll() {
    downloadJson();
    const used = usedPaths();
    Object.entries(pending).forEach(([p, d]) => { if (used.has(p)) download(p.split('/').pop(), d); });
    if (used.size) toast(`已下載 content.json 與 ${used.size} 張圖片。請把圖片放到網站的對應資料夾（${[...used].map((p) => p.replace(/[^/]+$/, '')).filter((v, i, a) => a.indexOf(v) === i).join('、')}）。`, 9000);
  }

  /* ================= 啟動 ================= */
  async function boot() {
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(Lab.DRAFT_KEY) || 'null'); } catch (e) {}
    let fresh;
    try {
      const r = await fetch('/__local', { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); if (j.ok) LOCAL = j; }
    } catch (e) {}
    if (LOCAL) {
      $('#btn-publish').textContent = '儲存到本機';
      $('#btn-publish').title = '把修改存回電腦的 site 資料夾';
      $('#btn-revert').title = '放棄所有尚未儲存的修改';
    }
    try {
      fresh = (ghReady() && !LOCAL) ? await loadRemote() : await (await fetch('content.json?v=' + Date.now(), { cache: 'no-store' })).json();
    } catch (e) {
      if (draft && draft.content) { fresh = null; toast('無法讀取網站最新內容（' + e.message + '），先使用這台電腦上的草稿。', 7000); }
      else { $('#editor').innerHTML = `<h2>載入失敗</h2><p>${esc(e.message)}</p><p>請用「本機預覽.command」開啟，或到「發佈設定」檢查 GitHub 設定。</p>`; S.github.render($('#editor')); return; }
    }
    if (draft && draft.content && draft.dirty) {
      const use = !fresh || await confirmBox(`這台電腦上有 ${new Date(draft.savedAt).toLocaleString()} 尚未發佈的草稿，要繼續編輯草稿嗎？<br><small>選「取消」會捨棄草稿，改載入網站目前的內容。</small>`);
      if (use) { C = draft.content; pending = draft.pending || {}; remoteSha = draft.remoteSha || remoteSha; dirty = true; }
      else C = fresh;
    } else C = fresh;
    Lab.pending = pending;
    if (!dirty) saveDraft();
    updateStatus();
    const k = location.hash.slice(1);
    open(S[k] ? k : 'site');
  }

  $('#btn-preview').onclick = () => { saveDraft(); window.open('index.html?preview=1#/home', 'lab603-preview'); };
  $('#btn-download').onclick = downloadJson;
  $('#btn-publish').onclick = publish;
  $('#btn-revert').onclick = async () => {
    if (!dirty) { toast('目前沒有未發佈的修改'); return; }
    if (!(await confirmBox('確定放棄所有尚未發佈的修改？此動作無法復原。'))) return;
    localStorage.removeItem(Lab.DRAFT_KEY); pending = {}; dirty = false; location.reload();
  };
  window.addEventListener('beforeunload', (e) => { if (dirty) { saveDraft(); } });

  boot();
})();
