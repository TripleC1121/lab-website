/* 對外網站：依 content.json 產生所有頁面 */
(function () {
  const { esc, t } = Lab;
  let C = null;            // content
  let slideTimer = null;

  const UI = {
    professor: { zh: '指導教授', en: 'Advisor' },
    current: { zh: '實驗室成員', en: 'Current Members' },
    alumni: { zh: '畢業校友', en: 'Alumni' },
    interests: { zh: '研究領域', en: 'Research Interests' },
    profile: { zh: '個人簡介', en: 'Profile' },
    equipment: { zh: '實驗室器材', en: 'Equipment' },
    photos: { zh: '研究照片', en: 'Photos' },
    year: { zh: '級', en: 'Class' },
    name: { zh: '姓名', en: 'Name' },
    thesis: { zh: '研究題目', en: 'Thesis' },
    email: { zh: '信箱', en: 'E-mail' },
    search: { zh: '搜尋姓名或題目…', en: 'Search name or thesis…' },
    address: { zh: '地址', en: 'Address' },
    tel: { zh: '電話', en: 'Tel' },
    fax: { zh: '傳真', en: 'Fax' },
    contact: { zh: '聯絡人', en: 'Contact' },
    more: { zh: '了解更多', en: 'Learn more' },
    facebook: { zh: '實驗室 Facebook 粉絲專頁', en: 'Lab Facebook page' },
    researchHighlights: { zh: '研究主題', en: 'Research Topics' },
    notFound: { zh: '找不到這個頁面', en: 'Page not found' },
    updated: { zh: '最後更新', en: 'Last updated' }
  };
  const u = (k) => t(UI[k]);

  /* ---------- 共用元件 ---------- */
  function sideLayout(items, activeId, baseRoute, bodyHtml) {
    const nav = items.map((it) =>
      `<a href="#/${baseRoute}/${it.id}" class="${it.id === activeId ? 'active' : ''}">${esc(it.label)}</a>`).join('');
    return `<div class="side-layout"><aside class="side-nav">${nav}</aside><div class="side-body">${bodyHtml}</div></div>`;
  }
  const pageHead = (title, sub) =>
    `<section class="page-head"><div class="wrap"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div></section>`;
  const visible = (arr) => (arr || []).filter((x) => !x.hidden);
  const pageLabel = (id) => t((C.pages.find((p) => p.id === id) || {}).label);

  function photoGrid(items, capKey) {
    return `<div class="photo-grid">${items.filter((i) => i.img).map((it, i) => `
      <figure class="photo" data-lb="${i}">
        <div class="photo-frame"><img loading="lazy" src="${esc(Lab.img(it.img))}" alt="${esc(t(it[capKey]))}"></div>
        <figcaption>${esc(t(it[capKey]))}</figcaption>
      </figure>`).join('')}</div>`;
  }

  /* ---------- 頁面 ---------- */
  const pages = {
    home() {
      const slides = visible(C.slides);
      const intro = t(C.site.intro);
      const research = visible(C.research).filter((r) => t(r.title)).slice(0, 6);
      const cards = C.pages.filter((p) => !p.hidden && p.id !== 'home');
      return `
        <section class="hero">
          <div class="slides">${slides.map((s, i) => `
            <figure class="slide ${i === 0 ? 'on' : ''}">
              <img src="${esc(Lab.img(s.img))}" alt="${esc(t(s.caption))}" ${i ? 'loading="lazy"' : ''}>
              ${t(s.caption) ? `<figcaption>${esc(t(s.caption))}</figcaption>` : ''}
            </figure>`).join('')}
          </div>
          ${slides.length > 1 ? `<button class="sl-prev" aria-label="prev">‹</button><button class="sl-next" aria-label="next">›</button>
          <div class="dots">${slides.map((_, i) => `<button class="${i ? '' : 'on'}" data-i="${i}" aria-label="${i + 1}"></button>`).join('')}</div>` : ''}
        </section>
        <section class="wrap home-intro">
          <h2>${esc(t(C.site.title))}</h2>
          <p class="muted">${esc(t(C.site.subtitle))}</p>
          ${intro ? `<div class="prose">${Lab.safeHtml(intro.replace(/\n/g, '<br>'))}</div>` : ''}
        </section>
        ${research.length ? `<section class="wrap">
          <h3 class="section-title">${u('researchHighlights')}</h3>
          <div class="topic-grid">${research.map((r) => `<a class="topic" href="#/research/${r.id}"><span>${esc(t(r.title))}</span><em>${u('more')} →</em></a>`).join('')}</div>
        </section>` : ''}
        <section class="wrap quick-links">${cards.map((p) => `<a href="#/${p.id}">${esc(t(p.label))}</a>`).join('')}</section>`;
    },

    facility(sub) {
      const labs = visible(C.facility);
      if (!labs.length) return pageHead(pageLabel('facility'));
      const lab = labs.find((l) => l.id === sub) || labs[0];
      const body = `
        <div class="intro-card">
          <div><h2>${esc(t(lab.name))}</h2><p>${esc(t(lab.desc))}</p></div>
          ${lab.cover ? `<img src="${esc(Lab.img(lab.cover))}" alt="">` : ''}
        </div>
        ${lab.items && lab.items.length ? `<h3 class="section-title">${u('equipment')}</h3>${photoGrid(lab.items, 'name')}` : ''}`;
      return pageHead(pageLabel('facility')) + `<div class="wrap">${sideLayout(labs.map((l) => ({ id: l.id, label: t(l.name) })), lab.id, 'facility', body)}</div>`;
    },

    gallery(sub) {
      const cats = visible(C.gallery);
      if (!cats.length) return pageHead(pageLabel('gallery'));
      const cat = cats.find((l) => l.id === sub) || cats[0];
      const body = `
        <div class="intro-card">
          <div><h2>${esc(t(cat.name))}</h2><p>${esc(t(cat.desc))}</p></div>
          ${cat.cover ? `<img src="${esc(Lab.img(cat.cover))}" alt="">` : ''}
        </div>
        <h3 class="section-title">${u('photos')}</h3>${photoGrid(cat.items || [], 'caption')}`;
      return pageHead(pageLabel('gallery')) + `<div class="wrap">${sideLayout(cats.map((l) => ({ id: l.id, label: t(l.name) })), cat.id, 'gallery', body)}</div>`;
    },

    members(sub, sub2) {
      const tabs = [{ id: 'professor', label: u('professor') }, { id: 'current', label: u('current') }, { id: 'alumni', label: u('alumni') }];
      const active = tabs.find((x) => x.id === sub) ? sub : 'professor';
      let body = '';
      if (active === 'professor') body = professor(sub2);
      if (active === 'current') body = currentMembers();
      if (active === 'alumni') body = alumni(sub2);
      return pageHead(pageLabel('members')) + `<div class="wrap">${sideLayout(tabs, active, 'members', body)}</div>`;
    },

    research(sub) {
      const list = visible(C.research).filter((r) => t(r.title) && t(r.body));
      if (!list.length) return pageHead(pageLabel('research'));
      const r = list.find((x) => x.id === sub) || list[0];
      const body = `<article class="prose"><h2>${esc(t(r.title))}</h2>${Lab.safeHtml(resolveImgs(t(r.body)))}</article>`;
      return pageHead(pageLabel('research')) + `<div class="wrap">${sideLayout(list.map((x) => ({ id: x.id, label: t(x.title) })), r.id, 'research', body)}</div>`;
    },

    resources() {
      const groups = visible(C.resources);
      return pageHead(pageLabel('resources')) + `<div class="wrap"><div class="link-groups">
        ${groups.map((g) => `<section class="card"><h3>${esc(t(g.label))}</h3><ul>${visible(g.links).map((l) =>
          `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(t(l.name))}</a></li>`).join('')}</ul></section>`).join('')}
        ${C.site.facebook ? `<section class="card"><h3>Facebook</h3><ul><li><a href="${esc(C.site.facebook)}" target="_blank" rel="noopener">${u('facebook')}</a></li></ul></section>` : ''}
      </div></div>`;
    },

    contact() {
      const s = C.site;
      const map = s.mapQuery ? `<iframe class="map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(s.mapQuery)}&output=embed"></iframe>` : '';
      return pageHead(pageLabel('contact')) + `<div class="wrap contact">
        <dl class="card">
          <dt>${u('address')}</dt><dd>${esc(t(s.address))}</dd>
          ${s.phone ? `<dt>${u('tel')}</dt><dd><a href="tel:${esc(s.phone)}">${esc(s.phone)}</a></dd>` : ''}
          ${s.fax ? `<dt>${u('fax')}</dt><dd>${esc(s.fax)}</dd>` : ''}
          ${s.email ? `<dt>${u('email')}</dt><dd><a href="mailto:${esc(s.email)}">${esc(s.email)}</a>${t(s.contactPerson) ? `<span class="muted">（${esc(t(s.contactPerson))}）</span>` : ''}</dd>` : ''}
        </dl>${map}</div>`;
    }
  };

  function resolveImgs(html) {
    return (html || '').replace(/src="([^"]+)"/g, (m, p) => `src="${Lab.img(p)}"`);
  }

  function professor(tabId) {
    const P = C.professor;
    const tabs = [{ id: 'profile', label: u('profile') }].concat(visible(P.tabs).map((x) => ({ id: x.id, label: t(x.label) })));
    const active = tabs.find((x) => x.id === tabId) ? tabId : 'profile';
    const tabBar = `<div class="tabs">${tabs.map((x) => `<a href="#/members/professor/${x.id}" class="${x.id === active ? 'active' : ''}">${esc(x.label)}</a>`).join('')}</div>`;
    let body;
    if (active === 'profile') {
      const titles = (P.titles[Lab.lang] && P.titles[Lab.lang].length ? P.titles[Lab.lang] : P.titles.zh) || [];
      const ints = (P.interests[Lab.lang] && P.interests[Lab.lang].length ? P.interests[Lab.lang] : P.interests.zh) || [];
      body = `<div class="prof">
        ${P.photo ? `<img class="prof-photo" src="${esc(Lab.img(P.photo))}" alt="">` : ''}
        <div><h2>${esc(t(P.name))}</h2>${Lab.lang === 'zh' && P.nameEn ? `<p class="muted">${esc(P.nameEn)}</p>` : ''}
          <ul class="plain">${titles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
          <h3>${u('interests')}</h3><ul class="chips">${ints.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </div></div>`;
    } else {
      const tab = P.tabs.find((x) => x.id === active);
      body = profTab(tab);
    }
    return tabBar + body;
  }

  function profTab(tab) {
    const rows = Lab.rows(tab);
    const cols = Lab.cols(tab);
    const cell = (v) => Lab.safeHtml(v || '');
    const note = t(tab.note) ? `<p class="muted">${esc(t(tab.note))}</p>` : '';
    if (tab.style === 'grouped') {
      const groups = [];
      rows.forEach((r) => {
        const g = r[0] || '';
        let last = groups[groups.length - 1];
        if (!last || last.k !== g) groups.push(last = { k: g, items: [] });
        last.items.push(r.slice(1));
      });
      return note + groups.map((g) => `<h4 class="year">${esc(g.k)}</h4><ol class="pubs">${g.items.map((r) => `<li>${r.map(cell).join(' ')}</li>`).join('')}</ol>`).join('');
    }
    if (tab.style === 'numbered') {
      return note + `<ol class="pubs">${rows.map((r) => `<li>${cell(r[0])}${r.slice(1).filter(Boolean).map((x) => ` <span class="muted">（${cell(x)}）</span>`).join('')}</li>`).join('')}</ol>`;
    }
    return note + `<div class="table-wrap"><table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${cols.map((_, i) => `<td>${cell(r[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function currentMembers() {
    return visible(C.members).filter((g) => visible(g.people).length).map((g) => `
      <h3 class="section-title">${esc(t(g.label))}</h3>
      <div class="people">${visible(g.people).map((p) => `
        <div class="person">
          <div class="avatar">${p.photo ? `<img loading="lazy" src="${esc(Lab.img(p.photo))}" alt="">` : `<span>${esc(t(p.name).slice(0, 1))}</span>`}</div>
          <strong>${esc(t(p.name))}</strong>
          ${Lab.lang === 'zh' && p.name.en ? `<small>${esc(p.name.en)}</small>` : ''}
          ${t(p.note) ? `<small>${esc(t(p.note))}</small>` : ''}
          ${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''}
        </div>`).join('')}</div>`).join('');
  }

  function alumni(groupId) {
    const groups = visible(C.alumni);
    if (!groups.length) return '';
    const g = groups.find((x) => x.id === groupId) || groups[0];
    return `<div class="tabs">${groups.map((x) => `<a href="#/members/alumni/${x.id}" class="${x.id === g.id ? 'active' : ''}">${esc(t(x.label))}</a>`).join('')}</div>
      <input class="search" type="search" placeholder="${u('search')}" data-filter="alumni-table">
      <div class="table-wrap"><table id="alumni-table" class="alumni"><thead><tr><th>${u('year')}</th><th>${u('name')}</th><th>${u('thesis')}</th><th>${u('email')}</th></tr></thead>
      <tbody>${visible(g.people).map((p) => `<tr><td>${esc(p.year)}</td><td>${esc(t(p.name))}</td><td>${esc(t(p.thesis))}</td><td>${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ---------- 外框 ---------- */
  function renderChrome() {
    document.getElementById('brand-title').textContent = t(C.site.title, 'zh');
    document.getElementById('brand-sub').textContent = (t(C.site.title, 'en') || 'Biomechanics Laboratory').toUpperCase();
    if (C.site.logo) document.getElementById('brand-logo').src = Lab.img(C.site.logo);
    document.title = `${t(C.site.title)} - ${t(C.site.subtitle)}`;
    const route = (location.hash.replace(/^#\/?/, '').split('/')[0]) || 'home';
    document.getElementById('site-nav').innerHTML = C.pages.filter((p) => !p.hidden).map((p) =>
      `<a href="#/${p.id}" class="${p.id === route ? 'active' : ''}"><span>${esc(t(p.label, 'zh'))}</span><small>${esc(t(p.label, 'en'))}</small></a>`).join('');
    document.querySelectorAll('.lang-switch button').forEach((b) => b.classList.toggle('on', b.dataset.lang === Lab.lang));
    const s = C.site;
    const year = (C.updated || '').slice(0, 4) || new Date().getFullYear();
    document.getElementById('footer').innerHTML = `
      <div><strong>© ${esc(year)} ${esc(t(s.copyright, 'zh'))}</strong><br>${esc(t(s.copyright, 'en'))}</div>
      <div>${esc(t(s.address, 'zh'))}<br>${esc(t(s.address, 'en'))}<br>Tel：${esc(s.phone || '')}　Fax：${esc(s.fax || '')}</div>`;
  }

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    const id = parts[0] || 'home';
    const page = C.pages.find((p) => p.id === id && !p.hidden) && pages[id];
    clearInterval(slideTimer);
    const app = document.getElementById('app');
    app.classList.remove('in');
    app.innerHTML = page ? page(parts[1], parts[2]) : pageHead(u('notFound'));
    void app.offsetWidth; app.classList.add('in');
    renderChrome();
    document.getElementById('site-nav').classList.remove('open');
    if (id === 'home') startSlides();
    bindPhotos();
    bindFilters();
    if (!parts[1]) window.scrollTo(0, 0);
  }

  function startSlides() {
    const slides = [...document.querySelectorAll('.slide')];
    const dots = [...document.querySelectorAll('.dots button')];
    if (slides.length < 2) return;
    let i = 0;
    const go = (n) => {
      slides[i].classList.remove('on'); dots[i] && dots[i].classList.remove('on');
      i = (n + slides.length) % slides.length;
      slides[i].classList.add('on'); dots[i] && dots[i].classList.add('on');
    };
    const restart = () => { clearInterval(slideTimer); slideTimer = setInterval(() => go(i + 1), 5000); };
    document.querySelector('.sl-prev').onclick = () => { go(i - 1); restart(); };
    document.querySelector('.sl-next').onclick = () => { go(i + 1); restart(); };
    dots.forEach((d) => (d.onclick = () => { go(+d.dataset.i); restart(); }));
    restart();
  }

  function bindPhotos() {
    const lb = document.getElementById('lightbox');
    const figs = [...document.querySelectorAll('.photo')];
    let idx = 0;
    const show = (n) => {
      idx = (n + figs.length) % figs.length;
      lb.querySelector('img').src = figs[idx].querySelector('img').src;
      lb.querySelector('figcaption').textContent = figs[idx].querySelector('figcaption').textContent;
    };
    figs.forEach((f, n) => (f.onclick = () => { show(n); lb.hidden = false; }));
    lb.querySelector('.lb-close').onclick = () => (lb.hidden = true);
    lb.querySelector('.lb-prev').onclick = (e) => { e.stopPropagation(); show(idx - 1); };
    lb.querySelector('.lb-next').onclick = (e) => { e.stopPropagation(); show(idx + 1); };
    lb.onclick = (e) => { if (e.target === lb) lb.hidden = true; };
  }

  function bindFilters() {
    document.querySelectorAll('[data-filter]').forEach((inp) => {
      inp.oninput = () => {
        const q = inp.value.trim().toLowerCase();
        document.querySelectorAll(`#${inp.dataset.filter} tbody tr`).forEach((tr) => {
          tr.hidden = q && !tr.textContent.toLowerCase().includes(q);
        });
      };
    });
  }

  document.addEventListener('keydown', (e) => {
    const lb = document.getElementById('lightbox');
    if (lb.hidden) return;
    if (e.key === 'Escape') lb.hidden = true;
    if (e.key === 'ArrowLeft') lb.querySelector('.lb-prev').click();
    if (e.key === 'ArrowRight') lb.querySelector('.lb-next').click();
  });

  document.querySelectorAll('.lang-switch button').forEach((b) => (b.onclick = () => { Lab.setLang(b.dataset.lang); route(); }));
  document.getElementById('nav-toggle').onclick = function () {
    const nav = document.getElementById('site-nav');
    nav.classList.toggle('open');
    this.setAttribute('aria-expanded', nav.classList.contains('open'));
  };
  window.addEventListener('hashchange', route);

  Lab.setLang(Lab.lang);
  if (new URLSearchParams(location.search).has('preview')) document.getElementById('preview-bar').hidden = false;
  Lab.loadContent().then((data) => { C = data; route(); }).catch((err) => {
    document.getElementById('app').innerHTML = `<div class="wrap error"><h2>內容載入失敗</h2><p>${esc(err.message)}</p>
      <p>若是直接用滑鼠雙擊開啟 index.html，瀏覽器會擋住讀取 content.json。請改用「本機預覽.command」或上線後的網址開啟。</p></div>`;
  });
})();
