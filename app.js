/* Yalmlands Database: hash-routed single page app, no dependencies. Data comes from data/data.js (window.YDB). */
(function () {
  'use strict';
  var D = window.YDB;
  var main = document.getElementById('main');
  var tipEl = document.getElementById('tip');
  var sheet = document.getElementById('sheet');
  var touchMode = !!(window.matchMedia && (window.matchMedia('(hover: none)').matches || window.matchMedia('(pointer: coarse)').matches));

  // ---------------------------------------------------------------- helpers
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function markup(s) {
    s = esc(s).replace(/&lt;br&gt;/gi, '\n');
    s = s.replace(/\{OakPC_(\w+)\}/g, function (m, k) { return 'the ' + k.replace(/([a-z])([A-Z])/g, '$1 $2') + ' key'; });
    s = s.replace(/\[(skillbold|skill)\]/g, '<b class="sb">').replace(/\[\/(skillbold|skill)\]/g, '</b>')
      .replace(/\[actionskill\]/g, '<span class="as">').replace(/\[\/actionskill\]/g, '</span>')
      .replace(/\[skillflavor\]/g, '<em class="fl">').replace(/\[\/skillflavor\]/g, '</em>')
      .replace(/\[\/?\w+\]/g, '');
    return s.replace(/\n/g, '<br>');
  }
  function plain(s) { return String(s || '').replace(/<br>/gi, ' ').replace(/\[\/?\w+\]/g, '').replace(/\s+/g, ' ').trim(); }
  function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function store(k, v) { try { if (v === undefined) return window.localStorage.getItem(k); window.localStorage.setItem(k, v); } catch (e) { return null; } }
  var ICON = 'assets/icons/';
  function iconUrl(n) { return n && n.icon ? ICON + n.icon : ''; }
  function initials(name) { var w = String(name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)).toUpperCase(); }
  var GICON = { weapons: 'i-gun', shields: 'i-shield', 'grenade-mods': 'i-nade', repkits: 'i-kit', coms: 'i-com' };
  function gi(cat) { return '<span class="gi"><svg class="ic" aria-hidden="true"><use href="#' + (GICON[cat] || 'i-com') + '"/></svg></span>'; }

  // ---------------------------------------------------------------- build state (points, loadout)
  var FL = D.fl4k;
  var NODES = {};   // key -> {node, tree, tier, wing}
  FL.trees.forEach(function (t) {
    t.tiers.forEach(function (ti) {
      ['items', 'wings'].forEach(function (k) {
        ti[k].forEach(function (n, i) { n.key = t.id + '.' + ti.index + (k === 'wings' ? 'w' : 'i') + i; NODES[n.key] = { node: n, tree: t, tier: ti, wing: k === 'wings' }; });
      });
    });
  });
  var S = { pts: {}, eq: { act: {}, pet: [null, null], feat: null } };
  function resetState(treeId) {
    if (!treeId) { S = { pts: {}, eq: { act: {}, pet: [null, null], feat: null } }; return; }
    Object.keys(NODES).forEach(function (k) { if (NODES[k].tree.id === treeId) { delete S.pts[k]; unequip(k); } });
  }
  function pts(k) { return S.pts[k] || 0; }
  function spent(t) { var n = 0; Object.keys(NODES).forEach(function (k) { var o = NODES[k]; if (o.tree.id === t.id && o.node.max > 0) n += pts(k); }); return n; }
  function totalSpent() { var n = 0; FL.trees.forEach(function (t) { n += spent(t); }); return n; }
  function locked(o) { return spent(o.tree) < o.tier.unlock; }
  function owned(o) { return o.node.max === 0 || pts(o.node.key) > 0; }
  function isAug(o) { return o.node.type === 'augment'; }
  function equipKind(o) {   // what a click on an augment tile equips into
    var n = o.node;
    if (n.type !== 'augment' || n.display === 'Passive') return null;
    if (n.group === 'feat') return 'feat';
    if (n.group === 'pet') return 'pet';
    return 'act';
  }
  function slotIndex(n) { return /Right/.test(n.layout) ? 1 : 0; }
  function unequip(k) {
    var a = S.eq.act; Object.keys(a).forEach(function (t) { for (var i = 0; i < 2; i++) if (a[t][i] === k) a[t][i] = null; });
    for (var j = 0; j < 2; j++) if (S.eq.pet[j] === k) S.eq.pet[j] = null;
    if (S.eq.feat === k) S.eq.feat = null;
  }
  function isEquipped(k) {
    var a = S.eq.act, f = false; Object.keys(a).forEach(function (t) { if (a[t][0] === k || a[t][1] === k) f = true; });
    return f || S.eq.pet[0] === k || S.eq.pet[1] === k || S.eq.feat === k;
  }
  function petSlots() { return packOfTwo() ? 2 : 1; }
  function packOfTwo() { var f = false; Object.keys(NODES).forEach(function (k) { if (NODES[k].node.name === 'Pack of Two' && pts(k) > 0) f = true; }); return f; }
  function equip(k) {
    var o = NODES[k], kind = equipKind(o);
    if (!kind) return false;
    if (kind === 'act') { var a = S.eq.act[o.tree.id] = S.eq.act[o.tree.id] || [null, null]; a[slotIndex(o.node)] = k; }
    else if (kind === 'feat') S.eq.feat = k;
    else { unequip(k); var n = petSlots(); if (!S.eq.pet[0]) S.eq.pet[0] = k; else if (n > 1 && !S.eq.pet[1]) S.eq.pet[1] = k; else S.eq.pet[0] = k; }
    return true;
  }
  function lockText(o) { var n = o.tier.unlock - spent(o.tree); return 'Locked: spend ' + n + ' more point' + (n === 1 ? '' : 's') + ' in ' + o.tree.name; }
  function canRefund(o) {
    var k = o.node.key; if (pts(k) < 1) return false;
    var after = spent(o.tree) - 1, ok = true;
    o.tree.tiers.forEach(function (ti) {
      var any = false; ['items', 'wings'].forEach(function (g) { ti[g].forEach(function (n) { var v = pts(n.key) - (n.key === k ? 1 : 0); if (n.max > 0 && v > 0) any = true; }); });
      if (any && after < ti.unlock) ok = false;
    });
    return ok;
  }
  function addPoint(k) {
    var o = NODES[k], n = o.node; if (locked(o)) return false;
    if (n.max > 0 && pts(k) < n.max) {
      S.pts[k] = pts(k) + 1;
      if (isAug(o) && pts(k) === 1 && equipKind(o)) equip(k);
      return true;
    }
    return false;
  }
  function removePoint(k) {
    var o = NODES[k]; if (o.node.max > 0 && canRefund(o)) { S.pts[k] = pts(k) - 1; if (S.pts[k] === 0) { delete S.pts[k]; unequip(k); } return true; }
    return false;
  }
  function toggleEquip(k) {
    var o = NODES[k]; if (locked(o) || !equipKind(o)) return;
    if (isEquipped(k)) { unequip(k); return; }
    if (o.node.max > 0 && pts(k) === 0) { if (!addPoint(k)) return; if (isEquipped(k)) return; }
    equip(k);
  }
  function encode() {
    var p = {}; Object.keys(S.pts).forEach(function (k) { if (S.pts[k] > 0) p[k] = S.pts[k]; });
    var o = { p: p, a: S.eq.act, e: S.eq.pet, f: S.eq.feat };
    try { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) { return ''; }
  }
  function decode(s) {
    try {
      s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
      var o = JSON.parse(decodeURIComponent(escape(atob(s)))), pp = {};
      Object.keys(o.p || {}).forEach(function (k) { if (NODES[k]) pp[k] = Math.max(0, Math.min(NODES[k].node.max, o.p[k] | 0)); });
      S = { pts: pp, eq: { act: o.a || {}, pet: o.e || [null, null], feat: o.f || null } };
    } catch (e) { /* ignore a bad link */ }
  }

  // ---------------------------------------------------------------- tooltip / sheet
  function typeLine(o) {
    var n = o.node;
    if (n.type === 'action') return 'Action skill';
    if (n.type === 'skill') return /Kill Skill/i.test(n.desc) ? 'Kill skill' : 'Passive skill';
    if (n.group === 'feat') return 'Pack Instinct augment';
    if (n.group === 'pet') return 'Pet augment';
    if (n.display === 'Passive') return 'Augment (passive)';
    return 'Action skill augment';
  }
  function cardHTML(o) {
    var n = o.node, s = '<div class="card">';
    var rk = n.max > 0 ? '<span class="rk">' + pts(n.key) + ' / ' + n.max + '</span>' : '';
    s += rk + '<h4>' + esc(n.name) + '</h4><div class="type">' + esc(typeLine(o)) + ' &middot; ' + esc(o.tree.name) + '</div>';
    if (n.flavor) s += '<p class="flav">' + markup(n.flavor) + '</p>';
    s += '<p>' + markup(n.desc || 'No description.') + '</p>';
    if (n.stats && n.stats.length) s += '<div class="stats">' + n.stats.map(function (x) { return '<div>' + markup(x) + '</div>'; }).join('') + '</div>';
    if (locked(o)) s += '<div class="lockmsg">' + esc(lockText(o)) + '</div>';
    return s + '</div>';
  }
  function cfCard() { var c = FL.classFeat; return genericCard(c.name, 'Class feat', '', c.desc, c.stats); }
  function genericCard(title, type, flavor, desc, stats, extra) {
    var s = '<div class="card"><h4>' + esc(title) + '</h4><div class="type">' + esc(type) + '</div>';
    if (flavor) s += '<p class="flav">' + markup(flavor) + '</p>';
    s += '<p>' + markup(desc) + '</p>';
    if (stats && stats.length) s += '<div class="stats">' + stats.map(function (x) { return '<div>' + markup(x) + '</div>'; }).join('') + '</div>';
    return s + (extra || '') + '</div>';
  }
  function placeTip(x, y) {
    var w = tipEl.offsetWidth, hh = tipEl.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var left = x + 18, top = y + 14;
    if (left + w > vw - 10) left = Math.max(10, x - w - 18);
    if (top + hh > vh - 10) top = Math.max(10, vh - hh - 10);
    tipEl.style.left = left + 'px'; tipEl.style.top = top + 'px';
  }
  function showTip(html, x, y) { tipEl.innerHTML = html; tipEl.hidden = false; placeTip(x, y); }
  function hideTip() { tipEl.hidden = true; }
  var sheetFor = null;
  function openSheet(html, key) { sheet.querySelector('.sheet-body').innerHTML = html; sheet.hidden = false; sheetFor = key || null; }
  function closeSheet() { sheet.hidden = true; sheetFor = null; }
  sheet.querySelector('.sheet-x').addEventListener('click', closeSheet);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSheet(); hideTip(); closeResults(); } });
  function sheetActions(o) {
    var n = o.node, b = '<div class="toolbar" style="margin:10px 0 0">';
    if (n.max > 0 && n.type !== 'augment') b += '<button class="btn" data-act="add" data-k="' + n.key + '">+ Rank</button><button class="btn" data-act="rem" data-k="' + n.key + '">&minus; Rank</button>';
    if (equipKind(o)) b += '<button class="btn" data-act="eq" data-k="' + n.key + '">' + (isEquipped(n.key) ? 'Unequip' : 'Equip') + '</button>';
    if (n.max > 0 && n.type === 'augment' && !equipKind(o)) b += '<button class="btn" data-act="add" data-k="' + n.key + '">Take (1 point)</button><button class="btn" data-act="rem" data-k="' + n.key + '">Refund</button>';
    return b + '</div>';
  }
  sheet.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var k = b.getAttribute('data-k'), a = b.getAttribute('data-act');
    if (a === 'add') addPoint(k); else if (a === 'rem') removePoint(k); else if (a === 'eq') toggleEquip(k);
    afterChange(k); var o = NODES[k]; openSheet(cardHTML(o) + sheetActions(o), k);
  });

  // ---------------------------------------------------------------- tiles
  function shapeOf(n) {
    if (n.display === 'ClassAbility') return 'circ';
    if (n.display === 'Passive') return 'sq';
    return 'hex';
  }
  function tileHTML(o, big) {
    var n = o.node, sh = shapeOf(n), cls = 'tile ' + sh + (big ? ' big' : '');
    var p = pts(n.key), lk = locked(o), eq = isEquipped(n.key);
    if (n.max > 0 && p >= n.max) cls += ' max'; else if (p > 0) cls += ' on';
    if (n.max === 0 && owned(o) && !lk) cls += ' on';
    if (eq) cls += ' equipped'; if (lk) cls += ' locked';
    var lab = n.name + (n.max > 0 ? ', rank ' + p + ' of ' + n.max : '') + (lk ? ', locked' : '') + (eq ? ', equipped' : '');
    var ic = n.icon ? '<span class="ico" style="background-image:url(' + ICON + esc(n.icon) + ')"></span>' : '<span class="nm">' + esc(initials(n.name)) + '</span>';
    return '<button type="button" class="' + cls + '" data-key="' + n.key + '" aria-label="' + esc(lab) + '"><span class="shape"></span>' + ic + (eq ? '<span class="badge">E</span>' : '') + (lk && sh !== 'hex' ? '<svg class="lockic ic"><use href="#i-lock"/></svg>' : '') + '</button>';
  }
  function stepperHTML(o) {
    var n = o.node, p = pts(n.key), lk = locked(o);
    return '<div class="stepper' + (p >= n.max ? ' full' : '') + '"><button type="button" data-step="-1" data-key="' + n.key + '" aria-label="Remove a point from ' + esc(n.name) + '"' + (p < 1 || !canRefund(o) ? ' disabled' : '') + '>&minus;</button><span aria-hidden="true">' + p + '/' + n.max + '</span><button type="button" data-step="1" data-key="' + n.key + '" aria-label="Add a point to ' + esc(n.name) + '"' + (lk || p >= n.max ? ' disabled' : '') + '>+</button></div>';
  }
  function cellHTML(o) {
    var n = o.node, s = '<div class="cell' + (o.wing ? ' wingcell' : '') + '">' + tileHTML(o, false);
    if (n.max > 0 && n.type !== 'augment') s += stepperHTML(o);
    return s + '</div>';
  }

  // ---------------------------------------------------------------- routes
  var route = { name: 'home', arg: null, q: {} };
  function parseHash() {
    var hsh = location.hash.replace(/^#\/?/, ''), qs = {}, i = hsh.indexOf('?');
    if (i >= 0) { hsh.slice(i + 1).split('&').forEach(function (p) { var kv = p.split('='); if (kv[0]) qs[kv[0]] = decodeURIComponent(kv[1] || ''); }); hsh = hsh.slice(0, i); }
    var parts = hsh.split('/').filter(Boolean);
    return { name: parts[0] || 'home', arg: parts[1] || null, q: qs };
  }
  function setNav(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.rail a'), function (a) { a.classList.toggle('on', a.getAttribute('data-nav') === name); });
  }
  function pillsHTML(cur) {
    return '<div class="pills" role="navigation" aria-label="Characters">' + D.characters.map(function (c) {
      return '<a class="pill' + (c.id === cur ? ' on' : '') + (c.built ? ' built' : '') + '" href="#/class/' + c.id + '"' + (c.id === cur ? ' aria-current="page"' : '') + '><span class="dot"></span>' + esc(c.name) + (c.built ? '' : ' <small>soon</small>') + '</a>';
    }).join('') + '</div>';
  }
  function render() {
    route = parseHash(); hideTip(); closeSheet();
    var nav = route.name === 'class' ? 'class' : route.name;
    setNav(nav);
    ({ home: renderHome, class: renderClass, 'class-mods': renderComs, weapons: function () { renderGear('weapons'); }, shields: function () { renderGear('shields'); },
      'grenade-mods': function () { renderGear('grenade-mods'); }, repkits: renderRepkits, search: renderSearch }[route.name] || renderHome)();
    document.title = ({ home: 'Yalmlands Database', class: 'Skill Trees', 'class-mods': 'FL4K Class Mods', weapons: 'Weapons', shields: 'Shields', 'grenade-mods': 'Grenade Mods', repkits: 'Rep Kits', search: 'Search' }[route.name] || 'Yalmlands Database') + ' | Yalmlands Database';
    if (route.name !== 'class') window.scrollTo(0, 0);
  }

  function renderHome() {
    var cards = [
      ['#/class/fl4k', 'i-tree', 'FL4K skill trees', 'Territory, Hunter, Master and Stalker in full, with action skill augments, pets and the class feat slot.'],
      ['#/class-mods', 'i-com', 'Class mods', D.coms.length + ' class mods for FL4K, including the new uniques.'],
      ['#/weapons', 'i-gun', 'Weapons', D.gear.weapons.length + ' custom guns.'],
      ['#/shields', 'i-shield', 'Shields', D.gear.shields.length + (D.gear.shields.length === 1 ? ' custom shield.' : ' custom shields.')],
      ['#/grenade-mods', 'i-nade', 'Grenade mods', D.gear['grenade-mods'].length + ' custom grenade mods.'],
      ['#/repkits', 'i-kit', 'Rep kits', 'Four makers, four rarities, five bonus effects.']
    ];
    main.innerHTML = '<div class="home-hero"><p class="eyebrow">Yalmlands</p><h1 class="big">Skill trees and custom gear</h1><p>A database for the FL4K rework of the Yalmlands Borderlands 3 mod. Click a skill to spend points, equip augments and the class feat, and share the build as a link.</p></div>' +
      pillsHTML('') + '<div class="grid" style="margin-top:18px">' + cards.map(function (c) { return '<a class="cardlink" href="' + c[0] + '"><span class="gi"><svg class="ic"><use href="#' + c[1] + '"/></svg></span><span><h3>' + c[2] + '</h3><p>' + esc(c[3]) + '</p></span></a>'; }).join('') + '</div>' +
      '<p class="soon">Amara, Zane, Moze, Jack, Gaige and Wainwright have blank placeholder trees for now.</p>';
  }

  // -------- class pages
  function renderClass() {
    var id = route.arg || 'fl4k', c = D.characters.filter(function (x) { return x.id === id; })[0] || D.characters[1];
    if (c.id !== 'fl4k') return renderPlaceholder(c);
    if (route.q.b) decode(route.q.b);
    main.innerHTML = pillsHTML('fl4k') + '<p class="eyebrow">Borderlands 3 &middot; The Beastmaster</p><h1 class="big">FL4K Skill Tree Calculator</h1><div id="tb" class="toolbar"></div><div id="trees" class="trees"></div><div id="lo"></div><p class="hint">Click a tile to spend a point; right-click, Backspace or the minus button refunds it.</p>';
    paintTrees();
    if (route.q.hl && NODES[route.q.hl]) highlight(route.q.hl);
  }
  function highlight(key) {
    var t = main.querySelector('[data-key="' + key + '"]'); if (!t) return;
    t.scrollIntoView({ block: 'center', behavior: 'auto' }); t.classList.add('hit'); try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
    var r = t.getBoundingClientRect(); if (!touchMode) showTip(cardHTML(NODES[key]), r.right, r.top);
  }
  function treeHTML(t) {
    var sp = spent(t), s = '<section class="tree" data-tree="' + t.id + '" aria-label="' + esc(t.name) + ' tree"><div class="tree-h"><span class="pts" title="Points spent">' + sp + '</span><h2>' + esc(t.name) + '</h2></div><div class="hint" style="margin:0 0 8px">Action skill: ' + esc(t.action) + '</div>';
    t.tiers.forEach(function (ti) {
      if (ti.index === 0) {
        var act = ti.items[0], pets = ti.wings;
        s += '<div class="tier act"><div class="act-row">' + (act ? tileHTML({ node: act, tree: t, tier: ti, wing: false }, true) + '<div class="sn" style="font-weight:700">' + esc(act.name) + '</div>' : '') + '<div class="row-label">Pet augments</div><div class="pet-row">' +
          pets.map(function (n) { return tileHTML({ node: n, tree: t, tier: ti, wing: true }, false); }).join('') + '</div></div></div>';
        return;
      }
      var lk = sp < ti.unlock, cols = { LeftWing: '', Left: '', Center: '', Right: '', RightWing: '' };
      ti.wings.forEach(function (n) { var c = /Right/.test(n.layout) ? 'RightWing' : 'LeftWing'; cols[c] += cellHTML({ node: n, tree: t, tier: ti, wing: true }); });
      ti.items.forEach(function (n) { var c = /Left/.test(n.layout) ? 'Left' : /Right/.test(n.layout) ? 'Right' : 'Center'; cols[c] += cellHTML({ node: n, tree: t, tier: ti, wing: false }); });
      s += '<div class="tier' + (lk ? ' locked' : '') + '" data-tier="' + ti.index + '"><div class="unl" title="Points needed in this tree">' + (ti.unlock || '') + '</div>';
      ['LeftWing', 'Left', 'Center', 'Right', 'RightWing'].forEach(function (c) { s += cols[c] ? '<div class="col" style="display:flex;flex-direction:column;align-items:center;gap:6px">' + cols[c] + '</div>' : '<div class="cell empty"></div>'; });
      s += '</div>';
    });
    return s + '<button class="btn reset" type="button" data-reset="' + t.id + '"><svg class="ic"><use href="#i-reset"/></svg>Reset tree</button></section>';
  }
  function slotHTML(label, k, kind) {
    var o = k ? NODES[k] : null;
    if (!o) return '<div class="slot empty"><button class="tile ' + (kind === 'feat' ? 'circ' : 'hex') + '" type="button" disabled aria-label="' + esc(label) + ', empty"><span class="shape"></span></button><span>' + esc(label) + '</span><span class="sn">Empty</span></div>';
    return '<div class="slot"><span style="position:relative;display:block">' + tileHTML(o, false).replace('class="tile ', 'data-slot="1" class="tile ') + '</span><span>' + esc(label) + '</span><span class="sn">' + esc(o.node.name) + '</span></div>';
  }
  function loadoutHTML() {
    var s = '<h2 class="row-label" style="font-size:13px;margin:22px 0 10px">Loadout</h2><div class="loadout">';
    FL.trees.forEach(function (t) {
      var a = S.eq.act[t.id] || [null, null];
      s += '<div class="lcard"><h3>Action skill: ' + esc(t.action) + '</h3><div class="slotrow">' + slotHTML('Slot 1', a[0], 'act') + slotHTML('Slot 2', a[1], 'act') + '</div></div>';
    });
    s += '<div class="lcard"><h3>Pets</h3><div class="slotrow">' + slotHTML('Pet 1', S.eq.pet[0], 'pet') + (petSlots() > 1 ? slotHTML('Pet 2', S.eq.pet[1], 'pet') : '') + '</div></div>';
    var cf = FL.classFeat;
    s += '<div class="lcard cf"><h3>Class feat</h3><div class="classfeat"><button type="button" class="tile cfh" data-cf="1" aria-label="' + esc(cf.name) + ', class feat"><span class="shape"></span><span class="nm">' + esc(cf.letters) + '</span></button><div><div class="sn">' + esc(cf.name) + '</div><div class="sub">Class feat</div></div></div>' +
      '<h3 style="margin-top:14px">Feat augment</h3><div class="slotrow">' + slotHTML('Feat augment', S.eq.feat, 'feat') + '</div><p class="hint" style="text-align:left;margin:10px 0 0">' + esc(cf.glossary) + '</p></div></div>';
    return s;
  }
  function paintTrees() {
    var scrollY = window.scrollY, fk = document.activeElement && document.activeElement.getAttribute && (document.activeElement.getAttribute('data-key') + '|' + (document.activeElement.getAttribute('data-step') || ''));
    $('#tb').innerHTML = '<span class="stat">Points spent <b>' + totalSpent() + '</b></span>' + FL.trees.map(function (t) { return '<span class="stat">' + esc(t.name) + ' <b>' + spent(t) + '</b></span>'; }).join('') +
      '<button class="btn" type="button" id="copy"><svg class="ic"><use href="#i-link"/></svg>Copy build link</button><button class="btn" type="button" id="resetall"><svg class="ic"><use href="#i-reset"/></svg>Reset all</button>';
    $('#trees').innerHTML = FL.trees.map(treeHTML).join('');
    $('#lo').innerHTML = loadoutHTML();
    if (fk && fk !== 'null|') {
      var parts = fk.split('|'), sel = parts[1] ? '[data-step="' + parts[1] + '"][data-key="' + parts[0] + '"]' : '.tile[data-key="' + parts[0] + '"]'; var e2 = main.querySelector(sel) || main.querySelector('.tile[data-key="' + parts[0] + '"]');
      if (e2) { try { e2.focus({ preventScroll: true }); } catch (e) { e2.focus(); } }
    }
    window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' });
  }
  function $(s) { return main.querySelector(s); }
  function updateUrl() {
    var b = encode(), base = '#/class/fl4k' + (b ? '?b=' + b : '');
    try { history.replaceState(null, '', base); } catch (e) { /* file:// may refuse; the copy button still builds the link */ }
  }
  function afterChange(k) { if (route.name === 'class' && $('#trees')) { paintTrees(); updateUrl(); } }
  main.addEventListener('click', function (e) {
    var cft = e.target.closest('[data-cf]'); if (cft) { var cr = cft.getBoundingClientRect(); if (touchMode) openSheet(cfCard()); else showTip(cfCard(), cr.right, cr.top); return; }
    var st = e.target.closest('[data-step]');
    if (st) { var k = st.getAttribute('data-key'); if (st.getAttribute('data-step') === '1') addPoint(k); else removePoint(k); afterChange(k); return; }
    var rs = e.target.closest('[data-reset]'); if (rs) { resetState(rs.getAttribute('data-reset')); afterChange(); return; }
    if (e.target.closest('#resetall')) { resetState(); afterChange(); return; }
    if (e.target.closest('#copy')) { var u = location.href.split('#')[0] + '#/class/fl4k?b=' + encode(); try { navigator.clipboard.writeText(u); } catch (er) { /* fall through */ } var btn = e.target.closest('#copy'); btn.lastChild.textContent = 'Link copied'; setTimeout(function () { btn.lastChild.textContent = 'Copy build link'; }, 1600); return; }
    var t = e.target.closest('.tile[data-key]');
    if (t && !t.disabled) {
      var key = t.getAttribute('data-key'), o = NODES[key];
      if (touchMode) { openSheet(cardHTML(o) + sheetActions(o), key); return; }
      if (t.hasAttribute('data-slot')) { toggleEquip(key); afterChange(key); return; }
      if (locked(o)) { var r = t.getBoundingClientRect(); showTip(cardHTML(o), r.right, r.top); return; }
      if (e.shiftKey) removePoint(key); else if (isAug(o) && equipKind(o)) toggleEquip(key); else if (isAug(o)) addPoint(key); else addPoint(key);
      afterChange(key);
      var r2 = t.getBoundingClientRect(); /* keep the tooltip fresh */ var again = main.querySelector('.tile[data-key="' + key + '"]'); if (again) { var rr = again.getBoundingClientRect(); showTip(cardHTML(o), rr.right, rr.top); }
    }
  });
  main.addEventListener('contextmenu', function (e) { var t = e.target.closest('.tile[data-key]'); if (t && !touchMode) { e.preventDefault(); var k = t.getAttribute('data-key'); if (!removePoint(k) && isEquipped(k)) unequip(k); afterChange(k); } });
  main.addEventListener('keydown', function (e) {
    var t = e.target.closest && e.target.closest('.tile[data-key]');
    if (t && (e.key === 'Backspace' || e.key === 'Delete' || e.key === '-')) { e.preventDefault(); var k = t.getAttribute('data-key'); if (!removePoint(k) && isEquipped(k)) unequip(k); afterChange(k); }
  });
  main.addEventListener('mouseover', function (e) { if (touchMode) return; var cf1 = e.target.closest('[data-cf]'); if (cf1) { var cr1 = cf1.getBoundingClientRect(); showTip(cfCard(), cr1.right, cr1.top); return; } var t = e.target.closest('.tile[data-key]'); if (t) { var r = t.getBoundingClientRect(); showTip(cardHTML(NODES[t.getAttribute('data-key')]), r.right, r.top); } });
  main.addEventListener('mouseout', function (e) { if (e.target.closest('[data-cf]')) hideTip(); var t = e.target.closest('.tile[data-key]'); if (t && !t.contains(e.relatedTarget)) hideTip(); });
  main.addEventListener('focusin', function (e) { var cf2 = e.target.closest && e.target.closest('[data-cf]'); if (cf2 && !touchMode) { var cr2 = cf2.getBoundingClientRect(); showTip(cfCard(), cr2.right, cr2.top); return; } var t = e.target.closest && e.target.closest('.tile[data-key]'); if (t && !touchMode) { var r = t.getBoundingClientRect(); showTip(cardHTML(NODES[t.getAttribute('data-key')]), r.right, r.top); } });
  main.addEventListener('focusout', function (e) { if (e.target.closest && e.target.closest('[data-cf]')) hideTip(); var t = e.target.closest && e.target.closest('.tile[data-key]'); if (t) hideTip(); });
  window.addEventListener('scroll', function () { if (!tipEl.hidden && !touchMode) hideTip(); }, { passive: true });

  function renderPlaceholder(c) {
    var cols = ['190 120 235', '240 170 40', '60 175 245', '90 220 70'];
    var s = pillsHTML(c.id) + '<p class="eyebrow">' + esc(c.game) + ' &middot; ' + esc(c.title) + '</p><h1 class="big">' + esc(c.name) + ' Skill Tree Calculator</h1><p class="soon"><b>Coming soon.</b> The trees for ' + esc(c.name) + ' are not on this site yet; the layout below is a blank placeholder.</p><div class="trees">';
    for (var i = 0; i < 4; i++) {
      s += '<section class="tree" style="--c:' + cols[i] + '" aria-label="Placeholder tree ' + (i + 1) + '"><div class="tree-h"><span class="pts">0</span><h2>Tree ' + (i + 1) + '</h2></div>';
      s += '<div class="tier act"><div class="act-row"><span class="tile hex big ghost"><span class="shape"></span></span><div class="row-label">Action skill</div></div></div>';
      for (var t = 1; t <= 6; t++) {
        s += '<div class="tier"><div class="unl">' + (t === 1 ? '' : (t - 1) * 5) + '</div>' + (t === 6 ? '<div class="cell empty"></div><div class="cell empty"></div><div class="cell"><span class="tile sq ghost"><span class="shape"></span></span></div><div class="cell empty"></div><div class="cell empty"></div>' :
          [0, 1, 2].map(function () { return '<div class="cell empty"></div>'; }).slice(0, 0).join('') + '<div class="cell empty"></div><div class="cell"><span class="tile sq ghost"><span class="shape"></span></span></div><div class="cell"><span class="tile sq ghost"><span class="shape"></span></span></div><div class="cell"><span class="tile sq ghost"><span class="shape"></span></span></div><div class="cell empty"></div>') + '</div>';
      }
      s += '</section>';
    }
    main.innerHTML = s + '</div><p class="soon">Coming soon.</p>';
  }

  // -------- gear
  var CAT_TITLE = { weapons: 'Weapons', shields: 'Shields', 'grenade-mods': 'Grenade Mods' };
  var CAT_ONE = { weapons: 'Weapon', shields: 'Shield', 'grenade-mods': 'Grenade mod' };
  function statsList(c) { return c.stats && c.stats.length ? '<ul class="stl">' + c.stats.map(function (x) { return '<li>' + markup(x) + '</li>'; }).join('') + '</ul>' : ''; }
  function gearCard(g, cat) {
    return '<article class="gcard" id="g-' + esc(g.id) + '"><div class="head">' + gi(cat) + '<div><h3>' + esc(g.name) + '</h3><div class="sub">' + CAT_ONE[cat] + '</div></div></div>' +
      (g.flavor ? '<div class="card"><p class="flav" style="margin:0">' + markup(g.flavor) + '</p></div>' : '') + (g.desc ? '<div>' + markup(g.desc) + '</div>' : '') + statsList(g) + '</article>';
  }
  function listPage(title, eyebrow, items, cardFn, chipDefs, searchText) {
    var f = { q: '', chip: 'all' };
    main.innerHTML = '<p class="eyebrow">' + eyebrow + '</p><h1 class="big">' + title + '</h1>' + (chipDefs.length ? '<div class="chips" id="chips"></div>' : '') + '<div class="listsearch"><svg class="ic"><use href="#i-search"/></svg><input id="lq" type="search" placeholder="Search ' + esc(title.toLowerCase()) + '" aria-label="Search ' + esc(title) + '"></div><p class="count" id="cnt"></p><div class="grid" id="lg"></div>';
    function paint() {
      var shown = items.filter(function (x) { var ok = f.chip === 'all' || chipDefs.filter(function (c) { return c.id === f.chip; })[0].test(x); return ok && (!f.q || searchText(x).toLowerCase().indexOf(f.q) >= 0); });
      if (chipDefs.length) $('#chips').innerHTML = chipDefs.map(function (c) { return '<button class="chip' + (c.id === f.chip ? ' on' : '') + '" type="button" data-chip="' + c.id + '" aria-pressed="' + (c.id === f.chip) + '">' + esc(c.label) + ' (' + items.filter(c.test).length + ')</button>'; }).join('');
      $('#cnt').textContent = shown.length + ' of ' + items.length;
      $('#lg').innerHTML = shown.length ? shown.map(cardFn).join('') : '<p class="soon">Nothing matches.</p>';
    }
    paint();
    if (chipDefs.length) $('#chips').addEventListener('click', function (e) { var b = e.target.closest('[data-chip]'); if (b) { f.chip = b.getAttribute('data-chip'); paint(); } });
    $('#lq').addEventListener('input', function (e) { f.q = e.target.value.trim().toLowerCase(); paint(); });
    if (route.q.hl) { var g = document.getElementById('g-' + route.q.hl); if (g) { g.scrollIntoView({ block: 'center' }); g.style.outline = '3px solid var(--accent)'; } }
  }
  function renderGear(cat) {
    listPage(CAT_TITLE[cat], 'Custom gear &middot; Borderlands 3', D.gear[cat], function (g) { return gearCard(g, cat); }, [], function (x) { return [x.name, x.flavor, x.desc].join(' '); });
  }
  function renderComs() {
    var st = [{ id: 'all', label: 'All', test: function () { return true; } }, { id: 'unique', label: 'New FL4K uniques', test: function (x) { return x.group === 'unique'; } }, { id: 'other', label: 'Other class mods', test: function (x) { return x.group === 'other'; } }];
    listPage('FL4K Class Mods', 'Class mods &middot; The Beastmaster', D.coms, function (c) {
      return '<article class="gcard" id="g-' + esc(c.id) + '"><div class="head">' + gi('coms') + '<div><h3>' + esc(c.name) + '</h3><div class="sub"><span class="tag">' + esc(c.rarity) + '</span></div></div></div>' +
        (c.flavor ? '<div class="card"><p class="flav" style="margin:0">' + markup(c.flavor) + '</p></div>' : '') + '<div>' + markup(c.desc) + '</div>' + statsList(c) + (c.skills && c.skills.length ? '<div class="meta"><span>Rolls: ' + c.skills.map(esc).join(', ') + '</span></div>' : '') + '</article>';
    }, st, function (x) { return [x.name, x.desc, x.flavor].join(' '); });
  }
  function renderRepkits() {
    var R = D.repkits;
    main.innerHTML = '<p class="eyebrow">Custom gear</p><h1 class="big">Rep Kits</h1><p class="hint" style="max-width:760px;margin:0 auto 18px">' + esc(R.use) + '</p>' +
      '<div class="grid">' + R.kinds.map(function (k) { return '<article class="gcard"><div class="head">' + gi('repkits') + '<div><h3>' + esc(k.name) + '</h3><div class="sub">' + esc(k.maker) + '</div></div></div><div>' + esc(k.effect) + '</div><ul class="stl"><li><b class="sb">Base:</b> ' + esc(k.base) + '</li><li><b class="sb">Cooldown:</b> ' + esc(k.cooldown) + '</li></ul></article>'; }).join('') + '</div>' +
      '<div class="sect" style="margin-top:16px"><h2>Rarity</h2><table class="tbl"><thead><tr><th>Rarity</th><th>Main value</th><th>Cooldown</th><th>Bonus effects</th></tr></thead><tbody>' + R.rarities.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td>' + r.value + '</td><td>' + r.cooldown + '</td><td>' + r.bonus + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="sect"><h2>Bonus effects</h2><table class="tbl"><tbody>' + R.bonuses.map(function (b) { return '<tr><td><b>' + esc(b.name) + '</b></td><td>' + esc(b.text) + '</td></tr>'; }).join('') + '</tbody></table><p class="hint" style="text-align:left">' + esc(R.naming) + '</p></div>';
  }

  // -------- search
  var INDEX = null;
  function buildIndex() {
    INDEX = [];
    Object.keys(NODES).forEach(function (k) { var o = NODES[k], n = o.node; if (n.type === 'unknown') return; INDEX.push({ label: n.name, sub: typeLine(o) + ' / ' + o.tree.name, href: '#/class/fl4k?hl=' + k, text: (n.name + ' ' + plain(n.desc)).toLowerCase() }); });
    INDEX.push({ label: FL.classFeat.name, sub: 'Class feat / FL4K', href: '#/class/fl4k', text: (FL.classFeat.name + ' ' + FL.classFeat.desc + ' ' + FL.classFeat.glossary).toLowerCase() });
    D.coms.forEach(function (c) { INDEX.push({ label: c.name, sub: 'Class mod', href: '#/class-mods?hl=' + c.id, text: (c.name + ' ' + plain(c.desc)).toLowerCase() }); });
    Object.keys(D.gear).forEach(function (cat) { D.gear[cat].forEach(function (g) { INDEX.push({ label: g.name, sub: CAT_ONE[cat], href: '#/' + cat + '?hl=' + g.id, text: (g.name + ' ' + plain(g.desc) + ' ' + plain(g.flavor)).toLowerCase() }); }); });
    D.repkits.kinds.forEach(function (k) { INDEX.push({ label: k.name, sub: 'Rep kit (' + k.maker + ')', href: '#/repkits', text: (k.name + ' ' + k.effect).toLowerCase() }); });
  }
  function searchIndex(q) {
    if (!INDEX) buildIndex(); q = q.toLowerCase().trim(); if (!q) return [];
    var w = q.split(/\s+/), out = [];
    INDEX.forEach(function (x) { var s = 0; if (w.every(function (t) { return x.text.indexOf(t) >= 0; })) { s = x.label.toLowerCase().indexOf(q) === 0 ? 3 : x.label.toLowerCase().indexOf(q) > 0 ? 2 : 1; out.push([s, x]); } });
    out.sort(function (a, b) { return b[0] - a[0] || a[1].label.localeCompare(b[1].label); });
    return out.map(function (x) { return x[1]; });
  }
  var qEl = document.getElementById('q'), resEl = document.getElementById('results'), selIdx = -1;
  function closeResults() { resEl.hidden = true; qEl.setAttribute('aria-expanded', 'false'); selIdx = -1; }
  function openResults(list) {
    if (!list.length) { resEl.innerHTML = '<div class="none">No matches.</div>'; }
    else resEl.innerHTML = list.slice(0, 14).map(function (x) { return '<a href="' + x.href + '"><span>' + esc(x.label) + '</span><small>' + esc(x.sub) + '</small></a>'; }).join('') + (list.length > 14 ? '<a href="#/search?q=' + encodeURIComponent(qEl.value) + '"><span>See all ' + list.length + ' results</span></a>' : '');
    resEl.hidden = false; qEl.setAttribute('aria-expanded', 'true'); selIdx = -1;
  }
  qEl.addEventListener('input', function () { if (!qEl.value.trim()) return closeResults(); openResults(searchIndex(qEl.value)); });
  qEl.addEventListener('keydown', function (e) {
    var links = resEl.querySelectorAll('a');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!links.length) return; selIdx = (selIdx + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length; Array.prototype.forEach.call(links, function (a, i) { a.classList.toggle('sel', i === selIdx); }); }
    else if (e.key === 'Enter') { e.preventDefault(); if (selIdx >= 0 && links[selIdx]) { location.hash = links[selIdx].getAttribute('href'); } else if (qEl.value.trim()) { location.hash = '#/search?q=' + encodeURIComponent(qEl.value.trim()); } closeResults(); }
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.search')) closeResults(); else if (e.target.closest('#results a')) closeResults(); });
  function renderSearch() {
    var q = route.q.q || ''; qEl.value = q; var list = searchIndex(q);
    main.innerHTML = '<p class="eyebrow">Search</p><h1 class="big">' + esc(q || 'Search') + '</h1><p class="count">' + list.length + ' result' + (list.length === 1 ? '' : 's') + '</p><div class="grid">' + list.map(function (x) { return '<a class="cardlink" href="' + x.href + '"><span><h3>' + esc(x.label) + '</h3><p>' + esc(x.sub) + '</p></span></a>'; }).join('') + '</div>';
  }

  // ---------------------------------------------------------------- theme + boot
  var root = document.documentElement, tb = document.getElementById('theme');
  function setTheme(t) { root.setAttribute('data-theme', t); tb.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'); store('ydb-theme', t); }
  setTheme(store('ydb-theme') === 'light' ? 'light' : 'dark');
  tb.addEventListener('click', function () { setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); });
  window.addEventListener('hashchange', render);
  render();
})();
