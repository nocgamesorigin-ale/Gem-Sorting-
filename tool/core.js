// Lõi tạo level: chuyển ảnh thành màn chơi, giữ độ khó của một màn mẫu.
// Dùng chung cho tool web (tool/index.html) và để test bằng Node (module.exports).
(function (root) {
'use strict';

// ColorConfig gốc: ColorID -> MatColor. ColorID 1..47 = piece_<ID> trong game.
const PALETTE = [null,'#E04C48','#F7892A','#F7DF4D','#A8D45B','#4068D9','#8A34FD','#FF55A3','#25C6E0','#7A4F34','#F5EDE3','#5F5F5F','#FF8B9C','#4B8D49','#D52C2E','#FFC741','#FECBAE','#EC506A','#E973D4','#C898F4','#BF905C','#43BF2F','#8A8A8A','#FFF284','#4EEAEA','#6062E2','#7FA5FB','#A42EF8','#d63d2b','#ff8173','#ff9a3b','#f8f57e','#fff0d1','#00ae51','#afd83a','#c9f4c4','#407697','#50a6d9','#32c8fb','#b0ebf7','#6a3a23','#9e715a','#c09573','#a02951','#ffbad6','#a56fe1','#dda5e9','#373737'];

// ---------- màu ----------
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgbLab(r, g, b) {
  const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const R = f(r), G = f(g), B = f(b);
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const k = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = k(x); y = k(y); z = k(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const PAL_LAB = PALETTE.map(h => h ? rgbLab(...hexRgb(h)) : null);
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// ---------- số ngẫu nhiên có seed ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function shuffle(a, R) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- định dạng map của game ----------
// "A_B" = ô đích màu A + hạt màu B, "0" = không có ô, "×n" = lặp, hàng cách ";", hàng đầu tiên nằm DƯỚI CÙNG.
// Trong tool: grid.t[i] = màu đích, grid.b[i] = màu hạt, i = r*W + c, r = hàng dữ liệu (0 = dưới cùng).
function parseMap(s) {
  const rows = s.split(';').map(row => {
    const out = [];
    for (let tok of row.split(',')) {
      let k = 1; const x = tok.indexOf('×');
      if (x >= 0) { k = parseInt(tok.slice(x + 1), 10) || 1; tok = tok.slice(0, x); }
      let cell = null;
      if (tok !== '0' && tok !== '') { const [a, b] = tok.split('_').map(Number); if (a >= 1) cell = [a, b >= 1 ? b : 0]; }
      for (let i = 0; i < k; i++) out.push(cell);
    }
    return out;
  });
  const H = rows.length, W = Math.max(...rows.map(r => r.length));
  const t = new Int16Array(W * H), b = new Int16Array(W * H);
  rows.forEach((row, r) => row.forEach((cell, c) => { if (cell) { t[r * W + c] = cell[0]; b[r * W + c] = cell[1]; } }));
  return { W, H, t, b };
}
function encodeMap(g) {
  const rows = [];
  for (let r = 0; r < g.H; r++) {
    const toks = [];
    for (let c = 0; c < g.W; c++) { const i = r * g.W + c; toks.push(g.t[i] ? g.t[i] + '_' + (g.b[i] || g.t[i]) : '0'); }
    const out = [];
    for (let k = 0; k < toks.length;) { let j = k; while (j < toks.length && toks[j] === toks[k]) j++; out.push(j - k > 1 ? toks[k] + '×' + (j - k) : toks[k]); k = j; }
    rows.push(out.join(','));
  }
  return rows.join(';');
}

// ---------- blocker (ElementMgr gốc): toạ độ "x_y" -> cột = x - off[1], hàng dữ liệu = y - off[0] ----------
function tokIdx(tok, el, g) { const [x, y] = tok.split('_').map(Number); const c = x - el.off[1], r = y - el.off[0]; return c >= 0 && c < g.W && r >= 0 && r < g.H ? r * g.W + c : -1; }
function idxTok(i, el, g) { return (i % g.W + el.off[1]) + '_' + (Math.floor(i / g.W) + el.off[0]); }
// mảnh ghép của từng ô (0 = không chia mảnh)
function jigPieces(el, g) {
  const p = new Int16Array(g.W * g.H);
  if (!el || !el.jigAll || !el.jigRange) return null;
  const all = el.jigAll.split(';').filter(Boolean);
  for (const rg of el.jigRange.split(';').filter(Boolean)) {
    const [id, a, b] = rg.split('_').map(Number);
    for (let k = a; k <= b && k < all.length; k++) { const i = tokIdx(all[k], el, g); if (i >= 0) p[i] = id; }
  }
  return p;
}
// Vùng xáo hạt: mỗi mảnh ghép phải tự cân bằng màu (game mở từng mảnh), không chia mảnh thì cả bảng là 1 vùng
function zonesOf(g, el) {
  const z = new Int16Array(g.W * g.H), p = jigPieces(el, g);
  for (let i = 0; i < z.length; i++) if (g.t[i]) z[i] = p ? (p[i] || 1) : 1;
  return z;
}
function countList(s) { return (s || '').split(/[;|]/).filter(Boolean).length; }

// ---------- đo độ khó ----------
// Luật gốc: chạm 1 ô -> gom loang 8 hướng các hạt CÙNG MÀU đang SAI CHỖ. Cụm càng nhỏ -> càng nhiều lần chạm -> càng khó.
function clusters(g) {
  const seen = new Uint8Array(g.W * g.H), st = [];
  let n = 0, mis = 0, big = 0;
  for (let i = 0; i < g.t.length; i++) {
    if (!g.t[i] || g.b[i] === g.t[i]) continue; mis++;
    if (seen[i]) continue;
    n++; seen[i] = 1; st.push(i); let sz = 0;
    while (st.length) {
      const j = st.pop(); sz++; const r = Math.floor(j / g.W), c = j % g.W;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= g.H || cc >= g.W) continue;
        const k = rr * g.W + cc;
        if (!seen[k] && g.t[k] && g.b[k] !== g.t[k] && g.b[k] === g.b[i]) { seen[k] = 1; st.push(k); }
      }
    }
    big = Math.max(big, sz);
  }
  return { n, mis, big };
}
function metrics(level, g) {
  g = g || parseMap(level.map);
  let N = 0; const cols = new Set();
  for (let i = 0; i < g.t.length; i++) if (g.t[i]) { N++; cols.add(g.t[i]); }
  const cl = clusters(g), el = level.el || {};
  const pieces = el.jigRange ? el.jigRange.split(';').filter(Boolean).length : 0;
  return {
    size: g.W + '×' + g.H, N, K: cols.size, mis: N ? cl.mis / N : 0, clusters: cl.n, avg: cl.n ? cl.mis / cl.n : 0,
    taps: cl.n, time: level.time, sel: level.sel, tables: (level.tbl || []).join('/'), hard: level.hard || 0,
    mark: countList(el.mark), wood: countList(el.wood), ice: countList(el.ice), iceGroups: el.iceGroup ? countList(el.iceGroup) : 0, pieces,
  };
}

// ---------- xáo hạt ----------
// Mỗi vùng: chia ô thành "mảng" cùng màu đích (kích thước ~P), giữ một phần mảng đúng chỗ (theo tỉ lệ sai chỗ của mẫu),
// phần còn lại xếp theo màu rồi XOAY vòng k bước (Lmax <= k <= n-Lmax) -> mọi hạt đều sai chỗ, số hạt mỗi màu giữ nguyên.
function scramble(g, zone, misRatio, P, seed) {
  const R = rng(seed), W = g.W, H = g.H, b = new Int16Array(g.t);
  const zoneIds = [...new Set(zone)].filter(z => z > 0);
  for (const z of zoneIds) {
    const cells = []; for (let i = 0; i < zone.length; i++) if (zone[i] === z) cells.push(i);
    const pid = new Int32Array(W * H).fill(-1), patches = [];
    for (const s of shuffle(cells.slice(), R)) {
      if (pid[s] >= 0) continue;
      const p = { color: g.t[s], cells: [s] }; pid[s] = patches.length;
      for (let q = 0; q < p.cells.length && p.cells.length < P; q++) {
        const j = p.cells[q], r = Math.floor(j / W), c = j % W;
        for (const [dr, dc] of shuffle([[0, 1], [1, 0], [0, -1], [-1, 0]], R)) {
          const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue;
          const k = rr * W + cc;
          if (pid[k] < 0 && zone[k] === z && g.t[k] === p.color && p.cells.length < P) { pid[k] = patches.length; p.cells.push(k); }
        }
      }
      patches.push(p);
    }
    shuffle(patches, R);
    // giữ đúng chỗ khoảng (1 - misRatio)
    const F = Math.round((1 - misRatio) * cells.length); let fixed = 0; const M = [];
    for (const p of patches) { if (fixed < F && fixed + p.cells.length <= F + p.cells.length / 2) fixed += p.cells.length; else M.push(p); }
    // màu chiếm > 1/2 thì không thể làm sai chỗ hết: chuyển phần dư sang "đúng chỗ"
    const cnt = {}; let n = 0; for (const p of M) { cnt[p.color] = (cnt[p.color] || 0) + p.cells.length; n += p.cells.length; }
    let dom = null, L = 0; for (const k in cnt) if (cnt[k] > L) { L = cnt[k]; dom = +k; }
    let excess = 2 * L - n;
    if (excess > 0) for (const p of M) { if (excess <= 0) break; if (p.color !== dom) continue; const take = Math.min(excess, p.cells.length); p.cells.length -= take; excess -= take; L -= take; n -= take; }
    if (n < 2 || L === n) continue;
    const order = shuffle(Object.keys(cnt).map(Number), R), seq = [];
    for (const col of order) for (const p of M) if (p.color === col) for (const i of p.cells) seq.push(i);
    const k = L + Math.floor(R() * (n - 2 * L + 1));
    for (let i = 0; i < n; i++) b[seq[i]] = g.t[seq[(i + k) % n]];
  }
  return b;
}
// Kiểu xáo của level gốc (đọc từ 200 màn): lớp hạt là CHÍNH bức tranh được tô lại màu theo vùng.
// Mỗi vùng liền màu (4 hướng) nhận 1 màu hạt khác màu đích; vùng lớn bị cắt THẲNG thành vài phần (mỗi phần ~S ô)
// mang màu khác nhau -> viền hình giữ nguyên, người chơi vẫn thấy hình nhưng sai màu. Tổng hạt mỗi màu = tổng ô đích màu đó.
function scrambleOrig(g, zone, misRatio, S, seed, mf) {
  if (mf == null) mf = 1; // chỉ gộp mảng nhỏ hơn S*mf
  const R = rng(seed), W = g.W, H = g.H, b = new Int16Array(g.t);
  for (const z of [...new Set(zone)].filter(v => v > 0)) {
    // 1) vùng liền màu
    const reg = new Int32Array(W * H).fill(-1), regions = [];
    for (let s = 0; s < zone.length; s++) {
      if (zone[s] !== z || reg[s] >= 0) continue;
      const cells = [s]; reg[s] = regions.length;
      for (let q = 0; q < cells.length; q++) {
        const j = cells[q], r = Math.floor(j / W), c = j % W;
        for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue;
          const k = rr * W + cc; if (reg[k] < 0 && zone[k] === z && g.t[k] === g.t[s]) { reg[k] = regions.length; cells.push(k); }
        }
      }
      regions.push({ color: g.t[s], cells });
    }
    // 2) cắt thẳng vùng lớn: xếp ô theo trục dài của vùng (hoặc trục ngắn, ngẫu nhiên) rồi chia đều
    const lineSort = (cells, axis) => cells.slice().sort((a, b) => axis ? (a % W - b % W) || (a - b) : (Math.floor(a / W) - Math.floor(b / W)) || (a % W - b % W));
    let parts = [];
    for (const rg of regions) {
      const xs = rg.cells.map(i => i % W), ys = rg.cells.map(i => Math.floor(i / W));
      const axis = (Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys)) === (R() < 0.8) ? 1 : 0;
      const k = Math.max(1, Math.round(rg.cells.length / S)), sorted = lineSort(rg.cells, axis);
      for (let p = 0; p < k; p++) parts.push({ color: rg.color, cells: sorted.slice(Math.floor(p * sorted.length / k), Math.floor((p + 1) * sorted.length / k)), axis });
    }
    parts = parts.filter(p => p.cells.length);
    // 3) giữ đúng chỗ một số phần (màn gốc có tỉ lệ sai chỗ < 100%)
    shuffle(parts, R);
    const N = parts.reduce((s, p) => s + p.cells.length, 0), F = Math.round((1 - misRatio) * N);
    let fixed = 0; const M = [];
    for (const p of parts) { if (fixed < F && fixed + p.cells.length <= F + p.cells.length / 2) fixed += p.cells.length; else M.push(p); }
    // màu chiếm > 1/2 không thể sai chỗ hết: phần dư để đúng chỗ
    const cap = {}; let n = 0; for (const p of M) { cap[p.color] = (cap[p.color] || 0) + p.cells.length; n += p.cells.length; }
    let dom = 0, L = 0; for (const k in cap) if (cap[k] > L) { L = cap[k]; dom = +k; }
    let excess = 2 * L - n;
    for (const p of M) { if (excess <= 0) break; if (p.color !== dom) continue; const take = Math.min(excess, p.cells.length); p.cells = p.cells.slice(0, p.cells.length - take); cap[dom] -= take; excess -= take; n -= take; }
    if (n < 2) continue;
    // 4) gộp các phần nhỏ nằm cạnh nhau thành "mảng hạt" (gốc: viền, chi tiết nhỏ cạnh nhau mang chung 1 màu hạt
    //    -> lớp hạt như tranh vẽ giản lược). Mảng không được chứa đủ mọi màu (phải còn màu hạt khác tất cả màu đích bên trong).
    const units = M.filter(p => p.cells.length), uid = new Int32Array(W * H).fill(-1);
    units.forEach((p, u) => { for (const i of p.cells) uid[i] = u; });
    const nCol = Object.keys(cap).filter(k => cap[k] > 0).length;
    const grp = units.map((p, u) => ({ id: u, cells: p.cells.slice(), cols: new Set([p.color]), adj: new Map(), alive: true, main: p.color }));
    for (const p of units) for (const i of p.cells) {
      const r = Math.floor(i / W), c = i % W;
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const rr = r + dr, cc = c + dc; if (rr >= H || cc >= W) continue;
        const u = uid[i], v = uid[rr * W + cc]; if (v < 0 || v === u) continue;
        grp[u].adj.set(v, (grp[u].adj.get(v) || 0) + 1); grp[v].adj.set(u, (grp[v].adj.get(u) || 0) + 1);
      }
    }
    for (;;) {
      let a = null; for (const q of grp) if (q.alive && !q.frozen && q.cells.length < S * mf && (!a || q.cells.length < a.cells.length)) a = q;
      if (!a) break;
      let bv = null, bs = -1;
      for (const [v, border] of a.adj) {
        const o = grp[v]; if (!o.alive) continue;
        const cols = new Set([...a.cols, ...o.cols]); if (cols.size >= nCol || a.cells.length + o.cells.length > S * 2.2) continue;
        const sc = border * (0.5 + R()) / Math.sqrt(o.cells.length); if (sc > bs) { bs = sc; bv = o; }
      }
      if (!bv) { a.frozen = true; continue; }
      // gộp a vào bv
      for (const i of a.cells) bv.cells.push(i); for (const c of a.cols) bv.cols.add(c);
      if (a.cells.length > bv.cells.length - a.cells.length) bv.main = a.main;
      for (const [v, border] of a.adj) { if (v === bv.id) continue; const o = grp[v]; o.adj.delete(a.id); o.adj.set(bv.id, (o.adj.get(bv.id) || 0) + border); bv.adj.set(v, (bv.adj.get(v) || 0) + border); }
      bv.adj.delete(a.id); a.alive = false; bv.frozen = false;
    }
    // 5) tô màu từng mảng: mảng lớn trước; màu hạt khác mọi màu đích trong mảng, còn đủ hạt;
    //    ưu tiên màu đã dùng cho cùng màu đích chính (gốc: một màu đích thường "đổi" sang 1–2 màu hạt cố định)
    const todo = grp.filter(q => q.alive).map(q => ({ cols: q.cols, main: q.main, cells: lineSort(q.cells, R() < 0.5 ? 1 : 0) }))
      .sort((a, b) => b.cells.length - a.cells.length || R() - 0.5);
    // ánh xạ chính: xếp màu theo số lượng, mỗi màu "đổi" sang màu kế bên (số lượng gần bằng -> vừa khít, ít phải cắt)
    const pref = {}, left = [];
    { const cs = Object.keys(cap).map(Number).filter(c => cap[c] > 0).sort((a, b2) => cap[a] - cap[b2]); const d = R() < 0.5 ? 1 : cs.length - 1;
      if (cs.length > 1) cs.forEach((c, k) => { pref[c] = cs[(k + d) % cs.length]; }); }
    while (todo.length) {
      const p = todo.shift(), need = p.cells.length;
      const opts = Object.keys(cap).map(Number).filter(c => !p.cols.has(c) && cap[c] > 0);
      if (!opts.length) { left.push(p); continue; }
      const fit = opts.filter(c => cap[c] >= need), pool = fit.length ? fit : opts;
      let tot = 0; const w = pool.map(c => { const v = (fit.length ? cap[c] : cap[c] * cap[c]) * (pref[p.main] === c ? 30 : 1) * (0.6 + R()); tot += v; return v; });
      let x = R() * tot, ci = 0; for (; ci < pool.length - 1; ci++) { x -= w[ci]; if (x <= 0) break; }
      const col = pool[ci], take = Math.min(need, cap[col]);
      for (let q = 0; q < take; q++) b[p.cells[q]] = col;
      cap[col] -= take; if (pref[p.main] == null) pref[p.main] = col;
      if (take < need) todo.unshift({ cols: p.cols, main: p.main, cells: p.cells.slice(take) });
    }
    // 6) chỗ còn kẹt (chỉ còn hạt trùng màu đích): đổi hạt với một ô gần nhất để mọi ô đều sai chỗ, vẫn cân bằng
    for (const p of left) for (const i of p.cells) {
      const t = g.t[i]; let col = 0; for (const k in cap) if (cap[k] > 0) { col = +k; break; }
      if (!col) continue; cap[col]--; b[i] = col;
      if (col !== t) continue;
      const r = Math.floor(i / W), c = i % W; let bj = -1, bd = 1e9;
      for (let j = 0; j < b.length; j++) { if (zone[j] !== z || j === i || g.t[j] === t || b[j] === t || b[j] === g.t[j]) continue; const d = (Math.floor(j / W) - r) ** 2 + (j % W - c) ** 2; if (d < bd) { bd = d; bj = j; } }
      if (bj >= 0) { b[i] = b[bj]; b[bj] = t; }
    }
  }
  return b;
}
// tìm cỡ phần S (kiểu gốc) để độ lớn cụm trung bình khớp màn mẫu
// Cấu trúc lớp hạt: perm = tỉ lệ ô có màu hạt "chính" của màu đích; cross = trong các cặp ô kề cùng màu hạt, tỉ lệ khác màu đích
function structure(g) {
  const dom = {}, pair = {}; let N = 0, perm = 0, same = 0, cross = 0;
  for (let i = 0; i < g.t.length; i++) if (g.t[i]) { N++; const k = g.t[i] * 64 + g.b[i]; pair[k] = (pair[k] || 0) + 1; if (!dom[g.t[i]] || pair[k] > pair[g.t[i] * 64 + dom[g.t[i]]]) dom[g.t[i]] = g.b[i]; }
  for (let i = 0; i < g.t.length; i++) if (g.t[i] && g.b[i] === dom[g.t[i]]) perm++;
  for (let r = 0; r < g.H; r++) for (let c = 0; c < g.W; c++) {
    const i = r * g.W + c; if (!g.t[i]) continue;
    for (const j of [c + 1 < g.W ? i + 1 : -1, r + 1 < g.H ? i + g.W : -1]) if (j >= 0 && g.t[j] && g.b[j] === g.b[i]) { same++; if (g.t[j] !== g.t[i]) cross++; }
  }
  return { perm: N ? perm / N : 0, cross: same ? cross / same : 0 };
}
// Trung bình đo trên 200 màn gốc
const ORIG_STRUCT = { perm: 0.73, cross: 0.09 };
// tìm cỡ mảng S + mức gộp để cỡ cụm TB khớp màn mẫu và cấu trúc lớp hạt giống gốc
function scrambleLike(g, zone, ref, seed, style) {
  const R = rng(seed ^ 0x5bd1e995), blob = style === 'blob';
  let N = 0; for (let i = 0; i < g.t.length; i++) if (g.t[i]) N++;
  let best = null;
  const tryP = (P, mf, s) => {
    const b = blob ? scramble(g, zone, ref.mis, P, s) : scrambleOrig(g, zone, ref.mis, P, s, mf), gg = { W: g.W, H: g.H, t: g.t, b }, cl = clusters(gg);
    const avg = cl.n ? cl.mis / cl.n : 0, mis = N ? cl.mis / N : 0;
    let err = Math.abs(Math.log((avg + 0.5) / (ref.avg + 0.5))) + 2 * Math.abs(mis - ref.mis);
    if (!blob) { const st = structure(gg); err += 1.2 * Math.max(0, st.cross - ORIG_STRUCT.cross) + 0.8 * Math.max(0, ORIG_STRUCT.perm - st.perm); }
    if (!best || err < best.err) best = { err, b, P, mf, seed: s };
    return err;
  };
  const cand = [2, 4, 6, 9, 13, 18, 25, 35, 50, 70, 100, 140, 200, 300, 420];
  let bp = 2, bm = 1, be = 1e9;
  for (const P of cand) for (const mf of blob ? [1] : [0.15, 0.4, 1]) { const e = tryP(P, mf, Math.floor(R() * 1e9)); if (e < be) { be = e; bp = P; bm = mf; } }
  for (const P of [Math.round(bp * 0.8), bp, Math.round(bp * 1.25)]) for (let s = 0; s < 4; s++) tryP(Math.max(2, P), bm, Math.floor(R() * 1e9));
  return best;
}

// ---------- ảnh -> lưới ----------
// pix: {w, h, data(RGBA)} của ảnh gốc. Trả về lưới màu đích theo W×H của mẫu.
// opt: shape 'template' | 'image', fit 'cover' | 'contain', K, palette 'auto' | 'template', smooth (số lần), bgTol, removeBg
function imageToTargets(pix, tplG, opt, seed) {
  const W = tplG.W, H = tplG.H, SS = 6; // mẫu 6×6 điểm mỗi ô
  // nền: trong suốt, hoặc gần màu 4 góc ảnh
  let hasAlpha = false; for (let i = 3; i < pix.data.length; i += 4 * 7) if (pix.data[i] < 200) { hasAlpha = true; break; }
  let bgLab = null;
  if (opt.shape === 'image' && !hasAlpha && opt.removeBg) {
    const cs = [[0, 0], [pix.w - 1, 0], [0, pix.h - 1], [pix.w - 1, pix.h - 1]].map(([x, y]) => { const o = (y * pix.w + x) * 4; return rgbLab(pix.data[o], pix.data[o + 1], pix.data[o + 2]); });
    bgLab = [0, 1, 2].map(k => cs.reduce((s, c) => s + c[k], 0) / 4);
  }
  const tol2 = (opt.bgTol || 12) ** 2;
  const isBg = o => pix.data[o + 3] < 128 || (bgLab && d2(rgbLab(pix.data[o], pix.data[o + 1], pix.data[o + 2]), bgLab) < tol2);
  // hình theo ảnh: cắt sát vật thể (bỏ nền thừa) rồi đặt vừa lưới
  let cx0 = 0, cy0 = 0, cw = pix.w, ch = pix.h;
  if (opt.shape === 'image') {
    let x0 = pix.w, y0 = pix.h, x1 = -1, y1 = -1; const st = Math.max(1, Math.floor(Math.min(pix.w, pix.h) / 400));
    for (let y = 0; y < pix.h; y += st) for (let x = 0; x < pix.w; x += st) if (!isBg((y * pix.w + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 >= x0) { cx0 = x0; cy0 = y0; cw = x1 - x0 + 1; ch = y1 - y0 + 1; }
  }
  const sc = opt.fit === 'contain' ? Math.min(W / cw, H / ch) : Math.max(W / cw, H / ch);
  const ox = (W - cw * sc) / 2 - cx0 * sc, oy = (H - ch * sc) / 2 - cy0 * sc;
  const samples = new Array(W * H); // mỗi ô: mảng Lab (bỏ điểm nền)
  const all = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c, iy = H - 1 - r; // hàng dữ liệu 0 = dưới cùng
    if (opt.shape === 'template' && !tplG.t[i]) continue;
    const list = []; let tot = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      tot++;
      const px = Math.floor((c + (sx + 0.5) / SS - ox) / sc), py = Math.floor((iy + (sy + 0.5) / SS - oy) / sc);
      if (px < 0 || py < 0 || px >= pix.w || py >= pix.h) continue;
      const o = (py * pix.w + px) * 4;
      if (isBg(o)) continue;
      list.push(rgbLab(pix.data[o], pix.data[o + 1], pix.data[o + 2]));
    }
    if (opt.shape === 'image' && list.length < tot * 0.5) continue;
    if (!list.length) { if (opt.shape === 'template') list.push([100, 0, 0]); else continue; }
    samples[i] = list;
    for (const l of list) all.push(l);
  }
  // k-means (k-means++) trên Lab
  const R = rng(seed);
  const pts = all.length > 24000 ? Array.from({ length: 24000 }, () => all[Math.floor(R() * all.length)]) : all;
  const K = Math.max(1, Math.min(opt.K, pts.length));
  const cen = [pts[Math.floor(R() * pts.length)].slice()];
  const dist = new Float64Array(pts.length).fill(1e18);
  while (cen.length < K) {
    let sum = 0; for (let i = 0; i < pts.length; i++) { dist[i] = Math.min(dist[i], d2(pts[i], cen[cen.length - 1])); sum += dist[i]; }
    let x = R() * sum, j = 0; for (; j < pts.length - 1; j++) { x -= dist[j]; if (x <= 0) break; }
    cen.push(pts[j].slice());
  }
  const near = l => { let bi = 0, bd = 1e18; for (let k = 0; k < cen.length; k++) { const d = d2(l, cen[k]); if (d < bd) { bd = d; bi = k; } } return bi; };
  for (let it = 0; it < 14; it++) {
    const acc = cen.map(() => [0, 0, 0, 0]);
    for (const p of pts) { const k = near(p); acc[k][0] += p[0]; acc[k][1] += p[1]; acc[k][2] += p[2]; acc[k][3]++; }
    acc.forEach((a, k) => { if (a[3]) cen[k] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
  }
  // cụm -> ColorID của game
  let map;
  if (opt.palette === 'template' && opt.tplColors && opt.tplColors.length) {
    // dùng đúng các màu của màn mẫu: ghép theo độ sáng
    const tc = opt.tplColors.slice().sort((a, b) => PAL_LAB[a][0] - PAL_LAB[b][0]);
    const ci = cen.map((c, k) => k).sort((a, b) => cen[a][0] - cen[b][0]);
    map = new Array(cen.length);
    ci.forEach((k, j) => { map[k] = tc[Math.min(tc.length - 1, Math.round(j * (tc.length - 1) / Math.max(1, ci.length - 1)))]; });
  } else {
    const pairs = [];
    cen.forEach((c, k) => { for (let p = 1; p < PALETTE.length; p++) pairs.push([d2(c, PAL_LAB[p]), k, p]); });
    pairs.sort((a, b) => a[0] - b[0]);
    map = new Array(cen.length); const used = new Set();
    for (const [, k, p] of pairs) if (map[k] == null && !used.has(p)) { map[k] = p; used.add(p); }
  }
  const t = new Int16Array(W * H);
  for (let i = 0; i < t.length; i++) {
    const list = samples[i]; if (!list) continue;
    const vote = new Array(cen.length).fill(0); for (const l of list) vote[near(l)]++;
    t[i] = map[vote.indexOf(Math.max(...vote))];
  }
  // làm mịn: ô lẻ loi (không có hàng xóm cùng màu) lấy màu chiếm nhiều nhất quanh nó
  for (let pass = 0; pass < (opt.smooth || 0); pass++) {
    const nt = new Int16Array(t);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const i = r * W + c; if (!t[i]) continue;
      const cnt = {}; let same = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue; const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue;
        const v = t[rr * W + cc]; if (!v) continue; if (v === t[i]) same++; cnt[v] = (cnt[v] || 0) + 1;
      }
      if (same === 0) { let bv = 0, bn = 0; for (const k in cnt) if (cnt[k] > bn) { bn = cnt[k]; bv = +k; } if (bv) nt[i] = bv; }
    }
    t.set(nt);
  }
  return { W, H, t, b: new Int16Array(W * H) };
}

// blocker của mẫu sang lưới mới (cùng W×H): bỏ ô không còn, ô mới của tranh ghép vào mảnh của ô mẫu gần nhất
function remapElements(el, tplG, g) {
  if (!el) return undefined;
  const out = { off: el.off.slice() };
  const keep = s => (s || '').split(';').filter(Boolean).filter(tok => { const i = tokIdx(tok, el, g); return i >= 0 && g.t[i]; }).join(';');
  if (el.mark) { const v = keep(el.mark); if (v) out.mark = v; }
  if (el.wood) { const v = keep(el.wood); if (v) out.wood = v; }
  if (el.ice && el.iceGroup) {
    const gs = el.ice.split(';'), info = el.iceGroup.split(';'), ng = [], ni = [];
    gs.forEach((grp, k) => { const v = grp.split('|').filter(Boolean).filter(tok => { const i = tokIdx(tok, el, g); return i >= 0 && g.t[i]; }); if (v.length) { ng.push(v.join('|')); ni.push(info[k]); } });
    if (ng.length) { out.ice = ng.join(';'); out.iceGroup = ni.join(';'); }
  }
  if (el.jigAll && el.jigRange) {
    const p = jigPieces(el, tplG), np = new Int16Array(g.W * g.H);
    const src = []; for (let i = 0; i < p.length; i++) if (p[i]) src.push(i);
    for (let i = 0; i < g.t.length; i++) {
      if (!g.t[i]) continue;
      if (p[i]) { np[i] = p[i]; continue; }
      const r = Math.floor(i / g.W), c = i % g.W; let bd = 1e9, bp = 1;
      for (const j of src) { const d = (Math.floor(j / g.W) - r) ** 2 + (j % g.W - c) ** 2; if (d < bd) { bd = d; bp = p[j]; } }
      np[i] = bp;
    }
    const ids = [...new Set(np)].filter(Boolean).sort((a, b) => a - b), all = [], ranges = [];
    ids.forEach((id, k) => { const a = all.length; for (let i = 0; i < np.length; i++) if (np[i] === id) all.push(idxTok(i, el, g)); ranges.push((k + 1) + '_' + a + '_' + (all.length - 1)); });
    if (ids.length) {
      out.jigAll = all.join(';'); out.jigRange = ranges.join(';');
      out.jigSize = el.jigSize.split(';').filter(Boolean).slice(0, ids.length).join(';');
    }
  }
  return Object.keys(out).length > 1 ? out : undefined;
}

// ---------- tạo 1 màn ----------
function buildLevel(pix, tpl, opt, seed) {
  const tplG = parseMap(tpl.map), ref = metrics(tpl, tplG);
  const tplColors = [...new Set(tplG.t)].filter(Boolean);
  const K = opt.K > 0 ? opt.K : ref.K;
  const o2 = Object.assign({}, opt, { K, tplColors });
  let g;
  if (opt.shape === 'image' && !tpl.el) {
    // không có vật cản: lưới theo tỉ lệ ảnh, co giãn để số ô ≈ màn mẫu
    let W = tplG.W, H = tplG.H;
    const a = pix.w / pix.h; W = Math.max(2, Math.round(Math.sqrt(tplG.W * tplG.H * a))); H = Math.max(2, Math.round(W / a));
    for (let it = 0; it < 4; it++) {
      g = imageToTargets(pix, { W, H, t: new Int16Array(W * H) }, o2, seed);
      let n = 0; for (let i = 0; i < g.t.length; i++) if (g.t[i]) n++;
      if (!n || Math.abs(n - ref.N) / ref.N < 0.04) break;
      const f = Math.sqrt(ref.N / n); W = Math.min(60, Math.max(2, Math.round(W * f))); H = Math.min(60, Math.max(2, Math.round(H * f)));
    }
  } else g = imageToTargets(pix, tplG, o2, seed);
  const el = opt.shape === 'template' ? (tpl.el ? JSON.parse(JSON.stringify(tpl.el)) : undefined) : remapElements(tpl.el, tplG, g);
  const zone = zonesOf(g, el);
  const best = scrambleLike(g, zone, ref, seed, opt.style);
  g.b = best.b;
  let N = 0; for (let i = 0; i < g.t.length; i++) if (g.t[i]) N++;
  // màn theo hình ảnh có số ô khác mẫu -> thời gian theo tỉ lệ số ô (làm tròn 5 giây)
  const time = opt.shape === 'image' && ref.N ? Math.max(60, Math.round(tpl.time * N / ref.N / 5) * 5) : tpl.time;
  const level = { id: 0, mapId: 0, time, hard: tpl.hard || 0, sel: tpl.sel, tbl: (tpl.tbl || [4, 3, 20]).slice(), map: encodeMap(g) };
  if (el) level.el = el;
  return { level, g, ref, m: metrics(level, g), P: best.P };
}

const API = { PALETTE, parseMap, encodeMap, metrics, clusters, scramble, scrambleOrig, scrambleLike, structure, imageToTargets, remapElements, buildLevel, zonesOf, jigPieces, rng };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.LevelCore = API;
})(typeof window !== 'undefined' ? window : globalThis);
