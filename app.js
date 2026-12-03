/* Yalmlands Database: hash-routed single page app, no dependencies. Data comes from data/data.js (window.YDB). */
(function () {
  'use strict';
  var D = window.YDB;
  var main = document.getElementById('main');
  var tipEl = document.getElementById('tip');
  var sheet = document.getElementById('sheet');
  var ix = document.getElementById('ix');
  var touchMode = !!(window.matchMedia && (window.matchMedia('(hover: none)').matches || window.matchMedia('(pointer: coarse)').matches));
  var G = 'assets/game/';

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
  function store(k, v) { try { if (v === undefined) return window.localStorage.getItem(k); window.localStorage.setItem(k, v); } catch (e) { return null; } }
  function initials(name) { var w = String(name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)).toUpperCase(); }
  function charById(id) { return D.characters.filter(function (c) { return c.id === id; })[0]; }
  function specTable(lines) {   // "Label: value" stat lines -> a ruled spec table
    if (!lines || !lines.length) return '';
    return '<table class="spec"><tbody>' + lines.map(function (x) {
      var p = plain(x), i = p.indexOf(':');
      if (i > 0 && i < 48 && p.length - i > 1) return '<tr><td>' + esc(p.slice(0, i)) + '</td><td>' + esc(p.slice(i + 1).trim()) + '</td></tr>';
      return '<tr class="wide"><td colspan="2">' + markup(x) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  // ---------------------------------------------------------------- build state (points, loadout) for the open character
  var C = null, CID = null, NODES = {}, S = null;
  function useClass(id) {
    if (CID === id) return;
    CID = id; C = D.classes[id]; NODES = {};
    C.trees.forEach(function (t) {
      t.tiers.forEach(function (ti) {
        ['items', 'wings'].forEach(function (k) {
          ti[k].forEach(function (n, i) { n.key = t.id + '.' + ti.index + (k === 'wings' ? 'w' : 'i') + i; NODES[n.key] = { node: n, tree: t, tier: ti, wing: k === 'wings' }; });
        });
      });
    });
    resetState();
  }
  function resetState(treeId) {
    if (!treeId) { S = { pts: {}, eq: { act: {}, pet: [null, null], feat: null } }; return; }
    Object.keys(NODES).forEach(function (k) { if (NODES[k].tree.id === treeId) { delete S.pts[k]; unequip(k); } });
  }
  function pts(k) { return S.pts[k] || 0; }
  function spent(t) { var n = 0; Object.keys(NODES).forEach(function (k) { var o = NODES[k]; if (o.tree.id === t.id && o.node.max > 0) n += pts(k); }); return n; }
  function totalSpent() { var n = 0; C.trees.forEach(function (t) { n += spent(t); }); return n; }
  function locked(o) { return spent(o.tree) < o.tier.unlock; }
  function owned(o) { return o.node.max === 0 || pts(o.node.key) > 0; }
  function isAug(o) { return o.node.type === 'augment'; }
  function equipKind(o) {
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
  function petSlots() { var f = false; Object.keys(NODES).forEach(function (k) { if (NODES[k].node.name === 'Pack of Two' && pts(k) > 0) f = true; }); return f ? 2 : 1; }
  function equip(k) {
    var o = NODES[k], kind = equipKind(o);
    if (!kind) return false;
    if (kind === 'act') { var a = S.eq.act[o.tree.id] = S.eq.act[o.tree.id] || [null, null]; a[slotIndex(o.node)] = k; }
    else if (kind === 'feat') S.eq.feat = k;
    else { unequip(k); var n = petSlots(); if (!S.eq.pet[0]) S.eq.pet[0] = k; else if (n > 1 && !S.eq.pet[1]) S.eq.pet[1] = k; else S.eq.pet[0] = k; }
    return true;
  }
  function lockText(o) { var n = o.tier.unlock - spent(o.tree); return 'Locked: spend ' + n + ' more point' + (n === 1 ? '' : 's') + ' in ' + o.tree.name + '.'; }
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
    if (n.max > 0 && pts(k) < n.max) { S.pts[k] = pts(k) + 1; if (isAug(o) && pts(k) === 1 && equipKind(o)) equip(k); return true; }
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
    try { return btoa(unescape(encodeURIComponent(JSON.stringify({ p: p, a: S.eq.act, e: S.eq.pet, f: S.eq.feat })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) { return ''; }
  }
  function decode(s) {
    try {
      s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
      var o = JSON.parse(decodeURIComponent(escape(atob(s)))), pp = {};
      Object.keys(o.p || {}).forEach(function (k) { if (NODES[k]) pp[k] = Math.max(0, Math.min(NODES[k].node.max, o.p[k] | 0)); });
      S = { pts: pp, eq: { act: o.a || {}, pet: o.e || [null, null], feat: o.f || null } };
    } catch (e) { /* a damaged link opens an empty build */ }
  }

  // ---------------------------------------------------------------- entry cards (tooltip on hover, sheet on touch)
  function typeLine(o) {
    var n = o.node;
    if (n.type === 'action') return 'Action skill';
    if (n.type === 'skill') return /Kill Skill/i.test(n.desc) ? 'Kill skill' : 'Passive skill';
    if (n.group === 'feat') return C.featType || 'Class feat';
    if (n.group === 'pet') return 'Pet augment';
    if (n.display === 'Passive') return 'Augment (passive)';
    return (o.tree.action ? o.tree.action + ' augment' : 'Action skill augment');
  }
  function codeOf(o) { var i = o.tier.items.indexOf(o.node); return (o.tree.code || o.tree.id.slice(0, 3)).toUpperCase() + ' ' + o.tier.index + '.' + (o.wing ? 'W' + (o.tier.wings.indexOf(o.node) + 1) : i + 1); }
  function cardHTML(o) {
    var n = o.node, s = '<div class="entry" style="--c:' + o.tree.c + '"><div class="entry-band"><span class="code">' + esc(codeOf(o)) + '</span><h4>' + esc(n.name) + '</h4></div><div class="entry-body">';
    s += '<div class="type">' + esc(typeLine(o)) + ', ' + esc(o.tree.name) + (n.max > 0 ? ' &nbsp;<span class="rk">' + pts(n.key) + ' / ' + n.max + '</span>' : '') + '</div>';
    if (n.flavor) s += '<p class="fl">' + markup(n.flavor) + '</p>';
    s += '<p>' + markup(n.desc || 'No description in the game files.') + '</p>' + specTable(n.stats);
    if (locked(o)) s += '<div class="lockmsg">' + esc(lockText(o)) + '</div>';
    return s + '</div></div>';
  }
  function plainCard(title, type, flavor, desc, stats) {
    return '<div class="entry"><div class="entry-band"><h4>' + esc(title) + '</h4></div><div class="entry-body"><div class="type">' + esc(type) + '</div>' + (flavor ? '<p class="fl">' + markup(flavor) + '</p>' : '') + '<p>' + markup(desc) + '</p>' + specTable(stats) + '</div></div>';
  }
  function placeTip(x, y) {
    var w = tipEl.offsetWidth, hh = tipEl.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var left = x + 16, top = y;
    if (left + w > vw - 10) left = Math.max(10, x - w - 80);
    if (top + hh > vh - 10) top = Math.max(10, vh - hh - 10);
    tipEl.style.left = left + 'px'; tipEl.style.top = top + 'px';
  }
  function showTip(html, x, y) { tipEl.innerHTML = html; tipEl.hidden = false; placeTip(x, y); }
  function hideTip() { tipEl.hidden = true; }
  function tipFor(el, html) { var r = el.getBoundingClientRect(); showTip(html, r.right, r.top); }
  var lastFocus = null;
  function openSheet(html) { lastFocus = document.activeElement; sheet.querySelector('.sheet-body').innerHTML = html; sheet.hidden = false; sheet.querySelector('.sheet-x').focus(); }
  function closeSheet() { if (sheet.hidden) return; sheet.hidden = true; if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* gone after a repaint */ } }
  sheet.querySelector('.sheet-x').addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSheet(); hideTip(); closeResults(); closeIndex(); } });
  function sheetActions(o) {
    var n = o.node, b = '<div class="toolbar">';
    if (locked(o)) return '';
    if (n.max > 0 && n.type !== 'augment') b += '<button class="btn primary" type="button" data-act="add" data-k="' + n.key + '">Add a point</button><button class="btn" type="button" data-act="rem" data-k="' + n.key + '">Remove a point</button>';
    if (equipKind(o)) b += '<button class="btn primary" type="button" data-act="eq" data-k="' + n.key + '">' + (isEquipped(n.key) ? 'Unequip' : 'Equip') + '</button>';
    if (n.max > 0 && n.type === 'augment' && !equipKind(o)) b += '<button class="btn primary" type="button" data-act="add" data-k="' + n.key + '">Take (1 point)</button><button class="btn" type="button" data-act="rem" data-k="' + n.key + '">Refund</button>';
    return b + '</div>';
  }
  sheet.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var k = b.getAttribute('data-k'), a = b.getAttribute('data-act');
    if (a === 'add') addPoint(k); else if (a === 'rem') removePoint(k); else if (a === 'eq') toggleEquip(k);
    afterChange(); var o = NODES[k]; sheet.querySelector('.sheet-body').innerHTML = cardHTML(o) + sheetActions(o);
  });

  // ---------------------------------------------------------------- tiles
  function shapeOf(n) { if (n.display === 'ClassAbility') return 'circ'; if (n.display === 'Passive') return 'sq'; return 'hex'; }
  function tileHTML(o, big, slot) {
    var n = o.node, sh = shapeOf(n), cls = 'tile ' + sh + (big ? ' big' : '');
    var p = pts(n.key), lk = locked(o), eq = isEquipped(n.key);
    if (n.max > 0 && p >= n.max) cls += ' max'; else if (p > 0) cls += ' on';
    if (n.max === 0 && owned(o) && !lk) cls += ' on';
    if (eq) cls += ' equipped'; if (lk) cls += ' locked';
    var lab = n.name + (n.max > 0 ? ', ' + p + ' of ' + n.max + ' points' : '') + (lk ? ', locked' : '') + (eq ? ', equipped' : '');
    var ic = n.icon ? '<span class="ico" style="background-image:url(assets/icons/' + esc(n.icon) + ')"></span>' : '<span class="nm">' + esc(initials(n.name)) + '</span>';
    return '<span class="tw"><button type="button" class="' + cls + '" data-key="' + n.key + '"' + (slot ? ' data-slot="1"' : '') + ' aria-label="' + esc(lab) + '">' + ic + '</button>' + (eq ? '<span class="eq" aria-hidden="true">EQ</span>' : '') + '</span>';
  }
  function stepperHTML(o) {
    var n = o.node, p = pts(n.key), lk = locked(o);
    return '<div class="stepper' + (p >= n.max ? ' full' : '') + '"><button type="button" data-step="-1" data-key="' + n.key + '" aria-label="Remove a point from ' + esc(n.name) + '"' + (p < 1 || !canRefund(o) ? ' disabled' : '') + '>&minus;</button><span aria-hidden="true">' + p + '/' + n.max + '</span><button type="button" data-step="1" data-key="' + n.key + '" aria-label="Add a point to ' + esc(n.name) + '"' + (lk || p >= n.max ? ' disabled' : '') + '>+</button></div>';
  }
  function cellHTML(o) { var n = o.node; return '<div class="cell">' + tileHTML(o, false) + (n.max > 0 && n.type !== 'augment' ? stepperHTML(o) : '') + '</div>'; }

  // ---------------------------------------------------------------- routes
  var route = { name: 'home', arg: null, q: {} };
  function parseHash() {
    var hsh = location.hash.replace(/^#\/?/, ''), qs = {}, i = hsh.indexOf('?');
    if (i >= 0) { hsh.slice(i + 1).split('&').forEach(function (p) { var kv = p.split('='); if (kv[0]) qs[kv[0]] = decodeURIComponent(kv[1] || ''); }); hsh = hsh.slice(0, i); }
    var parts = hsh.split('/').filter(Boolean);
    return { name: parts[0] || 'home', arg: parts[1] || null, q: qs };
  }
  var GEAR = [
    { id: 'class-mods', name: 'Class mods', icon: 'type-classmod.png', n: function () { return D.coms.length; } },
    { id: 'weapons', name: 'Weapons', icon: 'type-pistol.png', n: function () { return D.gear.weapons.length; } },
    { id: 'shields', name: 'Shields', icon: 'type-shield.png', n: function () { return D.gear.shields.length; } },
    { id: 'grenade-mods', name: 'Grenade mods', icon: 'type-grenade.png', n: function () { return D.gear['grenade-mods'].length; } },
    { id: 'repkits', name: 'Rep kits', icon: 'type-artifact.png', n: function () { return D.repkits.kinds.length; } }
  ];
  function paintIndex() {
    var cur = route.name === 'class' ? 'class/' + (route.arg || '') : route.name;
    document.getElementById('tabs-chars').innerHTML = D.characters.map(function (c) {
      var here = cur === 'class/' + c.id;
      return '<li><a href="#/class/' + c.id + '"' + (c.built ? '' : ' class="uncat"') + (here ? ' aria-current="page"' : '') + '><img src="' + G + 'portrait-' + c.id + '.png" alt="" width="34" height="32"><span class="t-name">' + esc(c.short || c.name) + '</span><span class="t-meta">' + (c.built ? c.trees + ' trees' : 'soon') + '</span></a></li>';
    }).join('');
    document.getElementById('tabs-gear').innerHTML = GEAR.map(function (g) {
      return '<li><a href="#/' + g.id + '"' + (cur === g.id ? ' aria-current="page"' : '') + '><img class="gi-img" src="' + G + g.icon + '" alt="" width="34" height="28"><span class="t-name">' + esc(g.name) + '</span><span class="t-meta">' + g.n() + '</span></a></li>';
    }).join('');
  }
  var TITLES = { home: '', 'class-mods': 'Class mods', weapons: 'Weapons', shields: 'Shields', 'grenade-mods': 'Grenade mods', repkits: 'Rep kits', search: 'Search' };
  function render() {
    route = parseHash(); hideTip(); closeSheet(); closeIndex();
    paintIndex();
    ({ home: renderHome, class: renderClass, 'class-mods': renderComs, weapons: function () { renderGear('weapons'); }, shields: function () { renderGear('shields'); },
      'grenade-mods': function () { renderGear('grenade-mods'); }, repkits: renderRepkits, search: renderSearch }[route.name] || renderHome)();
    var t = route.name === 'class' ? ((charById(route.arg) || {}).name || 'Skill trees') + ' skill trees' : TITLES[route.name];
    document.title = (t ? t + ', ' : '') + 'Yalmlands Database';
    if (!route.q.hl) window.scrollTo(0, 0);
  }

  // -------- cover (splash)
  function renderHome() {
    var built = D.characters.filter(function (c) { return c.built; });
    var s = '<section class="cover" aria-labelledby="cover-h"><span class="vault" aria-hidden="true"></span>' +
      '<h1 id="cover-h">Yalmlands<span>Skills and gear catalogue</span></h1>' +
      '<p>Every skill tree, class feat, class mod and custom item in the Yalmlands mod for Borderlands 3, with the numbers the game files hold. Pick a character to plan a build and share it as a link.</p>' +
      '<p class="edition">Values match the mod build of ' + esc(D.edition) + '.</p>' +
      '<p class="cover-go">' + built.map(function (c) { return '<a class="btn primary" href="#/class/' + c.id + '">' + esc(c.short || c.name) + ' skill trees</a>'; }).join('') + '</p></section>';
    s += '<h2 class="sect-h">Choose a character</h2><div class="roster">' + D.characters.map(function (c) {
      var img = '<img src="' + G + 'portrait-' + c.id + '.png" alt="" width="268" height="228" loading="eager">';
      if (c.built) return '<a class="vh" href="#/class/' + c.id + '">' + img + '<span class="vh-body"><span class="vh-name">' + esc(c.name) + '</span><span class="vh-title">' + esc(c.title) + '</span><span class="vh-meta">' + c.trees + ' trees, ' + c.entries + ' entries</span><span class="open">Open skill trees</span></span></a>';
      return '<div class="vh uncat">' + img + '<span class="stamp">Not yet catalogued</span><span class="vh-body"><span class="vh-name">' + esc(c.name) + '</span><span class="vh-title">' + esc(c.title) + '</span></span></div>';
    }).join('') + '</div>';
    s += '<h2 class="sect-h">Gear</h2><ul class="contents">' + GEAR.map(function (g) {
      return '<li><a href="#/' + g.id + '"><span class="c-name">' + esc(g.name) + '</span><span class="leader" aria-hidden="true"></span><span class="c-n">' + g.n() + '</span></a></li>';
    }).join('') + '</ul>';
    main.innerHTML = s;
  }

  // -------- plates (class pages)
  function renderClass() {
    var c = charById(route.arg) || D.characters.filter(function (x) { return x.built; })[0];
    if (!c.built) return renderUncatalogued(c);
    useClass(c.id);
    if (route.q.b) decode(route.q.b); else if (!route.q.hl) resetState();
    main.innerHTML = '<header class="plate-h"><img src="' + G + 'portrait-' + c.id + '.png" alt="' + esc(c.name) + ', ECHO portrait" width="268" height="248"><div><h1 class="page-h">' + esc(c.name) + '</h1><div class="sub">' + esc(c.title) + '</div><p class="lede">' + esc(c.info) + '</p></div></header>' +
      '<div class="toolbar" id="tb"></div><div class="trees" id="trees"></div><h2 class="sect-h">Loadout</h2><div id="lo"></div>' +
      '<p class="hint">Click a tile to add a point. Right-click, Backspace or the minus button removes one. Augments equip when clicked; the build link remembers everything.</p>';
    paintTrees();
    if (route.q.hl && NODES[route.q.hl]) highlight(route.q.hl);
  }
  function highlight(key) {
    var t = main.querySelector('.tile[data-key="' + key + '"]'); if (!t) return;
    t.scrollIntoView({ block: 'center', behavior: 'auto' }); t.classList.add('hit'); try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
    if (!touchMode) tipFor(t, cardHTML(NODES[key]));
  }
  function treeHTML(t) {
    var sp = spent(t), s = '<section class="tree" style="--c:' + t.c + '" aria-label="' + esc(t.name) + ' tree"><div class="tree-band"><h2>' + esc(t.name) + '</h2><span class="pts" aria-label="' + sp + ' points spent">' + sp + '</span><span class="act">Action skill: ' + esc(t.action) + '</span></div>';
    t.tiers.forEach(function (ti) {
      if (ti.index === 0) {
        var act = ti.items[0];
        s += '<div class="tier top"><div class="top-row">' + (act ? tileHTML({ node: act, tree: t, tier: ti, wing: false }, true) + '<span class="actname">' + esc(act.name) + '</span>' : '') +
          (ti.wings.length ? '<div class="augs" aria-label="' + esc(C.topWingLabel || 'Augments') + '">' + ti.wings.map(function (n) { return tileHTML({ node: n, tree: t, tier: ti, wing: true }, false); }).join('') + '</div>' : '') + '</div></div>';
        return;
      }
      var lk = sp < ti.unlock, cols = { LeftWing: '', Left: '', Center: '', Right: '', RightWing: '' };
      ti.wings.forEach(function (n) { cols[/Right/.test(n.layout) ? 'RightWing' : 'LeftWing'] += cellHTML({ node: n, tree: t, tier: ti, wing: true }); });
      ti.items.forEach(function (n) { cols[/Left/.test(n.layout) ? 'Left' : /Right/.test(n.layout) ? 'Right' : 'Center'] += cellHTML({ node: n, tree: t, tier: ti, wing: false }); });
      s += '<div class="tier' + (lk ? ' locked' : '') + '"><div class="unl" title="Points needed in this tree">' + (ti.unlock || '') + '</div>';
      ['LeftWing', 'Left', 'Center', 'Right', 'RightWing'].forEach(function (c) { s += '<div class="col">' + cols[c] + '</div>'; });
      s += '</div>';
    });
    return s + '<div class="tree-foot"><button class="btn" type="button" data-reset="' + t.id + '">Reset ' + esc(t.name) + '</button></div></section>';
  }
  function slotHTML(label, k, shape) {
    var o = k ? NODES[k] : null;
    if (!o) return '<div class="slot"><button class="tile ' + shape + '" type="button" disabled aria-label="' + esc(label) + ', empty"><span class="nm">&ndash;</span></button><span>' + esc(label) + '</span><span class="sn">Empty</span></div>';
    return '<div class="slot" style="--c:' + o.tree.c + '">' + tileHTML(o, false, true) + '<span>' + esc(label) + '</span><span class="sn">' + esc(o.node.name) + '</span></div>';
  }
  function loadoutHTML() {
    var s = '<div class="loadout">';
    C.trees.forEach(function (t) {
      var a = S.eq.act[t.id] || [null, null], any = Object.keys(NODES).some(function (k) { return NODES[k].tree === t && equipKind(NODES[k]) === 'act'; });
      if (any) s += '<div class="lcard"><h3>' + esc(t.action) + '</h3><div class="slotrow">' + slotHTML('Augment 1', a[0], 'hex') + slotHTML('Augment 2', a[1], 'hex') + '</div></div>';
    });
    if (C.pets) s += '<div class="lcard"><h3>Pets</h3><div class="slotrow">' + slotHTML('Pet 1', S.eq.pet[0], 'hex') + (petSlots() > 1 ? slotHTML('Pet 2', S.eq.pet[1], 'hex') : '') + '</div></div>';
    var cf = C.classFeat;
    if (cf) s += '<div class="lcard"><h3>Class feat</h3><div class="slotrow"><div class="slot"><button type="button" class="tile circ on" data-cf="1" aria-label="' + esc(cf.name) + ', ' + esc((cf.label || 'Class feat').toLowerCase()) + '"><span class="nm">' + esc(cf.letters) + '</span></button><span>' + esc(cf.label || 'Class feat') + '</span><span class="sn">' + esc(cf.name) + '</span></div>' + slotHTML(C.featSlot || 'Feat augment', S.eq.feat, 'circ') + '</div><p class="hint">' + esc(cf.glossary) + '</p></div>';
    else s += '<div class="lcard"><h3>Class feat</h3><div class="slotrow">' + slotHTML('Class feat', S.eq.feat, 'circ') + '</div><p class="hint">' + esc(C.featNote || '') + '</p></div>';
    return s + '</div>';
  }
  function paintTrees() {
    var y = window.scrollY, a = document.activeElement, fk = a && a.getAttribute && a.getAttribute('data-key'), fs = a && a.getAttribute && a.getAttribute('data-step');
    $('#tb').innerHTML = '<div class="tally"><span>Points <b>' + totalSpent() + '</b></span>' + C.trees.map(function (t) { return '<span>' + esc(t.name) + ' <b>' + spent(t) + '</b></span>'; }).join('') + '</div>' +
      '<button class="btn primary" type="button" id="copy">Copy build link</button><button class="btn" type="button" id="resetall">Reset all trees</button><span class="sr" id="live" role="status" aria-live="polite"></span>';
    $('#trees').innerHTML = C.trees.map(treeHTML).join('');
    $('#lo').innerHTML = loadoutHTML();
    if (fk) {
      var e2 = main.querySelector(fs ? '[data-step="' + fs + '"][data-key="' + fk + '"]' : '.tile[data-key="' + fk + '"]') || main.querySelector('.tile[data-key="' + fk + '"]');
      if (e2) { try { e2.focus({ preventScroll: true }); } catch (e) { e2.focus(); } }
    }
    window.scrollTo(0, y);
  }
  function $(s) { return main.querySelector(s); }
  function buildUrl() { var b = encode(); return '#/class/' + CID + (b && b !== 'eyJwIjp7fSwiYSI6e30sImUiOltudWxsLG51bGxdLCJmIjpudWxsfQ' ? '?b=' + b : ''); }
  function afterChange() { if (route.name === 'class' && $('#trees')) { paintTrees(); try { history.replaceState(null, '', buildUrl()); } catch (e) { /* file:// may refuse */ } } }
  main.addEventListener('click', function (e) {
    var cft = e.target.closest('[data-cf]'); if (cft) { var cf = C.classFeat, html = plainCard(cf.name, cf.label || 'Class feat', '', cf.desc, cf.stats); if (touchMode) openSheet(html); else tipFor(cft, html); return; }
    var st = e.target.closest('[data-step]');
    if (st) { var k = st.getAttribute('data-key'); if (st.getAttribute('data-step') === '1') addPoint(k); else removePoint(k); afterChange(); return; }
    var rs = e.target.closest('[data-reset]'); if (rs) { resetState(rs.getAttribute('data-reset')); afterChange(); return; }
    if (e.target.closest('#resetall')) { resetState(); afterChange(); return; }
    if (e.target.closest('#copy')) {
      var u = location.href.split('#')[0] + buildUrl(), btn = e.target.closest('#copy');
      var done = function () { btn.textContent = 'Link copied'; $('#live').textContent = 'Build link copied'; setTimeout(function () { if (btn.isConnected) btn.textContent = 'Copy build link'; }, 1800); };
      try { navigator.clipboard.writeText(u).then(done, function () { window.prompt('Copy this build link:', u); }); } catch (er) { window.prompt('Copy this build link:', u); }
      return;
    }
    var t = e.target.closest('.tile[data-key]');
    if (t && !t.disabled) {
      var key = t.getAttribute('data-key'), o = NODES[key];
      if (touchMode) { openSheet(cardHTML(o) + sheetActions(o)); return; }
      if (t.hasAttribute('data-slot')) { toggleEquip(key); afterChange(); return; }
      if (locked(o)) { tipFor(t, cardHTML(o)); return; }
      if (e.shiftKey) removePoint(key); else if (isAug(o) && equipKind(o)) toggleEquip(key); else addPoint(key);
      afterChange();
      var again = main.querySelector('.tile[data-key="' + key + '"]'); if (again) tipFor(again, cardHTML(o));
    }
  });
  main.addEventListener('contextmenu', function (e) { var t = e.target.closest('.tile[data-key]'); if (t && !touchMode) { e.preventDefault(); var k = t.getAttribute('data-key'); if (!removePoint(k) && isEquipped(k)) unequip(k); afterChange(); } });
  main.addEventListener('keydown', function (e) {
    var t = e.target.closest && e.target.closest('.tile[data-key]');
    if (t && (e.key === 'Backspace' || e.key === 'Delete' || e.key === '-')) { e.preventDefault(); var k = t.getAttribute('data-key'); if (!removePoint(k) && isEquipped(k)) unequip(k); afterChange(); }
  });
  function hoverTarget(e) { return e.target.closest && (e.target.closest('[data-cf]') || e.target.closest('.tile[data-key]')); }
  function tipHtmlFor(el) { if (el.hasAttribute('data-cf')) { var cf = C.classFeat; return plainCard(cf.name, cf.label || 'Class feat', '', cf.desc, cf.stats); } return cardHTML(NODES[el.getAttribute('data-key')]); }
  main.addEventListener('mouseover', function (e) { if (touchMode) return; var el = hoverTarget(e); if (el) tipFor(el, tipHtmlFor(el)); });
  main.addEventListener('mouseout', function (e) { var el = hoverTarget(e); if (el && !el.contains(e.relatedTarget)) hideTip(); });
  main.addEventListener('focusin', function (e) { if (touchMode) return; var el = hoverTarget(e); if (el) tipFor(el, tipHtmlFor(el)); });
  main.addEventListener('focusout', function (e) { if (hoverTarget(e)) hideTip(); });
  window.addEventListener('scroll', function () { if (!tipEl.hidden && !touchMode) hideTip(); }, { passive: true });

  function renderUncatalogued(c) {
    main.innerHTML = '<header class="plate-h"><img src="' + G + 'portrait-' + c.id + '.png" alt="' + esc(c.name) + ', ECHO portrait" width="268" height="248"><div><h1 class="page-h">' + esc(c.name) + '</h1><div class="sub">' + esc(c.title) + '</div>' +
      '<p class="lede">' + esc(c.name) + '\'s trees are not in the catalogue yet. They will appear here once the mod build that changes them is finished.</p></div></header>' +
      '<p class="note">Catalogued now: ' + D.characters.filter(function (x) { return x.built; }).map(function (x) { return '<a href="#/class/' + x.id + '">' + esc(x.name) + '</a>'; }).join(' and ') + '.</p>';
  }

  // -------- catalogue entries (gear)
  var CAT = { weapons: ['Weapons', 'Weapon'], shields: ['Shields', 'Shield'], 'grenade-mods': ['Grenade mods', 'Grenade mod'] };
  function figHTML(g, fallbackType) {
    var t = g.type || fallbackType, img = t ? '<img class="type-img' + (/classmod|artifact/.test(t) ? ' sq' : '') + '" src="' + G + 'type-' + t + '.png" alt="">' : '';
    return '<div class="item-fig">' + img + (g.mfr ? '<img class="mfr-img" src="' + G + 'mfr-' + g.mfr + '.png" alt="' + esc(g.mfrName || g.mfr) + '">' : '') + '</div>';
  }
  function itemHTML(g, kind, fallbackType, extra) {
    return '<li class="item" id="g-' + esc(g.id) + '">' + figHTML(g, fallbackType) +
      '<div><h2 class="item-h' + (g.rarity === 'Legendary' ? ' legendary' : '') + '">' + esc(g.name) + '</h2><div class="kind">' + esc(kind) + '</div>' + (g.flavor ? '<p class="flav fl">' + markup(g.flavor) + '</p>' : '') + '</div>' +
      '<div class="item-text">' + (g.desc ? '<p>' + markup(g.desc) + '</p>' : '') + specTable(g.stats) + (extra || '') + '</div></li>';
  }
  function listPage(title, lede, items, itemFn, chipDefs, searchText) {
    var f = { q: '', chip: 'all' };
    main.innerHTML = '<h1 class="page-h">' + esc(title) + '</h1><p class="lede">' + lede + '</p><div class="filters">' + (chipDefs.length ? '<div class="chips" id="chips" role="group" aria-label="Filter"></div>' : '') +
      '<label class="listsearch">Filter this list<input id="lq" type="search" placeholder="Name or effect"></label></div><p class="count" id="cnt" aria-live="polite"></p><ul class="entries" id="lg"></ul>';
    function paint() {
      var shown = items.filter(function (x) { var ok = f.chip === 'all' || chipDefs.filter(function (c) { return c.id === f.chip; })[0].test(x); return ok && (!f.q || searchText(x).toLowerCase().indexOf(f.q) >= 0); });
      if (chipDefs.length) $('#chips').innerHTML = chipDefs.map(function (c) { return '<button class="chip" type="button" data-chip="' + c.id + '" aria-pressed="' + (c.id === f.chip) + '">' + esc(c.label) + ' (' + items.filter(c.test).length + ')</button>'; }).join('');
      $('#cnt').textContent = 'Showing ' + shown.length + ' of ' + items.length;
      $('#lg').innerHTML = shown.length ? shown.map(itemFn).join('') : '<li class="item"><p>Nothing matches that filter. Clear the box to see every entry.</p></li>';
    }
    paint();
    if (chipDefs.length) $('#chips').addEventListener('click', function (e) { var b = e.target.closest('[data-chip]'); if (b) { f.chip = b.getAttribute('data-chip'); paint(); } });
    $('#lq').addEventListener('input', function (e) { f.q = e.target.value.trim().toLowerCase(); paint(); });
    if (route.q.hl) { var g = document.getElementById('g-' + route.q.hl); if (g) { g.classList.add('hl'); g.scrollIntoView({ block: 'center' }); } }
  }
  function renderGear(cat) {
    var fb = { weapons: null, shields: 'shield', 'grenade-mods': 'grenade' }[cat];
    listPage(CAT[cat][0], 'Custom ' + CAT[cat][0].toLowerCase() + ' the mod adds, with their in-game card text.', D.gear[cat], function (g) { return itemHTML(g, (g.kindName || CAT[cat][1]) + (g.mfrName ? ' by ' + g.mfrName : ''), fb); }, [], function (x) { return [x.name, x.flavor, x.desc].join(' '); });
  }
  function renderComs() {
    var st = [{ id: 'all', label: 'All', test: function () { return true; } }, { id: 'unique', label: 'New uniques', test: function (x) { return x.group === 'unique'; } }, { id: 'other', label: 'Other class mods', test: function (x) { return x.group === 'other'; } }];
    listPage('Class mods', 'FL4K class mods in the mod, including the new uniques. Rolls lists the skills each one can boost.', D.coms, function (c) {
      return itemHTML(c, c.rarity + ' class mod for FL4K', 'classmod', c.skills && c.skills.length ? '<p class="rolls">Rolls: ' + c.skills.map(esc).join(', ') + '</p>' : '');
    }, st, function (x) { return [x.name, x.desc, x.flavor].join(' '); });
  }
  var MFR = { Hyperion: 'hyperion', Tediore: 'tediore', Anshin: 'anshin', Pangolin: 'pangolin', Dahl: 'dahl', Atlas: 'atlas', Maliwan: 'maliwan', Vladof: 'vladof', Torgue: 'torgue', Jakobs: 'jakobs' };
  function renderRepkits() {
    var R = D.repkits;
    main.innerHTML = '<h1 class="page-h">Rep kits</h1><p class="lede">' + esc(R.use) + '</p><ul class="entries">' + R.kinds.map(function (k) {
      return '<li class="item" id="g-' + esc(k.id) + '"><div class="item-fig">' + (MFR[k.maker] ? '<img class="mfr-img" src="' + G + 'mfr-' + MFR[k.maker] + '.png" alt="' + esc(k.maker) + '">' : '') + '</div><div><h2 class="item-h">' + esc(k.name) + '</h2><div class="kind">Rep kit by ' + esc(k.maker) + '</div></div><div class="item-text"><p>' + esc(k.effect) + '</p>' + specTable(['Base: ' + k.base, 'Cooldown: ' + k.cooldown]) + '</div></li>';
    }).join('') + '</ul>' +
      '<h2 class="sect-h">Rarity</h2><table class="tbl"><thead><tr><th scope="col">Rarity</th><th scope="col">Main value</th><th scope="col">Cooldown</th><th scope="col">Bonus effects</th></tr></thead><tbody>' + R.rarities.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td>' + r.value + '</td><td>' + r.cooldown + '</td><td>' + r.bonus + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<h2 class="sect-h">Bonus effects</h2><table class="tbl"><tbody>' + R.bonuses.map(function (b) { return '<tr><th scope="row">' + esc(b.name) + '</th><td>' + esc(b.text) + '</td></tr>'; }).join('') + '</tbody></table><p class="hint">' + esc(R.naming) + '</p>';
    if (route.q.hl) { var g = document.getElementById('g-' + route.q.hl); if (g) { g.classList.add('hl'); g.scrollIntoView({ block: 'center' }); } }
  }

  // -------- search
  var INDEX = null;
  function buildIndex() {
    INDEX = [];
    Object.keys(D.classes).forEach(function (cid) {
      var cl = D.classes[cid], cn = charById(cid).name;
      cl.trees.forEach(function (t) {
        t.tiers.forEach(function (ti) {
          ['items', 'wings'].forEach(function (g) {
            ti[g].forEach(function (n, i) {
              if (n.type === 'unknown') return;
              var key = t.id + '.' + ti.index + (g === 'wings' ? 'w' : 'i') + i;
              var kind = n.type === 'action' ? 'Action skill' : n.type === 'skill' ? 'Skill' : n.group === 'feat' ? (cl.featType || 'Class feat') : n.group === 'pet' ? 'Pet augment' : 'Augment';
              INDEX.push({ label: n.name, sub: kind + ', ' + cn + ', ' + t.name, href: '#/class/' + cid + '?hl=' + key, text: (n.name + ' ' + plain(n.desc)).toLowerCase() });
            });
          });
        });
      });
      if (cl.classFeat) INDEX.push({ label: cl.classFeat.name, sub: (cl.classFeat.label || 'Class feat') + ', ' + cn, href: '#/class/' + cid, text: (cl.classFeat.name + ' ' + cl.classFeat.desc).toLowerCase() });
    });
    D.coms.forEach(function (c) { INDEX.push({ label: c.name, sub: 'Class mod', href: '#/class-mods?hl=' + c.id, text: (c.name + ' ' + plain(c.desc)).toLowerCase() }); });
    Object.keys(D.gear).forEach(function (cat) { D.gear[cat].forEach(function (g) { INDEX.push({ label: g.name, sub: CAT[cat][1], href: '#/' + cat + '?hl=' + g.id, text: (g.name + ' ' + plain(g.desc) + ' ' + plain(g.flavor)).toLowerCase() }); }); });
    D.repkits.kinds.forEach(function (k) { INDEX.push({ label: k.name, sub: 'Rep kit by ' + k.maker, href: '#/repkits?hl=' + k.id, text: (k.name + ' ' + k.effect).toLowerCase() }); });
  }
  function searchIndex(q) {
    if (!INDEX) buildIndex(); q = q.toLowerCase().trim(); if (!q) return [];
    var w = q.split(/\s+/), out = [];
    INDEX.forEach(function (x) { if (w.every(function (t) { return x.text.indexOf(t) >= 0; })) { var l = x.label.toLowerCase(); out.push([l.indexOf(q) === 0 ? 3 : l.indexOf(q) > 0 ? 2 : 1, x]); } });
    out.sort(function (a, b) { return b[0] - a[0] || a[1].label.localeCompare(b[1].label); });
    return out.map(function (x) { return x[1]; });
  }
  var qEl = document.getElementById('q'), resEl = document.getElementById('results'), selIdx = -1;
  var qLive = document.getElementById('qlive');
  function closeResults() { resEl.hidden = true; selIdx = -1; }
  function openResults(list) {
    resEl.innerHTML = list.length ? list.slice(0, 12).map(function (x) { return '<a href="' + x.href + '"><span>' + esc(x.label) + '</span><small>' + esc(x.sub) + '</small></a>'; }).join('') + (list.length > 12 ? '<a href="#/search?q=' + encodeURIComponent(qEl.value) + '"><span>See all ' + list.length + ' results</span></a>' : '')
      : '<div class="none">Nothing in the catalogue matches. Try a skill name or an effect such as "splash".</div>';
    resEl.hidden = false; selIdx = -1; qLive.textContent = list.length ? list.length + ' result' + (list.length === 1 ? '' : 's') + ', arrow keys to choose' : 'No results';
  }
  qEl.addEventListener('input', function () { if (!qEl.value.trim()) return closeResults(); openResults(searchIndex(qEl.value)); });
  qEl.addEventListener('keydown', function (e) {
    var links = resEl.querySelectorAll('a');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!links.length) return; selIdx = (selIdx + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length; Array.prototype.forEach.call(links, function (a, i) { a.classList.toggle('sel', i === selIdx); }); links[selIdx].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); if (selIdx >= 0 && links[selIdx]) location.hash = links[selIdx].getAttribute('href'); else if (qEl.value.trim()) location.hash = '#/search?q=' + encodeURIComponent(qEl.value.trim()); closeResults(); }
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.search')) closeResults(); else if (e.target.closest('#results a')) closeResults(); });
  function renderSearch() {
    var q = route.q.q || ''; qEl.value = q; var list = searchIndex(q);
    main.innerHTML = '<h1 class="page-h">Search</h1><p class="lede">' + list.length + ' entr' + (list.length === 1 ? 'y matches' : 'ies match') + ' &ldquo;' + esc(q) + '&rdquo;.</p><ul class="contents" style="columns:1;max-width:820px;margin-top:20px">' +
      list.map(function (x) { return '<li><a href="' + x.href + '"><span class="c-name">' + esc(x.label) + '</span><span class="leader" aria-hidden="true"></span><span>' + esc(x.sub) + '</span></a></li>'; }).join('') + '</ul>';
  }

  // ---------------------------------------------------------------- index drawer (phone), theme, boot
  var menuBtn = document.getElementById('menu');
  function closeIndex() { if (ix.classList.contains('open')) { ix.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } }
  menuBtn.addEventListener('click', function () { var o = ix.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', String(o)); if (o) qEl.focus(); });
  var root = document.documentElement, tb = document.getElementById('theme');
  function setTheme(t, save) { root.setAttribute('data-theme', t); tb.textContent = t === 'dark' ? 'Light pages' : 'Dark pages'; if (save) store('ydb-theme', t); }
  setTheme(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark', false);
  tb.addEventListener('click', function () { setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true); });
  window.addEventListener('hashchange', render);
  render();
})();
