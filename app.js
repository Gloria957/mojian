/**
 * 墨笺 · 创作工作台 v2
 * 模块：积累(文字/人物/素材) · 大纲 · 灵感 · 存稿(脉络图/世界观) · 更多
 * 纯前端，零依赖，localStorage + JSON导入导出
 */

/* ===================== 数据层 ===================== */
const STORE_KEY = 'nwt:data';
const BACKUP_KEY = 'nwt:backup';
const SCHEMA_VERSION = 2;

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

function defaultData() {
  return {
    v: SCHEMA_VERSION,
    overview: { title:'', genre:'', theme:'', logline:'', wordGoal:0, synopsis:'' },
    // 文字积累
    books: [],          // {id, title, source, totalWords, progress, addedAt}
    excerpts: [],       // {id, bookId, content, wordCount, date}
    // 人物积累
    characters: [],     // {id, name, role, appearance, personality, background, relations, arc}
    charNotes: [],      // {id, charId, type:'note'|'quote', content, createdAt}
    // 大纲
    outline: [],        // {id, type:'volume'|'chapter', parentId, title, summary, status, wordCount}
    // 素材库（TXT小说）
    materials: [],      // {id, title, content, size, addedAt}
    // 灵感
    inspirations: [],   // {id, content, refType, refId, createdAt}
    // 存稿
    drafts: [],         // {id, title, content, wordCount, status, createdAt, updatedAt}
    worldviewDocs: [],  // {id, title, content, extractedFrom, createdAt}
    // 脉络图
    graph: { nodes: [], edges: [] }  // node:{id,name,x,y,color} edge:{id,from,to,label}
  };
}

function validateData(data) {
  if (!data || typeof data !== 'object') return false;
  if (data.v !== SCHEMA_VERSION) return false;
  if (!data.overview || typeof data.overview !== 'object') return false;
  const arrays = ['books','excerpts','characters','charNotes','outline','materials','inspirations','drafts','worldviewDocs'];
  for (const k of arrays) if (!Array.isArray(data[k])) return false;
  if (!data.graph || !Array.isArray(data.graph.nodes) || !Array.isArray(data.graph.edges)) return false;
  return true;
}

// 迁移 v1 -> v2
function migrateData(data) {
  if (!data) return defaultData();
  if (data.v === SCHEMA_VERSION) return data;
  if (data.v === 1) {
    const fresh = defaultData();
    fresh.overview = data.overview || fresh.overview;
    fresh.characters = data.characters || [];
    fresh.outline = data.outline || [];
    fresh.inspirations = data.inspirations || [];
    fresh.v = SCHEMA_VERSION;
    return fresh;
  }
  return defaultData();
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return defaultData();
    let data = JSON.parse(raw);
    data = migrateData(data);
    if (validateData(data)) return data;
    const backupRaw = localStorage.getItem(BACKUP_KEY);
    if (backupRaw) {
      let backup = JSON.parse(backupRaw);
      backup = migrateData(backup);
      if (validateData(backup)) { showToast('主数据异常，已恢复备份'); return backup; }
    }
    showToast('数据异常，已初始化');
    return defaultData();
  } catch { return defaultData(); }
}

function saveData(data) {
  if (!validateData(data)) { showToast('数据校验失败，未保存'); return false; }
  try {
    const current = localStorage.getItem(STORE_KEY);
    if (current) localStorage.setItem(BACKUP_KEY, current);
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    showToast('存储空间不足，请导出备份后清理素材库');
    return false;
  }
}

function exportData() {
  const data = loadData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `墨笺备份_${new Date().toLocaleDateString('zh-CN').replace(/\//g,'-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('备份已导出');
}

function importData(jsonText) {
  try {
    let data = JSON.parse(jsonText);
    data = migrateData(data);
    if (!validateData(data)) { showToast('备份文件格式不正确'); return false; }
    const current = localStorage.getItem(STORE_KEY);
    if (current) localStorage.setItem(BACKUP_KEY, current);
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
    showToast('数据已恢复');
    return true;
  } catch { showToast('文件解析失败'); return false; }
}

/* ===================== 状态 ===================== */
let appData = loadData();
let currentTab = 'accumulate';
let currentSubtab = 'text';
let graphState = { selectedNode: null, dragging: null, dragOffset: {x:0,y:0} };

const $ = id => document.getElementById(id);
const mainContent = $('main-content');
const pageTitle = $('page-title');
const pageSubtitle = $('page-subtitle');
const subTabs = $('sub-tabs');
const tabBar = $('tab-bar');
const sheetOverlay = $('sheet-overlay');
const sheetTitle = $('sheet-title');
const sheetBody = $('sheet-body');
const sheetClose = $('sheet-close');
const detailView = $('detail-view');
const detailTitle = $('detail-title');
const detailBody = $('detail-body');
const detailBack = $('detail-back');
const detailActions = $('detail-actions');
const toastEl = $('toast');
const fileInput = $('file-input');
const txtInput = $('txt-input');

/* ===================== 工具 ===================== */
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2200);
}
function openSheet(title, html) {
  sheetTitle.textContent = title;
  sheetBody.innerHTML = html;
  sheetOverlay.classList.add('open');
  sheetClose.onclick = closeSheet;
  sheetOverlay.onclick = e => { if (e.target === sheetOverlay) closeSheet(); };
}
function closeSheet() { sheetOverlay.classList.remove('open'); }
function openDetail(title, html, actionsHtml='') {
  detailTitle.textContent = title;
  detailBody.innerHTML = html;
  detailActions.innerHTML = actionsHtml;
  detailView.classList.add('active');
  detailBack.onclick = () => detailView.classList.remove('active');
}
function closeDetail() { detailView.classList.remove('active'); }
function escapeHtml(s) { return s ? String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') : ''; }
function todayStr() { return new Date().toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'}); }
function countWords(text) { return text ? text.replace(/\s/g,'').length : 0; }

/* ===================== Tab 导航 ===================== */
tabBar.addEventListener('click', e => {
  const btn = e.target.closest('.tab-btn');
  if (!btn) return;
  switchTab(btn.dataset.tab);
});

function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  subTabs.style.display = tab === 'accumulate' ? 'flex' : 'none';
  renderCurrentTab();
}

subTabs.addEventListener('click', e => {
  const btn = e.target.closest('.sub-tab');
  if (!btn) return;
  currentSubtab = btn.dataset.subtab;
  document.querySelectorAll('.sub-tab').forEach(b => b.classList.toggle('active', b.dataset.subtab === currentSubtab));
  renderCurrentTab();
});

/* ===================== 主渲染分发 ===================== */
function renderCurrentTab() {
  switch (currentTab) {
    case 'accumulate':
      switch (currentSubtab) {
        case 'text': renderTextAccum(); break;
        case 'character': renderCharAccum(); break;
        case 'material': renderMaterialLib(); break;
      }
      break;
    case 'outline': renderOutline(); break;
    case 'inspiration': renderInspiration(); break;
    case 'drafts': renderDrafts(); break;
    case 'more': renderMore(); break;
  }
}

/* ===================== 文字积累 ===================== */
function renderTextAccum() {
  pageTitle.textContent = '文字积累';
  const todayExcerpts = appData.excerpts.filter(e => {
    const d = new Date(e.date);
    const now = new Date();
    return d.toDateString() === now.toDateString();
  });
  const todayWords = todayExcerpts.reduce((s,e) => s + (e.wordCount||0), 0);
  const goal = 5000;
  const progress = Math.min(100, Math.round(todayWords / goal * 100));

  const booksList = appData.books.map(b => {
    const bookExcerpts = appData.excerpts.filter(e => e.bookId === b.id);
    const totalExcerptWords = bookExcerpts.reduce((s,e) => s + (e.wordCount||0), 0);
    return `
      <div class="list-item" onclick="showBook('${b.id}')">
        <div class="item-icon">${escapeHtml(b.title?.[0] || '?')}</div>
        <div class="item-body">
          <div class="item-title">${escapeHtml(b.title)}</div>
          <div class="item-desc">${escapeHtml(b.source || '未知来源')} · 已摘 ${bookExcerpts.length} 条 / ${totalExcerptWords} 字</div>
        </div>
      </div>
    `;
  }).join('');

  const recentExcerpts = appData.excerpts.slice(-5).reverse().map(e => {
    const book = appData.books.find(b => b.id === e.bookId);
    return `
      <div class="excerpt-entry" onclick="showExcerpt('${e.id}')">
        <div class="excerpt-date">${escapeHtml(e.date)} ${book ? '· ' + escapeHtml(book.title) : ''}</div>
        <div class="excerpt-content">${escapeHtml(e.content.slice(0,120))}${e.content.length>120?'...':''}</div>
        <div class="excerpt-meta"><span class="chip">${e.wordCount} 字</span></div>
      </div>
    `;
  }).join('');

  mainContent.innerHTML = `
    <div class="card" style="background:linear-gradient(135deg,#FFFDF8,#F5EDE2);border-color:rgba(212,145,92,0.2)">
      <div class="flex-between" style="margin-bottom:8px">
        <div style="font-size:14px;font-weight:600;color:var(--text)">今日摘抄</div>
        <div style="font-size:13px;color:var(--accent-dark);font-weight:600">${todayWords} / ${goal}</div>
      </div>
      <div class="progress-bar"><div class="progress-fill" style="width:${progress}%"></div></div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:6px">${progress}% ${progress>=100?'· 已达标！':'· 继续努力'}</div>
    </div>

    <div class="flex-between mb-12 mt-12">
      <div class="section-title">书籍</div>
      <button class="btn btn-sm btn-primary" onclick="addBook()">+ 添加</button>
    </div>
    ${booksList || `<div class="empty-state"><div class="empty-icon">&#x1F4D6;</div><div class="empty-text">添加书籍开始摘抄</div></div>`}

    <div class="section-title" style="margin-top:20px">最近摘抄</div>
    <button class="btn btn-primary btn-block mb-12" onclick="addExcerpt()">+ 今日摘抄</button>
    ${recentExcerpts || `<div class="empty-state" style="padding:20px"><div class="empty-text">还没有摘抄记录</div></div>`}
  `;
}

function addBook() {
  const html = `
    <div class="form-group"><label class="form-label">书名 *</label><input class="form-input" id="bk-title" placeholder="如：长安十二时辰"></div>
    <div class="form-group"><label class="form-label">来源</label>
      <select class="form-select" id="bk-source">
        <option>微信读书</option><option>起点读书</option><option>番茄小说</option>
        <option>纸质书</option><option>TXT导入</option><option>其他</option>
      </select>
    </div>
    <div class="form-group"><label class="form-label">总字数（可选）</label><input class="form-input" id="bk-words" type="number" placeholder="如：800000"></div>
    <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="bk-note" placeholder="作者、简介等"></div>
    <button class="btn btn-primary btn-block" onclick="saveBook()">保存</button>
  `;
  openSheet('添加书籍', html);
}

function saveBook(id) {
  const title = $('bk-title').value.trim();
  if (!title) { showToast('请输入书名'); return; }
  const book = {
    id: id || uid(),
    title,
    source: $('bk-source').value,
    totalWords: parseInt($('bk-words').value) || 0,
    note: $('bk-note').value.trim(),
    addedAt: id ? (appData.books.find(b=>b.id===id)?.addedAt||Date.now()) : Date.now()
  };
  if (id) {
    const idx = appData.books.findIndex(b => b.id === id);
    if (idx >= 0) appData.books[idx] = { ...appData.books[idx], ...book };
  } else {
    appData.books.push(book);
  }
  saveData(appData);
  closeSheet();
  renderCurrentTab();
  showToast('已保存');
}

function showBook(id) {
  const b = appData.books.find(x => x.id === id);
  if (!b) return;
  const excerpts = appData.excerpts.filter(e => e.bookId === id);
  const totalWords = excerpts.reduce((s,e) => s + (e.wordCount||0), 0);
  const html = `
    <div class="form-group"><div class="form-label">来源</div><div><span class="chip chip-accent">${escapeHtml(b.source)}</span></div></div>
    ${b.totalWords ? `<div class="form-group"><div class="form-label">总字数</div><div>${b.totalWords.toLocaleString()}</div></div>` : ''}
    <div class="form-group"><div class="form-label">已摘抄</div><div>${excerpts.length} 条 / ${totalWords} 字</div></div>
    ${b.note ? `<div class="form-group"><div class="form-label">备注</div><div>${escapeHtml(b.note)}</div></div>` : ''}
    <div class="section-title" style="margin-top:16px">摘抄记录</div>
    ${excerpts.slice().reverse().map(e => `
      <div class="excerpt-entry" onclick="showExcerpt('${e.id}')">
        <div class="excerpt-date">${escapeHtml(e.date)} · ${e.wordCount} 字</div>
        <div class="excerpt-content">${escapeHtml(e.content.slice(0,100))}${e.content.length>100?'...':''}</div>
      </div>
    `).join('') || '<div class="empty-state" style="padding:16px"><div class="empty-text">暂无摘抄</div></div>'}
    <div class="flex gap-8 mt-12">
      <button class="btn btn-secondary btn-block" onclick="closeDetail();addExcerpt('${id}')">+ 摘抄</button>
      <button class="btn btn-danger" onclick="deleteBook('${id}')">删除</button>
    </div>
  `;
  openDetail(b.title, html, `<button class="btn btn-sm btn-secondary" onclick="editBook('${id}')">编辑</button>`);
}

function editBook(id) {
  closeDetail();
  const b = appData.books.find(x => x.id === id);
  if (!b) return;
  const sources = ['微信读书','起点读书','番茄小说','纸质书','TXT导入','其他'];
  const srcOptions = sources.map(s => `<option ${s===b.source?'selected':''}>${s}</option>`).join('');
  const html = `
    <div class="form-group"><label class="form-label">书名 *</label><input class="form-input" id="bk-title" value="${escapeHtml(b.title)}"></div>
    <div class="form-group"><label class="form-label">来源</label><select class="form-select" id="bk-source">${srcOptions}</select></div>
    <div class="form-group"><label class="form-label">总字数（可选）</label><input class="form-input" id="bk-words" type="number" value="${b.totalWords||''}"></div>
    <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="bk-note" value="${escapeHtml(b.note)}"></div>
    <button class="btn btn-primary btn-block" onclick="saveBook('${id}')">保存</button>
  `;
  openSheet('编辑书籍', html);
}

function deleteBook(id) {
  if (!confirm('删除书籍将同时删除其所有摘抄记录，确定？')) return;
  appData.books = appData.books.filter(b => b.id !== id);
  appData.excerpts = appData.excerpts.filter(e => e.bookId !== id);
  saveData(appData);
  closeDetail();
  renderCurrentTab();
  showToast('已删除');
}

function addExcerpt(bookId) {
  const bookOptions = appData.books.map(b => `<option value="${b.id}" ${bookId===b.id?'selected':''}>${escapeHtml(b.title)}</option>`).join('');
  const html = `
    <div class="form-group"><label class="form-label">选择书籍</label>
      <select class="form-select" id="ex-book"><option value="">无关联</option>${bookOptions}</select>
    </div>
    <div class="form-group"><label class="form-label">摘抄内容</label><textarea class="form-textarea" id="ex-content" placeholder="粘贴或输入今日摘抄..." style="min-height:160px"></textarea></div>
    <div id="ex-count" style="font-size:12px;color:var(--text-muted);margin-top:-8px;margin-bottom:8px">0 字</div>
    <button class="btn btn-primary btn-block" onclick="saveExcerpt()">保存</button>
  `;
  openSheet('今日摘抄', html);
  $('ex-content').oninput = () => { $('ex-count').textContent = countWords($('ex-content').value) + ' 字'; };
}

function saveExcerpt(id) {
  const content = $('ex-content').value.trim();
  if (!content) { showToast('请输入内容'); return; }
  const excerpt = {
    id: id || uid(),
    bookId: $('ex-book').value || null,
    content,
    wordCount: countWords(content),
    date: id ? (appData.excerpts.find(e=>e.id===id)?.date || todayStr()) : todayStr(),
    createdAt: id ? (appData.excerpts.find(e=>e.id===id)?.createdAt || Date.now()) : Date.now()
  };
  if (id) {
    const idx = appData.excerpts.findIndex(e => e.id === id);
    if (idx >= 0) appData.excerpts[idx] = excerpt;
  } else {
    appData.excerpts.push(excerpt);
  }
  saveData(appData);
  closeSheet();
  renderCurrentTab();
  showToast(`已记录 ${excerpt.wordCount} 字`);
}

function showExcerpt(id) {
  const e = appData.excerpts.find(x => x.id === id);
  if (!e) return;
  const book = appData.books.find(b => b.id === e.bookId);
  const html = `
    ${book ? `<div class="form-group"><div class="form-label">来源</div><div>${escapeHtml(book.title)}</div></div>` : ''}
    <div class="form-group"><div class="form-label">日期</div><div>${escapeHtml(e.date)}</div></div>
    <div class="form-group"><div class="form-label">字数</div><div>${e.wordCount} 字</div></div>
    <div class="form-group"><div class="form-label">内容</div><div style="line-height:1.8;white-space:pre-wrap">${escapeHtml(e.content)}</div></div>
    <div class="flex gap-8 mt-12">
      <button class="btn btn-danger btn-block" onclick="deleteExcerpt('${id}')">删除</button>
    </div>
  `;
  openDetail('摘抄详情', html, `<button class="btn btn-sm btn-secondary" onclick="editExcerpt('${id}')">编辑</button>`);
}

function editExcerpt(id) {
  closeDetail();
  const e = appData.excerpts.find(x => x.id === id);
  if (!e) return;
  const bookOptions = appData.books.map(b => `<option value="${b.id}" ${e.bookId===b.id?'selected':''}>${escapeHtml(b.title)}</option>`).join('');
  const html = `
    <div class="form-group"><label class="form-label">选择书籍</label>
      <select class="form-select" id="ex-book"><option value="">无关联</option>${bookOptions}</select>
    </div>
    <div class="form-group"><label class="form-label">摘抄内容</label><textarea class="form-textarea" id="ex-content" style="min-height:160px">${escapeHtml(e.content)}</textarea></div>
    <div id="ex-count" style="font-size:12px;color:var(--text-muted)">${e.wordCount} 字</div>
    <button class="btn btn-primary btn-block" onclick="saveExcerpt('${id}')">保存</button>
  `;
  openSheet('编辑摘抄', html);
  $('ex-content').oninput = () => { $('ex-count').textContent = countWords($('ex-content').value) + ' 字'; };
}

function deleteExcerpt(id) {
  if (!confirm('确定删除？')) return;
  appData.excerpts = appData.excerpts.filter(e => e.id !== id);
  saveData(appData);
  closeDetail();
  renderCurrentTab();
  showToast('已删除');
}

/* ===================== 人物积累 ===================== */
function renderCharAccum() {
  pageTitle.textContent = '人物积累';
  pageSubtitle.textContent = `${appData.characters.length} 位角色`;
  const list = appData.characters.map(c => {
    const notes = appData.charNotes.filter(n => n.charId === c.id);
    const quotes = notes.filter(n => n.type === 'quote');
    return `
      <div class="list-item" onclick="showCharacter('${c.id}')">
        <div class="item-icon">${escapeHtml(c.name?.[0] || '?')}</div>
        <div class="item-body">
          <div class="item-title">${escapeHtml(c.name)}</div>
          <div class="item-desc">${escapeHtml(c.role || '未设定身份')}</div>
          <div class="item-meta">
            ${notes.length ? `<span class="chip">${notes.length} 条备注</span>` : ''}
            ${quotes.length ? `<span class="chip chip-accent">${quotes.length} 句金句</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');

  mainContent.innerHTML = `
    <div class="flex-between mb-12">
      <div class="section-title">角色档案</div>
      <div class="flex gap-8">
        <button class="btn btn-sm btn-secondary" onclick="addCharNote()">+ 备注</button>
        <button class="btn btn-sm btn-primary" onclick="addCharacter()">+ 角色</button>
      </div>
    </div>
    ${list || `<div class="empty-state"><div class="empty-icon">&#x1F464;</div><div class="empty-text">还没有角色档案</div></div>`}
  `;
}

function addCharacter() {
  const html = `
    <div class="form-group"><label class="form-label">姓名 *</label><input class="form-input" id="c-name" placeholder="角色姓名"></div>
    <div class="form-group"><label class="form-label">身份 / 角色定位</label><input class="form-input" id="c-role" placeholder="如：主角、反派、导师..."></div>
    <div class="form-group"><label class="form-label">外貌描写</label><textarea class="form-textarea" id="c-appearance" placeholder="外貌特征..."></textarea></div>
    <div class="form-group"><label class="form-label">性格特点</label><input class="form-input" id="c-personality" placeholder="性格关键词"></div>
    <div class="form-group"><label class="form-label">背景故事</label><textarea class="form-textarea" id="c-background" placeholder="出身、经历..."></textarea></div>
    <div class="form-group"><label class="form-label">人物关系</label><textarea class="form-textarea" id="c-relations" placeholder="与其他角色的关系..."></textarea></div>
    <div class="form-group"><label class="form-label">成长弧线</label><textarea class="form-textarea" id="c-arc" placeholder="角色在故事中的变化..."></textarea></div>
    <button class="btn btn-primary btn-block" onclick="saveCharacter()">保存</button>
  `;
  openSheet('新建角色', html);
}

function saveCharacter(id) {
  const name = $('c-name').value.trim();
  if (!name) { showToast('请输入姓名'); return; }
  const char = {
    id: id || uid(),
    name,
    role: $('c-role').value.trim(),
    appearance: $('c-appearance').value.trim(),
    personality: $('c-personality').value.trim(),
    background: $('c-background').value.trim(),
    relations: $('c-relations').value.trim(),
    arc: $('c-arc').value.trim()
  };
  if (id) {
    const idx = appData.characters.findIndex(c => c.id === id);
    if (idx >= 0) appData.characters[idx] = char;
  } else {
    appData.characters.push(char);
    // 自动添加到脉络图
    appData.graph.nodes.push({
      id: char.id, name: char.name,
      x: 50 + Math.random() * 60, y: 30 + Math.random() * 50,
      color: ''
    });
  }
  saveData(appData);
  closeSheet();
  renderCurrentTab();
  showToast(id ? '已更新' : '角色已创建');
}

function showCharacter(id) {
  const c = appData.characters.find(x => x.id === id);
  if (!c) return;
  const notes = appData.charNotes.filter(n => n.charId === id);
  const charNotes = notes.filter(n => n.type === 'note');
  const quotes = notes.filter(n => n.type === 'quote');
  const fields = [['身份',c.role],['外貌',c.appearance],['性格',c.personality],['背景',c.background],['关系',c.relations],['成长弧线',c.arc]];
  const html = `
    ${fields.map(([l,v]) => v ? `<div class="form-group"><div class="form-label">${l}</div><div style="line-height:1.7;white-space:pre-wrap">${escapeHtml(v)}</div></div>` : '').join('')}
    
    <div class="section-title" style="margin-top:16px">金句储备 (${quotes.length})</div>
    ${quotes.map(q => `
      <div class="quote-entry">
        <div class="quote-text">"${escapeHtml(q.content)}"</div>
        <div class="quote-time">${new Date(q.createdAt).toLocaleDateString('zh-CN')}</div>
      </div>
    `).join('') || '<div style="color:var(--text-muted);font-size:13px;padding:8px 0">暂无金句</div>'}

    <div class="section-title" style="margin-top:16px">人物补充 (${charNotes.length})</div>
    ${charNotes.map(n => `
      <div class="note-entry">
        <div class="note-text">${escapeHtml(n.content)}</div>
        <div class="note-time">${new Date(n.createdAt).toLocaleDateString('zh-CN')}</div>
      </div>
    `).join('') || '<div style="color:var(--text-muted);font-size:13px;padding:8px 0">暂无备注</div>'}

    <div class="flex gap-8 mt-12">
      <button class="btn btn-secondary btn-block" onclick="addCharNote('${id}','note')">+ 补充</button>
      <button class="btn btn-secondary btn-block" onclick="addCharNote('${id}','quote')">+ 金句</button>
      <button class="btn btn-danger" onclick="deleteCharacter('${id}')">删除</button>
    </div>
  `;
  openDetail(c.name, html, `<button class="btn btn-sm btn-secondary" onclick="editCharacter('${id}')">编辑</button>`);
}

function editCharacter(id) {
  closeDetail();
  const c = appData.characters.find(x => x.id === id);
  if (!c) return;
  const html = `
    <div class="form-group"><label class="form-label">姓名 *</label><input class="form-input" id="c-name" value="${escapeHtml(c.name)}"></div>
    <div class="form-group"><label class="form-label">身份 / 角色定位</label><input class="form-input" id="c-role" value="${escapeHtml(c.role)}"></div>
    <div class="form-group"><label class="form-label">外貌描写</label><textarea class="form-textarea" id="c-appearance">${escapeHtml(c.appearance)}</textarea></div>
    <div class="form-group"><label class="form-label">性格特点</label><input class="form-input" id="c-personality" value="${escapeHtml(c.personality)}"></div>
    <div class="form-group"><label class="form-label">背景故事</label><textarea class="form-textarea" id="c-background">${escapeHtml(c.background)}</textarea></div>
    <div class="form-group"><label class="form-label">人物关系</label><textarea class="form-textarea" id="c-relations">${escapeHtml(c.relations)}</textarea></div>
    <div class="form-group"><label class="form-label">成长弧线</label><textarea class="form-textarea" id="c-arc">${escapeHtml(c.arc)}</textarea></div>
    <button class="btn btn-primary btn-block" onclick="saveCharacter('${id}')">保存</button>
  `;
  openSheet('编辑角色', html);
}

function deleteCharacter(id) {
  if (!confirm('确定删除此角色及所有备注？')) return;
  appData.characters = appData.characters.filter(c => c.id !== id);
  appData.charNotes = appData.charNotes.filter(n => n.charId !== id);
  appData.graph.nodes = appData.graph.nodes.filter(n => n.id !== id);
  appData.graph.edges = appData.graph.edges.filter(e => e.from !== id && e.to !== id);
  saveData(appData);
  closeDetail();
  renderCurrentTab();
  showToast('已删除');
}

function addCharNote(charId, type) {
  if (charId) closeDetail();
  const isQuote = type === 'quote';
  const charOptions = appData.characters.map(c => `<option value="${c.id}" ${charId===c.id?'selected':''}>${escapeHtml(c.name)}</option>`).join('');
  const html = `
    <div class="form-group"><label class="form-label">关联角色</label>
      <select class="form-select" id="cn-char"><option value="">无</option>${charOptions}</select>
    </div>
    <div class="form-group"><label class="form-label">类型</label>
      <select class="form-select" id="cn-type">
        <option value="note" ${!isQuote?'selected':''}>人物补充</option>
        <option value="quote" ${isQuote?'selected':''}>金句储备</option>
      </select>
    </div>
    <div class="form-group"><label class="form-label">内容</label><textarea class="form-textarea" id="cn-content" placeholder="${isQuote?'输入角色金句...':'补充人物细节...'}" style="min-height:120px"></textarea></div>
    <button class="btn btn-primary btn-block" onclick="saveCharNote()">保存</button>
  `;
  openSheet(isQuote ? '添加金句' : '添加备注', html);
}

function saveCharNote(id) {
  const content = $('cn-content').value.trim();
  if (!content) { showToast('请输入内容'); return; }
  const note = {
    id: id || uid(),
    charId: $('cn-char').value || null,
    type: $('cn-type').value,
    content,
    createdAt: id ? (appData.charNotes.find(n=>n.id===id)?.createdAt || Date.now()) : Date.now()
  };
  if (id) {
    const idx = appData.charNotes.findIndex(n => n.id === id);
    if (idx >= 0) appData.charNotes[idx] = note;
  } else {
    appData.charNotes.push(note);
  }
  saveData(appData);
  closeSheet();
  renderCurrentTab();
  showToast('已保存');
}

/* ===================== 素材库 ===================== */
function renderMaterialLib() {
  pageTitle.textContent = '素材库';
  const totalSize = appData.materials.reduce((s,m) => s + (m.content||'').length, 0);
  pageSubtitle.textContent = `${appData.materials.length} 部 · ${(totalSize/10000).toFixed(1)} 万字`;
  const list = appData.materials.map(m => `
    <div class="list-item" onclick="showMaterial('${m.id}')">
      <div class="item-icon">&#x1F4C4;</div>
      <div class="item-body">
        <div class="item-title">${escapeHtml(m.title)}</div>
        <div class="item-desc">${(m.content.length/10000).toFixed(1)} 万字 · ${new Date(m.addedAt).toLocaleDateString('zh-CN')}</div>
      </div>
    </div>
  `).join('');

  mainContent.innerHTML = `
    <div class="flex-between mb-12">
      <div class="section-title">TXT 小说素材</div>
      <button class="btn btn-sm btn-primary" onclick="uploadTxt()">+ 上传</button>
    </div>
    ${list || `<div class="empty-state"><div class="empty-icon">&#x1F4C2;</div><div class="empty-text">上传 TXT 小说作为灵感素材库</div></div>`}
  `;
}

function uploadTxt() {
  txtInput.click();
}

txtInput.addEventListener('change', async e => {
  const files = Array.from(e.target.files);
  if (!files.length) return;
  for (const file of files) {
    if (!file.name.endsWith('.txt')) continue;
    try {
      const text = await file.text();
      appData.materials.push({
        id: uid(),
        title: file.name.replace(/\.txt$/i, ''),
        content: text,
        size: text.length,
        addedAt: Date.now()
      });
    } catch { showToast(`解析失败：${file.name}`); }
  }
  saveData(appData);
  txtInput.value = '';
  renderCurrentTab();
  showToast(`已添加 ${files.length} 个文件`);
});

function showMaterial(id) {
  const m = appData.materials.find(x => x.id === id);
  if (!m) return;
  const preview = m.content.slice(0, 500);
  const html = `
    <div class="form-group"><div class="form-label">字数</div><div>${(m.content.length/10000).toFixed(1)} 万字 (${m.content.length.toLocaleString()} 字)</div></div>
    <div class="form-group"><div class="form-label">添加时间</div><div>${new Date(m.addedAt).toLocaleString('zh-CN')}</div></div>
    <div class="form-group"><div class="form-label">内容预览</div><div style="line-height:1.8;white-space:pre-wrap;color:var(--text-secondary);font-size:13px;max-height:300px;overflow-y:auto">${escapeHtml(preview)}...</div></div>
    <div class="flex gap-8 mt-12">
      <button class="btn btn-danger btn-block" onclick="deleteMaterial('${id}')">删除</button>
    </div>
  `;
  openDetail(m.title, html);
}

function deleteMaterial(id) {
  if (!confirm('确定删除此素材？')) return;
  appData.materials = appData.materials.filter(m => m.id !== id);
  saveData(appData);
  closeDetail();
  renderCurrentTab();
  showToast('已删除');
}

/* ===================== 大纲 ===================== */
function renderOutline() {
  pageTitle.textContent = '大纲';
  const chapters = appData.outline.filter(o => o.type === 'chapter');
  pageSubtitle.textContent = `${chapters.length} 章`;
  const volumes = appData.outline.filter(o => o.type === 'volume');
  const orphans = appData.outline.filter(o => o.type === 'chapter' && !o.parentId);
  let html = '';
  volumes.forEach(vol => {
    html += `<div class="card" style="padding:12px 16px"><div class="card-title">${escapeHtml(vol.title)}</div>`;
    const children = appData.outline.filter(o => o.type === 'chapter' && o.parentId === vol.id);
    children.forEach(ch => { html += renderChapterItem(ch); });
    html += '</div>';
  });
  if (orphans.length) {
    html += `<div class="section-title" style="margin-top:8px">未分组章节</div>`;
    orphans.forEach(ch => { html += renderChapterItem(ch); });
  }
  mainContent.innerHTML = `
    <div class="flex-between mb-12">
      <div class="section-title">故事大纲</div>
      <div class="flex gap-8">
        <button class="btn btn-sm btn-secondary" onclick="addVolume()">+ 卷</button>
        <button class="btn btn-sm btn-primary" onclick="addChapter()">+ 章</button>
      </div>
    </div>
    ${html || `<div class="empty-state"><div class="empty-icon">&#x1F4D6;</div><div class="empty-text">还没有章节</div></div>`}
  `;
}

function renderChapterItem(ch) {
  const sc = ch.status === 'done' ? 'chip-success' : ch.status === 'writing' ? 'chip-warning' : '';
  const st = ch.status === 'done' ? '已完成' : ch.status === 'writing' ? '写作中' : '构思中';
  return `
    <div class="list-item" onclick="showChapter('${ch.id}')" style="margin-bottom:6px">
      <div class="item-body">
        <div class="item-title">${escapeHtml(ch.title) || '未命名'}</div>
        <div class="item-desc">${escapeHtml(ch.summary?.slice(0,40) || '暂无梗概')}${ch.summary?.length>40?'...':''}</div>
        <div class="item-meta">
          <span class="chip ${sc}"><span class="status-dot ${ch.status||'idea'}"></span> ${st}</span>
          ${ch.wordCount ? `<span class="chip">${ch.wordCount} 字</span>` : ''}
        </div>
      </div>
    </div>
  `;
}

function addVolume() {
  openSheet('新建卷', `<div class="form-group"><label class="form-label">卷名</label><input class="form-input" id="v-title" placeholder="如：第一卷 风起"></div><button class="btn btn-primary btn-block" onclick="saveVolume()">保存</button>`);
}
function saveVolume() {
  const title = $('v-title').value.trim();
  if (!title) { showToast('请输入卷名'); return; }
  appData.outline.push({ id: uid(), type: 'volume', title });
  saveData(appData); closeSheet(); renderCurrentTab(); showToast('已创建');
}

function addChapter() {
  const volumes = appData.outline.filter(o => o.type === 'volume');
  const volOptions = volumes.map(v => `<option value="${v.id}">${escapeHtml(v.title)}</option>`).join('');
  openSheet('新建章节', `
    <div class="form-group"><label class="form-label">章节标题</label><input class="form-input" id="ch-title" placeholder="章节标题"></div>
    <div class="form-group"><label class="form-label">所属卷</label><select class="form-select" id="ch-parent"><option value="">无</option>${volOptions}</select></div>
    <div class="form-group"><label class="form-label">剧情梗概</label><textarea class="form-textarea" id="ch-summary" placeholder="本章剧情..."></textarea></div>
    <div class="form-group"><label class="form-label">状态</label><select class="form-select" id="ch-status"><option value="idea">构思中</option><option value="writing">写作中</option><option value="done">已完成</option></select></div>
    <div class="form-group"><label class="form-label">字数</label><input class="form-input" id="ch-words" type="number" placeholder="0"></div>
    <button class="btn btn-primary btn-block" onclick="saveChapter()">保存</button>
  `);
}
function saveChapter(id) {
  const title = $('ch-title').value.trim();
  if (!title) { showToast('请输入标题'); return; }
  const ch = {
    id: id || uid(), type: 'chapter',
    parentId: $('ch-parent')?.value || null,
    title, summary: $('ch-summary').value.trim(),
    status: $('ch-status')?.value || 'idea',
    wordCount: parseInt($('ch-words')?.value) || 0
  };
  if (id) {
    const idx = appData.outline.findIndex(o => o.id === id);
    if (idx >= 0) appData.outline[idx] = { ...appData.outline[idx], ...ch };
  } else { appData.outline.push(ch); }
  saveData(appData); closeSheet(); renderCurrentTab(); showToast(id?'已更新':'已创建');
}
function showChapter(id) {
  const ch = appData.outline.find(o => o.id === id);
  if (!ch || ch.type !== 'chapter') return;
  const st = ch.status === 'done' ? '已完成' : ch.status === 'writing' ? '写作中' : '构思中';
  const vol = ch.parentId ? appData.outline.find(o => o.id === ch.parentId) : null;
  const html = `
    <div class="form-group"><div class="form-label">所属卷</div><div>${vol ? escapeHtml(vol.title) : '未分组'}</div></div>
    <div class="form-group"><div class="form-label">状态</div><div><span class="chip ${ch.status==='done'?'chip-success':ch.status==='writing'?'chip-warning':''}"><span class="status-dot ${ch.status||'idea'}"></span> ${st}</span></div></div>
    <div class="form-group"><div class="form-label">字数</div><div>${ch.wordCount || 0} 字</div></div>
    <div class="form-group"><div class="form-label">剧情梗概</div><div style="line-height:1.7;white-space:pre-wrap">${escapeHtml(ch.summary) || '—'}</div></div>
    <div class="flex gap-8 mt-12">
      <button class="btn btn-secondary btn-block" onclick="saveDraftFromChapter('${id}')">转为存稿</button>
      <button class="btn btn-danger" onclick="deleteChapter('${id}')">删除</button>
    </div>
  `;
  openDetail(ch.title, html, `<button class="btn btn-sm btn-secondary" onclick="editChapter('${id}')">编辑</button>`);
}
function editChapter(id) {
  closeDetail();
  const ch = appData.outline.find(o => o.id === id);
  if (!ch || ch.type !== 'chapter') return;
  const volumes = appData.outline.filter(o => o.type === 'volume');
  const volOptions = volumes.map(v => `<option value="${v.id}" ${v.id===ch.parentId?'selected':''}>${escapeHtml(v.title)}</option>`).join('');
  openSheet('编辑章节', `
    <div class="form-group"><label class="form-label">章节标题</label><input class="form-input" id="ch-title" value="${escapeHtml(ch.title)}"></div>
    <div class="form-group"><label class="form-label">所属卷</label><select class="form-select" id="ch-parent"><option value="">无</option>${volOptions}</select></div>
    <div class="form-group"><label class="form-label">剧情梗概</label><textarea class="form-textarea" id="ch-summary">${escapeHtml(ch.summary)}</textarea></div>
    <div class="form-group"><label class="form-label">状态</label><select class="form-select" id="ch-status"><option value="idea" ${ch.status==='idea'?'selected':''}>构思中</option><option value="writing" ${ch.status==='writing'?'selected':''}>写作中</option><option value="done" ${ch.status==='done'?'selected':''}>已完成</option></select></div>
    <div class="form-group"><label class="form-label">字数</label><input class="form-input" id="ch-words" type="number" value="${ch.wordCount||0}"></div>
    <button class="btn btn-primary btn-block" onclick="saveChapter('${id}')">保存</button>
  `);
}
function deleteChapter(id) {
  if (!confirm('确定删除？')) return;
  appData.outline = appData.outline.filter(o => o.id !== id);
  saveData(appData); closeDetail(); renderCurrentTab(); showToast('已删除');
}
function saveDraftFromChapter(chId) {
  const ch = appData.outline.find(o => o.id === chId);
  if (!ch) return;
  appData.drafts.push({
    id: uid(), title: ch.title, content: ch.summary || '',
    wordCount: ch.wordCount || countWords(ch.summary||''),
    status: 'done', createdAt: Date.now(), updatedAt: Date.now()
  });
  saveData(appData);
  closeDetail();
  showToast('已转为存稿');
}

/* ===================== 灵感积累（关键词搜索素材库） ===================== */
function renderInspiration() {
  pageTitle.textContent = '灵感';
  pageSubtitle.textContent = '关键词捕捉 + 速记';
  const recentInsp = appData.inspirations.slice(-5).reverse().map(i => {
    const date = new Date(i.createdAt).toLocaleDateString('zh-CN',{month:'short',day:'numeric'});
    return `
      <div class="list-item" onclick="showInspiration('${i.id}')">
        <div class="item-body">
          <div class="item-title" style="white-space:normal;overflow:visible">${escapeHtml(i.content.slice(0,60))}${i.content.length>60?'...':''}</div>
          <div class="item-meta"><span class="chip">${date}</span></div>
        </div>
      </div>
    `;
  }).join('');

  mainContent.innerHTML = `
    <div class="card">
      <div class="card-title">素材捕捉</div>
      <div class="form-group" style="margin-bottom:10px">
        <input class="form-input" id="kw-input" placeholder="输入关键词搜索素材库..." oninput="searchKeywords(this.value)">
      </div>
      <div id="search-results" style="max-height:400px;overflow-y:auto">
        <div style="color:var(--text-muted);font-size:13px;padding:8px 0">输入关键词，从素材库中捕捉相关段落</div>
      </div>
    </div>

    <div class="flex-between mb-12 mt-12">
      <div class="section-title">灵感速记</div>
      <button class="btn btn-sm btn-primary" onclick="addInspiration()">+ 记录</button>
    </div>
    ${recentInsp || `<div class="empty-state" style="padding:20px"><div class="empty-text">还没有灵感记录</div></div>`}

    <div class="card" style="margin-top:16px">
      <button class="btn btn-secondary btn-block" onclick="uploadTxt()">+ 补充素材库（上传TXT）</button>
      <div style="font-size:12px;color:var(--text-muted);margin-top:8px;text-align:center">素材库现有 ${appData.materials.length} 部作品</div>
    </div>
  `;
}

let searchTimer = null;
function searchKeywords(kw) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => doSearch(kw), 300);
}

function doSearch(kw) {
  const container = $('search-results');
  if (!container) return;
  kw = kw.trim();
  if (!kw) {
    container.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:8px 0">输入关键词，从素材库中捕捉相关段落</div>';
    return;
  }
  if (!appData.materials.length) {
    container.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:8px 0">素材库为空，请先上传TXT小说</div>';
    return;
  }
  const results = [];
  const kwLower = kw.toLowerCase();
  appData.materials.forEach(m => {
    const text = m.content;
    let idx = 0;
    while ((idx = text.toLowerCase().indexOf(kwLower, idx)) !== -1) {
      const start = Math.max(0, idx - 60);
      const end = Math.min(text.length, idx + kw.length + 80);
      const snippet = text.slice(start, end);
      results.push({ materialId: m.id, materialTitle: m.title, snippet, pos: idx });
      idx += kw.length;
      if (results.length >= 30) break;
    }
  });
  if (!results.length) {
    container.innerHTML = `<div style="color:var(--text-muted);font-size:13px;padding:8px 0">未找到"${escapeHtml(kw)}"相关内容</div>`;
    return;
  }
  const highlightKw = escapeHtml(kw);
  container.innerHTML = `<div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">找到 ${results.length} 处匹配</div>` +
    results.map(r => {
      const text = escapeHtml(r.snippet).replace(new RegExp(highlightKw.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'), m => `<mark>${m}</mark>`);
      return `<div class="search-result"><div class="result-source">${escapeHtml(r.materialTitle)}</div><div class="result-text">${text}</div></div>`;
    }).join('');
}

function addInspiration() {
  const charOptions = appData.characters.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
  const chOptions = appData.outline.filter(o => o.type==='chapter').map(c => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('');
  openSheet('记录灵感', `
    <div class="form-group"><label class="form-label">灵感内容</label><textarea class="form-textarea" id="in-content" placeholder="突然想到的点子、对话、场景..." style="min-height:120px"></textarea></div>
    <div class="form-group"><label class="form-label">关联角色（可选）</label><select class="form-select" id="in-char"><option value="">无</option>${charOptions}</select></div>
    <div class="form-group"><label class="form-label">关联章节（可选）</label><select class="form-select" id="in-ch"><option value="">无</option>${chOptions}</select></div>
    <button class="btn btn-primary btn-block" onclick="saveInspiration()">保存</button>
  `);
}
function saveInspiration(id) {
  const content = $('in-content').value.trim();
  if (!content) { showToast('请输入内容'); return; }
  const charId = $('in-char')?.value;
  const chId = $('in-ch')?.value;
  const item = {
    id: id || uid(), content,
    refType: charId ? 'character' : chId ? 'chapter' : null,
    refId: charId || chId || null,
    createdAt: id ? (appData.inspirations.find(i=>i.id===id)?.createdAt || Date.now()) : Date.now()
  };
  if (id) {
    const idx = appData.inspirations.findIndex(i => i.id === id);
    if (idx >= 0) appData.inspirations[idx] = item;
  } else { appData.inspirations.push(item); }
  saveData(appData); closeSheet(); renderCurrentTab(); showToast('已记录');
}
function showInspiration(id) {
  const i = appData.inspirations.find(x => x.id === id);
  if (!i) return;
  let refHtml = '';
  if (i.refType === 'character') {
    const c = appData.characters.find(x => x.id === i.refId);
    refHtml = c ? `<div class="form-group"><div class="form-label">关联角色</div><div>${escapeHtml(c.name)}</div></div>` : '';
  } else if (i.refType === 'chapter') {
    const ch = appData.outline.find(x => x.id === i.refId);
    refHtml = ch ? `<div class="form-group"><div class="form-label">关联章节</div><div>${escapeHtml(ch.title)}</div></div>` : '';
  }
  openDetail('灵感详情', `
    <div class="form-group"><div class="form-label">内容</div><div style="line-height:1.7;white-space:pre-wrap">${escapeHtml(i.content)}</div></div>
    ${refHtml}
    <div class="form-group"><div class="form-label">时间</div><div>${new Date(i.createdAt).toLocaleString('zh-CN')}</div></div>
    <div class="flex gap-8 mt-12"><button class="btn btn-danger btn-block" onclick="deleteInspiration('${id}')">删除</button></div>
  `, `<button class="btn btn-sm btn-secondary" onclick="editInspiration('${id}')">编辑</button>`);
}
function editInspiration(id) {
  closeDetail();
  const i = appData.inspirations.find(x => x.id === id);
  if (!i) return;
  const charOptions = appData.characters.map(c => `<option value="${c.id}" ${i.refType==='character'&&i.refId===c.id?'selected':''}>${escapeHtml(c.name)}</option>`).join('');
  const chOptions = appData.outline.filter(o => o.type==='chapter').map(c => `<option value="${c.id}" ${i.refType==='chapter'&&i.refId===c.id?'selected':''}>${escapeHtml(c.title)}</option>`).join('');
  openSheet('编辑灵感', `
    <div class="form-group"><label class="form-label">灵感内容</label><textarea class="form-textarea" id="in-content" style="min-height:120px">${escapeHtml(i.content)}</textarea></div>
    <div class="form-group"><label class="form-label">关联角色（可选）</label><select class="form-select" id="in-char"><option value="">无</option>${charOptions}</select></div>
    <div class="form-group"><label class="form-label">关联章节（可选）</label><select class="form-select" id="in-ch"><option value="">无</option>${chOptions}</select></div>
    <button class="btn btn-primary btn-block" onclick="saveInspiration('${id}')">保存</button>
  `);
}
function deleteInspiration(id) {
  if (!confirm('确定删除？')) return;
  appData.inspirations = appData.inspirations.filter(i => i.id !== id);
  saveData(appData); closeDetail(); renderCurrentTab(); showToast('已删除');
}

/* ===================== 存稿管理 ===================== */
function renderDrafts() {
  pageTitle.textContent = '存稿管理';
  const totalWords = appData.drafts.reduce((s,d) => s + (d.wordCount||0), 0);
  pageSubtitle.textContent = `${appData.drafts.length} 篇 · ${totalWords.toLocaleString()} 字`;

  const list = appData.drafts.slice().reverse().map(d => `
    <div class="list-item" onclick="showDraft('${d.id}')">
      <div class="item-body">
        <div class="item-title">${escapeHtml(d.title)}</div>
        <div class="item-desc">${d.wordCount || 0} 字 · ${new Date(d.updatedAt).toLocaleDateString('zh-CN')}</div>
        <div class="item-meta">
          <span class="chip chip-success"><span class="status-dot done"></span> 已完成</span>
        </div>
      </div>
    </div>
  `).join('');

  mainContent.innerHTML = `
    <div class="flex gap-8 mb-12">
      <button class="btn btn-secondary btn-block" onclick="showGraph()">人物脉络图</button>
      <button class="btn btn-secondary btn-block" onclick="showWorldviewDocs()">世界观文档</button>
    </div>
    <div class="flex-between mb-12">
      <div class="section-title">已完成存稿</div>
      <button class="btn btn-sm btn-primary" onclick="addDraft()">+ 新建</button>
    </div>
    ${list || `<div class="empty-state"><div class="empty-icon">&#x1F4DD;</div><div class="empty-text">还没有存稿</div></div>`}
  `;
}

function addDraft() {
  openSheet('新建存稿', `
    <div class="form-group"><label class="form-label">标题</label><input class="form-input" id="dr-title" placeholder="存稿标题"></div>
    <div class="form-group"><label class="form-label">正文</label><textarea class="form-textarea" id="dr-content" placeholder="正文内容..." style="min-height:200px"></textarea></div>
    <div id="dr-count" style="font-size:12px;color:var(--text-muted);margin-top:-8px">0 字</div>
    <button class="btn btn-primary btn-block" onclick="saveDraft()">保存</button>
  `);
  $('dr-content').oninput = () => { $('dr-count').textContent = countWords($('dr-content').value) + ' 字'; };
}

function saveDraft(id) {
  const title = $('dr-title').value.trim();
  if (!title) { showToast('请输入标题'); return; }
  const content = $('dr-content').value;
  const draft = {
    id: id || uid(), title, content,
    wordCount: countWords(content),
    status: 'done',
    createdAt: id ? (appData.drafts.find(d=>d.id===id)?.createdAt || Date.now()) : Date.now(),
    updatedAt: Date.now()
  };
  if (id) {
    const idx = appData.drafts.findIndex(d => d.id === id);
    if (idx >= 0) appData.drafts[idx] = draft;
  } else { appData.drafts.push(draft); }
  saveData(appData); closeSheet(); renderCurrentTab(); showToast('已保存');
}

function showDraft(id) {
  const d = appData.drafts.find(x => x.id === id);
  if (!d) return;
  openDetail(d.title, `
    <div class="form-group"><div class="form-label">字数</div><div>${d.wordCount} 字</div></div>
    <div class="form-group"><div class="form-label">创建时间</div><div>${new Date(d.createdAt).toLocaleString('zh-CN')}</div></div>
    <div class="form-group"><div class="form-label">更新时间</div><div>${new Date(d.updatedAt).toLocaleString('zh-CN')}</div></div>
    <div class="form-group"><div class="form-label">正文</div><div style="line-height:1.8;white-space:pre-wrap;font-size:14px">${escapeHtml(d.content) || '—'}</div></div>
    <div class="flex gap-8 mt-12">
      <button class="btn btn-secondary btn-block" onclick="extractWorldview('${id}')">提取世界观</button>
      <button class="btn btn-danger" onclick="deleteDraft('${id}')">删除</button>
    </div>
  `, `<button class="btn btn-sm btn-secondary" onclick="editDraft('${id}')">编辑</button>`);
}

function editDraft(id) {
  closeDetail();
  const d = appData.drafts.find(x => x.id === id);
  if (!d) return;
  openSheet('编辑存稿', `
    <div class="form-group"><label class="form-label">标题</label><input class="form-input" id="dr-title" value="${escapeHtml(d.title)}"></div>
    <div class="form-group"><label class="form-label">正文</label><textarea class="form-textarea" id="dr-content" style="min-height:200px">${escapeHtml(d.content)}</textarea></div>
    <div id="dr-count" style="font-size:12px;color:var(--text-muted)">${d.wordCount} 字</div>
    <button class="btn btn-primary btn-block" onclick="saveDraft('${id}')">保存</button>
  `);
  $('dr-content').oninput = () => { $('dr-count').textContent = countWords($('dr-content').value) + ' 字'; };
}

function deleteDraft(id) {
  if (!confirm('确定删除？')) return;
  appData.drafts = appData.drafts.filter(d => d.id !== id);
  saveData(appData); closeDetail(); renderCurrentTab(); showToast('已删除');
}

/* ---- 世界观提取 ---- */
function extractWorldview(draftId) {
  const d = appData.drafts.find(x => x.id === draftId);
  if (!d) return;
  const text = d.content || '';
  if (text.length < 50) { showToast('存稿内容过少，无法提取'); return; }

  // 地点：常见地点后缀
  const placeWords = ['城','镇','村','山','谷','宫','殿','阁','楼','院','岛','海','湖','河','林','漠','原','坊','市','寺','庙','观','洞','寨','堡','关'];
  const places = extractBySuffix(text, placeWords, 2, 5);

  // 组织/势力
  const orgWords = ['门','派','宗','教','帮','会','盟','阁','司','部','营','卫','府','院','堂','馆'];
  const orgs = extractBySuffix(text, orgWords, 2, 5);

  // 称谓/头衔
  const titleWords = ['帝','王','侯','公','帅','将','相','丞','使','主','长','老','君','仙','尊','圣'];
  const titles = extractBySuffix(text, titleWords, 1, 4);

  // 人物名：从角色档案中匹配 + 常见姓氏
  const knownNames = appData.characters.map(c => c.name);
  const foundNames = new Set(knownNames.filter(name => text.includes(name)));
  const commonSurnames = '张李王赵刘陈杨黄周吴徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏付方白邹孟熊秦邱江尹薛闫段雷侯龙史黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤'.split('');
  commonSurnames.forEach(s => {
    const regex = new RegExp(s + '[\\u4e00-\\u9fa5]{1,2}', 'g');
    let m;
    while ((m = regex.exec(text)) !== null) {
      const name = m[0];
      if (name.length >= 2 && name.length <= 3 && !['这个','那个','什么','怎么','因为','所以','但是','然后','就是','不是','没有','可以','我们','你们','他们','自己','现在','今天','明天','昨天','时间','地方','事情','时候','一下','一个','一样','一直','一起','不过'].includes(name)) {
        foundNames.add(name);
      }
    }
  });

  const doc = {
    id: uid(),
    title: `世界观·${d.title}·${new Date().toLocaleDateString('zh-CN')}`,
    content: '',
    extractedFrom: d.title,
    createdAt: Date.now()
  };
  doc.content = `# 世界观提取 — ${d.title}\n提取时间：${new Date().toLocaleString('zh-CN')}\n\n## 地点\n${places.join('、') || '未识别'}\n\n## 组织/势力\n${orgs.join('、') || '未识别'}\n\n## 称谓/头衔\n${titles.join('、') || '未识别'}\n\n## 人物名\n${Array.from(foundNames).join('、') || '未识别'}\n\n---\n可手动编辑补充，保存后归档。`;

  appData.worldviewDocs.push(doc);
  saveData(appData);
  closeDetail();
  showWorldviewDoc(doc.id);
  showToast('世界观已提取');
}

function extractBySuffix(text, suffixes, minPrefix, maxPrefix) {
  const results = new Set();
  const textArr = text.split(/[\s\u3000\uff0c\u3002\uff01\uff1f\uff1b\uff1a""''\uff08\uff09\u3001]/);
  textArr.forEach(word => {
    suffixes.forEach(suf => {
      const idx = word.indexOf(suf);
      if (idx > 0 && idx >= minPrefix && idx <= maxPrefix) {
        const prefix = word.slice(0, idx);
        if (/^[\u4e00-\u9fa5]+$/.test(prefix) && prefix.length >= minPrefix && prefix.length <= maxPrefix) {
          results.add(prefix + suf);
        }
      }
    });
  });
  return Array.from(results).slice(0, 20);
}

function showWorldviewDocs() {
  const list = appData.worldviewDocs.slice().reverse().map(w => `
    <div class="list-item" onclick="showWorldviewDoc('${w.id}')">
      <div class="item-icon">&#x1F30D;</div>
      <div class="item-body">
        <div class="item-title">${escapeHtml(w.title)}</div>
        <div class="item-desc">提取自：${escapeHtml(w.extractedFrom || '手动创建')} · ${new Date(w.createdAt).toLocaleDateString('zh-CN')}</div>
      </div>
    </div>
  `).join('');
  openDetail('世界观文档', `
    ${list || '<div class="empty-state" style="padding:30px"><div class="empty-text">暂无世界观文档<br>在存稿详情中点击"提取世界观"生成</div></div>'}
  `);
}

function showWorldviewDoc(id) {
  const w = appData.worldviewDocs.find(x => x.id === id);
  if (!w) return;
  openDetail(w.title, `
    <div class="form-group"><div class="form-label">来源</div><div>${escapeHtml(w.extractedFrom) || '手动创建'}</div></div>
    <div class="form-group"><div class="form-label">创建时间</div><div>${new Date(w.createdAt).toLocaleString('zh-CN')}</div></div>
    <div class="form-group"><div class="form-label">内容</div><div style="line-height:1.8;white-space:pre-wrap;font-size:14px">${escapeHtml(w.content)}</div></div>
    <div class="flex gap-8 mt-12">
      <button class="btn btn-secondary btn-block" onclick="editWorldviewDoc('${id}')">编辑</button>
      <button class="btn btn-danger" onclick="deleteWorldviewDoc('${id}')">删除</button>
    </div>
  `);
}

function editWorldviewDoc(id) {
  closeDetail();
  const w = appData.worldviewDocs.find(x => x.id === id);
  if (!w) return;
  openSheet('编辑世界观文档', `
    <div class="form-group"><label class="form-label">标题</label><input class="form-input" id="wv-title" value="${escapeHtml(w.title)}"></div>
    <div class="form-group"><label class="form-label">内容</label><textarea class="form-textarea" id="wv-content" style="min-height:240px">${escapeHtml(w.content)}</textarea></div>
    <button class="btn btn-primary btn-block" onclick="saveWorldviewDoc('${id}')">保存</button>
  `);
}

function saveWorldviewDoc(id) {
  const w = appData.worldviewDocs.find(x => x.id === id);
  if (!w) return;
  w.title = $('wv-title').value.trim();
  w.content = $('wv-content').value;
  saveData(appData); closeSheet(); showToast('已保存');
}

function deleteWorldviewDoc(id) {
  if (!confirm('确定删除？')) return;
  appData.worldviewDocs = appData.worldviewDocs.filter(w => w.id !== id);
  saveData(appData); closeDetail(); showToast('已删除');
}

/* ===================== 人物脉络图 ===================== */
function showGraph() {
  closeDetail();
  const html = `
    <div class="graph-toolbar">
      <button class="btn btn-sm btn-primary" onclick="addGraphNode()">+ 角色</button>
      <button class="btn btn-sm btn-secondary" onclick="addGraphEdge()">+ 关系</button>
      <button class="btn btn-sm btn-secondary" onclick="syncGraphNodes()">同步角色</button>
      <button class="btn btn-sm btn-danger" id="graph-del-btn" onclick="deleteGraphSelected()" disabled>删除选中</button>
    </div>
    <div class="graph-container" id="graph-container">
      <canvas class="graph-canvas" id="graph-canvas"></canvas>
    </div>
    <div style="font-size:12px;color:var(--text-muted);margin-top:8px;text-align:center">拖拽节点调整位置 · 点击选中 · 查看详情</div>
  `;
  openDetail('人物脉络图', html);
  setTimeout(initGraph, 100);
}

function initGraph() {
  const container = $('graph-container');
  const canvas = $('graph-canvas');
  if (!container || !canvas) return;
  const rect = container.getBoundingClientRect();
  canvas.width = rect.width * 2;
  canvas.height = rect.height * 2;
  canvas.style.width = rect.width + 'px';
  canvas.style.height = rect.height + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);

  // 渲染节点 DOM
  container.querySelectorAll('.graph-node').forEach(n => n.remove());
  appData.graph.nodes.forEach(node => {
    const el = document.createElement('div');
    el.className = 'graph-node' + (node.id === graphState.selectedNode ? ' selected' : '');
    el.textContent = node.name;
    el.style.left = node.x + '%';
    el.style.top = node.y + '%';
    el.dataset.id = node.id;
    el.addEventListener('pointerdown', e => startDragNode(e, node.id));
    el.addEventListener('click', e => { e.stopPropagation(); selectNode(node.id); });
    container.appendChild(el);
  });

  drawGraphEdges();
}

function drawGraphEdges() {
  const canvas = $('graph-canvas');
  const container = $('graph-container');
  if (!canvas || !container) return;
  const ctx = canvas.getContext('2d');
  const rect = container.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width * 2, rect.height * 2);
  ctx.strokeStyle = '#D4915C';
  ctx.lineWidth = 2;
  ctx.fillStyle = '#8C7A65';
  ctx.font = '12px sans-serif';

  appData.graph.edges.forEach(edge => {
    const from = appData.graph.nodes.find(n => n.id === edge.from);
    const to = appData.graph.nodes.find(n => n.id === edge.to);
    if (!from || !to) return;
    const x1 = from.x / 100 * rect.width;
    const y1 = from.y / 100 * rect.height;
    const x2 = to.x / 100 * rect.width;
    const y2 = to.y / 100 * rect.height;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    // 箭头
    const angle = Math.atan2(y2-y1, x2-x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 10*Math.cos(angle-0.4), y2 - 10*Math.sin(angle-0.4));
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 10*Math.cos(angle+0.4), y2 - 10*Math.sin(angle+0.4));
    ctx.stroke();
    // 标签
    if (edge.label) {
      const mx = (x1+x2)/2, my = (y1+y2)/2;
      ctx.fillText(edge.label, mx+4, my-4);
    }
  });
}

function startDragNode(e, nodeId) {
  e.preventDefault();
  const container = $('graph-container');
  const rect = container.getBoundingClientRect();
  const node = appData.graph.nodes.find(n => n.id === nodeId);
  if (!node) return;
  const nodeEl = e.target;
  graphState.dragging = nodeId;
  selectNode(nodeId);

  const onMove = ev => {
    if (graphState.dragging !== nodeId) return;
    const x = ((ev.clientX - rect.left) / rect.width) * 100;
    const y = ((ev.clientY - rect.top) / rect.height) * 100;
    node.x = Math.max(5, Math.min(95, x));
    node.y = Math.max(5, Math.min(95, y));
    nodeEl.style.left = node.x + '%';
    nodeEl.style.top = node.y + '%';
    drawGraphEdges();
  };
  const onUp = () => {
    graphState.dragging = null;
    saveData(appData);
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
  };
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onUp);
}

function selectNode(id) {
  graphState.selectedNode = id;
  document.querySelectorAll('.graph-node').forEach(el => {
    el.classList.toggle('selected', el.dataset.id === id);
  });
  const delBtn = $('graph-del-btn');
  if (delBtn) delBtn.disabled = !id;
}

function addGraphNode() {
  const charOptions = appData.characters.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
  openSheet('添加节点', `
    <div class="form-group"><label class="form-label">选择角色</label>
      <select class="form-select" id="gn-char"><option value="">自定义名称</option>${charOptions}</select>
    </div>
    <div class="form-group"><label class="form-label">或输入名称</label><input class="form-input" id="gn-name" placeholder="节点名称"></div>
    <button class="btn btn-primary btn-block" onclick="saveGraphNode()">添加</button>
  `);
  $('gn-char').onchange = () => { $('gn-name').value = appData.characters.find(c=>c.id===$('gn-char').value)?.name || ''; };
}

function saveGraphNode() {
  const charId = $('gn-char').value;
  const name = $('gn-name').value.trim() || appData.characters.find(c=>c.id===charId)?.name;
  if (!name) { showToast('请输入名称'); return; }
  const node = { id: charId || uid(), name, x: 50 + Math.random()*30, y: 50 + Math.random()*30, color: '' };
  if (!appData.graph.nodes.find(n => n.id === node.id)) {
    appData.graph.nodes.push(node);
  }
  saveData(appData); closeSheet(); initGraph(); showToast('已添加');
}

function addGraphEdge() {
  const nodeOptions = appData.graph.nodes.map(n => `<option value="${n.id}">${escapeHtml(n.name)}</option>`).join('');
  if (appData.graph.nodes.length < 2) { showToast('至少需要2个节点'); return; }
  openSheet('添加关系', `
    <div class="form-group"><label class="form-label">起点</label><select class="form-select" id="ge-from">${nodeOptions}</select></div>
    <div class="form-group"><label class="form-label">终点</label><select class="form-select" id="ge-to">${nodeOptions}</select></div>
    <div class="form-group"><label class="form-label">关系描述</label><input class="form-input" id="ge-label" placeholder="如：师徒、父子、敌对"></div>
    <button class="btn btn-primary btn-block" onclick="saveGraphEdge()">添加</button>
  `);
}

function saveGraphEdge() {
  const from = $('ge-from').value;
  const to = $('ge-to').value;
  if (from === to) { showToast('起点终点不能相同'); return; }
  appData.graph.edges.push({ id: uid(), from, to, label: $('ge-label').value.trim() });
  saveData(appData); closeSheet(); initGraph(); showToast('已添加');
}

function deleteGraphSelected() {
  if (!graphState.selectedNode) return;
  const id = graphState.selectedNode;
  appData.graph.nodes = appData.graph.nodes.filter(n => n.id !== id);
  appData.graph.edges = appData.graph.edges.filter(e => e.from !== id && e.to !== id);
  graphState.selectedNode = null;
  saveData(appData); initGraph(); showToast('已删除');
}

function syncGraphNodes() {
  // 把所有角色同步到脉络图
  let added = 0;
  appData.characters.forEach(c => {
    if (!appData.graph.nodes.find(n => n.id === c.id)) {
      appData.graph.nodes.push({ id: c.id, name: c.name, x: 30+Math.random()*40, y: 30+Math.random()*40, color: '' });
      added++;
    }
  });
  saveData(appData); initGraph();
  showToast(added ? `已同步 ${added} 个角色` : '已全部同步');
}

/* ===================== 更多 ===================== */
function renderMore() {
  pageTitle.textContent = '更多';
  pageSubtitle.textContent = '作品信息 · 数据管理';
  const stats = {
    books: appData.books.length,
    excerpts: appData.excerpts.length,
    excerptWords: appData.excerpts.reduce((s,e)=>s+(e.wordCount||0),0),
    characters: appData.characters.length,
    charNotes: appData.charNotes.length,
    materials: appData.materials.length,
    materialWords: appData.materials.reduce((s,m)=>s+m.content.length,0),
    drafts: appData.drafts.length,
    draftWords: appData.drafts.reduce((s,d)=>s+(d.wordCount||0),0),
    inspirations: appData.inspirations.length,
    outline: appData.outline.filter(o=>o.type==='chapter').length
  };

  mainContent.innerHTML = `
    <div class="section-title">作品信息</div>
    <div class="card">
      <div class="flex-between" style="margin-bottom:10px">
        <div style="font-size:16px;font-weight:600;font-family:var(--font-serif)">${escapeHtml(appData.overview.title) || '<span style="color:var(--text-muted)">未命名作品</span>'}</div>
        <button class="btn btn-sm btn-secondary" onclick="editOverview()">编辑</button>
      </div>
      <div style="font-size:13px;color:var(--text-secondary);line-height:1.7">
        ${appData.overview.genre ? `<div>类型：${escapeHtml(appData.overview.genre)}</div>` : ''}
        ${appData.overview.theme ? `<div>主题：${escapeHtml(appData.overview.theme)}</div>` : ''}
        ${appData.overview.logline ? `<div style="font-style:italic;margin-top:4px">${escapeHtml(appData.overview.logline)}</div>` : ''}
      </div>
    </div>

    <div class="section-title" style="margin-top:20px">数据统计</div>
    <div class="stats-grid mb-12">
      <div class="stat-box"><div class="stat-num">${stats.excerpts}</div><div class="stat-label">摘抄</div></div>
      <div class="stat-box"><div class="stat-num">${stats.characters}</div><div class="stat-label">角色</div></div>
      <div class="stat-box"><div class="stat-num">${stats.drafts}</div><div class="stat-label">存稿</div></div>
    </div>
    <div class="card" style="font-size:13px;color:var(--text-secondary);line-height:2">
      <div>摘抄总字数：${stats.excerptWords.toLocaleString()}</div>
      <div>素材库：${stats.materials} 部 / ${(stats.materialWords/10000).toFixed(1)} 万字</div>
      <div>存稿总字数：${stats.draftWords.toLocaleString()}</div>
      <div>人物备注/金句：${stats.charNotes} 条</div>
      <div>灵感记录：${stats.inspirations} 条</div>
      <div>大纲章节：${stats.outline} 章</div>
    </div>

    <div class="section-title" style="margin-top:20px">数据管理</div>
    <div class="card">
      <button class="btn btn-secondary btn-block mb-12" onclick="exportData()">导出备份 JSON</button>
      <button class="btn btn-secondary btn-block mb-12" onclick="triggerImport()">导入备份 JSON</button>
      <button class="btn btn-danger btn-block" onclick="clearAll()">清空所有数据</button>
    </div>
    <div style="text-align:center;padding:20px;font-size:12px;color:var(--text-muted)">
      墨笺 v2.0 · 数据仅存于本设备<br>建议定期导出备份
    </div>
  `;
}

function editOverview() {
  const o = appData.overview;
  openSheet('编辑作品信息', `
    <div class="form-group"><label class="form-label">书名</label><input class="form-input" id="ov-title" value="${escapeHtml(o.title)}"></div>
    <div class="form-group"><label class="form-label">类型</label><input class="form-input" id="ov-genre" value="${escapeHtml(o.genre)}" placeholder="如：悬疑、科幻、言情..."></div>
    <div class="form-group"><label class="form-label">主题</label><input class="form-input" id="ov-theme" value="${escapeHtml(o.theme)}" placeholder="核心主题"></div>
    <div class="form-group"><label class="form-label">字数目标</label><input class="form-input" id="ov-goal" type="number" value="${o.wordGoal||''}" placeholder="如：300000"></div>
    <div class="form-group"><label class="form-label">一句话简介</label><input class="form-input" id="ov-logline" value="${escapeHtml(o.logline)}" placeholder="一句话概括故事"></div>
    <div class="form-group"><label class="form-label">故事梗概</label><textarea class="form-textarea" id="ov-synopsis" placeholder="故事梗概...">${escapeHtml(o.synopsis)}</textarea></div>
    <button class="btn btn-primary btn-block" onclick="saveOverview()">保存</button>
  `);
}

function saveOverview() {
  appData.overview.title = $('ov-title').value.trim();
  appData.overview.genre = $('ov-genre').value.trim();
  appData.overview.theme = $('ov-theme').value.trim();
  appData.overview.wordGoal = parseInt($('ov-goal').value) || 0;
  appData.overview.logline = $('ov-logline').value.trim();
  appData.overview.synopsis = $('ov-synopsis').value.trim();
  saveData(appData); closeSheet(); renderCurrentTab(); showToast('已保存');
}

/* ===================== 导入导出 ===================== */
function triggerImport() { fileInput.click(); }
fileInput.addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    if (importData(ev.target.result)) {
      appData = loadData();
      renderCurrentTab();
    }
  };
  reader.readAsText(file);
  fileInput.value = '';
});

function clearAll() {
  if (!confirm('确定清空所有数据？此操作不可恢复！建议先导出备份。')) return;
  if (!confirm('再次确认：所有角色、章节、灵感、素材等数据将被永久删除？')) return;
  localStorage.removeItem(STORE_KEY);
  localStorage.removeItem(BACKUP_KEY);
  appData = defaultData();
  saveData(appData);
  renderCurrentTab();
  showToast('数据已清空');
}

/* ===================== 初始化 ===================== */
renderCurrentTab();
