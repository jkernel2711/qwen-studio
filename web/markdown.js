/* Turns the model's Markdown into safe HTML. Everything is escaped first, so nothing a model writes can run on this page. */
(function (root) {
  'use strict';
  const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WORDS = new Set('abstract and as async await bool boolean break case catch char class const continue def default del do double elif else enum except export extends false False final finally float fn for from func function global if impl implements import in include int interface is lambda let long match mod mut namespace new nil None nonlocal not null or package pass private protected pub public raise return self static struct super switch template this throw throws trait true True try type typedef typeof undefined union unsigned use using var virtual void where while with yield SELECT FROM WHERE JOIN GROUP BY ORDER INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE AND OR NOT NULL AS ON LIMIT'.split(' '));
  const HASH = /^(py|python|sh|bash|zsh|shell|ruby|rb|yaml|yml|toml|r)$/;
  function highlight(code, lang) {
    const note = HASH.test(lang) ? '#[^\\n]*' : lang === 'sql' ? '--[^\\n]*' : /^(html|xml|svg|text|txt|)$/.test(lang) ? '<!--[\\s\\S]*?-->' : '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/';
    const re = new RegExp(`(${note})|("""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(\\d[\\d_.a-fxA-F]*)\\b|([A-Za-z_$][\\w$]*)`, 'g');
    let out = '', at = 0;
    for (const m of code.matchAll(re)) {
      const kind = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : WORDS.has(m[4]) ? 'k' : code[m.index + m[0].length] === '(' ? 'f' : '';
      out += esc(code.slice(at, m.index)) + (kind ? `<i class="${kind}">${esc(m[0])}</i>` : esc(m[0])); at = m.index + m[0].length;
    }
    return out + esc(code.slice(at));
  }
  function inline(s) {
    const keep = [], hold = h => `\u0000${keep.push(h) - 1}\u0000`;
    s = s.replace(/\u0000/g, '').replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, t, c) => hold(`<code>${esc(c.trim())}</code>`));
    s = esc(s)
      .replace(/!?\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t, u) => hold(`<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`))
      .replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (_, a, u) => a + hold(`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`))
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![*\w])/g, '$1<em>$2</em>')
      .replace(/~~(?=\S)([^\n]*?\S)~~/g, '<del>$1</del>').replace(/ {2,}\n|\n/g, '<br>');
    while (/\u0000\d+\u0000/.test(s)) s = s.replace(/\u0000(\d+)\u0000/g, (_, k) => keep[k]);
    return s;
  }
  const row = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  function list(lines) {
    const first = lines[0].match(ITEM), pad = first[1].length, ordered = /\d/.test(first[2]), items = [];
    for (const l of lines) {
      const m = l.match(ITEM);
      if (m && m[1].length <= pad + 1) items.push([m[3], []]); else items[items.length - 1][1].push(l);
    }
    const body = items.map(([t, more]) => {
      const task = t.match(/^\[([ xX])\]\s+(.*)/), head = task ? `<input type="checkbox" disabled${task[1] === ' ' ? '' : ' checked'}> ${inline(task[2])}` : inline(t);
      if (!more.length) return `<li>${head}</li>`;
      const cut = Math.min(...more.filter(x => x.trim()).map(x => x.match(/^\s*/)[0].length));
      return `<li>${head}${render(more.map(x => x.slice(Number.isFinite(cut) ? cut : 0)).join('\n'))}</li>`;
    }).join('');
    return ordered ? `<ol start="${parseInt(first[2], 10)}">${body}</ol>` : `<ul>${body}</ul>`;
  }
  const runnable = (lang, code) => /^(html|svg)$/.test(lang) || (!lang && /^\s*<!doctype html|^\s*<html/i.test(code));
  const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  const isTable = (L, i) => L[i].includes('|') && RULE.test(L[i + 1] || '');
  function render(text) {
    const L = String(text).replace(/\r/g, '').split('\n'), out = []; let i = 0;
    while (i < L.length) {
      const l = L[i]; let m;
      if (!l.trim()) { i++; continue; }
      if ((m = l.match(/^\s*(```+|~~~+)\s*([\w+#.-]*)/))) {
        const code = [], end = new RegExp('^\\s*' + m[1][0] + '{' + m[1].length + ',}\\s*$'); i++;
        while (i < L.length && !end.test(L[i])) code.push(L[i++]);
        const closed = i < L.length; i++; const src = code.join('\n'), lang = m[2].toLowerCase();
        out.push(`<figure class="code"><figcaption><span>${esc(lang || 'code')}</span>${closed && runnable(lang, src) ? '<button data-do="run">Preview</button>' : ''}<button data-do="copy">Copy</button></figcaption><pre><code>${highlight(src, lang)}</code></pre></figure>`);
      } else if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) { const n = Math.min(6, m[1].length + 1); out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; }
      else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push('<hr>'); i++; }
      else if (/^\s*>/.test(l)) { const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*> ?/, '')); out.push(`<blockquote>${render(q.join('\n'))}</blockquote>`); }
      else if (isTable(L, i)) {
        const head = row(l), side = row(L[i + 1]).map(c => (/^:.*:$/.test(c) ? 'center' : /:$/.test(c) ? 'right' : '')), rows = []; i += 2;
        while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(row(L[i++]));
        const cell = (t, c, k) => `<${t}${side[k] ? ` style="text-align:${side[k]}"` : ''}>${inline(c)}</${t}>`;
        out.push(`<div class="table"><table><thead><tr>${head.map((c, k) => cell('th', c, k)).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((_, k) => cell('td', r[k] || '', k)).join('')}</tr>`).join('')}</tbody></table></div>`);
      } else if (ITEM.test(l)) {
        const block = [], pad = l.match(/^\s*/)[0].length;
        while (i < L.length) {
          const x = L[i], ind = x.match(/^\s*/)[0].length;
          if (!x.trim()) { const y = L[i + 1] || ''; if (!y.trim() || !(ITEM.test(y) || y.match(/^\s*/)[0].length > pad)) break; }
          else if (!ITEM.test(x) && ind <= pad) break;
          block.push(x); i++;
        }
        out.push(list(block));
      } else {
        const p = [l]; i++;
        while (i < L.length && L[i].trim() && !/^\s*(```|~~~|>|#{1,6}\s)/.test(L[i]) && !ITEM.test(L[i]) && !isTable(L, i)) p.push(L[i++]);
        out.push(`<p>${inline(p.join('\n'))}</p>`);
      }
    }
    return out.join('');
  }
  const api = { render, esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Markdown = api;
})(typeof self !== 'undefined' ? self : this);
