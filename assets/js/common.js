/* 共用工具：index.html 與 admin.html 都會載入 */
(function () {
  const DRAFT_KEY = 'lab603-draft';

  const Lab = {
    DRAFT_KEY,
    lang: (function () {
      try { return localStorage.getItem('lab603-lang') || 'zh'; } catch (e) { return 'zh'; }
    })(),

    setLang(l) {
      Lab.lang = l;
      try { localStorage.setItem('lab603-lang', l); } catch (e) {}
      document.documentElement.lang = l === 'en' ? 'en' : 'zh-Hant';
    },

    /* 取雙語欄位；英文沒填就顯示中文 */
    t(o, lang) {
      lang = lang || Lab.lang;
      if (o == null) return '';
      if (typeof o === 'string') return o;
      const v = o[lang];
      if (v && String(v).trim()) return v;
      return o.zh || o.en || '';
    },

    /* 教授分頁的表格列：英文沒資料就用中文 */
    rows(tab, lang) {
      lang = lang || Lab.lang;
      const r = tab.rows || {};
      return r[lang] && r[lang].length ? r[lang] : (r.zh || []);
    },
    cols(tab, lang) {
      lang = lang || Lab.lang;
      const c = tab.columns || {};
      return c[lang] && c[lang].length ? c[lang] : (c.zh || []);
    },

    esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    /* 只允許安全的 HTML 標籤（研究內容、論文粗體等） */
    safeHtml(html) {
      const ALLOW = { P: 1, B: 1, STRONG: 1, I: 1, EM: 1, BR: 1, A: 1, SUP: 1, SUB: 1, H3: 1, H4: 1, UL: 1, OL: 1, LI: 1, IMG: 1, FIGURE: 1, FIGCAPTION: 1, U: 1, BLOCKQUOTE: 1 };
      const doc = new DOMParser().parseFromString('<div>' + (html || '') + '</div>', 'text/html');
      const root = doc.body.firstChild;
      const walk = (el) => {
        Array.from(el.childNodes).forEach((n) => {
          if (n.nodeType === 3) return;
          if (n.nodeType !== 1) { n.remove(); return; }
          if (!ALLOW[n.tagName]) {
            if (n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'IFRAME') { n.remove(); return; }
            walk(n);
            n.replaceWith(...Array.from(n.childNodes));
            return;
          }
          Array.from(n.attributes).forEach((a) => {
            const name = a.name.toLowerCase();
            const ok = (n.tagName === 'A' && name === 'href' && /^(https?:|mailto:|#|\/|[\w.-]+\/)/i.test(a.value)) ||
              (n.tagName === 'IMG' && (name === 'src' || name === 'alt') && !/^javascript:/i.test(a.value));
            if (!ok) n.removeAttribute(a.name);
          });
          if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener'); }
          walk(n);
        });
      };
      walk(root);
      return root.innerHTML;
    },

    /* 讀取內容：?preview=1 時讀取後台草稿 */
    async loadContent() {
      const params = new URLSearchParams(location.search);
      if (params.has('preview')) {
        try {
          const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
          if (d && d.content) { Lab.pending = d.pending || {}; return d.content; }
        } catch (e) {}
      }
      const res = await fetch('content.json?v=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('content.json 讀取失敗 (' + res.status + ')');
      return res.json();
    },

    pending: {},
    /* 後台剛上傳、尚未發佈的圖片會以 dataURL 暫存 */
    img(path) {
      if (!path) return '';
      return (Lab.pending && Lab.pending[path]) || path;
    }
  };

  window.Lab = Lab;
})();
