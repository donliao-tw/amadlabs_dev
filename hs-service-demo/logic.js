(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HSLogic = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var KEY = "hs-service-demo-v13";
  var VERSION = 6;
  // The client's seven roles (spec v34). 負責人 holds everything, including the permission matrix.
  var ROLES = ["業務", "經銷商", "倉儲部", "業務助理", "帳務部", "主管", "負責人", "系統管理員"];
  var OWNER = "負責人";
  // 系統管理員 (admin) is ours, not one of the client's roles: full access, like 負責人, for setup and support.
  var ADMIN = "系統管理員";
  function isTop(r) { return r === OWNER || r === ADMIN; }
  var TAX = 0.05;

  // key, label, group — the order here is the order shown in the matrix.
  var CAPS = [
    ["report_submit", "送出報刀", "報刀"],
    ["report_all", "查看所有人的報刀", "報刀"],
    ["report_approve", "確認報刀並扣庫（產生還回、銷貨單）", "報刀"],
    ["report_confirm", "確認報刀異動", "報刀"],
    ["report_status", "更改報刀狀況、使用台數", "報刀"],
    ["stock_view", "查看庫存", "庫存"],
    ["stock_edit", "入庫／調撥／盤點", "庫存"],
    ["view_price", "查看金額與單價", "金額"],
    ["sales_view", "查看銷貨憑單", "銷貨"],
    ["sales_edit", "開立／編輯銷貨憑單", "銷貨"],
    ["sales_confirm", "覆核出貨與開發票", "銷貨"],
    ["settings_edit", "庫位、品項、客戶設定", "設定"],
    ["acct_view", "查看會計（應收、發票、傳票、試算表）", "會計"],
    ["acct_edit", "登記收款", "會計"],
    ["stats_view", "查看數據統計", "統計"],
    ["audit_view", "查看批號追溯與操作紀錄", "紀錄"],
    ["manage_perms", "管理人員與權限", "權限"]
  ];
  var DEFAULT_PERMS = {
    "業務": { report_submit: true, stock_view: true },
    "經銷商": { report_submit: true },
    "倉儲部": { report_all: true, report_approve: true, report_confirm: true, report_status: true, stock_view: true, stock_edit: true, settings_edit: true, audit_view: true },
    "業務助理": { report_all: true, report_approve: true, report_confirm: true, report_status: true, stock_view: true, stock_edit: true, settings_edit: true, audit_view: true },
    "帳務部": { report_submit: true, report_all: true, report_approve: true, report_confirm: true, report_status: true, stock_view: true, view_price: true, sales_view: true, sales_edit: true, sales_confirm: true, settings_edit: true, acct_view: true, acct_edit: true, stats_view: true, audit_view: true },
    "主管": { report_all: true, report_status: true, stock_view: true, view_price: true, sales_view: true, acct_view: true, stats_view: true, audit_view: true },
    "負責人": {},
    "系統管理員": {}
  };
  CAPS.forEach(function (c) { DEFAULT_PERMS[OWNER][c[0]] = true; DEFAULT_PERMS[ADMIN][c[0]] = true; });
  // 異動確認 units (spec v34 §4.10): 帳務部 is one unit, 倉儲部 and 業務助理 together are the other.
  function unitOf(r) { return r === "帳務部" ? "acct" : (r === "倉儲部" || r === "業務助理") ? "wh" : ""; }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return ymd(d); }
  function nowStr() {
    var d = new Date();
    return ymd(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }
  function uid(p) { return p + Math.random().toString(36).slice(2, 8); }
  function rng(seed) {
    var s = seed;
    return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  }
  function posInt(n) { return typeof n === "number" && isFinite(n) && n > 0 && Math.floor(n) === n; }

  function expDays(exp) {
    var t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.floor((new Date(exp + "T00:00:00") - t) / 86400000);
  }
  function isExpired(exp) { return expDays(exp) < 0; }

  // ---------- users / permissions ----------
  function user(S, name) {
    for (var i = 0; i < S.users.length; i++) if (S.users[i].name === name) return S.users[i];
    return null;
  }
  function role(S) { var u = user(S, S.operator); return u ? u.role : ""; }
  // manage_perms is pinned to 負責人 so the matrix can never lock everyone out.
  function can(S, cap) {
    var r = role(S);
    if (cap === "manage_perms") return isTop(r);
    return !!(S.perms[r] && S.perms[r][cap]);
  }
  function need(S, cap) {
    if (!can(S, cap)) {
      var c = CAPS.filter(function (x) { return x[0] === cap; })[0];
      throw new Error("沒有權限：" + (c ? c[1] : cap));
    }
  }
  function setPerm(S, r, cap, on) {
    need(S, "manage_perms");
    if (cap === "manage_perms") throw new Error("這項權限固定只給負責人");
    if (ROLES.indexOf(r) < 0) throw new Error("沒有這個角色");
    if (isTop(r)) throw new Error(r + "的權限不能調整");
    S.perms[r][cap] = !!on;
    log(S, "權限調整", r + "｜" + cap + " → " + (on ? "開" : "關"));
  }
  function addUserLegacy(S, name, r) {
    need(S, "manage_perms");
    name = String(name || "").trim();
    if (!name) throw new Error("請填名稱");
    if (user(S, name)) throw new Error("已有同名人員");
    if (ROLES.indexOf(r) < 0) throw new Error("沒有這個角色");
    S.users.push({ name: name, role: r });
    log(S, "新增人員", name + "（" + r + "）");
  }
  function setUserRole(S, name, r) {
    need(S, "manage_perms");
    var u = user(S, name);
    if (!u) throw new Error("找不到人員");
    if (isTop(u.role) && S.users.filter(function (x) { return isTop(x.role); }).length < 2 && !isTop(r)) throw new Error("至少要保留一位負責人或系統管理員");
    u.role = r;
    log(S, "人員角色", name + " → " + r);
  }

  // ---------- 位置座標（地圖用） ----------
  // Demo placeholders guessed from the location names: they only decide where a pin sits on
  // the map and must be confirmed (and corrected in 設定) with the customer.
  var GEO_DEFAULTS = {
    co: { lat: 24.1477, lng: 120.6736 },
    h0: { lat: 24.1823, lng: 120.6037 },
    h1: { lat: 23.9602, lng: 120.5760 },
    h2: { lat: 24.0618, lng: 120.4337 },
    h3: { lat: 24.0718, lng: 120.5422 },
    h4: { lat: 24.1372, lng: 120.7347 },
    h5: { lat: 23.9007, lng: 120.3660 },
    r0: { lat: 24.0200, lng: 120.5600, onDuty: true, lastSeen: "今天 09:40" }
  };
  function applyGeoDefaults(S) {
    S.locations.forEach(function (l) {
      var g = GEO_DEFAULTS[l.id];
      if (g && typeof l.lat !== "number") {
        l.lat = g.lat; l.lng = g.lng;
        if (l.type === "rep") { l.onDuty = !!g.onDuty; l.lastSeen = g.lastSeen || ""; }
      }
    });
  }
  // lat/lng both empty clears the pin; otherwise both must be a believable point around Taiwan.
  function setGeo(S, id, g) {
    need(S, "settings_edit");
    var l = location(S, id);
    if (!l) throw new Error("找不到庫位");
    var hasLat = g.lat !== "" && g.lat != null, hasLng = g.lng !== "" && g.lng != null;
    if (!hasLat && !hasLng) { delete l.lat; delete l.lng; }
    else {
      var lat = Number(g.lat), lng = Number(g.lng);
      if (!hasLat || !hasLng || !isFinite(lat) || !isFinite(lng)) throw new Error("緯度和經度都要填");
      if (lat < 21.5 || lat > 25.6 || lng < 119.2 || lng > 122.3) throw new Error("座標不在台灣範圍內（緯度 21.5–25.6、經度 119.2–122.3）");
      l.lat = Math.round(lat * 10000) / 10000; l.lng = Math.round(lng * 10000) / 10000;
    }
    if (l.type === "rep" && typeof g.onDuty === "boolean") {
      var was = !!l.onDuty;
      l.onDuty = g.onDuty;
      if (g.onDuty && !was) l.lastSeen = "今天 " + pad(new Date().getHours()) + ":" + pad(new Date().getMinutes());
    }
    log(S, "位置座標", l.name + "｜" + (typeof l.lat === "number" ? l.lat + ", " + l.lng : "清除") + (l.type === "rep" ? "｜" + (l.onDuty ? "執勤中" : "未執勤") : ""));
    return l;
  }

  // ---------- state helpers ----------
  function log(S, action, detail) {
    S.log.unshift({ ts: nowStr(), user: S.operator, action: action, detail: detail });
    if (S.log.length > 600) S.log.length = 600;
  }
  function product(S, sku) {
    for (var i = 0; i < S.products.length; i++) if (S.products[i].sku === sku) return S.products[i];
    return null;
  }
  function location(S, id) {
    for (var i = 0; i < S.locations.length; i++) if (S.locations[i].id === id) return S.locations[i];
    return null;
  }
  function locName(S, id) { var l = location(S, id); return l ? l.name : id; }
  function plates(S) { return S.products.filter(function (p) { return p.kind === "plate"; }); }
  function customer(S, id) {
    for (var i = 0; i < S.customers.length; i++) if (S.customers[i].id === id) return S.customers[i];
    return null;
  }

  function findLine(S, loc, sku, lot) {
    for (var i = 0; i < S.lots.length; i++) {
      var l = S.lots[i];
      if (l.loc === loc && l.sku === sku && l.lot === lot) return l;
    }
    return null;
  }
  function lines(S, loc, sku) {
    return S.lots.filter(function (l) { return l.loc === loc && l.sku === sku && l.qty > 0; })
      .sort(function (a, b) { return a.exp < b.exp ? -1 : a.exp > b.exp ? 1 : 0; });
  }
  function lineQty(S, loc, sku, lot) { var l = findLine(S, loc, sku, lot); return l ? l.qty : 0; }
  function totalQty(S, loc, sku) {
    var n = 0;
    S.lots.forEach(function (l) { if ((loc === null || l.loc === loc) && l.sku === sku) n += l.qty; });
    return n;
  }

  // ---------- 產品別（客戶自訂欄位，例如 PRP：代理商名、容量） ----------
  // 骨板 and 骨釘 stay built in. Anything else the company sells is a category with its own
  // fields; its products keep the values in p.attrs keyed by the field key (stable under renames).
  var FIELD_TYPES = { text: "文字", number: "數字", date: "日期" };
  function category(S, id) {
    var list = S.categories || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function categoryProducts(S, id) { return S.products.filter(function (p) { return p.kind === "custom" && p.cat === id; }); }
  function sellable(S) { return S.products.filter(function (p) { return p.kind !== "screw" && p.active !== false; }); }
  function kindName(S, p) {
    if (!p) return "品項";
    if (p.kind === "screw") return "骨釘";
    if (p.kind === "custom") { var c = category(S, p.cat); return c ? c.name : "品項"; }
    return "骨板";
  }
  function cleanFields(S, list, existing) {
    if (!list || !list.length) return [];
    if (list.length > 8) throw new Error("最多 8 個欄位");
    var used = {}, n = 0;
    (existing || []).forEach(function (f) { used[f.key] = 1; });
    return list.map(function (f) {
      var label = String(f.label || "").trim();
      if (!label) throw new Error("欄位名稱不能是空的");
      if (!FIELD_TYPES[f.type]) throw new Error("欄位類型不正確：" + label);
      var key = f.key;
      if (!key) { do { n++; key = "f" + n; } while (used[key]); used[key] = 1; }
      return { key: key, label: label, type: f.type };
    });
  }
  function checkFieldLabels(fields) {
    var seen = {};
    fields.forEach(function (f) { if (seen[f.label]) throw new Error("欄位名稱重複：" + f.label); seen[f.label] = 1; });
  }
  function addCategory(S, c) {
    need(S, "settings_edit");
    var name = String(c.name || "").trim();
    if (!name) throw new Error("請填產品別名稱");
    if (name === "骨板" || name === "骨釘" || name === "骨釘盒") throw new Error("這個名稱已被內建分類使用");
    if ((S.categories || []).some(function (x) { return x.name === name; })) throw new Error("已經有這個產品別");
    var fields = cleanFields(S, c.fields, []);
    checkFieldLabels(fields);
    if (!S.categories) S.categories = [];
    var cat = { id: uid("C"), name: name, fields: fields };
    S.categories.push(cat);
    log(S, "新增產品別", name + "｜欄位：" + (fields.map(function (f) { return f.label; }).join("、") || "無"));
    return cat;
  }
  // Fields can be added, renamed or removed; removing one that already holds values is refused.
  function updateCategory(S, id, c) {
    need(S, "settings_edit");
    var cat = category(S, id);
    if (!cat) throw new Error("找不到產品別");
    var name = String(c.name || "").trim();
    if (!name) throw new Error("請填產品別名稱");
    if ((S.categories || []).some(function (x) { return x.id !== id && x.name === name; })) throw new Error("已經有這個產品別");
    var fields = cleanFields(S, c.fields, cat.fields);
    checkFieldLabels(fields);
    var keep = {};
    fields.forEach(function (f) { keep[f.key] = 1; });
    cat.fields.forEach(function (f) {
      if (keep[f.key]) return;
      var used = categoryProducts(S, id).some(function (p) { return p.attrs && p.attrs[f.key] !== undefined && p.attrs[f.key] !== ""; });
      if (used) throw new Error("「" + f.label + "」已經有產品填了資料，不能刪除這個欄位");
    });
    categoryProducts(S, id).forEach(function (p) { p.group = name; });
    cat.name = name; cat.fields = fields;
    log(S, "產品別設定", name + "｜欄位：" + (fields.map(function (f) { return f.label; }).join("、") || "無"));
    return cat;
  }
  function deleteCategory(S, id) {
    need(S, "settings_edit");
    var cat = category(S, id);
    if (!cat) throw new Error("找不到產品別");
    if (categoryProducts(S, id).length) throw new Error("這個產品別底下還有產品，不能刪除");
    S.categories = S.categories.filter(function (x) { return x.id !== id; });
    log(S, "刪除產品別", cat.name);
  }
  function checkAttrs(cat, attrs) {
    var out = {};
    cat.fields.forEach(function (f) {
      var v = attrs && attrs[f.key] != null ? String(attrs[f.key]).trim() : "";
      if (v !== "" && f.type === "number" && !isFinite(Number(v))) throw new Error("「" + f.label + "」要填數字");
      if (v !== "" && f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error("「" + f.label + "」日期格式不正確");
      out[f.key] = v;
    });
    return out;
  }
  function addCustomProduct(S, d) {
    need(S, "settings_edit");
    var cat = category(S, d.cat);
    if (!cat) throw new Error("請選產品別");
    var sku = String(d.sku || "").trim(), name = String(d.name || "").trim();
    if (!sku) throw new Error("品號必填");
    if (!name) throw new Error("品名必填");
    if (product(S, sku)) throw new Error("品號已存在");
    var price = Number(d.price);
    if (!isFinite(price) || price < 0) throw new Error("單價必須是 0 以上的數字");
    var p = { sku: sku, name: name, price: price, group: cat.name, kind: "custom", cat: cat.id, attrs: checkAttrs(cat, d.attrs) };
    S.products.push(p);
    log(S, "新增品項", cat.name + "｜" + sku + " " + name);
    return p;
  }
  function setProductAttrs(S, sku, attrs) {
    need(S, "settings_edit");
    var p = product(S, sku);
    if (!p || p.kind !== "custom") throw new Error("找不到品項");
    p.attrs = checkAttrs(category(S, p.cat), attrs);
    log(S, "品項資料修改", sku + " " + p.name);
    return p;
  }

  // ---------- 庫存異動帳 ----------
  // Every operation that can change S.lots is wrapped (see the end of this file): the stock is
  // snapshotted before and after, and each changed (location, sku, lot) becomes one ledger row with
  // the delta, the balance, and the document that caused it. The ledger is append-only.
  function lotMap(S) {
    var m = {};
    S.lots.forEach(function (l) { var k = l.loc + " " + l.sku + " " + l.lot; m[k] = (m[k] || 0) + l.qty; });
    return m;
  }
  function recordMoves(S, before, meta) {
    var after = lotMap(S), keys = Object.keys(before).concat(Object.keys(after).filter(function (k) { return !(k in before); })), ts = nowStr(), rows = [];
    keys.forEach(function (k) {
      var b = before[k] || 0, a = after[k] || 0;
      if (a === b) return;
      var p = k.split(" ");
      rows.push({ id: uid("M"), ts: ts, user: S.operator, kind: meta.kind, loc: p[0], sku: p[1], lot: p[2], delta: a - b, after: a, ref: meta.ref || null, note: meta.note || "" });
    });
    if (!S.moves) S.moves = [];
    S.moves = rows.reverse().concat(S.moves).slice(0, 1500);
  }
  function tracked(fn, metaOf) {
    return function (S) {
      var before = lotMap(S), res = fn.apply(this, arguments);
      recordMoves(S, before, metaOf.apply(null, [S, res].concat([].slice.call(arguments, 1))));
      return res;
    };
  }

  // ---------- stock movements ----------
  function addStock(S, loc, sku, lot, exp, qty, reason) {
    need(S, "stock_edit");
    if (!location(S, loc)) throw new Error("找不到庫位");
    if (!product(S, sku)) throw new Error("找不到品項");
    if (!lot) throw new Error("批號必填");
    if (!exp) throw new Error("效期必填");
    if (!posInt(qty)) throw new Error("數量必須是正整數");
    var line = findLine(S, loc, sku, lot);
    if (line) line.qty += qty;
    else { line = { id: uid("L"), loc: loc, sku: sku, lot: lot, exp: exp, qty: qty }; S.lots.push(line); }
    log(S, reason || "入庫", locName(S, loc) + "｜" + sku + "｜批號 " + lot + "｜效期 " + line.exp + "｜+" + qty);
    return line;
  }

  function adjustStock(S, loc, sku, lot, newQty, reason) {
    need(S, "stock_edit");
    var line = findLine(S, loc, sku, lot);
    if (!line) throw new Error("找不到庫存");
    if (typeof newQty !== "number" || newQty < 0 || Math.floor(newQty) !== newQty) throw new Error("數量必須是 0 以上的整數");
    var before = line.qty;
    line.qty = newQty;
    log(S, reason || "盤點調整", locName(S, loc) + "｜" + sku + "｜批號 " + lot + "｜" + before + " → " + newQty);
  }

  function transfer(S, from, to, sku, lot, qty) {
    need(S, "stock_edit");
    if (from === to) throw new Error("來源與目的庫位相同");
    if (!posInt(qty)) throw new Error("數量必須是正整數");
    var line = findLine(S, from, sku, lot);
    if (!line || line.qty < qty) throw new Error("來源庫存不足");
    if (isExpired(line.exp)) throw new Error("已過期批號不可調撥");
    line.qty -= qty;
    var dest = findLine(S, to, sku, lot);
    if (dest) dest.qty += qty;
    else S.lots.push({ id: uid("L"), loc: to, sku: sku, lot: lot, exp: line.exp, qty: qty });
    log(S, "調撥", sku + "｜批號 " + lot + "｜" + locName(S, from) + " → " + locName(S, to) + "｜" + qty);
  }

  // Shared by 報刀 approval and 銷貨 confirmation: aggregate what a document
  // consumes per (location, sku, lot), refuse expired or short lots, then deduct.
  function consume(S, items) {
    var need_ = {};
    items.forEach(function (it) {
      var k = it.loc + "\u0000" + it.sku + "\u0000" + it.lot;
      need_[k] = (need_[k] || 0) + it.qty;
    });
    var keys = Object.keys(need_);
    keys.forEach(function (k) {
      var p = k.split("\u0000");
      var line = findLine(S, p[0], p[1], p[2]);
      if (!line) throw new Error(locName(S, p[0]) + " 沒有 " + p[1] + " 批號 " + p[2]);
      if (isExpired(line.exp)) throw new Error("批號 " + p[2] + " 已過期，不可使用");
      if (line.qty < need_[k]) throw new Error(p[1] + " 批號 " + p[2] + " 庫存不足（剩 " + line.qty + "）");
    });
    keys.forEach(function (k) {
      var p = k.split("\u0000");
      findLine(S, p[0], p[1], p[2]).qty -= need_[k];
    });
  }

  // ---------- 骨釘盒 (a physical rack the customer lays out themselves) ----------
  // A box is a grid: one label per column (any text, e.g. a size), and 1-4 row bands
  // with a free name each (e.g. a screw type). Every slot is independent: filled or
  // empty. A filled slot is one 骨釘 of (band name, column label); stock lines in
  // S.lots are kept in step with the slots by syncBox.
  function defaultLabels() {
    var out = [];
    for (var n = 10; n <= 48; n += 2) { out.push(String(n)); out.push(String(n)); }
    return out;
  }
  function cleanKey(x) { return String(x).replace(/\s+/g, ""); }
  function skuFor(bandName, label) { return "SC-" + cleanKey(bandName) + "-" + cleanKey(label); }
  function ensureProduct(S, bandName, label) {
    var sku = skuFor(bandName, label);
    if (!product(S, sku)) {
      S.products.push({ sku: sku, name: bandName + " " + label, price: 800, group: bandName + " 骨釘", kind: "screw", series: bandName, len: String(label), unit: "支", vendor: "示範原廠（骨材）", active: true });
    }
    return sku;
  }
  function box(S, id) {
    for (var i = 0; i < S.boxes.length; i++) if (S.boxes[i].id === id) return S.boxes[i];
    return null;
  }
  function slotId(boxId, bi, i) { return boxId + "|" + bi + "|" + i; }
  function parseSlot(S, id) {
    var p = String(id).split("|"), b = box(S, p[0]);
    if (!b) return null;
    var band = b.bands[+p[1]];
    var i = +p[2];
    if (!band || !(i >= 0 && i < band.fill.length)) return null;
    return { box: b, bi: +p[1], band: band, i: i };
  }
  function slotLabel(box, i) { return box.labels[i % box.labels.length]; }
  // Cells of one band, row by row, for drawing.
  function boxCells(box, bi) {
    var band = box.bands[bi], cols = box.labels.length, out = [];
    band.fill.forEach(function (v, i) { out.push({ i: i, r: Math.floor(i / cols), c: i % cols, label: box.labels[i % cols], on: !!v }); });
    return out;
  }
  function filledSlots(S, bx) {
    var out = [];
    bx.bands.forEach(function (band, bi) {
      band.fill.forEach(function (v, i) {
        if (v) out.push({ id: slotId(bx.id, bi, i), bi: bi, i: i, sku: skuFor(band.name, slotLabel(bx, i)) });
      });
    });
    return out;
  }
  function boxTotal(S, bx) {
    var n = 0;
    bx.bands.forEach(function (band) { band.fill.forEach(function (v) { if (v) n++; }); });
    return n;
  }
  function bandTotal(band) { var n = 0; band.fill.forEach(function (v) { if (v) n++; }); return n; }

  // Make the stock lines match what is physically in the box.
  function syncBox(S, bx) {
    var counts = {};
    bx.bands.forEach(function (band) {
      band.fill.forEach(function (v, i) {
        if (!v) return;
        var sku = ensureProduct(S, band.name, slotLabel(bx, i));
        counts[sku] = (counts[sku] || 0) + 1;
      });
    });
    var all = Object.keys(counts).concat((bx.synced || []).filter(function (k) { return !(k in counts); }));
    all.forEach(function (sku) {
      var q = counts[sku] || 0, line = findLine(S, bx.loc, sku, bx.lot);
      if (line) { line.qty = q; line.exp = bx.exp; }
      else if (q > 0) S.lots.push({ id: uid("L"), loc: bx.loc, sku: sku, lot: bx.lot, exp: bx.exp, qty: q });
    });
    bx.synced = Object.keys(counts);
  }

  function checkBoxConfig(S, c) {
    if (!String(c.name || "").trim()) throw new Error("請填盒子名稱");
    if (!location(S, c.loc)) throw new Error("請選位置");
    if (!String(c.lot || "").trim()) throw new Error("批號必填");
    if (!c.exp) throw new Error("效期必填");
    if (!c.labels || !c.labels.length) throw new Error("至少要有一欄標示");
    if (c.labels.length > 80) throw new Error("最多 80 欄");
    c.labels.forEach(function (n) { if (!String(n).trim()) throw new Error("標示不能是空的"); });
    if (!c.bands || !c.bands.length) throw new Error("至少要有一個區塊");
    if (c.bands.length > 4) throw new Error("最多 4 個區塊");
    c.bands.forEach(function (b) {
      if (!String(b.name || "").trim()) throw new Error("區塊要有名稱");
      if (!posInt(b.rows) || b.rows > 30) throw new Error("列數必須是 1 到 30 的整數");
    });
  }

  function createBox(S, c) {
    need(S, "settings_edit");
    checkBoxConfig(S, c);
    var cols = c.labels.length;
    var b = { id: uid("B"), name: String(c.name).trim(), loc: c.loc, lot: String(c.lot).trim(), exp: c.exp, synced: [],
      labels: c.labels.map(function (x) { return String(x).trim(); }),
      bands: c.bands.map(function (x) { return { name: String(x.name).trim(), rows: x.rows, fill: new Array(x.rows * cols).fill(0) }; }) };
    S.boxes.push(b);
    log(S, "新增骨釘盒", b.name + "｜" + locName(S, b.loc) + "｜" + b.labels.length + " 欄");
    return b;
  }

  // Layout edits are allowed as long as no filled slot is removed, moved or renamed.
  function updateBox(S, id, c) {
    need(S, "settings_edit");
    var b = box(S, id);
    if (!b) throw new Error("找不到骨釘盒");
    checkBoxConfig(S, c);
    var filled = boxTotal(S, b) > 0;
    if (filled && (c.loc !== b.loc || String(c.lot).trim() !== b.lot)) throw new Error("盒內還有骨釘，位置與批號要用「調撥整盒」處理");
    var oldCols = b.labels.length, newLabels = c.labels.map(function (x) { return String(x).trim(); }), newCols = newLabels.length;
    b.bands.forEach(function (ob, bi) {
      ob.fill.forEach(function (v, i) {
        if (!v) return;
        var r = Math.floor(i / oldCols), col = i % oldCols, nb = c.bands[bi];
        var same = nb && String(nb.name).trim() === ob.name && r < nb.rows && col < newCols && newLabels[col] === b.labels[col];
        if (!same) throw new Error("這樣改會影響已放入的骨釘（區塊 " + (bi + 1) + " 第 " + (r + 1) + " 列第 " + (col + 1) + " 欄），請先把那格清空");
      });
    });
    var newBands = c.bands.map(function (nb, bi) {
      var ob = b.bands[bi], fill = new Array(nb.rows * newCols).fill(0);
      if (ob) ob.fill.forEach(function (v, i) { if (v) fill[Math.floor(i / oldCols) * newCols + (i % oldCols)] = 1; });
      return { name: String(nb.name).trim(), rows: nb.rows, fill: fill };
    });
    b.name = String(c.name).trim(); b.loc = c.loc; b.lot = String(c.lot).trim(); b.exp = c.exp;
    b.labels = newLabels; b.bands = newBands;
    syncBox(S, b);
    log(S, "骨釘盒設定", b.name + "｜" + b.labels.length + " 欄｜" + b.bands.map(function (x) { return x.name + "×" + x.rows; }).join("、"));
    return b;
  }

  function deleteBox(S, id) {
    need(S, "settings_edit");
    var b = box(S, id);
    if (!b) throw new Error("找不到骨釘盒");
    if (boxTotal(S, b) > 0) throw new Error("盒內還有骨釘，不能刪除");
    S.boxes = S.boxes.filter(function (x) { return x.id !== id; });
    log(S, "刪除骨釘盒", b.name);
  }

  // Flip exactly one slot: filled -> empty (-1) or empty -> filled (+1).
  function toggleSlot(S, id, bi, i) {
    need(S, "stock_edit");
    var b = box(S, id);
    if (!b) throw new Error("找不到骨釘盒");
    var band = b.bands[bi];
    if (!band || !(i >= 0 && i < band.fill.length)) throw new Error("沒有這一格");
    var on = !band.fill[i];
    band.fill[i] = on ? 1 : 0;
    syncBox(S, b);
    log(S, "盤點調整", b.name + "｜" + band.name + " " + slotLabel(b, i) + "｜" + (on ? "+1" : "-1"));
    return on;
  }

  // Move the whole box (and everything in it) to another location in one go.
  function moveBox(S, id, to) {
    need(S, "stock_edit");
    var b = box(S, id);
    if (!b) throw new Error("找不到骨釘盒");
    if (!location(S, to)) throw new Error("請選目的位置");
    if (to === b.loc) throw new Error("目的位置和現在相同");
    if (isExpired(b.exp)) throw new Error("已過期的盒子不能調撥");
    var from = b.loc, n = boxTotal(S, b);
    (b.synced || []).forEach(function (sku) {
      var line = findLine(S, from, sku, b.lot);
      if (line) line.qty = 0;
    });
    b.loc = to;
    syncBox(S, b);
    log(S, "調撥整盒", b.name + "｜" + locName(S, from) + " → " + locName(S, to) + "｜" + n + " 支");
    return n;
  }

  // ---------- 報刀 ----------
  function reportItems(r) { return r.main.concat(r.screws); }

  var SHIFTS = ["日刀", "夜刀"];
  var PT_TBD = "待補病人資料";
  function isDealer(S) { return role(S) === "經銷商"; }
  // 刀表 are a back-office view, never chosen by the rep: a 報刀 lists items and the system files it.
  var TABLES = ["經銷商出貨", "北榮", "台微醫", "鐿鈦", "綜合"];
  function isBV(S, locId) { return /北榮/.test(locName(S, locId)); }
  // A 綜合 product whose category has a 容量 field (PRP) is billed by what was bought but counted by what was used.
  function capOf(S, p) {
    if (!p || p.kind !== "custom") return 0;
    var cat = category(S, p.cat), f = cat && cat.fields.filter(function (x) { return /容量/.test(x.label); })[0];
    return f ? Number(p.attrs && p.attrs[f.key]) || 0 : 0;
  }
  function methodOf(S, sku) { return capOf(S, product(S, sku)) === 10 ? "門診" : "手術"; }
  function submitReport(S, d) {
    need(S, "report_submit");
    var dealer = isDealer(S);
    var nhi = !dealer && d.src === "健保貨";
    if (nhi && role(S) !== "帳務部") throw new Error("健保貨只能由帳務部新增");
    var allItems = d.main.concat(d.screws);
    var hasCustom = allItems.some(function (it) { var q = product(S, it.sku); return q && q.kind === "custom"; });
    var hasBone = allItems.some(function (it) { var q = product(S, it.sku); return q && q.kind !== "custom"; });
    if (nhi && hasCustom) throw new Error("健保貨只報骨板、骨釘");
    if (!d.date) throw new Error("請填手術日期");
    if (d.date > ymd(new Date())) throw new Error("手術日期不可晚於今天");
    if (!location(S, d.hospital)) throw new Error("請選醫院");
    if (!String(d.doctor || "").trim()) throw new Error("請填醫師");
    if (!String(d.patient || "").trim()) throw new Error("請填病人姓名（還不知道可填「" + PT_TBD + "」）");
    var withShift = hasBone && !dealer && !nhi;
    if (withShift && SHIFTS.indexOf(d.shift) < 0) throw new Error("請選刀別");
    if (!dealer && !nhi && !location(S, d.loc)) throw new Error("請選扣庫來源");
    var rep = role(S) === "業務" ? S.operator : String(d.rep || "").trim();
    if (!dealer && !nhi && !rep) throw new Error("代業務報刀請選業務人員");
    var items = d.main.concat(d.screws);
    if (!items.length) throw new Error("至少要有一個品項");
    var seen = {};
    items.forEach(function (it) {
      var pp = product(S, it.sku);
      if (!pp) throw new Error("品項不存在：" + it.sku);
      if (pp.kind === "plate" && !it.scrap && !(Number(it.holes) > 0)) throw new Error("骨板要填洞數：" + pp.name);
      if (capOf(S, pp) && !dealer) {
        if (!product(S, it.useSku) || !capOf(S, product(S, it.useSku))) throw new Error(pp.name + " 要選使用型號");
        if (!(Number(it.useQty) >= 0) || Math.floor(Number(it.useQty)) !== Number(it.useQty)) throw new Error(pp.name + " 要填使用數量（未使用填 0）");
      }
      if (!posInt(it.qty)) throw new Error("數量必須是正整數：" + it.sku);
      if (it.slots) {
        if (it.slots.length !== it.qty) throw new Error("格子數與數量不一致：" + it.sku);
        it.slots.forEach(function (id) {
          var sl = parseSlot(S, id);
          if (!sl) throw new Error("找不到格子");
          if (!sl.band.fill[sl.i]) throw new Error("這一格沒有骨釘：" + sl.band.name + " " + slotLabel(sl.box, sl.i));
          if (sl.box.loc !== d.loc) throw new Error("格子不在扣庫來源：" + sl.box.name);
          if (sl.box.lot !== it.lot || skuFor(sl.band.name, slotLabel(sl.box, sl.i)) !== it.sku) throw new Error("格子和品項不符");
          if (seen[id]) throw new Error("同一格不能選兩次");
          seen[id] = 1;
        });
      }
    });
    var r = {
      id: uid("R"), date: d.date, hospital: d.hospital, doctor: String(d.doctor).trim(),
      dept: hasCustom ? String(d.dept || "").trim() : "",
      shift: withShift ? d.shift : null, patient: String(d.patient).trim(), mrn: String(d.mrn || "").trim(), deliverer: withShift ? String(d.deliverer || "").trim() : "",
      rep: dealer ? "" : rep, src: dealer ? "經銷商" : nhi ? "健保貨" : "內部", dealer: dealer ? (dealerOf(S) ? dealerOf(S).name : S.operator) : "", proxy: role(S) === "帳務部" && !nhi, whNote: "",
      loc: dealer || nhi ? null : d.loc, note: d.note || "", status: "pending", flags: [], units: null, history: [],
      main: d.main.map(function (x) {
        var pp = product(S, x.sku), o = { sku: x.sku, lot: x.lot || "", qty: x.qty, scrap: !!x.scrap };
        if (pp && pp.kind === "plate") o.holes = Number(x.holes) || 0;
        if (pp && pp.kind === "custom") {
          var cap = capOf(S, pp);
          o.useSku = cap && !dealer ? x.useSku : x.sku;
          o.useQty = cap && !dealer ? Number(x.useQty) : x.qty;
          o.method = methodOf(S, x.sku);
        }
        return o;
      }),
      screws: d.screws.map(function (x) { return { sku: x.sku, lot: x.lot, qty: x.qty, scrap: !!x.scrap, slots: x.slots ? x.slots.slice() : undefined }; }),
      createdBy: S.operator, createdAt: d.createdAt || nowStr(), reviewedBy: "", reviewedAt: ""
    };
    // 晚報 (provisional rule until 業務助理 supplies the real one): submitted after the day following surgery.
    if (r.src === "內部" && !r.proxy && r.createdAt.slice(0, 10) > shiftDate(r.date, 1)) r.flags.push({ t: "晚報", n: "暫定規則：手術隔天之後才提交（" + r.createdAt.slice(0, 16) + "）" });
    r.history.push({ ts: r.createdAt, user: S.operator, role: role(S), sec: "建立", ch: [["建立報刀", "—", "依品項歸入：" + tablesOf(S, r).join("、") + "｜" + r.src + "｜產品 " + items.length + " 項"]] });
    S.reports.unshift(r);
    if (nhi) {
      notify(S, ["倉儲部"], "【重要】新增健保貨報刀", locName(S, r.hospital) + " " + r.date.slice(5) + " " + r.patient + "：請安排訂貨或出貨，並在報刀紀錄的倉儲備註記錄（提交人：" + S.operator + "）", r.id);
      log(S, "報刀送出", "健保貨｜" + r.date + "｜" + locName(S, r.hospital));
      return r;
    }
    log(S, "報刀送出", r.date + "｜" + locName(S, r.hospital) + "｜" + r.doctor + "｜" + items.length + " 項");
    notify(S, ["帳務部", "倉儲部", "業務助理"], "新增報刀", locName(S, r.hospital) + " " + r.date.slice(5) + " " + r.patient + "（" + r.src + "，提交人：" + S.operator + "）", r.id);
    return r;
  }

  function approveReport(S, id) {
    need(S, "report_approve");
    var r = S.reports.filter(function (x) { return x.id === id; })[0];
    if (!r) throw new Error("找不到報刀單");
    if (r.status !== "pending") throw new Error("這張單已處理過");
    if (r.deleted) throw new Error("這張報刀已刪除");
    if (r.src === "經銷商" || r.src === "健保貨") {
      r.status = "approved"; r.reviewedBy = S.operator; r.reviewedAt = nowStr();
      r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "確認", ch: [["報刀確認", "待確認", r.src === "經銷商" ? "已確認（經銷商自有貨，不扣公司庫存）" : "已確認（健保貨的出貨與扣庫方式待討論）"]] });
      log(S, "報刀確認", "經銷商報刀｜" + r.date + "｜" + locName(S, r.hospital));
      return r;
    }
    var missing = reportItems(r).filter(function (it) { return !it.lot && !it.slots; });
    if (missing.length) throw new Error("還有 " + missing.length + " 項沒有批號，請先補批號再確認");
    var byLine = r.main.slice(), slotIds = [];
    r.screws.forEach(function (it) {
      if (!it.slots) {
        var got = autoSlots(S, r.loc, it);
        if (got.length < it.qty) throw new Error((product(S, it.sku) ? product(S, it.sku).name : it.sku) + " 在" + locName(S, r.loc) + "的骨釘盒只剩 " + got.length + " 支（批號 " + it.lot + "）");
        it.slots = got;
      }
      it.slots.forEach(function (sid) { slotIds.push(sid); });
    });
    slotIds.forEach(function (sid) {
      var sl = parseSlot(S, sid);
      if (!sl || !sl.band.fill[sl.i]) throw new Error("有一格骨釘已經被用掉或移走，請退回這張單重新選");
      if (sl.box.loc !== r.loc) throw new Error("骨釘盒已不在扣庫來源（" + locName(S, r.loc) + "）");
      if (isExpired(sl.box.exp)) throw new Error("批號 " + sl.box.lot + " 已過期，不可使用");
    });
    var expOf = {};
    reportItems(r).forEach(function (it) { expOf[it.sku + " " + it.lot] = lotExp(S, r.loc, it.sku, it.lot); });
    consume(S, byLine.map(function (it) { return { loc: r.loc, sku: it.sku, lot: it.lot, qty: it.qty }; }));
    var touched = {};
    slotIds.forEach(function (sid) {
      var sl = parseSlot(S, sid);
      sl.band.fill[sl.i] = 0;
      touched[sl.box.id] = sl.box;
    });
    Object.keys(touched).forEach(function (k) { syncBox(S, touched[k]); });
    r.status = "approved"; r.reviewedBy = S.operator; r.reviewedAt = nowStr();
    log(S, "報刀審核通過", r.date + "｜" + locName(S, r.hospital) + "｜" + r.doctor + "｜扣庫 " + locName(S, r.loc));
    reportDocs(S, r, expOf);
    if (r.history) r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "確認", ch: [["報刀確認", "待確認", "已扣庫，產生借出還回單與銷貨憑單"]] });
    return r;
  }

  function rejectReport(S, id, reason) {
    need(S, "report_approve");
    var r = S.reports.filter(function (x) { return x.id === id; })[0];
    if (!r || r.status !== "pending") throw new Error("這張單已處理過");
    r.status = "rejected"; r.reviewedBy = S.operator; r.reviewedAt = nowStr();
    if (reason) r.note = (r.note ? r.note + "；" : "") + "退回原因：" + reason;
    if (r.history) r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "退回", ch: [["退回", "待確認", reason || "（未填原因）"]] });
    log(S, "報刀退回", r.date + "｜" + locName(S, r.hospital) + "｜" + r.doctor + (reason ? "｜" + reason : ""));
    return r;
  }

  // ---------- 報刀：刀表、使用台數、修改與異動確認、報刀狀況、刪除、通知（spec v34） ----------
  // 刀表 are derived from the report (client's rules, 2026-11-27); one report can sit in several:
  //   經銷商出貨 = shipments to a dealer; 北榮 = every report at 北榮, any item; 台微醫 = uses a 台微醫 product;
  //   鐿鈦 = uses 骨板/骨釘 (incl. 健保貨); 綜合 = uses anything other than 骨板/骨釘.
  function tablesOf(S, r) {
    var out = [];
    if (r.src === "經銷商") out.push("經銷商出貨");
    if (isBV(S, r.hospital)) out.push("北榮");
    var items = reportItems(r), ps = items.map(function (it) { return product(S, it.sku); }).filter(Boolean);
    if (ps.some(function (p) { return p.tw; })) out.push("台微醫");
    if (ps.some(function (p) { return p.kind !== "custom"; })) out.push("鐿鈦");
    if (ps.some(function (p) { return p.kind === "custom"; })) out.push("綜合");
    return out;
  }
  function tableOf(S, r) { return tablesOf(S, r).join("、"); }
  // 鐿鈦: one case with a main product is 1 台, screws only is 0; 綜合 counts used quantity. Dealer cases are not counted.
  function unitsAuto(S, r) {
    if (r.src !== "內部") return null;
    var n = 0, plate = false;
    reportItems(r).forEach(function (it) {
      var p = product(S, it.sku);
      if (!p || it.scrap) return;
      if (p.kind === "plate") plate = true;
      else if (p.kind === "custom") {
        // PRP: 使用數量 × (使用型號容量 ÷ 品項容量); other 綜合 items: 使用數量.
        var cap = capOf(S, p), use = it.useQty != null ? it.useQty : it.qty;
        n += cap ? use * (capOf(S, product(S, it.useSku)) || cap) / cap : use;
      }
    });
    return Math.round((n + (plate ? 1 : 0)) * 100) / 100;
  }
  function unitsOf(S, r) { return r.units != null ? r.units : unitsAuto(S, r); }
  function report(S, id) { return S.reports.filter(function (x) { return x.id === id; })[0] || null; }
  function canSeeReport(S, r) {
    if (can(S, "report_all") || r.createdBy === S.operator || r.rep === S.operator) return true;
    var dl = role(S) === "經銷商" && dealerOf(S);
    return !!dl && r.src === "經銷商" && r.dealer === dl.name;
  }
  function visibleReports(S) { return S.reports.filter(function (r) { return canSeeReport(S, r); }); }
  function isOwner(S, r) { return r.createdBy === S.operator || (r.src === "內部" && r.rep === S.operator); }

  // 倉儲部／業務助理 fill in lots the reporter left blank (spec: 批號選填，未填由倉儲部補填) — not an error, no confirmation.
  function fillLots(S, id, lots) {
    if (!can(S, "report_approve")) throw new Error("只有倉儲部、業務助理、帳務部可以補批號");
    var r = report(S, id);
    if (!r || r.deleted) throw new Error("找不到報刀單");
    if (r.status !== "pending") throw new Error("已確認的報刀不能再改批號");
    var items = reportItems(r), ch = [];
    Object.keys(lots).forEach(function (k) {
      var it = items[+k], v = String(lots[k] || "").trim();
      if (!it || it.slots || v === it.lot) return;
      ch.push(["第 " + (+k + 1) + " 項 " + (product(S, it.sku) ? product(S, it.sku).name : it.sku) + "｜批號", it.lot || "（空白）", v || "（空白）"]);
      it.lot = v;
    });
    if (!ch.length) return r;
    r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "產品明細", ch: ch });
    notify(S, ["主管", "負責人"], "內勤補填批號", locName(S, r.hospital) + " " + r.date.slice(5) + " " + r.patient + "：" + ch.length + " 項（" + S.operator + "）", r.id);
    return r;
  }
  function setWhNote(S, id, text) {
    if (["倉儲部", "業務助理"].indexOf(role(S)) < 0 && !isTop(role(S))) throw new Error("倉儲備註由倉儲部、業務助理填寫");
    var r = report(S, id);
    if (!r) throw new Error("找不到報刀單");
    var a = r.whNote || "", b = String(text || "").trim();
    if (a === b) return r;
    r.whNote = b;
    r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "倉儲備註", ch: [["倉儲備註", a || "（空白）", b || "（空白）"]] });
    return r;
  }
  function nhiPending(S) { return S.reports.filter(function (r) { return r.src === "健保貨" && !r.deleted && !r.whNote; }); }
  function favHosp(S) { return (S.favHosp && S.favHosp[S.operator]) || []; }
  function toggleFavHosp(S, locId) {
    if (!S.favHosp) S.favHosp = {};
    var list = favHosp(S).slice(), i = list.indexOf(locId);
    if (i >= 0) list.splice(i, 1); else list.push(locId);
    S.favHosp[S.operator] = list;
    return list;
  }
  // Screws reported as rows (使用骨釘＋長度) instead of picked slots: take matching filled slots from the boxes at the source.
  function autoSlots(S, loc, it) {
    var out = [];
    (S.boxes || []).forEach(function (b) {
      if (b.loc !== loc || (it.lot && b.lot !== it.lot) || isExpired(b.exp)) return;
      b.bands.forEach(function (band, bi) {
        band.fill.forEach(function (v, i) {
          if (v && out.length < it.qty && skuFor(band.name, slotLabel(b, i)) === it.sku) out.push(slotId(b.id, bi, i));
        });
      });
    });
    return out;
  }

  function notify(S, to, title, text, reportId) {
    if (!S.notifs) S.notifs = [];
    S.notifs.unshift({ id: uid("N"), ts: nowStr(), by: S.operator, to: to, title: title, text: text, ref: reportId || null, read: [] });
    if (S.notifs.length > 300) S.notifs.length = 300;
  }
  function myNotifs(S) {
    var r = role(S);
    return (S.notifs || []).filter(function (n) { return n.to.indexOf(r) >= 0 && n.by !== S.operator; });
  }
  function markRead(S, id) {
    (S.notifs || []).forEach(function (n) { if ((!id || n.id === id) && n.read.indexOf(S.operator) < 0) n.read.push(S.operator); });
  }

  var MAIN_FIELDS = [["date", "手術日期"], ["doctor", "醫師"], ["shift", "刀別"], ["patient", "病人姓名"], ["mrn", "病例號"], ["deliverer", "送器械人員"], ["note", "報刀備註"]];
  // Editing the 手術主紀錄 after submission. Every change is kept field by field; a change by
  // 業務 marks the case 報錯 and, like any general change, waits for both units to confirm.
  function editReport(S, id, patch) {
    var r = report(S, id);
    if (!r || r.deleted) throw new Error("找不到報刀單");
    var owner = isOwner(S, r), staff = can(S, "report_status");
    if (!owner && !staff) throw new Error("只有報刀人或內勤可以修改");
    if (patch.date && patch.date > ymd(new Date())) throw new Error("手術日期不可晚於今天");
    if (r.src !== "內部" && patch.shift) delete patch.shift;
    var ch = [];
    MAIN_FIELDS.forEach(function (f) {
      if (!(f[0] in patch)) return;
      var a = r[f[0]] == null ? "" : String(r[f[0]]), b = String(patch[f[0]] == null ? "" : patch[f[0]]).trim();
      if (f[0] === "patient" && !b) throw new Error("病人姓名不能空白");
      if (f[0] === "shift" && r.src === "內部" && SHIFTS.indexOf(b) < 0) throw new Error("刀別只能是日刀或夜刀");
      if (a !== b) ch.push({ k: f[0], label: f[1], a: a, b: b });
    });
    if (!ch.length) return { changed: false };
    // 補上「待補病人資料」(and a blank 病例號 at the same time) is not an error and needs no confirmation.
    var ptFill = r.patient === PT_TBD && ch.every(function (c) { return c.k === "patient" || (c.k === "mrn" && !c.a) || c.k === "note"; });
    var quiet = ptFill || ch.every(function (c) { return c.k === "note"; });
    ch.forEach(function (c) { r[c.k] = c.b; });
    r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "手術主紀錄", ch: ch.map(function (c) { return [c.label, c.a || "（空白）", c.b || "（空白）"]; }) });
    var head = locName(S, r.hospital) + " " + r.date.slice(5) + " " + r.patient;
    var txt = head + "：" + ch.map(function (c) { return c.label + " " + (c.a || "（空白）") + " → " + (c.b || "（空白）"); }).slice(0, 2).join("；") + "（修改人：" + S.operator + "）";
    var out = { changed: true, pending: false, flagged: false };
    if (ptFill) notify(S, ["帳務部", "倉儲部", "業務助理", "主管", "負責人"], "補上病人資料", txt, r.id);
    if (!quiet) {
      var u = unitOf(role(S)), by = { by: S.operator, at: nowStr().slice(5, 16) };
      var c = { id: uid("C"), reportId: r.id, who: S.operator, role: role(S), at: nowStr(), diffs: ch.map(function (x) { return [x.label, x.a, x.b]; }),
        acct: u === "acct" ? by : null, wh: u === "wh" ? by : null, done: false };
      if (!S.changes) S.changes = [];
      S.changes.unshift(c);
      out.pending = true;
      notify(S, ["帳務部", "倉儲部", "業務助理", "主管", "負責人"], "報刀資料異動", txt, r.id);
      if (owner && !staff && r.src === "內部" && !r.flags.some(function (f) { return f.t === "報錯"; })) {
        r.flags.push({ t: "報錯", n: "提交後自行修改" });
        out.flagged = true;
      }
    }
    log(S, "報刀修改", head + "｜" + ch.length + " 個欄位");
    return out;
  }
  function pendingChanges(S) { return (S.changes || []).filter(function (c) { var r = report(S, c.reportId); return !c.done && r && !r.deleted && canSeeReport(S, r); }); }
  function confirmChange(S, id) {
    need(S, "report_confirm");
    var c = (S.changes || []).filter(function (x) { return x.id === id; })[0];
    if (!c || c.done) throw new Error("這筆異動已確認");
    var u = unitOf(role(S));
    if (!u) throw new Error("只有帳務部、倉儲部、業務助理可以確認");
    if (c[u]) throw new Error("你的單位已經確認過");
    c[u] = { by: S.operator, at: nowStr().slice(5, 16) };
    c.done = !!(c.acct && c.wh);
    var r = report(S, c.reportId);
    if (r) r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "異動確認", ch: [["確認異動", "—", (u === "acct" ? "帳務部" : "倉儲部／業務助理") + "已確認（" + c.who + " " + c.at.slice(5, 16) + " 的修改）"]] });
    log(S, "異動確認", (r ? locName(S, r.hospital) + " " + r.date : "") + "｜" + (c.done ? "兩單位都已確認" : "等待另一單位"));
    return c;
  }
  var FLAG_STATES = ["正常", "晚報", "報錯", "晚報＋報錯"];
  var ERROR_TYPES = ["病人／該台刀資料", "日期或時間", "醫師", "品項／數量／型號", "其他"];
  function flagText(r) { return r.src !== "內部" ? "不適用" : r.flags.length ? r.flags.map(function (f) { return f.t; }).join("＋") : "正常"; }
  function setReportFlags(S, id, to, type, reason) {
    need(S, "report_status");
    var r = report(S, id);
    if (!r) throw new Error("找不到報刀單");
    if (r.src !== "內部") throw new Error("經銷商報刀不判定報刀狀況");
    if (FLAG_STATES.indexOf(to) < 0) throw new Error("狀態不正確");
    if (!String(reason || "").trim()) throw new Error("請填更改原因");
    var before = flagText(r);
    r.flags = [];
    if (to.indexOf("晚報") >= 0) r.flags.push({ t: "晚報", n: "人工判定" });
    if (to.indexOf("報錯") >= 0) r.flags.push({ t: "報錯", n: type || "其他" });
    r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "報刀狀況", ch: [["報刀狀況", before, to], ["更改原因", "—", String(reason).trim()]] });
    notify(S, ["主管", "負責人"], "報刀狀況已更改", locName(S, r.hospital) + " " + r.date.slice(5) + " " + r.patient + "：" + before + " → " + to + "（" + S.operator + "，原因：" + String(reason).trim() + "）", r.id);
    log(S, "更改報刀狀況", before + " → " + to);
    return r;
  }
  function setUnits(S, id, n, reason) {
    need(S, "report_status");
    var r = report(S, id);
    if (!r) throw new Error("找不到報刀單");
    if (r.src !== "內部") throw new Error("經銷商報刀不計算使用台數");
    var before = unitsOf(S, r);
    if (n === null) r.units = null;
    else {
      if (typeof n !== "number" || !isFinite(n) || n < 0) throw new Error("使用台數要是 0 以上的數字");
      r.units = n;
    }
    r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "使用台數", ch: [["使用台數", String(before), String(unitsOf(S, r))]].concat(reason ? [["修改原因", "—", reason]] : []) });
    notify(S, ["主管", "負責人"], "使用台數已修改", locName(S, r.hospital) + " " + r.date.slice(5) + " " + r.patient + "：" + before + " → " + unitsOf(S, r) + " 台（" + S.operator + "）", r.id);
    return r;
  }
  // 業務、經銷商 delete their own case with a reason; no approval. Once stock is deducted the
  // case has documents attached and cannot be deleted any more (spec: 已開票不可刪除).
  function deleteReport(S, id, reason) {
    var r = report(S, id);
    if (!r || r.deleted) throw new Error("找不到報刀單");
    if (!isOwner(S, r)) throw new Error("只有報刀人可以刪除自己的報刀");
    if (r.status === "approved") throw new Error("已確認扣庫、產生單據的報刀不能刪除，請聯絡內勤");
    if (!String(reason || "").trim()) throw new Error("請填刪除原因");
    r.deleted = true; r.delInfo = { by: S.operator, role: role(S), at: nowStr(), reason: String(reason).trim() };
    (S.changes || []).forEach(function (c) { if (c.reportId === id) c.done = true; });
    r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "刪除", ch: [["刪除報刀", "—", r.delInfo.reason]] });
    notify(S, ["帳務部", "倉儲部", "業務助理", "主管", "負責人"], "報刀已刪除", S.operator + " 刪除了 " + locName(S, r.hospital) + " " + r.date.slice(5) + " " + r.patient + "（原因：" + r.delInfo.reason + "）", r.id);
    log(S, "刪除報刀", r.date + "｜" + locName(S, r.hospital) + "｜" + r.delInfo.reason);
    return r;
  }

  function csvCell(v) {
    v = String(v == null ? "" : v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  var STATUS = { pending: "待確認", approved: "已確認扣庫", rejected: "退回" };
  function reportsCSV(S) {
    var rows = [["日期", "醫院", "醫師", "扣庫來源", "類型", "型號", "品名", "數量", "批號", "報廢", "備註", "狀態"]];
    S.reports.slice().reverse().forEach(function (r) {
      [["骨板", r.main], ["骨釘", r.screws]].forEach(function (g) {
        g[1].forEach(function (it) {
          var p = product(S, it.sku);
          rows.push([r.date, locName(S, r.hospital), r.doctor, locName(S, r.loc), g[0], it.sku,
            p ? p.name : "", it.qty, it.lot, it.scrap ? "是" : "", r.note, STATUS[r.status]]);
        });
      });
    });
    return rows.map(function (r) { return r.map(csvCell).join(","); }).join("\n");
  }

  // ---------- 銷貨憑單 ----------
  var SALES_STATUS = { draft: "草稿", confirmed: "已覆核出貨" };

  function salesTotals(order) {
    var sum = 0, qty = 0;
    order.lines.forEach(function (l) { sum += l.qty * l.price; qty += l.qty; });
    var net, tax, total;
    if (order.taxMode === "incl") { total = Math.round(sum); net = Math.round(total / (1 + TAX)); tax = total - net; }
    else { net = Math.round(sum); tax = Math.round(net * TAX); total = net + tax; }
    return { net: net, tax: tax, total: total, qty: qty };
  }
  function nextSalesNo(S, date) {
    var prefix = String(date).replace(/-/g, "");
    var n = S.sales.filter(function (o) { return o.no.indexOf(prefix) === 0; }).length + 1;
    return prefix + (n < 10 ? "00" : n < 100 ? "0" : "") + n;
  }

  function validateSales(S, d) {
    if (!d.date) throw new Error("請填銷貨日期");
    if (!customer(S, d.customer)) throw new Error("請選客戶");
    if (!d.lines.length) throw new Error("至少要有一筆明細");
    d.lines.forEach(function (l, i) {
      if (!product(S, l.sku)) throw new Error("第 " + (i + 1) + " 筆品項不存在");
      if (product(S, l.sku).kind === "screw") throw new Error("第 " + (i + 1) + " 筆是骨釘，骨釘走報刀，銷貨憑單先不支援");
      if (!location(S, l.loc)) throw new Error("第 " + (i + 1) + " 筆缺倉庫");
      if (!l.lot) throw new Error("第 " + (i + 1) + " 筆缺批號");
      if (!posInt(l.qty)) throw new Error("第 " + (i + 1) + " 筆數量必須是正整數");
      if (typeof l.price !== "number" || l.price < 0) throw new Error("第 " + (i + 1) + " 筆單價錯誤");
    });
  }

  function saveSales(S, d) {
    need(S, "sales_edit");
    validateSales(S, d);
    var copy = {
      date: d.date, customer: d.customer, company: d.company || (S.companies && S.companies[0] ? S.companies[0].id : ""), currency: "NTD", taxMode: d.taxMode === "excl" ? "excl" : "incl",
      salesRep: d.salesRep || "", dept: d.dept || "", note: d.note || "",
      lines: d.lines.map(function (l) { return { sku: l.sku, loc: l.loc, lot: l.lot, qty: l.qty, price: l.price }; })
    };
    var o;
    if (d.id) {
      o = S.sales.filter(function (x) { return x.id === d.id; })[0];
      if (!o) throw new Error("找不到憑單");
      if (o.status !== "draft") throw new Error("已覆核的憑單不能再修改");
      Object.keys(copy).forEach(function (k) { o[k] = copy[k]; });
      log(S, "銷貨憑單修改", o.no);
    } else {
      o = Object.assign({ id: uid("S"), no: nextSalesNo(S, copy.date), status: "draft", maker: S.operator, reviewer: "", invoice: "", createdAt: nowStr() }, copy);
      S.sales.unshift(o);
      log(S, "銷貨憑單建立", o.no + "｜" + customer(S, o.customer).name);
    }
    return o;
  }

  function confirmSales(S, id) {
    need(S, "sales_confirm");
    var o = S.sales.filter(function (x) { return x.id === id; })[0];
    if (!o) throw new Error("找不到憑單");
    if (o.status !== "draft") throw new Error("這張憑單已覆核");
    consume(S, o.lines);
    o.status = "confirmed"; o.reviewer = S.operator; o.confirmedAt = nowStr();
    postSalesJournal(S, o, ymd(new Date()));
    log(S, "銷貨憑單覆核出貨", o.no + "｜扣庫 " + o.lines.length + " 筆｜已產生傳票");
    return o;
  }

  // Demo only: a real invoice number comes from the Ministry of Finance e-invoice platform.
  function issueInvoice(S, id) {
    need(S, "sales_confirm");
    var o = S.sales.filter(function (x) { return x.id === id; })[0];
    if (!o || o.status !== "confirmed") throw new Error("要先覆核出貨才能開發票");
    if (o.invoice) throw new Error("已開過發票");
    var n = S.sales.filter(function (x) { return x.invoice; }).length + 1;
    o.invoice = "ZZ" + String(10000000 + n * 37);
    log(S, "開立發票(示範)", o.no + "｜" + o.invoice);
    return o;
  }

  // ---------- 基本資料：醫院、經銷商、帳號（spec v34 第十三章待討論 2、4 的提案） ----------
  // Hospitals are hospital-type locations (a hospital always has a 寄庫 location, even if it holds nothing).
  function hospitals(S, all) { return S.locations.filter(function (l) { return l.type === "hospital" && (all || l.active !== false); }); }
  function hospitalUsage(S, id) {
    var u = { stock: 0, reports: 0 };
    S.lots.forEach(function (l) { if (l.loc === id) u.stock += l.qty; });
    S.reports.forEach(function (r) { if (r.hospital === id || r.loc === id) u.reports++; });
    return u;
  }
  var HOSP_FIELDS = [["name", "簡稱"], ["fullName", "全名"], ["code", "院所代碼"], ["addr", "地址"], ["tel", "電話"], ["contact", "聯絡窗口"], ["company", "簽約開票公司"]];
  function cleanHospital(S, d, id) {
    var name = String(d.name || "").trim();
    if (!name) throw new Error("醫院簡稱必填（報刀選單顯示這個名稱）");
    if (S.locations.some(function (l) { return l.id !== id && l.name === name; })) throw new Error("已經有同名的醫院或庫位");
    var o = {};
    HOSP_FIELDS.forEach(function (f) { o[f[0]] = String(d[f[0]] || "").trim(); });
    o.name = name;
    if (!o.company) o.company = S.companies && S.companies[0] ? S.companies[0].id : "";
    if (S.companies && S.companies.length && !S.companies.some(function (c) { return c.id === o.company; })) throw new Error("請選簽約開票公司");
    return o;
  }
  function addHospital(S, d) {
    need(S, "settings_edit");
    var o = cleanHospital(S, d, null);
    var h = Object.assign({ id: uid("h"), type: "hospital", active: true }, o);
    S.locations.push(h);
    applyGeoDefaults(S);
    log(S, "新增醫院", h.name + (h.fullName ? "（" + h.fullName + "）" : ""));
    return h;
  }
  function updateHospital(S, id, d) {
    need(S, "settings_edit");
    var h = location(S, id);
    if (!h || h.type !== "hospital") throw new Error("找不到醫院");
    var o = cleanHospital(S, d, id), ch = [];
    HOSP_FIELDS.forEach(function (f) { if ((h[f[0]] || "") !== o[f[0]]) { ch.push(f[1] + " " + (h[f[0]] || "（空白）") + " → " + (o[f[0]] || "（空白）")); h[f[0]] = o[f[0]]; } });
    if (h.pending) { h.pending = false; ch.push("完成建檔"); notify(S, h.requestedBy ? [role0(S, h.requestedBy)] : [], "醫院已建檔", h.name + " 已完成建檔，報刀可以正常選取", null); }
    if (ch.length) log(S, "醫院資料", h.name + "｜" + ch.join("；"));
    return h;
  }
  function role0(S, name) { var u = user(S, name); return u ? u.role : ""; }
  function setHospitalActive(S, id, on) {
    need(S, "settings_edit");
    var h = location(S, id);
    if (!h || h.type !== "hospital") throw new Error("找不到醫院");
    h.active = !!on;
    log(S, on ? "醫院啟用" : "醫院停用", h.name);
    return h;
  }
  function deleteHospital(S, id) {
    need(S, "settings_edit");
    var h = location(S, id), u = hospitalUsage(S, id);
    if (!h || h.type !== "hospital") throw new Error("找不到醫院");
    if (u.stock || u.reports) throw new Error("這間醫院有寄庫庫存或報刀紀錄，不能刪除，請改用停用");
    S.locations = S.locations.filter(function (l) { return l.id !== id; });
    log(S, "刪除醫院", h.name);
  }
  // A hospital that is not in the list: the reporter asks for it, can report right away, and 內勤 later
  // either completes its record or merges it into an existing hospital (moving the reports over).
  function requestHospital(S, name, note) {
    need(S, "report_submit");
    name = String(name || "").trim();
    if (!name) throw new Error("請輸入醫院名稱");
    var dup = S.locations.filter(function (l) { return l.type === "hospital" && l.name === name; })[0];
    if (dup) return dup;
    var h = { id: uid("h"), type: "hospital", name: name, fullName: "", code: "", addr: "", tel: "", contact: "", active: true, pending: true, requestedBy: S.operator, requestNote: String(note || "").trim(), requestedAt: nowStr() };
    S.locations.push(h);
    notify(S, ["帳務部", "倉儲部", "業務助理"], "新增醫院申請", S.operator + " 申請新增醫院「" + name + "」" + (h.requestNote ? "（" + h.requestNote + "）" : "") + "，請到基本資料建檔或合併", null);
    log(S, "申請新增醫院", name);
    return h;
  }
  function mergeHospital(S, fromId, toId) {
    need(S, "settings_edit");
    var a = location(S, fromId), b = location(S, toId);
    if (!a || !b || a.type !== "hospital" || b.type !== "hospital" || a === b) throw new Error("請選要合併到哪一間醫院");
    if (hospitalUsage(S, fromId).stock) throw new Error("這間醫院有寄庫庫存，不能合併");
    var n = 0;
    S.reports.forEach(function (r) {
      if (r.hospital === fromId) { r.hospital = toId; n++; if (r.history) r.history.unshift({ ts: nowStr(), user: S.operator, role: role(S), sec: "手術主紀錄", ch: [["醫院", a.name + "（申請）", b.name]] }); }
      if (r.loc === fromId) r.loc = toId;
    });
    S.locations = S.locations.filter(function (l) { return l.id !== fromId; });
    log(S, "合併醫院", a.name + " → " + b.name + "｜" + n + " 張報刀");
    return n;
  }

  // 經銷商: company records; a dealer may have several login accounts (users with role 經銷商 and a dealerId).
  var DEALER_FIELDS = [["name", "簡稱"], ["fullName", "全名"], ["taxId", "統一編號"], ["contact", "聯絡人"], ["tel", "電話"], ["addr", "地址"]];
  function dealer(S, id) { return (S.dealers || []).filter(function (x) { return x.id === id; })[0] || null; }
  function cleanDealer(S, d, id) {
    var name = String(d.name || "").trim();
    if (!name) throw new Error("經銷商簡稱必填");
    if ((S.dealers || []).some(function (x) { return x.id !== id && x.name === name; })) throw new Error("已經有同名的經銷商");
    var term = d.term === "" || d.term == null ? 0 : Number(d.term);
    if (!isFinite(term) || term < 0 || Math.floor(term) !== term) throw new Error("帳期要是 0 以上的整數（發票月份 + N 個月）");
    var o = { term: term };
    DEALER_FIELDS.forEach(function (f) { o[f[0]] = String(d[f[0]] || "").trim(); });
    o.name = name;
    return o;
  }
  function addDealer(S, d) {
    need(S, "settings_edit");
    var x = Object.assign({ id: uid("D"), active: true }, cleanDealer(S, d, null));
    if (!S.dealers) S.dealers = [];
    S.dealers.push(x);
    log(S, "新增經銷商", x.name);
    return x;
  }
  function updateDealer(S, id, d) {
    need(S, "settings_edit");
    var x = dealer(S, id);
    if (!x) throw new Error("找不到經銷商");
    var o = cleanDealer(S, d, id), oldName = x.name;
    Object.keys(o).forEach(function (k) { x[k] = o[k]; });
    if (oldName !== x.name) S.reports.forEach(function (r) { if (r.dealer === oldName) r.dealer = x.name; });
    log(S, "經銷商資料", x.name);
    return x;
  }
  function setDealerActive(S, id, on) {
    need(S, "settings_edit");
    var x = dealer(S, id);
    if (!x) throw new Error("找不到經銷商");
    x.active = !!on;
    if (!on) S.users.forEach(function (u) { if (u.dealerId === id) u.active = false; });
    log(S, on ? "經銷商啟用" : "經銷商停用", x.name + (on ? "" : "｜所屬帳號一併停用"));
    return x;
  }
  function dealerOf(S, name) { var u = user(S, name || S.operator); return u && u.dealerId ? dealer(S, u.dealerId) : null; }

  // 帳號: one per person. The demo checks a shared demo password; production stores hashed passwords,
  // locks after repeated failures, and adds a second factor for roles that see money.
  var DEMO_PASS = "1234";
  function cleanLogin(v) { return String(v || "").trim().toLowerCase(); }
  function userByLogin(S, login) { login = cleanLogin(login); return S.users.filter(function (u) { return cleanLogin(u.login) === login; })[0] || null; }
  function saveUser(S, d, name) {
    need(S, "manage_perms");
    var u = name ? user(S, name) : null;
    if (name && !u) throw new Error("找不到帳號");
    var nm = String(d.name || (u && u.name) || "").trim(), login = cleanLogin(d.login);
    if (!nm) throw new Error("姓名必填");
    if (!login || !/^[a-z0-9._-]{3,30}$/.test(login)) throw new Error("帳號要 3–30 個英數字（可用 . _ -）");
    if (!u && user(S, nm)) throw new Error("已有同名人員");
    var other = userByLogin(S, login);
    if (other && other !== u) throw new Error("這個帳號已經有人用了");
    if (ROLES.indexOf(d.role) < 0) throw new Error("請選角色");
    if (d.role === "經銷商" && !dealer(S, d.dealerId)) throw new Error("經銷商帳號要選所屬經銷商");
    if (u && isTop(u.role) && !isTop(d.role) && S.users.filter(function (x) { return isTop(x.role) && x.active !== false; }).length < 2) throw new Error("至少要保留一位負責人或系統管理員");
    var email = String(d.email || "").trim();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Email 格式不正確");
    if (!u) { u = { name: nm, active: true, pass: DEMO_PASS, createdAt: nowStr() }; S.users.push(u); }
    u.login = login; u.role = d.role; u.email = email; u.dealerId = d.role === "經銷商" ? d.dealerId : "";
    log(S, name ? "帳號修改" : "新增帳號", u.name + "｜" + login + "｜" + u.role);
    return u;
  }
  function setUserActive(S, name, on) {
    need(S, "manage_perms");
    var u = user(S, name);
    if (!u) throw new Error("找不到帳號");
    if (name === S.operator && !on) throw new Error("不能停用自己正在使用的帳號");
    if (!on && isTop(u.role) && S.users.filter(function (x) { return isTop(x.role) && x.active !== false; }).length < 2) throw new Error("至少要保留一位負責人或系統管理員");
    u.active = !!on;
    log(S, on ? "帳號啟用" : "帳號停用", u.name + "（" + u.login + "）");
    return u;
  }
  function resetPassword(S, name) {
    need(S, "manage_perms");
    var u = user(S, name);
    if (!u) throw new Error("找不到帳號");
    u.pass = DEMO_PASS; u.mustChange = true;
    log(S, "重設密碼", u.name);
    return DEMO_PASS;
  }
  function login(S, loginId, pass) {
    var u = userByLogin(S, loginId);
    if (!S.logins) S.logins = [];
    var ok = !!u && u.active !== false && pass === (u.pass || DEMO_PASS);
    S.logins.unshift({ ts: nowStr(), login: cleanLogin(loginId), user: u ? u.name : "", ok: ok });
    if (S.logins.length > 300) S.logins.length = 300;
    if (!u || pass !== (u.pass || DEMO_PASS)) throw new Error("帳號或密碼不正確");
    if (u.active === false) throw new Error("這個帳號已停用，請聯絡系統管理員");
    u.lastLogin = nowStr();
    S.operator = u.name;
    return u;
  }
  function roleCounts(S) {
    var m = {};
    ROLES.forEach(function (r) { m[r] = 0; });
    S.users.forEach(function (u) { if (u.active !== false) m[u.role] = (m[u.role] || 0) + 1; });
    return m;
  }

  // ---------- 開票公司（spec v34：禾翔、和祥、晉昇） ----------
  // The invoicing company follows the HOSPITAL's contract, never the item (the same 人工骨 may be
  // invoiced by 禾翔 at one hospital and by 和祥 at another). One 報刀 therefore gets one 銷貨憑單.
  function hospitalCompany(S, locId) {
    var h = location(S, locId);
    return (h && h.company) || (S.companies && S.companies[0] ? S.companies[0].id : "");
  }
  function company(S, id) {
    var list = S.companies || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || { id: "", short: "", name: "" };
  }
  function updateCompany(S, id, d) {
    need(S, "settings_edit");
    var c = (S.companies || []).filter(function (x) { return x.id === id; })[0];
    if (!c) throw new Error("找不到公司");
    ["name", "short", "tel", "fax", "taxId", "addr"].forEach(function (k) { if (k in d) c[k] = String(d[k] || "").trim(); });
    if (!c.short || !c.name) throw new Error("公司簡稱與全名不能空白");
    log(S, "公司資料", c.short + "｜" + c.name);
    return c;
  }

  // ---------- 品項主檔 ----------
  var UNITS = ["PCS", "支", "片", "組", "盒", "瓶"];
  function productUsage(S, sku) {
    var u = { stock: 0, lots: 0, reports: 0, sales: 0, docs: 0, boxes: 0 };
    S.lots.forEach(function (l) { if (l.sku === sku) { u.lots++; u.stock += l.qty; } });
    S.reports.forEach(function (r) { if (reportItems(r).some(function (it) { return it.sku === sku; })) u.reports++; });
    S.sales.forEach(function (o) { if (o.lines.some(function (l) { return l.sku === sku; })) u.sales++; });
    (S.docs || []).forEach(function (d) { if (d.lines.some(function (l) { return l.sku === sku; })) u.docs++; });
    (S.boxes || []).forEach(function (b) { b.bands.forEach(function (band) { if (b.labels.some(function (lb) { return skuFor(band.name, lb) === sku; })) u.boxes++; }); });
    u.used = u.lots + u.reports + u.sales + u.docs + u.boxes > 0;
    return u;
  }
  function cleanProduct(S, d, p) {
    var out = {};
    var name = String(d.name == null ? (p ? p.name : "") : d.name).trim();
    if (!name) throw new Error("品名規格必填");
    out.name = name;
    var price = d.price == null ? (p ? p.price : 0) : Number(d.price);
    if (!isFinite(price) || price < 0) throw new Error("單價必須是 0 以上的數字");
    out.price = price;
    var safety = d.safety == null || d.safety === "" ? (p && typeof p.safety === "number" ? p.safety : 0) : Number(d.safety);
    if (!isFinite(safety) || safety < 0 || Math.floor(safety) !== safety) throw new Error("安全庫存要是 0 以上的整數");
    out.safety = safety;
    out.vendor = String(d.vendor == null ? (p ? p.vendor || "" : "") : d.vendor).trim();
    out.unit = String(d.unit || (p && p.unit) || "PCS").trim();
    out.tw = d.tw == null ? !!(p && p.tw) : !!d.tw;
    return out;
  }
  function addProduct(S, d) {
    need(S, "settings_edit");
    var sku = String(d.sku || "").trim();
    if (!sku) throw new Error("產品編號必填");
    if (/\s/.test(sku)) throw new Error("產品編號不能有空白");
    if (product(S, sku)) throw new Error("產品編號已存在");
    var kind = d.kind === "custom" ? "custom" : "plate";
    var p = cleanProduct(S, d, null);
    p.sku = sku; p.kind = kind; p.active = true;
    if (kind === "custom") {
      var cat = category(S, d.cat);
      if (!cat) throw new Error("請選產品別");
      p.cat = cat.id; p.group = cat.name; p.attrs = checkAttrs(cat, d.attrs);
    } else {
      p.group = String(d.group || "").trim();
      if (!p.group) throw new Error("骨板要填分類（例如 橈骨遠端掌側鎖定骨板）");
    }
    S.products.push(p);
    log(S, "新增品項", sku + " " + p.name);
    return p;
  }
  var PRODUCT_LABELS = { name: "品名規格", group: "分類", price: "單價", vendor: "原廠", safety: "安全庫存", unit: "單位", tw: "台微醫產品" };
  function updateProduct(S, sku, d) {
    need(S, "settings_edit");
    var p = product(S, sku);
    if (!p) throw new Error("找不到品項");
    var next = cleanProduct(S, d, p);
    if (p.kind === "plate" && d.group != null) {
      next.group = String(d.group).trim();
      if (!next.group) throw new Error("分類不能空白");
    }
    var ch = [];
    Object.keys(next).forEach(function (k) {
      if (String(k === "tw" ? !!p[k] : p[k] == null ? "" : p[k]) !== String(next[k])) {
        ch.push(PRODUCT_LABELS[k] + " " + (k === "tw" ? (p[k] ? "是" : "否") : p[k] == null ? "（空白）" : p[k]) + " → " + (k === "tw" ? (next[k] ? "是" : "否") : next[k]));
        p[k] = next[k];
      }
    });
    if (p.kind === "custom" && d.attrs) p.attrs = checkAttrs(category(S, p.cat), d.attrs);
    if (ch.length) log(S, "品項修改", sku + "｜" + ch.join("；"));
    return p;
  }
  // Discontinue instead of delete once anything refers to the product (spec: 刪除建議實作為停用).
  function setProductActive(S, sku, on) {
    need(S, "settings_edit");
    var p = product(S, sku);
    if (!p) throw new Error("找不到品項");
    p.active = !!on;
    log(S, on ? "品項啟用" : "品項停用", sku + " " + p.name);
    return p;
  }
  function deleteProduct(S, sku) {
    need(S, "settings_edit");
    var p = product(S, sku);
    if (!p) throw new Error("找不到品項");
    if (productUsage(S, sku).used) throw new Error("這個品項已有庫存、報刀或單據紀錄，不能刪除，請改用「停用」");
    S.products = S.products.filter(function (x) { return x.sku !== sku; });
    log(S, "刪除品項", sku + " " + p.name);
  }

  // ---------- GDP 物流單據：進貨憑單、借出憑單（寄庫）、借出還回單 ----------
  // Mirrors the client's GDP SOP: goods come in on a 進貨憑單 after the receiving check; stock sent
  // to a hospital or a rep is lent (借出憑單, it is still company stock); what a 報刀 used comes
  // back on a 借出還回單 with the same lots and is then sold on a 銷貨憑單 (the money document).
  var DOC_TYPES = { in: "進貨憑單", lend: "借出憑單", ret: "借出還回單" };
  var DOC_STATUS = { draft: "草稿", posted: "已過帳" };
  var SHIP_MODES = ["自送", "委外"];
  function doc(S, id) {
    for (var i = 0; i < S.docs.length; i++) if (S.docs[i].id === id) return S.docs[i];
    return null;
  }
  // Same numbering as 正航: yyyymmdd + a three-digit running number, per document type.
  function nextDocNo(S, type, date) {
    var prefix = String(date).replace(/-/g, "");
    var n = S.docs.filter(function (d) { return d.type === type && d.no.indexOf(prefix) === 0; }).length + 1;
    return prefix + (n < 10 ? "00" : n < 100 ? "0" : "") + n;
  }
  function newDoc(S, type, d) {
    var x = { id: uid("D"), type: type, no: nextDocNo(S, type, d.date), date: d.date, status: "draft", maker: S.operator, checker: "", checkedAt: "",
      createdAt: nowStr(), note: d.note || "", ref: d.ref || null, lines: [] };
    S.docs.unshift(x);
    return x;
  }
  function cleanDocLines(S, lines, needLoc) {
    if (!lines || !lines.length) throw new Error("至少要有一筆明細");
    return lines.map(function (l, i) {
      var p = product(S, l.sku), n = "第 " + (i + 1) + " 筆";
      if (!p) throw new Error(n + "品項不存在");
      if (!String(l.lot || "").trim()) throw new Error(n + "缺批號");
      if (!posInt(l.qty)) throw new Error(n + "數量必須是正整數");
      if (needLoc && !location(S, l.from)) throw new Error(n + "缺出貨倉庫");
      return { sku: l.sku, lot: String(l.lot).trim(), qty: l.qty, mfg: l.mfg || "", exp: l.exp || "", from: l.from || "", price: typeof l.price === "number" ? l.price : p.price, note: l.note || "" };
    });
  }

  // 進貨：the receiving check (外觀、標示、數量，溫控品記溫度) is part of the document and must pass.
  function receiveGoods(S, d) {
    need(S, "stock_edit");
    if (!d.date) throw new Error("請填進貨日期");
    if (!String(d.vendor || "").trim()) throw new Error("請填廠商");
    var lines = cleanDocLines(S, d.lines, false);
    lines.forEach(function (l, i) { if (!/^\d{4}-\d{2}-\d{2}$/.test(l.exp)) throw new Error("第 " + (i + 1) + " 筆缺有效日期"); });
    var ck = d.check || {};
    if (!ck.look || !ck.label || !ck.count) throw new Error("收貨檢查未全部合格，不能入庫");
    if (d.cold && !String(ck.temp || "").trim()) throw new Error("溫控產品要填進貨溫度");
    var x = newDoc(S, "in", d);
    x.vendor = String(d.vendor).trim(); x.cold = !!d.cold; x.check = { look: true, label: true, count: true, temp: ck.temp || "" };
    x.lines = lines;
    lines.forEach(function (l) {
      var line = findLine(S, "co", l.sku, l.lot);
      if (line) line.qty += l.qty;
      else S.lots.push({ id: uid("L"), loc: "co", sku: l.sku, lot: l.lot, exp: l.exp, qty: l.qty });
    });
    x.status = "posted"; x.checker = S.operator; x.checkedAt = nowStr();
    log(S, "進貨憑單", x.no + "｜" + x.vendor + "｜" + lines.length + " 筆入公司倉");
    return x;
  }

  // 借出（寄庫）：saved as a draft; 倉儲 checks the goods (出貨檢查) and posts, which moves the stock.
  function saveLend(S, d) {
    need(S, "stock_edit");
    if (!d.date) throw new Error("請填借出日期");
    var to = location(S, d.to);
    if (!to || to.type === "company") throw new Error("請選借出對象（醫院或業務）");
    if (SHIP_MODES.indexOf(d.ship) < 0) throw new Error("請選配送方式");
    var lines = cleanDocLines(S, d.lines, true);
    var x = d.id ? doc(S, d.id) : null;
    if (x && x.status !== "draft") throw new Error("已過帳的借出憑單不能再修改");
    if (!x) x = newDoc(S, "lend", d);
    x.date = d.date; x.to = d.to; x.ship = d.ship; x.kind = d.kind || "寄庫"; x.handler = d.handler || ""; x.due = d.due || ""; x.note = d.note || ""; x.lines = lines;
    log(S, "借出憑單儲存", x.no + "｜" + to.name);
    return x;
  }
  function postLend(S, id) {
    need(S, "stock_edit");
    var x = doc(S, id);
    if (!x || x.type !== "lend") throw new Error("找不到借出憑單");
    if (x.status !== "draft") throw new Error("這張借出憑單已過帳");
    var take = x.lines.map(function (l) { return { loc: l.from, sku: l.sku, lot: l.lot, qty: l.qty }; });
    consume(S, take);
    x.lines.forEach(function (l) {
      var src = S.lots.filter(function (z) { return z.sku === l.sku && z.lot === l.lot; })[0];
      var dest = findLine(S, x.to, l.sku, l.lot);
      if (dest) dest.qty += l.qty;
      else S.lots.push({ id: uid("L"), loc: x.to, sku: l.sku, lot: l.lot, exp: l.exp || (src ? src.exp : ""), qty: l.qty });
    });
    x.status = "posted"; x.checker = S.operator; x.checkedAt = nowStr();
    log(S, "借出憑單出貨", x.no + "｜" + locName(S, x.to) + "｜出貨檢查：" + S.operator);
    return x;
  }

  // A hospital (or a rep) is billed as a customer: create its customer record the first time.
  function partyCustomer(S, locId) {
    var c = S.customers.filter(function (x) { return x.loc === locId; })[0];
    if (c) return c;
    var l = location(S, locId);
    c = { id: "cx" + locId, code: "H" + String(100 + S.customers.length), name: l ? l.name : locId, loc: locId, addr: "", contact: "", tel: "" };
    S.customers.push(c);
    return c;
  }
  // Earliest-expiry company lot with enough stock, for the replenishment suggestion.
  function fefoLot(S, sku, qty) {
    return lines(S, "co", sku).filter(function (l) { return !isExpired(l.exp) && l.qty >= qty; })
      .sort(function (a, b) { return a.exp < b.exp ? -1 : 1; })[0] || null;
  }
  function lotExp(S, loc, sku, lot) {
    var l = S.lots.filter(function (z) { return z.sku === sku && z.lot === lot; })[0];
    var b = (S.boxes || []).filter(function (z) { return z.lot === lot; })[0];
    return l ? l.exp : b ? b.exp : "";
  }
  // Called from approveReport after the stock is deducted at the hospital.
  function reportDocs(S, r, expOf) {
    var today = ymd(new Date()), items = reportItems(r);
    var ret = newDoc(S, "ret", { date: today, ref: { kind: "report", id: r.id }, note: "報刀耗用｜" + r.date + " " + locName(S, r.hospital) + " " + r.doctor });
    ret.from = r.loc;
    ret.lines = items.map(function (it) { return { sku: it.sku, lot: it.lot, qty: it.qty, exp: expOf[it.sku + " " + it.lot] || "", mfg: "", from: r.loc, price: 0, note: it.scrap ? "報廢" : "" }; });
    ret.status = "posted"; ret.checker = S.operator; ret.checkedAt = nowStr();
    var sold = items.filter(function (it) { return !it.scrap; });
    var made = [], co = hospitalCompany(S, r.hospital);
    if (sold.length) {
      var c = partyCustomer(S, r.hospital);
      var x = { id: uid("S"), no: nextSalesNo(S, today), date: today, customer: c.id, company: co, currency: "NTD", taxMode: "incl", salesRep: r.rep || r.createdBy, dept: "業務部",
        note: "報刀耗用｜借出還回單 " + ret.no, status: "confirmed", maker: S.operator, reviewer: S.operator, invoice: "", createdAt: nowStr(), confirmedAt: nowStr(),
        ref: { kind: "report", id: r.id },
        lines: sold.map(function (it) { var p = product(S, it.sku); return { sku: it.sku, loc: r.loc, lot: it.lot, exp: expOf[it.sku + " " + it.lot] || "", qty: it.qty, price: p ? p.price : 0 }; }) };
      S.sales.unshift(x);
      postSalesJournal(S, x, today);
      made.push(x);
    }
    var o = made[0] || null;
    // Replenishment: lend the same items back to the hospital from company stock. 骨釘 are refilled
    // through the screw box itself, so they are left out of the suggestion.
    var need_ = {};
    items.forEach(function (it) { var p = product(S, it.sku); if (p && p.kind !== "screw") need_[it.sku] = (need_[it.sku] || 0) + it.qty; });
    var lend = null, short = [];
    var ls = Object.keys(need_).map(function (sku) {
      var lot = fefoLot(S, sku, need_[sku]);
      if (!lot) { short.push(sku); return null; }
      return { sku: sku, lot: lot.lot, qty: need_[sku], exp: lot.exp, mfg: "", from: "co", price: product(S, sku).price, note: "" };
    }).filter(Boolean);
    if (ls.length && location(S, r.loc) && location(S, r.loc).type !== "company") {
      lend = newDoc(S, "lend", { date: today, ref: { kind: "report", id: r.id }, note: "補貨｜報刀 " + r.date + " " + locName(S, r.hospital) });
      lend.to = r.loc; lend.ship = "自送"; lend.kind = "寄庫"; lend.handler = r.createdBy; lend.due = ""; lend.lines = ls;
    }
    r.docs = { ret: ret.id, sales: o ? o.id : null, salesAll: made.map(function (x) { return x.id; }), lend: lend ? lend.id : null, short: short };
    log(S, "報刀產生單據", "借出還回單 " + ret.no + (made.length ? "｜銷貨憑單 " + made.map(function (x) { return x.no + "（" + company(S, x.company).short + "）"; }).join("、") : "") + (lend ? "｜補貨借出（草稿）" + lend.no : "") + (short.length ? "｜公司倉不足：" + short.join("、") : ""));
    return r.docs;
  }

  // ---------- 安全庫存 ----------
  function companyQty(S, sku) { return totalQty(S, "co", sku); }
  function lowStock(S) {
    return S.products.filter(function (p) { return typeof p.safety === "number" && p.safety > 0; })
      .map(function (p) { return { sku: p.sku, name: p.name, vendor: p.vendor || "未指定原廠", have: companyQty(S, p.sku), safety: p.safety }; })
      .filter(function (x) { return x.have < x.safety; });
  }
  function setSafety(S, sku, n, vendor) {
    need(S, "settings_edit");
    var p = product(S, sku);
    if (!p) throw new Error("找不到品項");
    if (typeof n !== "number" || n < 0 || Math.floor(n) !== n) throw new Error("安全庫存要是 0 以上的整數");
    p.safety = n;
    if (vendor !== undefined) p.vendor = String(vendor).trim();
    log(S, "安全庫存", sku + "｜" + n + (p.vendor ? "｜" + p.vendor : ""));
    return p;
  }

  // ---------- FR17-02 訂單審核表（每月，借出或銷貨） ----------
  // The columns are exactly the ones the SOP exports from 正航: date, document no, party code and
  // name, then per line the product code, name and quantity.
  function auditRows(S, month, kind) {
    var rows = [];
    if (kind === "lend") {
      S.docs.filter(function (d) { return d.type === "lend" && d.status === "posted" && monthKey(d.date) === month; }).forEach(function (d) {
        var c = partyCustomer(S, d.to);
        d.lines.forEach(function (l) { var p = product(S, l.sku); rows.push({ date: d.date, no: d.no, code: c.code, party: c.name, sku: l.sku, name: p ? p.name : "", qty: l.qty, ship: d.ship }); });
      });
    } else {
      S.sales.filter(function (o) { return o.status === "confirmed" && monthKey(o.date) === month; }).forEach(function (o) {
        var c = customer(S, o.customer) || {};
        o.lines.forEach(function (l) { var p = product(S, l.sku); rows.push({ date: o.date, no: o.no, code: c.code || "", party: c.name || "", sku: l.sku, name: p ? p.name : "", qty: l.qty, ship: o.ref ? "報刀耗用（金流單）" : "賣斷" }); });
      });
    }
    return rows.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.no < b.no ? -1 : 1); });
  }

  // ---------- 會計 (demo scope: 銷貨 -> 傳票 -> 應收 -> 收款) ----------
  // Account codes are demo placeholders, not a real chart of accounts: a bookkeeper
  // has to supply the company's own before this is used for real.
  var ACCOUNTS = [
    { code: "1100", name: "銀行存款", type: "資產" },
    { code: "1200", name: "應收帳款", type: "資產" },
    { code: "2200", name: "銷項稅額", type: "負債" },
    { code: "4100", name: "銷貨收入", type: "收入" }
  ];
  function accountName(code) {
    for (var i = 0; i < ACCOUNTS.length; i++) if (ACCOUNTS[i].code === code) return ACCOUNTS[i].name;
    return code;
  }
  function shiftDate(str, n) {
    var d = new Date(str + "T00:00:00");
    d.setDate(d.getDate() + n);
    return ymd(d);
  }
  function postJournal(S, date, memo, source, ls) {
    var dr = 0, cr = 0;
    ls.forEach(function (l) { dr += l.dr || 0; cr += l.cr || 0; });
    if (Math.round(dr) !== Math.round(cr)) throw new Error("傳票借貸不平衡");
    var prefix = "J" + String(date).replace(/-/g, "");
    var n = S.journals.filter(function (j) { return j.no.indexOf(prefix) === 0; }).length + 1;
    var j = { id: uid("J"), no: prefix + (n < 10 ? "00" : n < 100 ? "0" : "") + n, date: date, memo: memo, source: source, by: S.operator,
      lines: ls.map(function (l) { return { acct: l.acct, dr: l.dr || 0, cr: l.cr || 0 }; }) };
    S.journals.unshift(j);
    return j;
  }
  function postSalesJournal(S, o, date) {
    var t = salesTotals(o);
    return postJournal(S, date, "銷貨 " + o.no, "sales:" + o.id, [{ acct: "1200", dr: t.total }, { acct: "4100", cr: t.net }, { acct: "2200", cr: t.tax }]);
  }
  function orderTotal(o) { return salesTotals(o).total; }
  function orderPaid(S, o) {
    var n = 0;
    S.payments.forEach(function (p) { if (p.orderId === o.id) n += p.amount; });
    return n;
  }
  function orderBalance(S, o) { return orderTotal(o) - orderPaid(S, o); }

  function receivePayment(S, orderId, amount, date, method) {
    need(S, "acct_edit");
    var o = S.sales.filter(function (x) { return x.id === orderId; })[0];
    if (!o || o.status !== "confirmed") throw new Error("只有已覆核的憑單才能收款");
    amount = Math.round(Number(amount));
    if (!(amount > 0)) throw new Error("金額必須大於 0");
    var bal = orderBalance(S, o);
    if (amount > bal) throw new Error("收款金額超過未收餘額（" + bal + "）");
    if (!date) throw new Error("請填收款日期");
    var pay = { id: uid("P"), orderId: orderId, date: date, amount: amount, method: method || "匯款", by: S.operator };
    S.payments.push(pay);
    postJournal(S, date, "收款 " + o.no, "pay:" + pay.id, [{ acct: "1100", dr: amount }, { acct: "1200", cr: amount }]);
    log(S, "收款登記", o.no + "｜" + amount + "｜" + pay.method);
    return pay;
  }

  // Unpaid confirmed orders, oldest first; days = age since the sales date.
  function arRows(S) {
    return S.sales.filter(function (o) { return o.status === "confirmed"; }).map(function (o) {
      return { o: o, total: orderTotal(o), paid: orderPaid(S, o), balance: orderBalance(S, o), days: -expDays(o.date) };
    }).filter(function (r) { return r.balance > 0; }).sort(function (a, b) { return b.days - a.days; });
  }
  function arByCustomer(S) {
    var map = {}, order = [];
    arRows(S).forEach(function (r) {
      var c = customer(S, r.o.customer), key = r.o.customer;
      if (!map[key]) { map[key] = { customer: c, b0: 0, b1: 0, b2: 0, b3: 0, total: 0 }; order.push(key); }
      var g = map[key], k = r.days <= 30 ? "b0" : r.days <= 60 ? "b1" : r.days <= 90 ? "b2" : "b3";
      g[k] += r.balance; g.total += r.balance;
    });
    return order.map(function (k) { return map[k]; }).sort(function (a, b) { return b.total - a.total; });
  }
  function invoiceRows(S) {
    return S.sales.filter(function (o) { return o.status === "confirmed" && o.invoice; })
      .map(function (o) { return { o: o, t: salesTotals(o) }; }).sort(function (a, b) { return a.o.date < b.o.date ? 1 : -1; });
  }
  function trialBalance(S) {
    return ACCOUNTS.map(function (a) {
      var dr = 0, cr = 0;
      S.journals.forEach(function (j) { j.lines.forEach(function (l) { if (l.acct === a.code) { dr += l.dr; cr += l.cr; } }); });
      return { code: a.code, name: a.name, type: a.type, dr: dr, cr: cr, balance: dr - cr };
    });
  }

  // ---------- 統計 ----------
  function monthKey(d) { return String(d).slice(0, 7); }
  function lastMonths(n) {
    var out = [], now = new Date();
    for (var i = n - 1; i >= 0; i--) {
      var x = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push(x.getFullYear() + "-" + pad(x.getMonth() + 1));
    }
    return out;
  }
  function reportStats(S, months) {
    var res = { byMonth: {}, byHospital: {}, byDoctor: {}, items: {}, scrap: 0, qty: 0, count: 0 };
    months.forEach(function (m) { res.byMonth[m] = 0; });
    S.reports.forEach(function (r) {
      if (r.status !== "approved") return;
      var m = monthKey(r.date);
      if (!(m in res.byMonth)) return;
      res.count++; res.byMonth[m]++;
      var hn = locName(S, r.hospital);
      res.byHospital[hn] = (res.byHospital[hn] || 0) + 1;
      res.byDoctor[r.doctor] = (res.byDoctor[r.doctor] || 0) + 1;
      reportItems(r).forEach(function (it) {
        res.qty += it.qty;
        if (it.scrap) res.scrap += it.qty;
        var p = product(S, it.sku), key = kindName(S, p) + " " + (p ? p.name : it.sku);
        res.items[key] = (res.items[key] || 0) + it.qty;
      });
    });
    return res;
  }
  function salesStats(S, months) {
    var res = { byMonth: {}, byCustomer: {}, total: 0 };
    months.forEach(function (m) { res.byMonth[m] = 0; });
    S.sales.forEach(function (o) {
      if (o.status !== "confirmed") return;
      var m = monthKey(o.date);
      if (!(m in res.byMonth)) return;
      var t = salesTotals(o), c = customer(S, o.customer), name = c ? c.name : o.customer;
      res.byMonth[m] += t.net; res.total += t.net;
      res.byCustomer[name] = (res.byCustomer[name] || 0) + t.net;
    });
    return res;
  }

  // ---------- tracing ----------
  function trace(S, q) {
    q = String(q || "").trim().toLowerCase();
    if (!q) return null;
    var hit = function (sku, lot) {
      return String(lot).toLowerCase().indexOf(q) >= 0 || String(sku).toLowerCase().indexOf(q) >= 0;
    };
    var stock = S.lots.filter(function (l) { return l.qty > 0 && hit(l.sku, l.lot); });
    var used = [];
    S.reports.forEach(function (r) {
      reportItems(r).forEach(function (it) { if (hit(it.sku, it.lot)) used.push({ r: r, it: it }); });
    });
    var sold = [];
    S.sales.forEach(function (o) {
      if (o.status !== "confirmed") return;
      o.lines.forEach(function (l) { if (hit(l.sku, l.lot)) sold.push({ o: o, l: l }); });
    });
    var logs = S.log.filter(function (e) { return e.detail.toLowerCase().indexOf(q) >= 0; });
    return { stock: stock, used: used, sold: sold, logs: logs };
  }

  // ---------- seed ----------
  function seed() {
    var r = rng(20261031);
    var S = {
      v: VERSION, operator: "張喧婷",
      users: [
        // The client's seven people from the spec v34 (第三章 角色與權限).
        { name: "黃紹翔", role: "業務", login: "huang.sx" }, { name: "日釩", role: "經銷商", login: "rifan", dealerId: "D1" },
        { name: "林旻萱", role: "倉儲部", login: "lin.mx" }, { name: "周洛城", role: "業務助理", login: "zhou.lc" }, { name: "張喧婷", role: "帳務部", login: "zhang.xt" },
        { name: "廖明雅", role: "主管", login: "liao.my" }, { name: "廖珈櫻", role: "負責人", login: "liao.jy" }, { name: "admin", role: "系統管理員", login: "admin" }
      ],
      perms: JSON.parse(JSON.stringify(DEFAULT_PERMS)),
      locations: [{ id: "co", name: "公司倉", type: "company" }],
      customers: [
        { id: "c101", code: "101", name: "示範醫院（骨科部）", addr: "台中市示範區範例路 1 號", contact: "王小姐", tel: "04-2000-0001" },
        { id: "c102", code: "102", name: "範例醫療器材行", addr: "彰化縣範例鎮示範街 28 號", contact: "李先生", tel: "04-7000-0002" },
        { id: "c103", code: "103", name: "測試聯合診所", addr: "雲林縣示範市測試路 5 號", contact: "陳先生", tel: "05-5000-0003" }
      ],
      dealers: [
        { id: "D1", name: "日釩", fullName: "日釩（全名待客戶提供）", taxId: "", contact: "", tel: "", addr: "", term: 1, active: true },
        { id: "D2", name: "示範醫材行", fullName: "示範醫材行（示範資料）", taxId: "", contact: "王先生", tel: "04-0000-1234", addr: "", term: 0, active: true }
      ],
      logins: [],
      companies: [
        { id: "HX", short: "禾翔", name: "禾翔醫藥生技有限公司", tel: "04-0000-0000", fax: "04-0000-0001", taxId: "00000000", addr: "台中市示範區範例路 1 號" },
        { id: "HS", short: "和祥", name: "和祥（全名待客戶提供）", tel: "", fax: "", taxId: "", addr: "" },
        { id: "JS", short: "晉昇", name: "晉昇（全名待客戶提供）", tel: "", fax: "", taxId: "", addr: "" },
        { id: "TW", short: "台微醫", name: "台微醫（全名待客戶提供）", tel: "", fax: "", taxId: "", addr: "" }
      ],
      products: [], categories: [], lots: [], moves: [], docs: [], changes: [], notifs: [], reports: [], sales: [], payments: [], journals: [], log: []
    };
    [["中榮", "臺中榮民總醫院"], ["員基", "員林基督教醫院"], ["鹿基", "鹿港基督教醫院"], ["彰基", "彰化基督教醫院"], ["803", "國軍臺中總醫院"], ["二基", "二林基督教醫院"]].forEach(function (n, i) {
      S.locations.push({ id: "h" + i, name: n[0], fullName: n[1], code: "", addr: "", tel: "", contact: "", type: "hospital", active: true, company: ["HX", "HS", "HX", "JS", "HX", "HS"][i] });
    });
    S.locations.push({ id: "h6", name: "北榮", fullName: "臺北榮民總醫院", code: "", addr: "", tel: "", contact: "", type: "hospital", active: true, company: "HX" });
    S.locations.push({ id: "r0", name: "黃紹翔移動庫存", type: "rep" });
    applyGeoDefaults(S);

    var holes = [[3, "046"], [5, "058"], [7, "074"], [9, "086"], [11, "102"]];
    [["橈骨遠端掌側鎖定骨板，標準型 (Radius)", [["1", "左寬"], ["2", "右寬"]]],
     ["橈骨遠端掌側鎖定骨板，窄型 (Radius)", [["3", "左窄"], ["4", "右窄"]]]].forEach(function (g) {
      g[1].forEach(function (side) {
        holes.forEach(function (h) {
          S.products.push({ sku: "4R30" + side[0] + h[1], name: side[1] + " " + h[0] + "孔", price: 7000, group: g[0], kind: "plate" });
        });
      });
    });
    S.products.push({ sku: "4C310R04", name: "Hook15 右4", price: 9500, group: "鎖骨鉤型骨板 (Hook)", kind: "plate" });
    S.products.push({ sku: "4C310L04", name: "Hook15 左4", price: 9500, group: "鎖骨鉤型骨板 (Hook)", kind: "plate" });

    var plateLots = [["2402270013", addDays(55)], ["2410100021", addDays(520)], ["2504150007", addDays(880)]];
    plates(S).forEach(function (p) {
      var lot = plateLots[Math.floor(r() * 3)];
      S.lots.push({ id: uid("L"), loc: "co", sku: p.sku, lot: lot[0], exp: lot[1], qty: 4 + Math.floor(r() * 9) });
      ["h0", "h1", "h2", "h3", "h4", "h5", "r0"].forEach(function (loc) {
        if (r() < 0.45) {
          var l2 = plateLots[1 + Math.floor(r() * 2)];
          S.lots.push({ id: uid("L"), loc: loc, sku: p.sku, lot: l2[0], exp: l2[1], qty: 1 + Math.floor(r() * 2) });
        }
      });
    });
    S.lots.push({ id: uid("L"), loc: "h4", sku: "4C310R04", lot: "2210120008", exp: addDays(-20), qty: 1 });

    S.categories.push({ id: "cPRP", name: "PRP 自體血小板", fields: [{ key: "f1", label: "代理商名", type: "text" }, { key: "f2", label: "容量（ml）", type: "number" }] });
    [["PRP-10", "PRP 離心套組 10ml", 4200, "示範生技", "10"], ["PRP-20", "PRP 離心套組 20ml", 6800, "示範生技", "20"], ["PRP-60", "PRP 濃縮套組 60ml", 9800, "範例醫材", "60"]].forEach(function (x, i) {
      S.products.push({ sku: x[0], name: x[1], price: x[2], group: "PRP 自體血小板", kind: "custom", cat: "cPRP", attrs: { f1: x[3], f2: x[4] } });
      S.lots.push({ id: uid("L"), loc: "co", sku: x[0], lot: "PRP-2605-" + (i + 1), exp: addDays(300 + i * 60), qty: 6 + i * 2 });
    });
    S.lots.push({ id: uid("L"), loc: "h0", sku: "PRP-10", lot: "PRP-2605-1", exp: addDays(300), qty: 2 });

    S.boxes = [];
    function mkBox(name, loc, lot, bands, fillRate) {
      var labels = defaultLabels(), cols = labels.length;
      var b = { id: uid("B"), name: name, loc: loc, lot: lot, exp: addDays(420), labels: labels, synced: [],
        bands: bands.map(function (x) { return { name: x[0], rows: x[1], fill: new Array(x[1] * cols).fill(0) }; }) };
      b.bands.forEach(function (band) {
        for (var i = 0; i < band.fill.length; i++) band.fill[i] = r() < fillRate ? 1 : 0;
      });
      S.boxes.push(b);
      syncBox(S, b);
    }
    var two = [["3.5 VALS 鎖定骨釘", 5], ["3.5 CS 皮質骨釘", 6]];
    mkBox("3.5 VA 上肢器械 A盒", "co", "SL35-2403", two, 0.6);
    mkBox("3.5 VA 上肢器械 B盒", "co", "SL35-2406", two, 0.5);
    mkBox("3.5 VA 上肢器械（中榮）", "h0", "SL35-2403", two, 0.28);
    mkBox("3.5 VA 上肢器械（員基）", "h1", "SL35-2403", two, 0.25);
    mkBox("3.5 VA 上肢器械（803）", "h4", "SL35-2406", two, 0.3);
    mkBox("3.5 VA 上肢器械（黃紹翔）", "r0", "SL35-2403", two, 0.3);
    mkBox("2.7 小骨釘盒", "co", "SL27-2404", [["2.7 骨釘", 11]], 0.4);
    S.lots = S.lots.filter(function (l) { return l.qty > 0; });

    S.categories.push({ id: "cBONE", name: "人工骨／骨水泥", fields: [{ key: "f1", label: "院內碼", type: "text" }] });
    [["AB-0500", "人工骨填充物 5cc（示範）", 6800, "M0000001"], ["BC-4020", "骨水泥 40g（示範）", 6000, "M0000002"]].forEach(function (x, i) {
      S.products.push({ sku: x[0], name: x[1], price: x[2], group: "人工骨／骨水泥", kind: "custom", cat: "cBONE", attrs: { f1: x[3] }, vendor: "示範原廠（人工骨）", safety: 5, unit: "盒", tw: x[0] === "BC-4020" });
      S.lots.push({ id: uid("L"), loc: "co", sku: x[0], lot: "AB-2607-" + (i + 1), exp: addDays(400 + i * 90), qty: 3 + i * 4 });
    });
    S.products.forEach(function (p) {
      p.active = true;
      if (!p.unit) p.unit = p.kind === "custom" ? "組" : "PCS";
      if (p.kind === "plate") { p.vendor = "示範原廠（骨材）"; p.safety = 4 + Math.floor(r() * 4); }
      else if (p.cat === "cPRP") { p.vendor = "示範生技"; p.safety = 6; }
    });
    S.log.unshift({ ts: nowStr(), user: "系統", action: "初始化", detail: "載入示範資料" });
    seedDocs(S);
    seedReports(S);
    seedDealer(S);
    seedSales(S);
    seedHistory(S);
    S.operator = "張喧婷";
    S.notifs.forEach(function (n) { n.read = []; });
    S.users.forEach(function (u) { u.active = true; u.pass = DEMO_PASS; u.email = u.email || ""; u.dealerId = u.dealerId || ""; });
    return S;
  }

  function seedDocs(S) {
    S.operator = "林旻萱";
    receiveGoods(S, { date: addDays(-12), vendor: "示範生技", cold: true, check: { look: true, label: true, count: true, temp: "18°C" },
      lines: [{ sku: "PRP-20", lot: "PRP-2609-2", mfg: addDays(-60), exp: addDays(540), qty: 6 }] });
    var pl = plates(S).filter(function (p) { return fefoLot(S, p.sku, 1); }).slice(0, 2);
    if (pl.length) {
      var x = saveLend(S, { date: addDays(-6), to: "h3", ship: "自送", kind: "寄庫", handler: "黃紹翔",
        lines: pl.map(function (p) { var l = fefoLot(S, p.sku, 1); return { sku: p.sku, lot: l.lot, exp: l.exp, qty: 1, from: "co" }; }) });
      postLend(S, x.id);
    }
  }

  function seedReports(S) {
    var docs = ["林醫師", "陳醫師", "黃醫師"];
    var reps = ["黃紹翔", "黃紹翔", "黃紹翔"];
    ["h4", "h0", "h1"].forEach(function (hid, i) {
      var plate = null;
      S.lots.forEach(function (l) {
        var p = product(S, l.sku);
        if (!plate && l.loc === hid && p && p.kind === "plate" && l.qty > 0 && !isExpired(l.exp)) plate = l;
      });
      var bx = S.boxes.filter(function (b) { return b.loc === hid; })[0];
      var slots = bx ? filledSlots(S, bx).slice(0, 2) : [];
      if (!plate || slots.length < 2) return;
      S.operator = reps[i];
      var day = addDays(-(8 - i * 3));
      var rep = submitReport(S, {
        date: day, hospital: hid, doctor: docs[i], loc: hid, note: i === 1 ? "補貨：備貨1" : "",
        shift: i === 1 ? "夜刀" : "日刀", patient: ["林O華", "陳O明", PT_TBD][i], mrn: ["0012345", "0098765", ""][i], deliverer: ["小李", "小李", "阿德"][i], rep: reps[i],
        createdAt: i === 2 ? nowStr() : day + (i === 1 ? " 23:40:00" : " 18:20:00"),
        table: "鐿鈦", main: [{ sku: plate.sku, lot: i === 2 ? "" : plate.lot, qty: 1, holes: holesOf(product(S, plate.sku)) }],
        screws: [{ sku: slots[0].sku, lot: bx.lot, qty: 1, slots: [slots[0].id] }, { sku: slots[1].sku, lot: bx.lot, qty: 1, scrap: true, slots: [slots[1].id] }]
      });
      if (i < 2) { S.operator = "林旻萱"; approveReport(S, rep.id); }
      if (i === 0) {
        S.operator = reps[0];
        editReport(S, rep.id, { doctor: "林O成", shift: "夜刀" });
        S.operator = "林旻萱";
        confirmChange(S, S.changes[0].id);
      }
    });
  }

  // Backdated, already-approved activity so the statistics and the ledger are not empty.
  // It does not touch stock: it stands for what already happened before the demo started.
  // A dealer case: the dealer bought the goods outright, so no company stock moves.
  function seedDealer(S) {
    var p = S.products.filter(function (x) { return x.kind === "plate"; })[3];
    S.operator = "日釩";
    submitReport(S, { table: "鐿鈦", date: addDays(-2), hospital: "h5", doctor: "許醫師", patient: "張O德", mrn: "1209933", main: [{ sku: p.sku, lot: "", qty: 1, holes: holesOf(p) }], screws: [] });
    // a 綜合 PRP case and a 健保貨 case so every kind of report shows up in the demo
    S.operator = "黃紹翔";
    submitReport(S, { table: "綜合", date: addDays(-1), hospital: "h0", doctor: "林醫師", dept: "骨科", patient: "吳O玲", mrn: "0076610", loc: "h0", rep: "黃紹翔",
      main: [{ sku: "PRP-10", lot: "PRP-2605-1", qty: 2, useSku: "PRP-10", useQty: 1 }], screws: [], createdAt: addDays(-1) + " 16:40:00" });
    S.operator = "張喧婷";
    submitReport(S, { table: "鐿鈦", src: "健保貨", date: addDays(-1), hospital: "h3", doctor: "李醫師", patient: "林O蘭", mrn: "0156732",
      main: [{ sku: p.sku, lot: "", qty: 1, holes: holesOf(p) }], screws: [] });
  }

  function holesOf(p) { var m = p && /(\d+)\s*孔/.exec(p.name); return m ? Number(m[1]) : 0; }

  function seedHistory(S) {
    var r = rng(77123);
    var docs = ["林醫師", "陳醫師", "黃醫師", "吳醫師", "張醫師", "李醫師", "周醫師", "蔡醫師"];
    var reps = ["黃紹翔", "黃紹翔"];
    var pl = plates(S);
    var screws = S.products.filter(function (p) { return p.kind === "screw"; });
    var hospitals = S.locations.filter(function (l) { return l.type === "hospital"; });
    var lotOf = function (sku) {
      var ln = S.lots.filter(function (l) { return l.sku === sku; })[0];
      return ln ? ln.lot : "2410100021";
    };
    for (var i = 0; i < 44; i++) {
      var date = addDays(-(4 + Math.floor(r() * 165)));
      var hosp = hospitals[Math.floor(r() * hospitals.length)];
      var main = [], sc = [];
      for (var k = 0, n1 = 1 + Math.floor(r() * 2); k < n1; k++) {
        var p = pl[Math.floor(r() * pl.length)];
        main.push({ sku: p.sku, lot: lotOf(p.sku), qty: 1, scrap: false, holes: holesOf(p) });
      }
      for (var k2 = 0, n2 = Math.floor(r() * 4); k2 < n2 && screws.length; k2++) {
        var sp = screws[Math.floor(r() * screws.length)];
        sc.push({ sku: sp.sku, lot: S.boxes[Math.floor(r() * S.boxes.length)].lot, qty: 1, scrap: r() < 0.15 });
      }
      var who = reps[Math.floor(r() * 2)], late = r() < 0.12, err = r() < 0.08;
      var fl = [];
      if (late) fl.push({ t: "晚報", n: "暫定規則：手術隔天之後才提交" });
      if (err) fl.push({ t: "報錯", n: "品項／數量／型號" });
      S.reports.push({ id: uid("R"), date: date, hospital: hosp.id, doctor: docs[Math.floor(r() * docs.length)], loc: hosp.id, note: "", status: "approved",
        table: "鐿鈦", sub: "鐿鈦", shift: r() < 0.3 ? "夜刀" : "日刀", patient: "病患" + (100 + i), mrn: String(1000000 + Math.floor(r() * 8999999)), deliverer: r() < 0.5 ? "小李" : "阿德", rep: who, src: "內部", dealer: "", flags: fl, units: null,
        history: [{ ts: date + " 09:00:00", user: who, role: "業務", sec: "建立", ch: [["建立報刀", "—", "系統上線前的歷史資料"]] }],
        main: main, screws: sc, createdBy: who, createdAt: (late ? shiftDate(date, 3) : date) + " 09:00:00", reviewedBy: "林旻萱", reviewedAt: date + " 17:00:00" });
    }
    S.reports.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });

    S.operator = "張喧婷";
    var invN = S.sales.filter(function (o) { return o.invoice; }).length;
    for (var j = 0; j < 10; j++) {
      var d2 = addDays(-(8 + Math.floor(r() * 150)));
      var cust = S.customers[Math.floor(r() * S.customers.length)];
      var ls = [];
      for (var q = 0, n3 = 1 + Math.floor(r() * 3); q < n3; q++) {
        var pp = pl[Math.floor(r() * pl.length)];
        ls.push({ sku: pp.sku, loc: "co", lot: lotOf(pp.sku), qty: 1 + Math.floor(r() * 3), price: pp.price });
      }
      invN++;
      var o = { id: uid("S"), no: nextSalesNo(S, d2), date: d2, customer: cust.id, currency: "NTD", taxMode: "incl", salesRep: reps[Math.floor(r() * 2)], dept: "業務部", note: "",
        status: "confirmed", maker: "張喧婷", reviewer: "張喧婷", invoice: "ZZ" + String(10000000 + invN * 37), createdAt: d2 + " 10:00:00", confirmedAt: d2 + " 15:00:00", lines: ls };
      S.sales.push(o);
      postSalesJournal(S, o, d2);
      var total = orderTotal(o), roll = r();
      if (roll < 0.55) addPaymentSeed(S, o, shiftDate(d2, 12 + Math.floor(r() * 25)), total);
      else if (roll < 0.75) addPaymentSeed(S, o, shiftDate(d2, 20 + Math.floor(r() * 20)), Math.round(total / 2));
    }
    S.sales.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    S.journals.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.no < b.no ? 1 : -1); });
  }
  function addPaymentSeed(S, o, date, amount) {
    if (date > ymd(new Date())) return;
    var pay = { id: uid("P"), orderId: o.id, date: date, amount: amount, method: "匯款", by: "張喧婷" };
    S.payments.push(pay);
    postJournal(S, date, "收款 " + o.no, "pay:" + pay.id, [{ acct: "1100", dr: amount }, { acct: "1200", cr: amount }]);
  }

  function seedSales(S) {
    S.operator = "張喧婷";
    var line = S.lots.filter(function (l) {
      var p = product(S, l.sku);
      return l.loc === "co" && p && p.kind === "plate" && !isExpired(l.exp) && l.qty >= 2;
    })[0];
    if (!line) return;
    var o = saveSales(S, {
      date: addDays(-3), customer: "c101", taxMode: "incl", salesRep: "黃紹翔", dept: "業務部", note: "",
      lines: [{ sku: line.sku, loc: "co", lot: line.lot, qty: 2, price: product(S, line.sku).price }]
    });
    confirmSales(S, o.id);
    issueInvoice(S, o.id);
  }

  // ---------- storage ----------
  function load() {
    try {
      var raw = typeof localStorage !== "undefined" && localStorage.getItem(KEY);
      if (raw) {
        var S = JSON.parse(raw);
        if (S && S.v === 5) { applyGeoDefaults(S); S.v = VERSION; }
        if (S && !S.moves) S.moves = [];
        if (S && !S.categories) S.categories = [];
        if (S && !S.docs) S.docs = [];
        if (S && !S.changes) S.changes = [];
        if (S && !S.notifs) S.notifs = [];
        if (S && !S.companies) S.companies = [];
        if (S && S.companies.length && !S.companies.some(function (c) { return c.id === "TW"; })) S.companies.push({ id: "TW", short: "台微醫", name: "台微醫（全名待客戶提供）", tel: "", fax: "", taxId: "", addr: "" });
        if (S && !S.dealers) S.dealers = [];
        if (S && S.v === VERSION) return S;
      }
    } catch (e) { /* fall through to a fresh seed */ }
    return seed();
  }
  function save(S) {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable: the demo still works in memory */ }
  }
  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    return seed();
  }

  // ledger hooks: reassigning the declarations also covers internal callers (seed, approvals)
  addStock = tracked(addStock, function (S, res, loc, sku, lot, exp, qty, reason) { return { kind: reason || "入庫" }; });
  adjustStock = tracked(adjustStock, function (S, res, loc, sku, lot, newQty, reason) { return { kind: reason || "盤點調整" }; });
  transfer = tracked(transfer, function (S, res, from, to) { return { kind: "調撥", note: locName(S, from) + " → " + locName(S, to) }; });
  moveBox = tracked(moveBox, function (S, res, id) { var b = box(S, id); return { kind: "調撥整盒", ref: { kind: "box", id: id }, note: b ? b.name : "" }; });
  createBox = tracked(createBox, function (S, b) { return { kind: "新增骨釘盒", ref: { kind: "box", id: b.id }, note: b.name }; });
  updateBox = tracked(updateBox, function (S, res, id) { var b = box(S, id); return { kind: "骨釘盒設定", ref: { kind: "box", id: id }, note: b ? b.name : "" }; });
  deleteBox = tracked(deleteBox, function (S, res, id) { return { kind: "刪除骨釘盒", note: "" }; });
  toggleSlot = tracked(toggleSlot, function (S, res, boxId) { var b = box(S, boxId); return { kind: "骨釘盒盤點", ref: { kind: "box", id: boxId }, note: b ? b.name : "" }; });
  receiveGoods = tracked(receiveGoods, function (S, x) { return { kind: "進貨", ref: { kind: "doc", id: x.id }, note: x.no + " " + x.vendor }; });
  postLend = tracked(postLend, function (S, x) { return { kind: "借出", ref: { kind: "doc", id: x.id }, note: x.no + " → " + locName(S, x.to) }; });
  approveReport = tracked(approveReport, function (S, r) { return { kind: "報刀扣庫", ref: { kind: "report", id: r.id }, note: r.date + " " + locName(S, r.hospital) + " " + r.doctor }; });
  confirmSales = tracked(confirmSales, function (S, o) { return { kind: "銷貨出貨", ref: { kind: "sales", id: o.id }, note: o.no }; });

  return {
    hospitals: hospitals, hospitalUsage: hospitalUsage, addHospital: addHospital, updateHospital: updateHospital, setHospitalActive: setHospitalActive, deleteHospital: deleteHospital,
    requestHospital: requestHospital, mergeHospital: mergeHospital, dealer: dealer, addDealer: addDealer, updateDealer: updateDealer, setDealerActive: setDealerActive, dealerOf: dealerOf,
    DEMO_PASS: DEMO_PASS, userByLogin: userByLogin, saveUser: saveUser, setUserActive: setUserActive, resetPassword: resetPassword, login: login, roleCounts: roleCounts,
    company: company, hospitalCompany: hospitalCompany, updateCompany: updateCompany, UNITS: UNITS, productUsage: productUsage, addProduct: addProduct, updateProduct: updateProduct,
    setProductActive: setProductActive, deleteProduct: deleteProduct,
    ROLES: ROLES, OWNER: OWNER, ADMIN: ADMIN, isTop: isTop, CAPS: CAPS, SHIFTS: SHIFTS, PT_TBD: PT_TBD, FLAG_STATES: FLAG_STATES, ERROR_TYPES: ERROR_TYPES, MAIN_FIELDS: MAIN_FIELDS,
    TABLES: TABLES, tablesOf: tablesOf, isBV: isBV, capOf: capOf, methodOf: methodOf, holesOf: holesOf, fillLots: fillLots, setWhNote: setWhNote, nhiPending: nhiPending,
    favHosp: favHosp, toggleFavHosp: toggleFavHosp,
    unitOf: unitOf, isDealer: isDealer, tableOf: tableOf, unitsAuto: unitsAuto, unitsOf: unitsOf, report: report, canSeeReport: canSeeReport, visibleReports: visibleReports, isOwner: isOwner,
    myNotifs: myNotifs, markRead: markRead, editReport: editReport, pendingChanges: pendingChanges, confirmChange: confirmChange, flagText: flagText,
    setReportFlags: setReportFlags, setUnits: setUnits, deleteReport: deleteReport, STATUS: STATUS, SALES_STATUS: SALES_STATUS, TAX: TAX, 
    ymd: ymd, addDays: addDays, expDays: expDays, isExpired: isExpired, posInt: posInt,
    user: user, role: role, can: can, need: need, setPerm: setPerm, setUserRole: setUserRole,
    product: product, location: location, locName: locName, customer: customer, plates: plates,
    findLine: findLine, lines: lines, lineQty: lineQty, totalQty: totalQty,
    FIELD_TYPES: FIELD_TYPES, category: category, categoryProducts: categoryProducts, sellable: sellable, kindName: kindName,
    addCategory: addCategory, updateCategory: updateCategory, deleteCategory: deleteCategory, addCustomProduct: addCustomProduct, setProductAttrs: setProductAttrs,
    defaultLabels: defaultLabels, skuFor: skuFor, box: box, boxCells: boxCells, boxTotal: boxTotal, bandTotal: bandTotal,
    slotId: slotId, parseSlot: parseSlot, slotLabel: slotLabel, filledSlots: filledSlots,
    createBox: createBox, updateBox: updateBox, deleteBox: deleteBox, toggleSlot: toggleSlot, moveBox: moveBox,
    addStock: addStock, adjustStock: adjustStock, transfer: transfer,
    submitReport: submitReport, approveReport: approveReport, rejectReport: rejectReport,
    reportItems: reportItems, reportsCSV: reportsCSV,
    DOC_TYPES: DOC_TYPES, DOC_STATUS: DOC_STATUS, SHIP_MODES: SHIP_MODES, doc: doc, receiveGoods: receiveGoods, saveLend: saveLend, postLend: postLend,
    partyCustomer: partyCustomer, fefoLot: fefoLot, lowStock: lowStock, setSafety: setSafety, companyQty: companyQty, auditRows: auditRows,
    salesTotals: salesTotals, saveSales: saveSales, confirmSales: confirmSales, issueInvoice: issueInvoice,
    ACCOUNTS: ACCOUNTS, accountName: accountName, orderTotal: orderTotal, orderPaid: orderPaid, orderBalance: orderBalance,
    receivePayment: receivePayment, arRows: arRows, arByCustomer: arByCustomer, invoiceRows: invoiceRows, trialBalance: trialBalance,
    monthKey: monthKey, lastMonths: lastMonths, reportStats: reportStats, salesStats: salesStats,
    setGeo: setGeo, GEO_DEFAULTS: GEO_DEFAULTS,
    trace: trace, seed: seed, load: load, save: save, reset: reset, log: log
  };
});
