/* Qwen Studio page. Chats live in this browser only (IndexedDB). */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const set = { get(k, d) { try { return JSON.parse(localStorage.getItem('qs.' + k)) ?? d; } catch { return d; } }, put(k, v) { try { localStorage.setItem('qs.' + k, JSON.stringify(v)); } catch { /* storage full or off */ } } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const MAX_TEXT = 60000, IDEAS = ['Explain how a neural network learns, simply', 'Make a web page with a bouncing ball I can throw with the mouse', 'Give me 5 quiz questions on data mining, with answers'];
  let chats = [], id = set.get('current', null), files = [], models = [], busy = null, follow = true;

  /* ---- storage ---- */
  const db = new Promise((ok, no) => { const r = indexedDB.open('qwen-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('chats', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, fn) => { const t = (await db).transaction('chats', mode), r = fn(t.objectStore('chats')); return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const save = c => run('readwrite', s => s.put(c)).catch(() => toast('This chat could not be saved. The browser is out of space.'));
  async function open() {
    chats = await run('readonly', s => s.getAll());
    const old = set.get('chats', []);
    if (!set.get('moved', false)) {           // bring over chats from the earlier version, which stay where they were
      for (const c of old) if (!chats.some(x => x.id === c.id)) { const n = { ...c, at: parseInt(c.id, 36) || 0, messages: c.messages.map(m => ({ ...m, content: m.content ?? m.text ?? '' })) }; chats.push(n); await save(n); }
      set.put('moved', true);
    }
    chats.sort((a, b) => b.at - a.at);
  }
  const chat = () => chats.find(c => c.id === id);
  function touch(c) { c.at = Date.now(); chats = [c, ...chats.filter(x => x !== c)]; save(c); drawList(); }

  /* ---- drawing ---- */
  function drawList() {
    const q = $('find').value.trim().toLowerCase(), box = $('chats'); box.textContent = '';
    const hits = chats.filter(c => !q || c.title.toLowerCase().includes(q) || c.messages.some(m => (m.content || '').toLowerCase().includes(q)));
    for (const c of hits) {
      const r = el('div', 'chat' + (c.id === id ? ' on' : '')), b = el('button', '', c.title), x = el('button', 'x', 'Delete'); b.title = c.title;
      b.onclick = () => go(c.id); x.setAttribute('aria-label', `Delete ${c.title}`);
      x.onclick = async () => { if (busy && c.id === id) return toast('Stop the answer first.'); if (!confirm(`Delete “${c.title}”?`)) return; await run('readwrite', s => s.delete(c.id)); chats = chats.filter(y => y !== c); if (id === c.id) id = null; draw(); };
      r.append(b, x); box.append(r);
    }
    if (!hits.length) box.append(el('p', 'none', q ? 'No chat mentions that.' : 'Your chats will be listed here.'));
  }
  function go(next) { if (busy) return toast('Stop the answer first.'); id = next; set.put('current', id); files = []; drawFiles(); $('side').classList.remove('open'); follow = true; draw(); $('input').focus(); }
  function draw() {
    drawList(); const c = chat(), box = $('messages'); box.textContent = ''; $('name').textContent = c ? c.title : 'New chat'; $('name').disabled = $('export').disabled = !c;
    if (!c) {
      const e = el('div', 'hello'); e.append(el('h1', '', 'What’s on your mind?'), el('p', '', 'The model runs on this computer. Nothing you type leaves it.'));
      for (const t of IDEAS) { const b = el('button', '', t); b.onclick = () => { $('input').value = t; send(); }; e.append(b); }
      return box.append(e);
    }
    c.messages.forEach((m, i) => box.append(bubble(c, m, i))); end(true);
  }
  function bubble(c, m, i) {
    const mine = m.role === 'user', e = el('article', mine ? 'me' : 'ai');
    if (mine) {
      if (m.files?.length) { const f = el('div', 'chips'); m.files.forEach(x => f.append(chip(x))); e.append(f); }
      if (m.content) e.append(el('div', 'text', m.content));
    } else {
      if (m.thinking) { const d = el('details', 'thought'); d.append(el('summary', '', 'How it thought about this'), el('div', '', m.thinking)); e.append(d); }
      const t = el('div', 'md'); t.innerHTML = Markdown.render(m.content || ''); e.append(t); if (m.error) e.append(el('p', 'error', m.error));
    }
    const bar = el('div', 'bar'), add = (t, fn) => { const b = el('button', '', t); b.onclick = fn; bar.append(b); };
    if (m.meta) bar.append(el('span', '', m.meta));
    if (m.content) add('Copy', () => copy(m.content));
    if (mine) add('Edit', () => edit(c, m, i, e)); else if (i === c.messages.length - 1) add(m.error ? 'Try again' : 'Another answer', () => { if (!busy) { c.messages.splice(i); answer(c); } });
    e.append(bar); return e;
  }
  function edit(c, m, i, e) {
    if (busy) return toast('Stop the answer first.');
    e.textContent = ''; e.classList.add('editing'); const t = el('textarea'); t.value = m.content; t.rows = Math.min(12, m.content.split('\n').length + 1); t.setAttribute('aria-label', 'Edit message');
    const ok = el('button', 'solid', 'Send again'), no = el('button', '', 'Cancel'), row = el('div', 'row'); row.append(ok, no, el('span', '', 'Replies after this one are replaced.')); e.append(t, row); t.focus();
    no.onclick = draw; ok.onclick = () => { if (!t.value.trim() && !m.files?.length) return; m.content = t.value.trim(); c.messages.splice(i + 1); answer(c); };
  }
  const end = force => { if (force || follow) $('log').scrollTop = $('log').scrollHeight; };
  $('log').addEventListener('scroll', () => { const l = $('log'); follow = l.scrollHeight - l.scrollTop - l.clientHeight < 80; $('down').hidden = follow; });
  $('down').onclick = () => { follow = true; end(true); };
  let timer; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('on'), 3200); }
  const copy = async t => { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('The browser blocked copying.'); } };

  /* ---- files ---- */
  function chip(f, drop) {
    const c = el('span', 'chip'); if (f.image) { const i = el('img'); i.src = 'data:image/jpeg;base64,' + f.image; i.alt = f.name; c.append(i); }
    c.append(el('span', '', f.name + (f.cut ? ' (first part)' : ''))); if (drop) { const b = el('button', '', 'Remove'); b.type = 'button'; b.onclick = drop; c.append(b); } return c;
  }
  function drawFiles() { $('files').textContent = ''; files.forEach((f, i) => $('files').append(chip(f, () => { files.splice(i, 1); drawFiles(); }))); }
  async function shrink(file) {
    const b = await createImageBitmap(file), k = Math.min(1, 1280 / Math.max(b.width, b.height)), c = el('canvas'); c.width = Math.max(1, b.width * k); c.height = Math.max(1, b.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .86).split(',')[1];
  }
  async function take(list) {
    for (const f of list) {
      try {
        if (f.type.startsWith('image/') && f.type !== 'image/svg+xml') { files.push({ name: f.name, size: f.size, image: await shrink(f) }); continue; }
        const t = await f.slice(0, MAX_TEXT * 4).text(); if (/[\x00-\x08]/.test(t.slice(0, 4000))) { toast(`${f.name} is not text or a picture.`); continue; }
        files.push({ name: f.name, size: f.size, text: t.slice(0, MAX_TEXT), cut: t.length > MAX_TEXT || f.size > MAX_TEXT * 4 });
      } catch { toast(`${f.name} could not be read.`); }
    }
    drawFiles(); $('input').focus();
  }

  /* ---- talking to the model ---- */
  function forModel(m) {
    if (m.role !== 'user') return { role: 'assistant', content: m.content };
    const docs = (m.files || []).filter(f => f.text != null), pics = (m.files || []).filter(f => f.image).map(f => f.image);
    const content = docs.length ? docs.map(f => `File: ${f.name}${f.cut ? ' (only the first part)' : ''}\n<<<\n${f.text}\n>>>`).join('\n\n') + '\n\n' + (m.content || 'Summarise these files.') : m.content || 'Describe this picture.';
    return pics.length ? { role: 'user', content, images: pics } : { role: 'user', content };
  }
  function send() {
    if (busy) return busy.abort();
    const text = $('input').value.trim(); if (!text && !files.length) return;
    if (!models.length) { toast('No model yet. Open Ollama first.'); return loadModels(); }
    const model = models.find(m => m.name === $('model').value);
    if (files.some(f => f.image) && !model.vision) return toast(`${model.name} can’t see pictures. Pick a model that can.`);
    let c = chat(); if (!c) { c = { id: Date.now().toString(36), title: (text || files[0].name).split('\n')[0].slice(0, 60), at: Date.now(), messages: [] }; chats.unshift(c); id = c.id; set.put('current', id); }
    c.messages.push({ role: 'user', content: text, files }); files = []; drawFiles(); $('input').value = ''; grow(); answer(c);
  }
  async function answer(c) {
    const model = models.find(m => m.name === $('model').value); if (!model) return toast('Pick a model first.');
    const past = c.messages.filter(m => !m.error || m.content).map(forModel), sys = set.get('sys', '').trim(); if (sys) past.unshift({ role: 'system', content: sys });
    const m = { role: 'assistant', content: '', thinking: '' }; c.messages.push(m); touch(c); follow = true; draw();
    const e = $('messages').lastChild, body = e.querySelector('.md'), wait = el('p', 'wait', 'Loading the model'); e.insertBefore(wait, body); e.querySelector('.bar').hidden = true; end(true);
    busy = new AbortController(); $('send').textContent = 'Stop'; const from = performance.now(); let last = null, thought = null, paint = 0;
    const show = () => { paint = 0; if (thought) thought.lastChild.textContent = m.thinking; body.innerHTML = Markdown.render(m.content); end(); };
    try {
      const r = await fetch('/api/chat', { method: 'POST', signal: busy.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: model.name, messages: past, ...(model.thinking ? { think: $('think').checked } : {}), options: { temperature: set.get('temp', .7), num_ctx: set.get('ctx', 8192) } }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'The model did not answer.');
      const read = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '';
      for (;;) {
        const { value, done } = await read.read(); if (done) break; const lines = (rest + value).split('\n'); rest = lines.pop();
        for (const l of lines) {
          if (!l.trim()) continue; const j = JSON.parse(l); if (j.error) throw new Error(j.error);
          if (j.message?.thinking) { m.thinking += j.message.thinking; if (!thought) { thought = el('details', 'thought'); thought.append(el('summary', '', 'Thinking'), el('div')); e.insertBefore(thought, body); wait.remove(); } }
          if (j.message?.content) { m.content += j.message.content; wait.remove(); }
          if (j.done) last = j;
        }
        paint ||= requestAnimationFrame(show);
      }
      if (!m.content) m.error = m.thinking ? 'It used up its space thinking and never answered. Turn off “Think first”, or choose a longer memory in Settings.' : 'The model sent back an empty answer.';
    } catch (x) { if (x.name === 'AbortError') { if (!m.content) m.error = 'Stopped before it answered.'; } else m.error = x instanceof TypeError ? 'Can’t reach Qwen Studio. Is its Terminal window still open?' : x.message; }
    cancelAnimationFrame(paint);
    const secs = (performance.now() - from) / 1000; m.meta = `${model.name}, ${secs.toFixed(1)} s` + (last?.eval_duration ? `, ${(last.eval_count / last.eval_duration * 1e9).toFixed(0)} tokens a second` : busy.signal.aborted ? ', stopped' : '');
    busy = null; $('send').textContent = 'Send'; touch(c); const stay = follow, y = $('log').scrollTop; draw(); if (!stay) $('log').scrollTop = y;
  }
  async function loadModels() {
    try { const r = await fetch('/api/models'), j = await r.json(); if (!r.ok) throw new Error(j.error); models = j.models; if (!models.length) toast('Ollama has no chat models yet. In Terminal, run: ollama pull qwen3.5:4b'); }
    catch (x) { models = []; toast(x instanceof TypeError ? 'Can’t reach Qwen Studio. Is its Terminal window still open?' : x.message); }
    const pick = $('model'), was = set.get('model', ''); pick.textContent = ''; for (const m of models) pick.append(new Option(m.name, m.name)); if (!models.length) pick.append(new Option('No model found', '')); if (models.some(m => m.name === was)) pick.value = was; ability();
  }
  const ability = () => { $('think-wrap').hidden = !models.find(m => m.name === $('model').value)?.thinking; };

  /* ---- preview: runs in a sealed frame with no network and no access to this page ---- */
  let page = '';
  function preview(src) { page = src; const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:"; $('stage').srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${csp}">` + src; $('preview').hidden = false; }
  $('reload').onclick = () => preview(page); $('close-preview').onclick = () => { $('preview').hidden = true; $('stage').srcdoc = ''; };
  $('messages').addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b) return; const src = b.closest('figure').querySelector('code').textContent; if (b.dataset.do === 'copy') copy(src); else preview(src); });

  /* ---- wiring ---- */
  const grow = () => { const i = $('input'); i.style.height = 'auto'; i.style.height = Math.min(i.scrollHeight, 220) + 'px'; };
  $('input').addEventListener('input', grow); $('input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!busy) send(); } });
  $('input').addEventListener('paste', e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); take(f); } });
  $('composer').onsubmit = e => { e.preventDefault(); send(); };
  $('attach').onclick = () => $('file').click(); $('file').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await take(f); };
  let depth = 0; addEventListener('dragenter', e => { if (e.dataTransfer?.types.includes('Files')) { depth++; $('drop').hidden = false; } }); addEventListener('dragleave', () => { if (depth && !--depth) $('drop').hidden = true; });
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); depth = 0; $('drop').hidden = true; take([...e.dataTransfer.files]); });
  $('new').onclick = () => go(null); $('find').oninput = drawList; $('menu').onclick = () => $('side').classList.toggle('open');
  $('model').onchange = () => { set.put('model', $('model').value); ability(); }; $('think').checked = set.get('think', false); $('think').onchange = () => set.put('think', $('think').checked);
  $('name').onclick = () => { const c = chat(), t = c && prompt('Name this chat', c.title); if (t?.trim()) { c.title = t.trim().slice(0, 80); save(c); $('name').textContent = c.title; drawList(); } };
  $('export').onclick = () => { const c = chat(); if (!c) return; const text = `# ${c.title}\n\n` + c.messages.map(m => `**${m.role === 'user' ? 'You' : 'Model'}**\n\n${(m.files || []).map(f => `Attached: ${f.name}\n\n`).join('')}${m.content}`).join('\n\n---\n\n'); const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })); a.download = c.title.replace(/[^\w -]/g, '').trim() + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('open-settings').onclick = () => { $('system').value = set.get('sys', ''); $('temp').value = set.get('temp', .7); $('temp').oninput(); $('ctx').value = set.get('ctx', 8192); $('settings').showModal(); };
  $('system').oninput = () => set.put('sys', $('system').value); $('temp').oninput = () => { $('temp-out').textContent = $('temp').value; set.put('temp', +$('temp').value); }; $('ctx').onchange = () => set.put('ctx', +$('ctx').value);
  $('wipe').onclick = async () => { if (busy) return toast('Stop the answer first.'); if (!confirm('Delete every chat? This can’t be undone.')) return; await run('readwrite', s => s.clear()); set.put('chats', []); chats = []; id = null; $('settings').close(); draw(); };
  const theme = t => { document.documentElement.dataset.theme = t; $('theme').textContent = t === 'dark' ? 'Light' : 'Dark'; set.put('theme', t); }; $('theme').onclick = () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); theme(set.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { if (busy) busy.abort(); else if (!$('preview').hidden) $('close-preview').click(); } });
  loadModels(); open().catch(() => toast('This browser won’t keep chats, so they will be gone when you close it.')).then(() => { if (!chat()) id = null; draw(); $('input').focus(); });
})();
