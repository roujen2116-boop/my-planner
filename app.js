'use strict';
/* ===== Dữ liệu =====
   Mỗi mục là một bản ghi {id, t: loại, u: lúc sửa, ...}. Xoá thì đánh dấu d:1.
   Khi đồng bộ, bản ghi nào sửa sau thì được giữ, nên hai máy gộp vào nhau không mất mục nào. */
const KEY = 'planner.data', CFG = 'planner.cfg';
const native = window.webkit?.messageHandlers?.planner;
const parse = (s) => { try { return JSON.parse(s) || {}; } catch { return {}; } };
let rec = parse(localStorage.getItem(KEY)).rec || {};
let cfg = { bg: 'noel', op: 95, blur: 3, ...parse(localStorage.getItem(CFG)) };

const valid = (r) => r && typeof r === 'object' && typeof r.id === 'string' && typeof r.t === 'string' && Number.isFinite(r.u);
function merge(other) {
  let changed = false;
  for (const r of Object.values(other || {})) {
    if (!valid(r)) continue;
    const mine = rec[r.id];
    if (!mine || r.u > mine.u || (r.u === mine.u && JSON.stringify(r) > JSON.stringify(mine))) {
      if (mine && JSON.stringify(mine) === JSON.stringify(r)) continue;
      rec[r.id] = r; changed = true;
    }
  }
  return changed;
}
if (window.__NATIVE_DATA) merge(parse(window.__NATIVE_DATA).rec);

function persist() {
  const s = JSON.stringify({ app: 'planner', v: 1, rec });
  try { localStorage.setItem(KEY, s); } catch { if (!native) toast('Bộ nhớ trình duyệt đã đầy, chưa lưu được. Hãy xuất file sao lưu.'); }
  native?.postMessage({ type: 'save', data: s });
}
const saveCfg = () => localStorage.setItem(CFG, JSON.stringify(cfg));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function put(r) {
  const old = rec[r.id];
  rec[r.id] = { ...old, ...r, u: Math.max(Date.now(), (old?.u || 0) + 1) };
  persist(); Sync.soon();
  return rec[r.id];
}
function del(id, msg) {
  put({ id, d: 1 });
  render();
  toast(msg || 'Đã xoá.', () => { put({ id, d: 0 }); render(); });
}
const all = (t) => Object.values(rec).filter((r) => r.t === t && !r.d);
const get = (id) => (rec[id] && !rec[id].d ? rec[id] : null);
const byNew = (a, b) => (a.c || 0) - (b.c || 0);

/* ===== Ngày tháng, tiền ===== */
const p2 = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const dt = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const addD = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
const addM = (m, n) => { const d = dt(m); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
const today = () => iso(new Date());
const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const D2 = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const nice = (s) => { const d = dt(s); return `${DOW[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`; };
const monday = (s) => addD(s, -((dt(s).getDay() + 6) % 7));
const vnd = (n) => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toLocaleString('vi-VN') + ' đ';

// "50k" → 50.000 · "1,5tr" → 1.500.000 · "1tr5" → 1.500.000 · "50.000" → 50.000
function money(s) {
  s = String(s).toLowerCase().replace(/\s|đ|vnd/g, '');
  const m = s.match(/^(\d+(?:[.,]\d+)?)(k|n|ng|nghìn|ngàn|tr|triệu|m|tỷ|ty)(\d*)$/);
  if (m) {
    const unit = /^(k|n)/.test(m[2]) ? 1e3 : /^t[yỷ]/.test(m[2]) ? 1e9 : 1e6;
    return Math.round(parseFloat(m[1].replace(',', '.')) * unit + (m[3] ? (parseInt(m[3], 10) * unit) / 10 ** m[3].length : 0));
  }
  return /^\d[\d.,]*$/.test(s) ? parseInt(s.replace(/[.,]/g, ''), 10) : 0;
}

/* ===== Tiện ích giao diện ===== */
const $ = (s, e = document) => e.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CAT = { work: 'Công việc', study: 'Học tập', life: 'Cá nhân' };
const cls = (c) => (CAT[c] ? c : 'life');
const catSel = (v = cfg.cat || 'work') => `<select name="cat" aria-label="Nhóm">${Object.entries(CAT).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
const tag = (c) => `<span class="tag ${cls(c)}">${CAT[cls(c)]}</span>`;
const xBtn = (id, name) => `<button class="x" data-act="del" data-id="${esc(id)}" aria-label="Xoá ${esc(name)}">×</button>`;
// Màu riêng của sự kiện; không chọn thì lấy màu của nhóm
const COL = { sky: 'Xanh da trời', blue: 'Xanh dương', teal: 'Xanh ngọc', green: 'Xanh lá', lemon: 'Vàng chanh', peach: 'Cam đào', coral: 'Đỏ san hô', pink: 'Hồng', violet: 'Tím', sand: 'Nâu cát' };
const evCls = (e) => (Object.hasOwn(COL, e.col) ? 'c-' + e.col : cls(e.cat));
const dot = (e, id = '') => `<button type="button" class="dot" data-act="pal" data-id="${esc(id)}" aria-expanded="false" aria-label="Chọn màu${id ? ': ' + esc(e.x) : ''}" title="Chọn màu"><i class="${evCls(e)}"></i></button>`;
const palette = (col) => `<button type="button" class="auto" data-act="col" data-c="" aria-pressed="${!Object.hasOwn(COL, col)}">Theo nhóm</button>${Object.entries(COL).map(([k, n]) => `<button type="button" class="c-${k}" data-act="col" data-c="${k}" aria-pressed="${k === col}" aria-label="${n}" title="${n}"></button>`).join('')}`;
// Thứ tự: chưa kéo thì theo cách xếp sẵn; đã kéo thì theo o, mục mới chen vào theo giờ hoặc xuống cuối
const sorted = (l) => l.some((r) => Number.isFinite(r.o));
function arrange(list, base) {
  const l = [...list].sort(base);
  if (!sorted(l)) return l;
  const out = l.filter((r) => Number.isFinite(r.o)).sort((a, b) => a.o - b.o || byNew(a, b));
  for (const r of l.filter((x) => !Number.isFinite(x.o))) {
    const i = r.h ? out.findIndex((q) => q.h && q.h > r.h) : -1;
    if (i < 0) out.push(r); else out.splice(i, 0, r);
  }
  return out;
}
const grip = (r) => `<button type="button" class="grip" data-id="${esc(r.id)}" aria-label="Kéo để sắp xếp, hoặc bấm phím mũi tên lên xuống: ${esc(r.x)}" title="Kéo để sắp xếp"></button>`;
const long = (e) => !!e.de && e.de > e.date; // lịch kéo dài nhiều ngày: date là ngày đầu, de là ngày cuối
const covers = (e, d) => e.date === d || (long(e) && e.date <= d && d <= e.de);
const dm = (d, y) => `${dt(d).getDate()}/${dt(d).getMonth() + 1}${y ? '/' + dt(d).getFullYear() : ''}`;
const span = (e) => {
  if (!long(e)) return e.h ? e.h + (e.he ? ` – ${e.he}${e.he < e.h ? ' (hôm sau)' : ''}` : '') : '';
  const y = e.date.slice(0, 4) !== e.de.slice(0, 4);
  return `${e.h ? e.h + ' ' : ''}${dm(e.date, y)} → ${e.he ? e.he + ' ' : ''}${dm(e.de, y)}`;
};
const dates = (d, de = '') => `<label>Từ ngày <input type="date" name="date" value="${esc(d)}" aria-label="Ngày bắt đầu" required></label><label>đến <input type="date" name="de" value="${esc(de)}" aria-label="Ngày kết thúc (không bắt buộc)"></label>`;
const times = (h = '', he = '') => `<label>Từ giờ <input type="time" name="h" value="${esc(h)}" aria-label="Giờ bắt đầu (không bắt buộc)"></label><label>đến <input type="time" name="he" value="${esc(he)}" aria-label="Giờ kết thúc (không bắt buộc)"></label>`;
// Có giờ kết thúc thì phải có giờ bắt đầu
const badTime = (v, f) => {
  const no = (msg, el) => { toast(msg); f.elements[el].focus(); return true; };
  if (v.de && v.de < v.date) return no('Ngày kết thúc phải sau ngày bắt đầu.', 'de');
  if (v.he && !v.h) return no('Bạn điền thêm giờ bắt đầu nhé.', 'h');
  return false;
};
const when = (v) => { const de = v.de && v.de > v.date ? v.de : ''; return { date: v.date, de, h: v.h || '', he: !de && v.he === v.h ? '' : v.he || '' }; };
const inline = (r, label) => `<textarea rows="1" class="txt" data-edit="${esc(r.id)}" aria-label="${label}">${esc(r.x)}</textarea>`;
const fit = (el) => { el.style.height = '0'; el.style.height = el.scrollHeight + 'px'; };
const fitAll = (root) => root.querySelectorAll('.txt').forEach(fit);
let toastT;
function toast(msg, undo) {
  const el = $('#toast');
  el.textContent = msg;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Hoàn tác'; b.onclick = () => { el.classList.remove('on'); undo(); }; el.append(b); }
  el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), undo ? 7000 : 4000);
}

let view = 'month', day = today(), mon = day.slice(0, 7), shownToday = day;
let dialog = null; // hàm vẽ hộp thoại đang mở

/* ===== Lịch tháng ===== */
const evSort = (a, b) => (b.imp ? 1 : 0) - (a.imp ? 1 : 0) || (a.h || '99').localeCompare(b.h || '99') || byNew(a, b);
const dayEvs = (l) => arrange(l, (a, b) => (a.h || '').localeCompare(b.h || '') || byNew(a, b));
const cellEvs = (l) => (sorted(l) ? dayEvs(l).sort((a, b) => (b.imp ? 1 : 0) - (a.imp ? 1 : 0)) : l.sort(evSort));
const eventsOf = (d) => dayEvs(all('event').filter((e) => covers(e, d)));

function vMonth() {
  const start = monday(mon + '-01'), days = dt(addM(mon, 1)), last = new Date(days - 1).getDate();
  const weeks = Math.ceil((((dt(mon).getDay() + 6) % 7) + last) / 7);
  const ev = {}, td = {};
  const end = addD(start, weeks * 7 - 1);
  all('event').forEach((e) => {
    if (!long(e)) return (ev[e.date] ||= []).push(e);
    for (let d = e.date > start ? e.date : start; d <= e.de && d <= end; d = addD(d, 1)) (ev[d] ||= []).push(e);
  });
  all('todo').forEach((t) => { const o = (td[t.date] ||= [0, 0]); o[1]++; if (t.ok) o[0]++; });
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = addD(start, i), list = cellEvs(ev[d] || []), imp = list.some((e) => e.imp), t = td[d];
    cells += `<button class="cell ${d.slice(0, 7) !== mon ? 'out' : ''} ${d === today() ? 'today' : ''} ${imp ? 'imp' : ''}" data-act="pick" data-d="${d}" aria-label="${nice(d)}, ${list.length} ghi chú">
      <span class="num"><b>${dt(d).getDate()}</b>${t ? `<small title="Việc đã xong">${t[0]}/${t[1]}</small>` : ''}</span>
      ${list.slice(0, 3).map((e) => `<span class="ev ${evCls(e)}${long(e) ? (d > e.date ? ' fromprev' : '') + (d < e.de ? ' tonext' : '') : ''}" data-ev="${esc(e.id)}">${e.imp ? '★ ' : ''}${esc(e.x)}</span>`).join('')}${list.length > 3 ? `<span class="more">+${list.length - 3}</span>` : ''}</button>`;
  }
  return `<div class="cols month">
    <section class="panel calpanel"><div class="cal">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<div class="dow">${D2[i]}</div>`).join('')}${cells}</div>
      <div class="legend" style="margin-top:12px">${Object.entries(CAT).map(([k, n]) => `<span><i class="${k}"></i>${n}</span>`).join('')}<span>★ Ngày quan trọng</span></div></section>
    ${goals()}</div>${habits(last)}`;
}

function goals() {
  const list = all('goal').filter((g) => g.m === mon).sort(byNew), prev = addM(mon, -1);
  const left = all('goal').filter((g) => g.m === prev && g.v < g.n && !list.some((x) => x.x === g.x));
  return `<section class="panel"><div class="head"><h2>Mục tiêu tháng</h2>${list.length ? `<span class="muted">${list.filter((g) => g.v >= g.n).length}/${list.length} đạt</span>` : ''}</div>
    ${list.length ? `<table class="goals"><thead><tr><th>Mục tiêu</th><th>Tiến độ</th><th><span class="vh">Xoá</span></th></tr></thead><tbody>${list.map((g) => `<tr class="${g.v >= g.n ? 'done' : ''}"><td style="width:100%">${inline(g, 'Tên mục tiêu')}<div class="bar"><i style="width:${Math.min(100, (g.v / g.n) * 100)}%"></i></div></td>
      <td><div class="step"><button data-act="step" data-id="${g.id}" data-n="-1" aria-label="Bớt 1">−</button><span>${g.v}/${g.n}</span><button data-act="step" data-id="${g.id}" data-n="1" aria-label="Thêm 1">+</button></div></td><td>${xBtn(g.id, g.x)}</td></tr>`).join('')}</tbody></table>`
      : '<p class="empty">Chưa có mục tiêu. Thử “Đọc 4 cuốn sách” với số lần là 4.</p>'}
    <form class="add" data-form="goal"><input type="text" name="x" placeholder="Mục tiêu mới" aria-label="Mục tiêu mới" required><input type="number" name="n" min="1" max="9999" value="1" style="width:68px;flex:none" aria-label="Số lần cần đạt" title="Số lần cần đạt"><button class="btn">Thêm</button></form>
    ${left.length ? `<button class="link" data-act="carryGoals">Mang ${left.length} mục tiêu chưa đạt từ tháng trước</button>` : ''}</section>`;
}

const habitsIn = (m) => all('habit').filter((h) => h.from <= m && (!h.to || m < h.to)).sort(byNew);
const checked = (h, d) => !!get(`hc:${h}:${d}`)?.v;
function habits(last) {
  const list = habitsIn(mon), ds = Array.from({ length: last }, (_, i) => `${mon}-${p2(i + 1)}`), now = today();
  return `<section class="panel"><div class="head"><h2>Thói quen</h2><span class="muted">Bấm vào ô để đánh dấu</span></div>
    ${list.length ? `<div class="scroll" id="hs"><table class="habits"><thead><tr><th class="name">Thói quen</th>${ds.map((d) => `<th class="${d === now ? 'now' : ''}">${D2[dt(d).getDay()]}<br>${dt(d).getDate()}</th>`).join('')}<th>Tổng</th></tr></thead><tbody>
      ${list.map((h) => `<tr><td class="name"><div>${inline(h, 'Tên thói quen')}<button class="x" data-act="delHabit" data-id="${h.id}" aria-label="Bỏ thói quen ${esc(h.x)}">×</button></div></td>${ds.map((d) => `<td><button class="box" data-act="habit" data-id="${h.id}" data-d="${d}" aria-pressed="${checked(h.id, d)}" aria-label="${esc(h.x)} ngày ${dt(d).getDate()}"></button></td>`).join('')}<td class="sum">${ds.filter((d) => checked(h.id, d)).length}/${last}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="empty">Chưa có thói quen nào. Thử “Uống đủ nước” hoặc “Học từ vựng 15 phút”.</p>'}
    <form class="add" data-form="habit" style="max-width:420px"><input type="text" name="x" placeholder="Thói quen mới" aria-label="Thói quen mới" required><button class="btn">Thêm</button></form></section>`;
}

/* ===== Lịch ngày ===== */
const eventForm = (d) => `<form class="form" data-form="event" style="margin-top:12px"><input type="text" name="x" placeholder="Thêm lịch hoặc ghi chú" aria-label="Nội dung" required>
  <div class="row times">${dates(d)}</div><div class="row times">${times()}</div><div class="row">${catSel().replace('<select', '<select style="width:auto"')}<input type="hidden" name="col">${dot({ cat: cfg.cat || 'work' })}<label class="check"><input type="checkbox" name="imp"> Quan trọng</label><button class="btn" style="margin-left:auto">Thêm</button></div></form>`;
const eventList = (d) => {
  const l = eventsOf(d);
  return l.length ? `<ul class="list evs" data-sort>${l.map((e) => `<li>${grip(e)}<div class="what">${inline(e, 'Nội dung lịch')}<button type="button" class="time ${span(e) ? '' : 'none'}" data-act="time" data-id="${e.id}" aria-expanded="false" aria-label="${span(e) ? 'Sửa ngày giờ ' + esc(span(e)) : 'Đặt ngày giờ'}: ${esc(e.x)}">${esc(span(e)) || '+ ngày, giờ'}</button></div><button class="x" data-act="imp" data-id="${e.id}" aria-pressed="${!!e.imp}" aria-label="Đánh dấu ngày quan trọng" style="${e.imp ? 'color:#8a7200' : ''}">${e.imp ? '★' : '☆'}</button>${dot(e, e.id)}${tag(e.cat)}${xBtn(e.id, e.x)}</li>`).join('')}</ul>` : '<p class="empty">Chưa có lịch.</p>';
};

function vDay() {
  const mo = monday(day), T = arrange(all('todo').filter((t) => t.date === day), byNew), N = arrange(all('not').filter((t) => t.date === day), byNew);
  const late = day === today() ? all('todo').filter((t) => !t.ok && t.date < day && t.date >= addD(day, -7)) : [];
  const lastN = all('not').filter((t) => t.date < day).map((t) => t.date).sort().pop();
  const hs = habitsIn(day.slice(0, 7)), tx = all('tx').filter((x) => x.date === day), s = (k) => tx.filter((x) => x.k === k).reduce((a, x) => a + x.a, 0);
  const li = (t, lab) => `<li class="${t.ok ? 'done' : ''}">${grip(t)}<input type="checkbox" data-act="ok" data-id="${t.id}" ${t.ok ? 'checked' : ''} aria-label="${lab}: ${esc(t.x)}">${inline(t, 'Nội dung')}${t.cat ? tag(t.cat) : ''}${xBtn(t.id, t.x)}</li>`;
  return `<div class="panel week">${Array.from({ length: 7 }, (_, i) => addD(mo, i)).map((d) => `<button data-act="go" data-d="${d}" class="${d === today() ? 'now' : ''}" ${d === day ? 'aria-current="date"' : ''}><small>${D2[dt(d).getDay()]}</small><b>${dt(d).getDate()}</b></button>`).join('')}</div>
  <div class="cols day">
    <div class="stack"><section class="panel plan"><div class="head"><h2>Lịch trong ngày</h2></div>${eventList(day)}${eventForm(day)}</section>
      ${hs.length ? `<section class="panel"><div class="head"><h2>Thói quen</h2><span class="muted">${hs.filter((h) => checked(h.id, day)).length}/${hs.length}</span></div><ul class="list">${hs.map((h) => `<li><label class="check"><input type="checkbox" data-act="habit" data-id="${h.id}" data-d="${day}" ${checked(h.id, day) ? 'checked' : ''}> ${esc(h.x)}</label></li>`).join('')}</ul></section>` : ''}</div>
    <section class="panel todo"><div class="head"><h2>To-do list</h2>${T.length ? `<span class="muted">${T.filter((t) => t.ok).length}/${T.length} xong</span>` : ''}</div>
      ${late.length ? `<button class="link" data-act="carry">Chuyển ${late.length} việc chưa xong từ mấy hôm trước</button>` : ''}
      ${T.length ? `<ul class="list" data-sort>${T.map((t) => li(t, 'Đã xong')).join('')}</ul>` : '<p class="empty">Hôm nay bạn cần làm gì?</p>'}
      <form class="add" data-form="todo"><input type="text" name="x" placeholder="Việc cần làm" aria-label="Việc cần làm" required>${catSel()}<button class="btn">Thêm</button></form></section>
    <section class="panel not"><div class="head"><h2>Not-to-do list</h2>${N.length ? `<span class="muted">${N.filter((t) => t.ok).length}/${N.length} tránh được</span>` : ''}</div>
      ${N.length ? `<ul class="list" data-sort>${N.map((t) => li(t, 'Đã tránh được')).join('')}</ul>` : `<p class="empty">Những điều nên tránh. Tick khi bạn tránh được.</p>${lastN ? `<button class="link" data-act="copyNot" data-d="${lastN}">Dùng lại danh sách ngày ${dt(lastN).getDate()}/${dt(lastN).getMonth() + 1}</button>` : ''}`}
      <form class="add" data-form="not"><input type="text" name="x" placeholder="Việc không làm" aria-label="Việc không làm" required><button class="btn lemon">Thêm</button></form></section></div>
  <section class="panel memo"><div class="head"><h2>Memo</h2><span class="muted">Tự lưu khi gõ</span></div><textarea data-memo="${day}" aria-label="Memo trong ngày" placeholder="Ghi lại điều muốn nhớ hôm nay">${esc(get('memo:' + day)?.x)}</textarea></section>
  <section class="panel row" style="justify-content:space-between"><span><b>Tiền trong ngày</b>&ensp;thu ${vnd(s('thu'))}, chi ${vnd(s('chi'))}, tiết kiệm ${vnd(s('tk'))}</span><button class="btn lemon" data-act="newTx">Ghi thu chi</button></section>`;
}

/* ===== Chi tiêu ===== */
const KIND = { chi: 'Chi', thu: 'Thu', tk: 'Tiết kiệm' };
const PRE = { chi: ['Ăn uống', 'Đi lại', 'Nhà ở', 'Học tập', 'Mua sắm', 'Giải trí', 'Sức khoẻ'], thu: ['Lương', 'Làm thêm', 'Gia đình', 'Thưởng', 'Học bổng'], tk: ['Quỹ dự phòng', 'Du lịch', 'Mua đồ lớn'] };
const LAB = { chi: 'Chi cho việc gì', thu: 'Thu từ nguồn nào', tk: 'Để dành cho' };
function chips(k) {
  const c = {};
  all('tx').filter((t) => t.k === k).forEach((t) => (c[t.src] = (c[t.src] || 0) + 1));
  return [...new Set([...Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 8), ...PRE[k]])].slice(0, 11).map((x) => `<button type="button" class="chip" data-act="chip">${esc(x)}</button>`).join('');
}
function txForm(t) {
  const k = t?.k || 'chi', d = t?.date || (view === 'day' ? day : today().slice(0, 7) === mon ? today() : mon + '-01');
  return `<form data-form="tx" data-id="${t?.id || ''}"><div class="seg">${Object.entries(KIND).map(([v, n]) => `<label><input type="radio" name="k" value="${v}" ${v === k ? 'checked' : ''}>${n}</label>`).join('')}</div>
    <div class="form"><label class="f">Số tiền<input type="text" name="a" class="amount" inputmode="text" autocomplete="off" placeholder="50k hoặc 50.000" value="${t ? t.a.toLocaleString('vi-VN') : ''}" required></label><p class="muted" data-prev aria-live="polite">Gõ tắt được: 50k, 1tr5, 2,5tr</p>
    <label class="f"><span data-lab>${LAB[k]}</span><input type="text" name="src" autocomplete="off" value="${esc(t?.src)}" required></label><div class="chips">${chips(k)}</div>
    <div class="two"><label class="f">Ngày<input type="date" name="date" value="${d}" required></label><label class="f">Ghi chú<input type="text" name="x" autocomplete="off" value="${esc(t?.x)}"></label></div>
    <div class="row">${t ? `<button type="button" class="btn danger" data-act="delTx" data-id="${t.id}">Xoá</button>` : ''}<button class="btn lemon" style="margin-left:auto">${t ? 'Lưu thay đổi' : 'Lưu'}</button></div></div></form>`;
}
function vMoney() {
  const every = all('tx'), tx = every.filter((t) => t.date.startsWith(mon)), sum = (k, l = tx) => l.filter((t) => t.k === k).reduce((a, t) => a + t.a, 0);
  const I = sum('thu'), O = sum('chi'), S = sum('tk'), left = I - O - S;
  const group = (k) => {
    const g = {}, tot = sum(k);
    tx.filter((t) => t.k === k).forEach((t) => (g[t.src] = (g[t.src] || 0) + t.a));
    return Object.entries(g).sort((a, b) => b[1] - a[1]).map(([n, a]) => `<div class="cat ${k}"><p><span>${esc(n)}</span><b>${vnd(a)} <span class="muted">${Math.round((a / tot) * 100)}%</span></b></p><div class="bar"><i style="width:${(a / tot) * 100}%"></i></div></div>`).join('') || '<p class="empty">Chưa có khoản nào trong tháng.</p>';
  };
  const byDay = {};
  tx.sort((a, b) => b.date.localeCompare(a.date) || (b.c || 0) - (a.c || 0)).forEach((t) => (byDay[t.date] ||= []).push(t));
  const sign = { thu: '+', chi: '−', tk: '→ ' }, col = { thu: 'in', chi: '', tk: 'save' };
  return `<section class="panel stats"><div>Thu<b class="in">${vnd(I)}</b></div><div>Chi<b>${vnd(O)}</b></div><div>Tiết kiệm<b class="save">${vnd(S)}</b><span class="muted">${I ? Math.round((S / I) * 100) + '% thu nhập, ' : ''}từ trước tới nay ${vnd(sum('tk', every))}</span></div><div>Còn lại<b class="${left < 0 ? 'neg' : ''}">${vnd(left)}</b><span class="muted">thu trừ chi và tiết kiệm</span></div></section>
  <div class="cols money"><div class="stack"><section class="panel"><div class="head"><h2>Ghi khoản mới</h2></div>${txForm()}</section>
    <section class="panel"><div class="head"><h2>Sổ thu chi</h2><span class="muted">${tx.length ? `${tx.length} khoản, bấm để sửa` : ''}</span></div>${tx.length ? Object.entries(byDay).map(([d, l]) => `<p class="txday">${nice(d)}</p>${l.map((t) => `<button class="tx" data-act="editTx" data-id="${t.id}"><span>${esc(t.src)}${t.x ? `<small>${esc(t.x)}</small>` : ''}</span><b class="${col[t.k]}">${sign[t.k]}${vnd(t.a)}</b></button>`).join('')}`).join('') : '<p class="empty">Tháng này chưa ghi khoản nào.</p>'}</section></div>
    <div class="stack"><section class="panel"><div class="head"><h2>Chi vào đâu</h2></div>${group('chi')}</section><section class="panel"><div class="head"><h2>Thu từ đâu</h2></div>${group('thu')}</section><section class="panel"><div class="head"><h2>Để dành cho</h2></div>${group('tk')}</section></div></div>`;
}

/* ===== Cài đặt ===== */
function vSet() {
  const item = (id, name, url, own) => `<div class="scene"><button data-act="bg" data-id="${id}" aria-pressed="${cfg.bg === id}"><i style="background-image:url('${url}')"></i>${esc(name)}</button>${own ? `<button class="x" data-act="delPhoto" data-id="${id}" aria-label="Xoá ảnh ${esc(name)}">×</button>` : ''}</div>`;
  return `<section class="panel"><div class="head"><h2>Hình nền</h2><label class="btn lemon" style="cursor:pointer;display:inline-flex;align-items:center">Thêm ảnh của bạn<input type="file" id="photo" accept="image/*" multiple class="vh"></label></div>
    <div class="scenes">${photos.map((p) => item(p.id, p.name, p.data, 1)).join('')}${Art.scenes.map((s) => item(s.id, s.name, Art.scene(s.id))).join('')}</div>
    <div class="two" style="margin-top:16px;max-width:640px"><label class="f">Độ mờ của nền<input type="range" id="blur" min="0" max="14" value="${cfg.blur}"></label><label class="f">Độ đậm của khung trắng<input type="range" id="op" min="80" max="100" value="${cfg.op}"></label></div><p class="muted">Hình nền chọn riêng trên từng máy.</p></section>
  <div class="cols settings"><section class="panel"><div class="head"><h2>Đồng bộ điện thoại và máy tính</h2></div>
    ${cfg.repo ? `<p>Đang nối với kho <b>${esc(cfg.repo)}</b>.</p><p class="muted">${esc(Sync.text())}</p><div class="row"><button class="btn" data-act="syncNow">Đồng bộ ngay</button><button class="btn plain" data-act="copyCode">Sao chép mã kết nối</button><button class="btn danger" data-act="unlink">Ngắt kết nối</button></div><p class="muted">Dán mã kết nối vào máy còn lại là xong. Mã này mở được dữ liệu của bạn, nên giữ kín như mật khẩu.</p>`
      : `<p>Dữ liệu được gộp qua một kho GitHub riêng tư của bạn. Khi không có mạng app vẫn dùng bình thường, có mạng lại thì tự gộp.</p>
    <form class="form" data-form="link"><label class="f">Mã kết nối từ máy kia<input type="password" name="code" autocomplete="off"></label><p class="muted">Hoặc điền lần đầu:</p><label class="f">Tên kho riêng tư<input type="text" name="repo" placeholder="tên-tài-khoản/planner-data" autocapitalize="off" autocomplete="off"></label><label class="f">Khoá truy cập (token)<input type="password" name="token" autocomplete="off"></label><div><button class="btn">Kết nối</button></div></form>`}</section>
  <section class="panel"><div class="head"><h2>Sao lưu</h2></div><p>Lưu toàn bộ dữ liệu ra một file. Mở file ở máy khác thì hai bên được gộp lại, không ghi đè.</p>
    <div class="row"><button class="btn" data-act="export">Xuất file sao lưu</button><label class="btn plain" style="cursor:pointer;display:inline-flex;align-items:center">Nhập file sao lưu<input type="file" id="import" accept=".json,application/json" class="vh"></label></div><p class="muted">File sao lưu không chứa hình nền và khoá truy cập.</p></section></div>`;
}

/* ===== Vẽ trang ===== */
const TABS = { month: 'Tháng', day: 'Ngày', money: 'Chi tiêu', set: 'Cài đặt' };
function render() {
  const y = scrollY, hx = $('#hs')?.scrollLeft;
  $('#nav').innerHTML = `<div class="tabs">${Object.entries(TABS).map(([k, n]) => `<button data-act="view" data-v="${k}" ${k === view ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</div><button class="sync" data-act="view" data-v="set" id="sync"></button>`;
  const m = dt(mon), d = dt(day);
  const word = { month: `tháng ${m.getMonth() + 1}`, day: DOW[d.getDay()].toLowerCase(), money: 'chi tiêu', set: 'cài đặt' }[view];
  const sub = { month: m.getFullYear(), day: `${d.getDate()} tháng ${d.getMonth() + 1}, ${d.getFullYear()}`, money: `tháng ${m.getMonth() + 1}, ${m.getFullYear()}`, set: '' }[view];
  const isNow = view === 'day' ? day === today() : mon === today().slice(0, 7), what = view === 'day' ? 'Ngày' : 'Tháng';
  $('#hero').innerHTML = `${view !== 'set' ? `<div class="pager"><button class="round" data-act="nav" data-n="-1" aria-label="${what} trước">‹</button></div>` : ''}
    <div class="title">${Art.lettering(word)}${sub ? `<span class="sub">[ ${sub} ]</span>` : ''}</div>
    ${view !== 'set' ? `<div class="pager next">${isNow ? '' : `<button class="pill" data-act="now">${view === 'day' ? 'Hôm nay' : 'Tháng này'}</button>`}<button class="round" data-act="nav" data-n="1" aria-label="${what} sau">›</button></div>` : ''}`;
  $('#main').innerHTML = { month: vMonth, day: vDay, money: vMoney, set: vSet }[view]();
  fitAll($('#main'));
  if (dialog) { $('#dlg').innerHTML = dialog(); fitAll($('#dlg')); }
  Sync.paint();
  const hs = $('#hs');
  if (hs) hs.scrollLeft = hx ?? (mon === today().slice(0, 7) ? Math.max(0, (new Date().getDate() - 4) * ($('.box').offsetWidth + 2)) : 0);
  scrollTo(0, y);
}
function show(v) { if (v !== view) { view = v; render(); scrollTo(0, 0); } }
function open(fn) { dialog = fn; $('#dlg').innerHTML = fn(); if (!$('#dlg').open) $('#dlg').showModal(); fitAll($('#dlg')); }
function close() { $('#dlg').close(); }
$('#dlg').addEventListener('close', () => { dialog = null; });
$('#dlg').addEventListener('click', (e) => { if (e.target === $('#dlg')) close(); });

const pickDlg = (d) => () => `<div class="head"><h2>${nice(d)}</h2><button class="x" data-act="close" aria-label="Đóng">×</button></div>${eventList(d)}${eventForm(d)}<div style="margin-top:14px"><button class="link" data-act="go" data-d="${d}">Mở trang ngày này</button></div>`;
const txDlg = (t) => () => `<div class="head"><h2>${t ? 'Sửa khoản' : 'Ghi thu chi'}</h2><button class="x" data-act="close" aria-label="Đóng">×</button></div>${txForm(t)}`;
let picked = null;

const closeRows = () => { document.querySelectorAll('.pal').forEach((p) => p.remove()); document.querySelectorAll('.dot, .time').forEach((x) => x.setAttribute('aria-expanded', 'false')); };

const ACT = {
  view: (b) => show(b.dataset.v),
  nav: (b) => { const n = +b.dataset.n; if (view === 'day') { day = addD(day, n); mon = day.slice(0, 7); } else mon = addM(mon, n); render(); },
  now: () => { day = today(); mon = day.slice(0, 7); render(); },
  pick: (b) => { picked = b.dataset.d; open(pickDlg(picked)); },
  go: (b) => { day = b.dataset.d; mon = day.slice(0, 7); if ($('#dlg').open) close(); view = 'day'; render(); },
  close,
  del: (b) => del(b.dataset.id),
  imp: (b) => { const r = get(b.dataset.id); if (r) put({ id: r.id, imp: r.imp ? 0 : 1 }); render(); },
  // Bảng màu mở ngay dưới dòng; chọn xong chỉ sửa tại chỗ để không mất chữ đang gõ
  pal: (b) => {
    const open = b.getAttribute('aria-expanded') === 'true';
    closeRows();
    if (open) return;
    const id = b.dataset.id, li = b.closest('li'), p = document.createElement(li ? 'li' : 'div');
    p.className = 'pal'; p.innerHTML = palette(id ? get(id)?.col : b.form.elements.col.value);
    (li || b.closest('.row')).after(p); b.setAttribute('aria-expanded', 'true');
  },
  col: (b) => {
    const p = b.closest('.pal'), d = $('.dot', p.previousElementSibling), id = d.dataset.id, c = b.dataset.c;
    if (id) { if (!get(id)) return render(); put({ id, col: c }); } else d.form.elements.col.value = c;
    const k = evCls(id ? get(id) : { col: c, cat: d.form.elements.cat.value });
    $('i', d).className = k;
    if (id) document.querySelectorAll('.ev').forEach((x) => { if (x.dataset.ev === id) x.className = ['ev', k, ...['fromprev', 'tonext'].filter((c) => x.classList.contains(c))].join(' '); });
    p.remove(); d.setAttribute('aria-expanded', 'false'); d.focus();
  },
  // Sửa giờ của lịch đã thêm
  time: (b) => {
    const was = b.getAttribute('aria-expanded') === 'true', e = get(b.dataset.id);
    closeRows(); if (was || !e) return;
    const li = document.createElement('li');
    li.className = 'pal'; li.innerHTML = `<form class="row times" data-form="time" data-id="${esc(e.id)}">${dates(e.date, e.de)}${times(e.h, e.he)}<button class="btn">Lưu</button></form>`;
    b.closest('li').after(li); b.setAttribute('aria-expanded', 'true'); li.querySelector('input').focus();
  },
  ok: (b) => { put({ id: b.dataset.id, ok: b.checked ? 1 : 0 }); render(); },
  step: (b) => { const g = get(b.dataset.id); if (g) put({ id: g.id, v: Math.max(0, Math.min(g.n, g.v + +b.dataset.n)) }); render(); },
  habit: (b) => { const { id, d } = b.dataset; put({ id: `hc:${id}:${d}`, t: 'hc', v: checked(id, d) ? 0 : 1 }); render(); },
  delHabit: (b) => {
    const h = get(b.dataset.id); if (!h) return;
    if (h.from >= mon) return del(h.id, 'Đã bỏ thói quen.');
    const old = h.to || ''; put({ id: h.id, to: mon }); render();
    toast('Đã bỏ từ tháng này. Các tháng trước vẫn giữ.', () => { put({ id: h.id, to: old }); render(); });
  },
  carry: () => { const l = all('todo').filter((t) => !t.ok && t.date < day && t.date >= addD(day, -7)); l.forEach((t) => put({ id: t.id, date: day, o: null })); render(); toast(`Đã chuyển ${l.length} việc sang hôm nay.`); },
  copyNot: (b) => { all('not').filter((t) => t.date === b.dataset.d).sort((a, b) => (a.o ?? 1e9) - (b.o ?? 1e9) || byNew(a, b)).forEach((t, i) => put({ id: uid(), t: 'not', x: t.x, date: day, ok: 0, c: Date.now() + i })); render(); },
  carryGoals: () => { const have = all('goal').filter((g) => g.m === mon).map((g) => g.x); all('goal').filter((g) => g.m === addM(mon, -1) && g.v < g.n && !have.includes(g.x)).sort(byNew).forEach((g, i) => put({ id: uid(), t: 'goal', x: g.x, n: g.n, v: g.v, m: mon, c: Date.now() + i })); render(); },
  chip: (b) => { const i = b.closest('form').elements.src; i.value = b.textContent; },
  newTx: () => open(txDlg()),
  editTx: (b) => { const t = get(b.dataset.id); if (t) open(txDlg(t)); },
  delTx: (b) => { close(); del(b.dataset.id, 'Đã xoá khoản này.'); },
  bg: (b) => { cfg.bg = b.dataset.id; saveCfg(); paintBg(); render(); },
  delPhoto: async (b) => { const id = b.dataset.id, p = photos.find((x) => x.id === id), was = cfg.bg; await Photos.del(id); photos = photos.filter((x) => x.id !== id); if (cfg.bg === id) { cfg.bg = 'noel'; saveCfg(); paintBg(); } render(); toast('Đã xoá ảnh.', async () => { await Photos.put(p); photos.unshift(p); cfg.bg = was; saveCfg(); paintBg(); render(); }); },
  syncNow: () => Sync.run(),
  unlink: () => { delete cfg.repo; delete cfg.token; saveCfg(); Sync.reset(); render(); toast('Đã ngắt. Dữ liệu trên máy này vẫn còn.'); },
  copyCode: async () => { const code = btoa(JSON.stringify([cfg.repo, cfg.token])); try { await navigator.clipboard.writeText(code); toast('Đã sao chép mã kết nối.'); } catch { native ? (native.postMessage({ type: 'copy', data: code }), toast('Đã sao chép mã kết nối.')) : toast('Trình duyệt không cho sao chép.'); } },
  export: () => {
    const name = `planner-${today()}.json`, data = JSON.stringify({ app: 'planner', v: 1, rec });
    if (native) return native.postMessage({ type: 'export', name, data });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b);
});

document.addEventListener('submit', (e) => {
  const f = e.target, kind = f.dataset.form;
  if (!kind) return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(f)), x = (v.x || '').trim(), base = { id: uid(), c: Date.now() };
  if (v.cat) { cfg.cat = v.cat; saveCfg(); }
  if (kind === 'link') return Sync.link(v);
  if (kind === 'tx') {
    const a = money(v.a), src = v.src.trim();
    if (!a) { const p = $('[data-prev]', f); p.textContent = 'Chưa đọc được số tiền. Ví dụ: 50k, 1tr5 hoặc 50.000'; p.style.color = 'var(--danger)'; return f.elements.a.focus(); }
    if (!src) return f.elements.src.focus();
    put({ ...(f.dataset.id ? { id: f.dataset.id } : { ...base, t: 'tx' }), k: v.k, a, src, x, date: v.date });
    if ($('#dlg').open) close();
    if (view === 'money' && v.date.slice(0, 7) !== mon) mon = v.date.slice(0, 7);
    render();
    return toast(`Đã lưu: ${KIND[v.k].toLowerCase()} ${vnd(a)}, ${src}.`);
  }
  if (kind === 'time') {
    if (badTime(v, f)) return;
    const old = get(f.dataset.id), w = when(v);
    if (old) put({ id: old.id, ...w, ...(w.date !== old.date ? { o: null } : {}) });
    return render();
  }
  if (!x || (kind === 'event' && badTime(v, f))) return;
  const inDlg = !!f.closest('dialog'), d = inDlg ? picked : day;
  if (kind === 'event') put({ ...base, t: 'event', x, ...when(v), cat: v.cat, col: v.col || '', imp: v.imp ? 1 : 0 });
  if (kind === 'event' && !covers(when(v), d)) toast(`Đã thêm vào ${nice(v.date)}.`);
  if (kind === 'todo') put({ ...base, t: 'todo', x, date: day, cat: v.cat, ok: 0 });
  if (kind === 'not') put({ ...base, t: 'not', x, date: day, ok: 0 });
  if (kind === 'goal') put({ ...base, t: 'goal', x, m: mon, n: Math.max(1, parseInt(v.n, 10) || 1), v: 0 });
  if (kind === 'habit') put({ ...base, t: 'habit', x, from: mon, to: '' });
  render();
  $(`${inDlg ? '#dlg' : '#main'} [data-form=${kind}] [name=x]`)?.focus();
});

/* Kéo để sắp xếp: đẩy các dòng khác quanh dòng đang kéo, nhờ vậy ngón tay không bị mất dấu trên điện thoại */
let drag = null;
function saveOrder(ul) { [...ul.querySelectorAll('.grip')].forEach((g, i) => { const r = get(g.dataset.id); if (r && r.o !== i) put({ id: r.id, o: i }); }); }
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest('.grip');
  if (!g || e.button || drag) return;
  e.preventDefault(); closeRows(); g.focus({ preventScroll: true });
  drag = { li: g.closest('li'), id: e.pointerId, moved: false }; drag.li.classList.add('drag');
});
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { li } = drag, mid = (x) => { const b = x.getBoundingClientRect(); return b.top + b.height / 2; };
  for (let n; (n = li.nextElementSibling) && e.clientY > mid(n); drag.moved = true) li.before(n);
  for (let p; (p = li.previousElementSibling) && e.clientY < mid(p); drag.moved = true) li.after(p);
});
function drop(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { li, moved } = drag; drag = null; li.classList.remove('drag');
  if (moved) { if (li.isConnected) saveOrder(li.parentElement); render(); }
}
document.addEventListener('pointerup', drop);
document.addEventListener('pointercancel', drop);
document.addEventListener('keydown', (e) => {
  const g = e.target.closest?.('.grip'), up = e.key === 'ArrowUp';
  if (!g || (!up && e.key !== 'ArrowDown')) return;
  e.preventDefault(); closeRows();
  const li = g.closest('li'), o = up ? li.previousElementSibling : li.nextElementSibling, root = g.closest('dialog') ? '#dlg' : '#main';
  if (!o) return;
  if (up) o.before(li); else o.after(li);
  saveOrder(li.parentElement); render();
  [...document.querySelectorAll(root + ' .grip')].find((x) => x.dataset.id === g.dataset.id)?.focus();
});

let memoT;
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.edit) fit(el);
  if (el.dataset.memo) { clearTimeout(memoT); memoT = setTimeout(() => saveMemo(el), 500); }
  if (el.name === 'a' && el.form?.dataset.form === 'tx') { const p = $('[data-prev]', el.form), a = money(el.value); p.style.color = ''; p.textContent = a ? '= ' + vnd(a) : 'Gõ tắt được: 50k, 1tr5, 2,5tr'; }
  if (el.id === 'blur') { cfg.blur = +el.value; saveCfg(); paintBg(); }
  if (el.id === 'op') { cfg.op = +el.value; saveCfg(); paintBg(); }
});
function saveMemo(el) { const id = 'memo:' + el.dataset.memo; if ((get(id)?.x || '') !== el.value) put({ id, t: 'memo', x: el.value, d: 0 }); }
// Sửa tại chỗ chỉ lưu, không vẽ lại trang, để cú bấm tiếp theo không bị mất
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.memo) { clearTimeout(memoT); saveMemo(el); }
  if (el.dataset.edit) { const r = get(el.dataset.edit), x = el.value.replace(/\s+/g, ' ').trim(); if (!r) return; if (x) put({ id: r.id, x }); el.value = x || r.x; fit(el); }
  if (el.name === 'cat' && el.form?.dataset.form === 'event') $('.dot i', el.form).className = evCls({ col: el.form.elements.col.value, cat: el.value });
  if (el.name === 'k' && el.form) { $('[data-lab]', el.form).textContent = LAB[el.value]; $('.chips', el.form).innerHTML = chips(el.value); el.form.elements.src.value = ''; }
  if (el.id === 'photo') {
    for (const f of [...el.files]) {
      try { const p = { id: 'p' + uid(), name: f.name.replace(/\.[^.]+$/, '').slice(0, 24), data: await shrink(f) }; await Photos.put(p); photos.unshift(p); cfg.bg = p.id; } catch { toast(`Không đọc được ảnh ${f.name}. Hãy thử ảnh JPG hoặc PNG.`); }
    }
    saveCfg(); paintBg(); render();
  }
  if (el.id === 'import' && el.files[0]) {
    const r = parse(await el.files[0].text());
    if (r.app !== 'planner' || !r.rec) return toast('File này không phải file sao lưu của planner.');
    merge(r.rec); persist(); Sync.soon(); render(); toast('Đã gộp dữ liệu từ file.');
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.edit && !e.isComposing) { e.preventDefault(); e.target.blur(); } });

/* ===== Hình nền riêng (IndexedDB) ===== */
const Photos = {
  db() { return (this._ ||= new Promise((ok, no) => { const r = indexedDB.open('planner', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
  async tx(mode, fn) { const db = await this.db(); return new Promise((ok, no) => { const t = db.transaction('photos', mode), q = fn(t.objectStore('photos')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); },
  put(p) { return this.tx('readwrite', (s) => s.put(p)); }, del(id) { return this.tx('readwrite', (s) => s.delete(id)); }, all() { return this.tx('readonly', (s) => s.getAll()); },
};
let photos = [];
if (/^(valley|river|lake|meadow|lemon|stars)$/.test(cfg.bg)) cfg.bg = 'noel'; // nền vẽ của bản cũ
async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode(); } finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}
function paintBg() {
  const p = photos.find((x) => x.id === cfg.bg);
  const el = $('#bg'), st = document.documentElement.style;
  el.style.setProperty('--img', `url("${p ? p.data : new URL(Art.scene(cfg.bg), location.href)}")`);
  el.dataset.bg = p ? 'photo' : cfg.bg;
  st.setProperty('--blur', cfg.blur + 'px');
  document.documentElement.style.setProperty('--panel-op', cfg.op / 100);
}

/* ===== Đồng bộ qua kho GitHub riêng tư ===== */
const b64 = { enc: (s) => { const u = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(o); }, dec: (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0))) };
const Sync = {
  state: '', busy: false, again: false, timer: 0, at: 0,
  text() { return !cfg.repo ? 'Lưu trên máy này' : this.busy ? 'Đang đồng bộ…' : this.state || (this.at ? `Đã đồng bộ lúc ${new Date(this.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : 'Chưa đồng bộ'); },
  paint() { const e = $('#sync'); if (e) e.textContent = this.text(); },
  reset() { clearTimeout(this.timer); this.state = ''; this.at = 0; },
  soon() { if (cfg.repo) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 4000); } },
  api(path, opt = {}) { return fetch(`https://api.github.com/repos/${cfg.repo}${path}`, { cache: 'no-store', ...opt, headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', ...opt.headers } }); },
  async link(v) {
    let repo = v.repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), token = v.token.trim();
    if (v.code.trim()) { try { [repo, token] = JSON.parse(atob(v.code.trim())); } catch { return toast('Mã kết nối không đúng. Hãy sao chép lại từ máy kia.'); } }
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) return toast('Cần tên kho dạng tài-khoản/tên-kho và khoá truy cập.');
    cfg.repo = repo; cfg.token = token;
    try {
      const r = await this.api('');
      if (!r.ok) throw r.status === 401 ? 'Khoá truy cập không đúng hoặc đã hết hạn.' : 'Không tìm thấy kho này, hoặc khoá chưa được cấp quyền.';
      if (!(await r.json()).private) throw 'Kho này đang công khai, ai cũng xem được. Hãy chuyển sang Private rồi thử lại.';
    } catch (e) { delete cfg.repo; delete cfg.token; return toast(typeof e === 'string' ? e : 'Không có mạng nên chưa kết nối được.'); }
    saveCfg(); render(); this.run();
  },
  async run() {
    if (!cfg.repo) return;
    if (this.busy) { this.again = true; return; }
    clearTimeout(this.timer); this.busy = true; this.state = ''; this.paint();
    let changed = false;
    try {
      for (let i = 0; ; i++) {
        const r = await this.api('/contents/planner-data.json');
        let sha, remote = {};
        if (r.ok) {
          const j = await r.json(); sha = j.sha;
          let body = j.content;
          if (!body && j.size) { const b = await this.api('/git/blobs/' + sha); if (!b.ok) throw b.status; body = (await b.json()).content; }
          const o = JSON.parse(b64.dec(body)); // hỏng thì dừng, không ghi đè
          if (o.app !== 'planner') throw 'bad'; remote = o.rec;
        } else if (r.status !== 404) throw r.status;
        if (merge(remote)) { changed = true; persist(); }
        const ids = Object.keys(rec);
        if (sha && ids.length === Object.keys(remote).length && ids.every((k) => remote[k] && remote[k].u === rec[k].u)) break;
        const w = await this.api('/contents/planner-data.json', { method: 'PUT', body: JSON.stringify({ message: 'sync', sha, content: b64.enc(JSON.stringify({ app: 'planner', v: 1, rec })) }) });
        if (w.ok) break;
        if ((w.status !== 409 && w.status !== 422) || i >= 4) throw w.status; // máy kia vừa ghi: đọc lại rồi gộp
        await new Promise((ok) => setTimeout(ok, 400 * (i + 1)));
      }
      this.at = Date.now();
    } catch (e) {
      this.state = e === 401 ? 'Khoá truy cập hết hạn' : e === 403 ? 'Khoá thiếu quyền ghi' : e === 404 ? 'Không thấy kho, hoặc khoá thiếu quyền ghi' : typeof e === 'number' || e === 'bad' || e instanceof SyntaxError ? 'Chưa đồng bộ được' : 'Đang offline, sẽ đồng bộ sau';
    }
    this.busy = false; this.paint();
    if (changed) refresh();
    if (this.again) { this.again = false; this.soon(); }
  },
};
// Dữ liệu mới về trong lúc đang gõ thì đợi gõ xong mới vẽ lại
let pending = false;
const typing = () => drag || $('#dlg').open || !!document.activeElement?.closest?.('input:not([type=checkbox]):not([type=radio]), textarea, select') || [...document.querySelectorAll('#main [data-form] input[type=text]')].some((i) => i.value);
function refresh() { if (typing()) pending = true; else { pending = false; render(); } }
setInterval(() => {
  if (pending) refresh();
  if (shownToday !== today() && !typing()) { if (day === shownToday) { day = today(); mon = day.slice(0, 7); } shownToday = today(); render(); }
}, 2000);
setInterval(() => { if (!document.hidden) Sync.run(); }, 60000);
addEventListener('focus', () => { if (Date.now() - Sync.at > 5000) Sync.run(); });
addEventListener('online', () => Sync.run());
document.addEventListener('visibilitychange', () => { if (document.hidden) { const m = $('[data-memo]'); if (m) saveMemo(m); } Sync.run(); });
// Mở ở hai cửa sổ cùng lúc
addEventListener('storage', (e) => { if (e.key === KEY && merge(parse(e.newValue).rec)) refresh(); });

addEventListener('resize', () => fitAll(document));
paintBg(); render(); Sync.run();
Photos.all().then((l) => { photos = l.reverse(); paintBg(); if (view === 'set') render(); }).catch(() => {});
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
