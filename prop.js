/* Bell to Bell Strategies: the prop-account replay (StratBoard's Backtest > Prop account view, on the site).
   Reads the calc server: GET https://calc.belltobellstrategies.com/v1/days?m=1-1-1-3-1&from=2025-12-01 (or ?lineup=<id>)
   -> {v:1, kind:'days', from, through, split, sessions, days:[[yyyy-mm-dd, endOfDayNet$, dayLow$],...]}
   where dayLow is the day's lowest point from the start of that day (closed trades plus open ones marked each minute).
   Only on a local preview (localhost, 127.x, file:) does it fall back to preview-prop-days.json (demo data) if the server cannot be reached.
   Everything else is worked out here, with the same walk as StratBoard: SBChart.Sequence / SBBEngine.Runs. Vanilla JS + SVG. */
(function () {
  'use strict';
  var FLAG = false;   // flip to show the prop-account view on every visit; until then it stays hidden unless the URL has ?prop=1
  var ON = FLAG || /(?:^|[?&])prop=1(?:&|$)/.test(location.search);
  var root = document.getElementById('prop-replay');
  if (!root || !window.fetch || !ON) return;
  var sec = root.closest('.pa-sec');
  if (sec) sec.hidden = false;
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var NS = 'http://www.w3.org/2000/svg', MINLEFT = 60;
  var ACCTS = [
    { id: '25K', size: 25000, dd: 1000, pt: 1250 }, { id: '50K', size: 50000, dd: 2000, pt: 3000 },
    { id: '100K', size: 100000, dd: 3000, pt: 6000 }, { id: '150K', size: 150000, dd: 4500, pt: 9000 },
    { id: '300K', size: 300000, dd: 7500, pt: 20000 }
  ];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var S = { view: 'prop', set: 0, acct: '50K', range: 'all', neweval: true, trailing: false };
  var D = null;   // {sets:[{id, name, q|lineup, days (null until loaded), from, through, split}]}
  var API = root.getAttribute('data-api') || 'https://calc.belltobellstrategies.com';
  var FROM = root.getAttribute('data-from') || '2025-12-01';   // the replay starts here (the server also caps it to its newest 300 sessions)
  var PREVIEW = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === 'file:';
  if (PREVIEW) { var qa = /[?&]api=([^&]+)/.exec(location.search); if (qa) API = decodeURIComponent(qa[1]); }   // local preview only: ?api=http://localhost:18791
  // Mixes the server prices from calc.bin (Select-Trend-Breakout-Momentum-Overnight contracts). Named lineups the server lists on /v1/health
  // (StratBoard's own, precomputed) are added after these, nicest names first.
  var LINEUPS = [
    { id: 'm:1-1-1-3-1', name: 'Opening mix \u00B7 1 Select, 1 Trend, 1 Breakout, 3 Momentum, 1 Overnight' },
    { id: 'm:1-1-1-1-1', name: 'One of each \u00B7 1-1-1-1-1' },
    { id: 'm:2-1-1-1-1', name: 'Select x2 \u00B7 2-1-1-1-1' },
    { id: 'm:1-0-1-0-1', name: 'Select, Breakout, Overnight \u00B7 1-0-1-0-1' }
  ];
  var LINEUP_NAMES = { 'prop-safe-fast': 'Prop-safe (best 50K fit) \u00B7 Fast' };
  function usd(x) { var r = Math.round(Math.abs(x)); return '$' + r.toLocaleString('en-US'); }
  function sgn(x) { var r = Math.round(x); return r === 0 ? '$0' : (r < 0 ? '\u2212' : '+') + '$' + Math.abs(r).toLocaleString('en-US'); }
  function k(x) { return '$' + (x / 1000).toFixed(x % 1000 ? 2 : 0).replace(/(\.\d)0$/, '$1') + 'K'; }
  function dparse(s) { return new Date(s + 'T12:00:00Z'); }
  function dlab(s, yr) { var d = dparse(s); return MON[d.getUTCMonth()] + ' ' + d.getUTCDate() + (yr ? ' ' + d.getUTCFullYear() : ''); }
  function pct(x) { return (Math.round(x * 10) / 10).toString().replace(/\.0$/, '') + '%'; }
  function median(a) { if (!a.length) return NaN; var b = a.slice().sort(function (x, y) { return x - y; }), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; }
  function el(t, a, p) { var e = document.createElementNS(NS, t); for (var n in a) e.setAttribute(n, a[n]); if (p) p.appendChild(e); return e; }
  function acct() { return ACCTS.filter(function (a) { return a.id === S.acct; })[0]; }

  // ---------- the numbers (StratBoard's walk) ----------
  function sequence(eod, low, A) {
    var n = eod.length, B = 0, peak = 0, no = 1, from = 0, reached = -1;
    var q = { bal: [], floor: [], room: [], no: [], accts: [] };
    for (var i = 0; i < n; i++) {
      var floor = S.trailing ? peak - A.dd : Math.min(peak - A.dd, 0);
      q.floor[i] = floor; q.no[i] = no;
      if (B + low[i] <= floor) {
        q.bal[i] = floor; q.room[i] = 0;
        q.accts.push({ no: no, from: from, to: i, out: -1, reached: reached });
        no++; from = i + 1; B = 0; peak = 0; reached = -1; continue;
      }
      q.room[i] = B + low[i] - floor; B += eod[i]; q.bal[i] = B;
      if (B >= A.pt && reached < 0) reached = i;
      if (S.neweval && B >= A.pt) {
        q.accts.push({ no: no, from: from, to: i, out: 1, reached: i });
        no++; from = i + 1; B = 0; peak = 0; reached = -1; continue;
      }
      peak = Math.max(peak, B);
    }
    if (from < n) q.accts.push({ no: no, from: from, to: n - 1, out: 0, reached: reached });
    return q;
  }
  function startDays(eod, low, A) {      // an eval begun on each session, to the end of the whole run
    var n = eod.length, out = [];
    for (var s = 0; s < n; s++) {
      if (n - s <= MINLEFT) { out[s] = null; continue; }
      var B = 0, peak = 0, o = 0;
      for (var i = s; i < n; i++) {
        var floor = S.trailing ? peak - A.dd : Math.min(peak - A.dd, 0);
        if (B + low[i] <= floor) { o = -1; break; }
        B += eod[i];
        if (B >= A.pt) { o = 1; break; }
        peak = Math.max(peak, B);
      }
      out[s] = o;
    }
    return out;
  }
  function under(eod, low) {              // how far under the end-of-day high, the day's low included
    var B = 0, peak = 0, u = [], m = 0, at = -1;
    for (var i = 0; i < eod.length; i++) {
      var d = Math.min(B + low[i] - peak, 0); B += eod[i]; if (B > peak) peak = B; d = Math.min(d, B - peak);
      u[i] = d; if (d < m) { m = d; at = i; }
    }
    return { u: u, max: m, at: at };
  }
  function fromIndex(days) {              // the range, as the first session in it
    var n = days.length, last = days[n - 1][0];
    if (S.range === 'all') return 0;
    var mo = { '6mo': 6, '3mo': 3, '1mo': 1 }[S.range], d = dparse(last);
    d.setUTCMonth(d.getUTCMonth() - mo);
    var cut = d.toISOString().slice(0, 10);
    for (var i = 0; i < n; i++) if (days[i][0] > cut) return i;
    return 0;
  }

  // ---------- drawing ----------
  var tip = null, model = null;
  function build() {
    var set = D.sets[S.set], days = set.days, A = acct(), n = days.length;
    var eodAll = days.map(function (x) { return x[1]; }), lowAll = days.map(function (x) { return x[2]; });
    var lo = fromIndex(days);
    var eod = eodAll.slice(lo), low = lowAll.slice(lo), ymd = days.slice(lo).map(function (x) { return x[0]; });
    var q = sequence(eod, low, A), st = startDays(eodAll, lowAll, A).slice(lo), ud = under(eod, low);
    var months = {};
    ymd.forEach(function (d, i) { var m = d.slice(0, 7); months[m] = (months[m] || 0) + eod[i]; });
    var eq = [], B = 0; eod.forEach(function (e) { B += e; eq.push(B); });
    var sSplit = -1; for (var i = 0; i < ymd.length; i++) if (set.split && ymd[i] >= set.split) { sSplit = i; break; }
    return { set: set, A: A, eod: eod, low: low, ymd: ymd, q: q, st: st, ud: ud, months: months, eq: eq, split: sSplit };
  }
  function tiles(m) {
    var A = m.A, q = m.q, t = [], done = q.accts.filter(function (a) { return a.out !== 0; });
    var passed = q.accts.filter(function (a) { return a.out === 1; }), failed = q.accts.filter(function (a) { return a.out === -1; });
    var last = q.accts[q.accts.length - 1], n = m.ymd.length;
    var failDays = failed.map(function (a) { return dlab(m.ymd[a.to], true); });
    var fails = !failed.length ? 'none' : failDays.slice(0, 3).join(', ') + (failed.length > 3 ? ' and ' + (failed.length - 3) + ' more' : '');
    function T(h, v, s, c) { t.push('<div class="pa-tile' + (c ? ' ' + c : '') + '"><span>' + h + '</span><b>' + v + '</b><small>' + s + '</small></div>'); }
    if (S.neweval) {
      T('Evals passed', passed.length, '+' + usd(A.pt) + ' before the floor', 'g');
      T('Evals failed', failed.length, fails, failed.length ? 'r' : '');
      T('Pass rate, back to back', done.length ? pct(100 * passed.length / done.length) : '\u2013', passed.length + ' of ' + done.length + ' finished' + (last.out === 0 ? '; 1 still going' : ''));
      var tp = passed.map(function (a) { return a.to - a.from + 1; });
      T('Sessions to pass', tp.length ? String(Math.round(median(tp) * 10) / 10) : '\u2013', tp.length ? 'median; fastest ' + Math.min.apply(0, tp) + ', slowest ' + Math.max.apply(0, tp) : 'none passed');
      T(last.out === 0 ? 'The eval going now' : 'The last eval', last.out === 0 ? usd(A.size + q.bal[n - 1]) : (last.out === 1 ? 'passed' : 'failed'),
        last.out === 0 ? 'eval ' + last.no + ' from ' + dlab(m.ymd[last.from]) + '; floor ' + usd(A.size + q.floor[n - 1]) : 'on ' + dlab(m.ymd[last.to]));
    } else {
      var got = q.accts.filter(function (a) { return a.reached >= 0; });
      T('Accounts failed', failed.length, fails, failed.length ? 'r' : '');
      T('Reached +' + k(A.pt), got.length + ' of ' + q.accts.length, 'accounts that got there', 'g');
      var tr = got.map(function (a) { return a.reached - a.from + 1; });
      T('Sessions to +' + k(A.pt), tr.length ? String(Math.round(median(tr) * 10) / 10) : '\u2013', tr.length ? 'median; fastest ' + Math.min.apply(0, tr) + ', slowest ' + Math.max.apply(0, tr) : 'none got there');
      T('Kept in the last account', sgn(last.out === -1 ? q.floor[n - 1] : q.bal[n - 1]), 'account ' + last.no + ' from ' + dlab(m.ymd[last.from]));
    }
    var ok = m.st.filter(function (x) { return x !== null; }), sp = ok.filter(function (x) { return x === 1; }).length, sf = ok.filter(function (x) { return x === -1; }).length;
    T('Any start day', ok.length ? pct(100 * sp / ok.length) + ' pass' : '\u2013', ok.length ? pct(100 * sf / ok.length) + ' fail, ' + pct(100 * (ok.length - sp - sf) / ok.length) + ' neither; ' + ok.length + ' start days' : 'no start day here');
    T('Max drawdown', m.ud.max < 0 ? sgn(m.ud.max) : '$0', m.ud.at >= 0 ? dlab(m.ymd[m.ud.at], true) + '; the day\u2019s low included' : 'none', 'r');
    $('.pa-tiles').innerHTML = t.join('');
  }

  function svgIn(host, w, h) { host.innerHTML = ''; return el('svg', { viewBox: '0 0 ' + w + ' ' + h, width: w, height: h, role: 'img', 'aria-hidden': 'true', 'class': 'pa-svg' }, host); }
  function nice(lo, hi, lines) {
    var raw = (hi - lo) / Math.max(1, lines), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    var s = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p, a = Math.floor(lo / s) * s, out = [];
    for (var v = a; v <= hi + 1e-6; v += s) out.push(v);
    return out;
  }
  function draw() {
    if (!D.sets[S.set].days) return;
    var m = model = build(); tiles(m);
    var host = $('.pa-chart'), W = Math.max(300, Math.floor(host.clientWidth)), n = m.ymd.length, narrow = W < 560;
    var PL = narrow ? 50 : 62, PR = narrow ? 10 : 16, PT = 10, H1 = narrow ? 230 : 300, H2 = narrow ? 70 : 84, GAP = 26, H3 = 16, H4 = 26;
    var x = function (i) { return PL + (n <= 1 ? 0 : i * (W - PL - PR) / (n - 1)); };
    var A = m.A, prop = S.view === 'prop', q = m.q;
    var ys = [], i;
    var svg = svgIn($('.pa-main'), W, H1 + PT + 22);
    // y range
    var vals = [];
    if (prop) { for (i = 0; i < n; i++) { vals.push(A.size + q.bal[i], A.size + q.floor[i]); } vals.push(A.size + A.pt); }
    else { for (i = 0; i < n; i++) vals.push(m.eq[i]); vals.push(0); }
    var vmin = Math.min.apply(0, vals), vmax = Math.max.apply(0, vals), pad = (vmax - vmin) * .06 || 100;
    vmin -= pad; vmax += pad;
    var y = function (v) { return PT + (vmax - v) * (H1 - PT) / (vmax - vmin); };
    nice(vmin, vmax, narrow ? 4 : 5).filter(function (v) { return v >= vmin && v <= vmax; }).forEach(function (v) {
      el('line', { x1: PL, x2: W - PR, y1: y(v), y2: y(v), 'class': 'pa-grid' }, svg);
      var t = el('text', { x: PL - 8, y: y(v) + 4, 'class': 'pa-ax', 'text-anchor': 'end' }, svg); t.textContent = prop ? k(v) : (v < 0 ? '\u2212' : '') + usd(v).replace('$', '$');
    });
    // month ticks
    var seenM = '';
    m.ymd.forEach(function (d, j) {
      var mm = d.slice(0, 7); if (mm === seenM) return; seenM = mm;
      var mo = +d.slice(5, 7) - 1, show = !narrow || mo % 2 === 0 || n < 90;
      el('line', { x1: x(j), x2: x(j), y1: PT, y2: H1, 'class': 'pa-mon' }, svg);
      if (show) { var t = el('text', { x: x(j) + 3, y: H1 + 15, 'class': 'pa-ax' }, svg); t.textContent = MON[mo] + (mo === 0 || j === 0 ? ' ' + String(d.slice(2, 4)) : ''); }
    });
    // split marker
    if (m.split > 0 && m.split < n) {
      el('line', { x1: x(m.split), x2: x(m.split), y1: PT, y2: H1, 'class': 'pa-split' }, svg);
      var t1 = el('text', { x: x(m.split) - 5, y: PT + 11, 'class': 'pa-splt', 'text-anchor': 'end' }, svg); t1.textContent = narrow ? 'in' : 'in-sample';
      var t2 = el('text', { x: x(m.split) + 5, y: PT + 11, 'class': 'pa-splt' }, svg); t2.textContent = narrow ? 'out \u00B7 ' + dlab(m.ymd[m.split]) : 'out-of-sample \u00B7 ' + dlab(m.ymd[m.split], true);
    }
    if (prop) {
      var ty = y(A.size + A.pt);
      el('line', { x1: PL, x2: W - PR, y1: ty, y2: ty, 'class': 'pa-target' }, svg);
      var tt = el('text', { x: W - PR - 4, y: ty - 5, 'class': 'pa-tlab', 'text-anchor': 'end' }, svg); tt.textContent = 'Target ' + usd(A.size + A.pt);
      // floor and balance, broken at each new account
      var segs = q.accts, pf = '', pb = '';
      segs.forEach(function (a) {
        var fd = '', bd = '';
        for (var j = a.from; j <= a.to; j++) { fd += (j === a.from ? 'M' : 'L') + x(j).toFixed(1) + ' ' + y(A.size + q.floor[j]).toFixed(1); bd += (j === a.from ? 'M' : 'L') + x(j).toFixed(1) + ' ' + y(A.size + q.bal[j]).toFixed(1); }
        pf += fd; pb += bd;
      });
      el('path', { d: pf, 'class': 'pa-floor' }, svg); el('path', { d: pb, 'class': 'pa-bal' }, svg);
      segs.forEach(function (a) {
        if (a.out === 1) { var cx = x(a.to), cy = y(A.size + q.bal[a.to]); el('circle', { cx: cx, cy: cy, r: 4.5, 'class': 'pa-pass' }, svg); }
        if (a.out === -1) { var fx = x(a.to), fy = y(A.size + q.bal[a.to]), r = 5; el('path', { d: 'M' + (fx - r) + ' ' + (fy - r) + 'L' + (fx + r) + ' ' + (fy + r) + 'M' + (fx + r) + ' ' + (fy - r) + 'L' + (fx - r) + ' ' + (fy + r), 'class': 'pa-fail' }, svg); }
      });
    } else {
      el('line', { x1: PL, x2: W - PR, y1: y(0), y2: y(0), 'class': 'pa-zero' }, svg);
      var d1 = '', d2 = ''; for (i = 0; i < n; i++) { d1 += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(m.eq[i]).toFixed(1); }
      el('path', { d: d1, 'class': 'pa-bal' }, svg);
    }
    var cur = el('line', { x1: 0, x2: 0, y1: PT, y2: H1, 'class': 'pa-cur', visibility: 'hidden' }, svg);

    // under chart: room left (prop) or drawdown (balance)
    var s2 = svgIn($('.pa-room'), W, H2 + 22);
    var lab = $('.pa-roomlab'); lab.textContent = prop ? 'Room left: each day\u2019s low above the floor' : 'Drawdown: how far under the end-of-day high, the day\u2019s low included';
    var series = prop ? q.room : m.ud.u, rmax = Math.max.apply(0, series.map(Math.abs)) || 1, ry;
    if (prop) { ry = function (v) { return 6 + (rmax - v) * (H2 - 10) / rmax; }; } else { ry = function (v) { return 6 + (0 - v) * (H2 - 10) / rmax; }; }
    var base = prop ? ry(0) : ry(0);
    var da = 'M' + x(0) + ' ' + base; for (i = 0; i < n; i++) da += 'L' + x(i).toFixed(1) + ' ' + ry(series[i]).toFixed(1); da += 'L' + x(n - 1) + ' ' + base + 'Z';
    el('path', { d: da, 'class': prop ? 'pa-area' : 'pa-area dd' }, s2);
    var dl = ''; for (i = 0; i < n; i++) dl += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + ry(series[i]).toFixed(1);
    el('path', { d: dl, 'class': prop ? 'pa-roomline' : 'pa-ddline' }, s2);
    if (prop) { el('line', { x1: PL, x2: W - PR, y1: ry(0), y2: ry(0), 'class': 'pa-failline' }, s2); var f = el('text', { x: PL - 8, y: ry(0) + 4, 'class': 'pa-ax pa-fl', 'text-anchor': 'end' }, s2); f.textContent = 'fail'; var tm = el('text', { x: PL - 8, y: 14, 'class': 'pa-ax', 'text-anchor': 'end' }, s2); tm.textContent = usd(rmax); }
    else { el('line', { x1: PL, x2: W - PR, y1: ry(0), y2: ry(0), 'class': 'pa-zero' }, s2); var tm2 = el('text', { x: PL - 8, y: H2 - 2, 'class': 'pa-ax', 'text-anchor': 'end' }, s2); tm2.textContent = sgn(-rmax); }

    // start-day strip
    var s3 = svgIn($('.pa-starts'), W, H3 + 4), cw = Math.max(1, (W - PL - PR) / Math.max(1, n));
    for (i = 0; i < n; i++) { var o = m.st[i]; el('rect', { x: (x(i) - cw / 2).toFixed(1), y: 2, width: Math.max(1, cw - .4).toFixed(1), height: H3, 'class': o === null ? 'pa-s-n' : o === 1 ? 'pa-s-p' : o === -1 ? 'pa-s-f' : 'pa-s-0' }, s3); }
    // monthly strip
    var ks = Object.keys(m.months).sort(), s4 = svgIn($('.pa-months'), W, H4 + 4), mw = (W - PL - PR) / Math.max(1, ks.length);
    ks.forEach(function (mk, j) {
      var v = m.months[mk], r = el('rect', { x: (PL + j * mw + 1).toFixed(1), y: 1, width: Math.max(1, mw - 2).toFixed(1), height: H4, rx: 3, 'class': v >= 0 ? 'pa-m-p' : 'pa-m-f' }, s4);
      var t = el('text', { x: (PL + j * mw + mw / 2).toFixed(1), y: 17, 'text-anchor': 'middle', 'class': 'pa-mt' }, s4); t.textContent = narrow ? (Math.round(Math.abs(v) / 100) / 10).toFixed(1) : sgn(v); if (narrow) t.setAttribute('font-size', '9');
    });
    model.geo = { W: W, PL: PL, PR: PR, x: x, n: n, cur: cur };
    var rl = $('.pa-rowlab'); rl.innerHTML = '<span>Start day</span><i class="p"></i> pass <i class="f"></i> fail <i class="z"></i> neither <span class="pa-rl2">Net by month' + (model.geo.W < 560 ? ' ($K)' : '') + '</span>';
    // legend + rules line
    $('.pa-legend').innerHTML = prop
      ? '<span><i class="ln bal"></i>Account balance</span><span><i class="ln floor"></i>Its floor</span><span><i class="ln tgt"></i>' + k(A.pt) + ' target</span><span><i class="dot p"></i>Passed</span><span><i class="x"></i>Failed</span>'
      : '<span><i class="ln bal"></i>Balance, from $0</span>';
    $('.pa-rules').textContent = S.view === 'prop'
      ? A.id + ' account, ' + usd(A.size) + ': +' + usd(A.pt) + ' target, ' + usd(A.dd) + ' end-of-day trailing floor' + (S.trailing ? ' that keeps trailing.' : ' that stops at ' + usd(A.size) + '.') + ' It fails on a day whose low touches the floor; ' + (S.neweval ? 'a new eval starts the session after a pass or a fail.' : 'after a pass the account trades on; only a fail starts a new one.')
      : 'The balance from $0 on the picked lineup, after costs, with the drawdown under it.';
  }

  // ---------- pointer ----------
  function readout(i) {
    var m = model, g = m.geo, A = m.A, q = m.q, prop = S.view === 'prop', st = m.st[i];
    g.cur.setAttribute('x1', g.x(i)); g.cur.setAttribute('x2', g.x(i)); g.cur.setAttribute('visibility', 'visible');
    var lines = ['<b>' + dparse(m.ymd[i]).toUTCString().slice(0, 3) + ' ' + dlab(m.ymd[i], true) + '</b>', 'Day ' + sgn(m.eod[i]) + ' (low ' + sgn(m.low[i]) + ')'];
    if (prop) lines.push('Account ' + q.no[i] + ': ' + usd(A.size + q.bal[i]) + ', floor ' + usd(A.size + q.floor[i]), 'Room left ' + usd(q.room[i]));
    else lines.push('Balance ' + sgn(m.eq[i]), 'Under the high ' + sgn(m.ud.u[i]));
    lines.push(st === null ? 'Start day: under ' + MINLEFT + ' sessions left' : 'Eval begun this day: ' + (st === 1 ? 'passed' : st === -1 ? 'failed' : 'neither'));
    tip.innerHTML = lines.join('<br>'); tip.hidden = false;
    var host = $('.pa-chart'), tw = tip.offsetWidth, px = g.x(i), left = px + 14; if (left + tw > host.clientWidth - 4) left = px - tw - 14; if (left < 4) left = 4;
    tip.style.left = left + 'px'; tip.style.top = '38px';
  }
  function bindPointer() {
    var host = $('.pa-chart');
    function at(ev) {
      var g = model.geo, r = $('.pa-main').getBoundingClientRect(), cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left, i = Math.round((cx - g.PL) / ((g.W - g.PL - g.PR) / Math.max(1, g.n - 1)));
      if (i < 0 || i >= g.n) return hide(); readout(i);
    }
    function hide() { tip.hidden = true; if (model && model.geo) model.geo.cur.setAttribute('visibility', 'hidden'); }
    host.addEventListener('mousemove', at); host.addEventListener('mouseleave', hide);
    host.addEventListener('touchstart', at, { passive: true }); host.addEventListener('touchmove', at, { passive: true });
  }

  // ---------- controls ----------
  function pressed(sel, attr, val) { [].forEach.call(root.querySelectorAll(sel), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(val))); }); }
  function sync() {
    pressed('[data-view]', 'data-view', S.view); pressed('[data-range]', 'data-range', S.range);
    pressed('[data-new]', 'data-new', S.neweval ? '1' : '0'); pressed('[data-trail]', 'data-trail', S.trailing ? '1' : '0');
    $('.pa-propopts').hidden = S.view !== 'prop';
    $('.pa-acct').value = S.acct; $('.pa-set').value = String(S.set);
  }
  function wire() {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      if (b.hasAttribute('data-view')) S.view = b.getAttribute('data-view');
      else if (b.hasAttribute('data-range')) S.range = b.getAttribute('data-range');
      else if (b.hasAttribute('data-new')) S.neweval = b.getAttribute('data-new') === '1';
      else if (b.hasAttribute('data-trail')) S.trailing = b.getAttribute('data-trail') === '1';
      else return;
      sync(); draw();
    });
    $('.pa-acct').addEventListener('change', function () { S.acct = this.value; sync(); draw(); });
    $('.pa-set').addEventListener('change', function () { pick(+this.value); });
    var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(draw, 120); });
  }

  // ---------- data ----------
  function getJSON(url) { return fetch(url, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function okDays(j) { return j && j.v === 1 && Array.isArray(j.days) && j.days.length > 1; }
  function dayUrl(set) {
    return API + '/v1/days?' + (set.q ? 'm=' + encodeURIComponent(set.q) : 'lineup=' + encodeURIComponent(set.lineup)) + '&from=' + FROM;
  }
  var pending = {};
  function load(i) {   // one request per lineup, kept for the visit (the server caches it too)
    var set = D.sets[i];
    if (set.days) return Promise.resolve(set);
    if (pending[i]) return pending[i];
    return pending[i] = getJSON(dayUrl(set)).catch(function (e) {
      if (!PREVIEW) throw e;
      return getJSON(root.getAttribute('data-preview') || 'preview-prop-days.json').then(function (p) {   // local preview only
        var d = p.sets && p.sets[Math.min(i, p.sets.length - 1)];
        if (!d) throw e; return { v: 1, days: d.days, from: p.from, through: p.through, split: p.split, demo: p.note || 'Demo data (local preview).' };
      });
    }).then(function (j) {
      if (!okDays(j)) throw new Error('shape');
      set.days = j.days; set.from = j.from; set.through = j.through; set.split = j.split || null; set.demo = j.demo || ''; set.data = j.data || '';
      return set;
    }).then(function (x) { delete pending[i]; return x; }, function (e) { delete pending[i]; throw e; });
  }
  function show() {
    var set = D.sets[S.set];
    $('.pa-through').textContent = dlab(set.from, true) + ' to ' + dlab(set.through, true);
    var demo = $('.pa-demo'); demo.hidden = !set.demo; demo.textContent = set.demo || '';
    var f = $('.pa-asof'); if (f) f.textContent = set.demo ? '' : 'Data: the same research backtest the site\u2019s calculators use, ' + dlab(set.from, true) + ' to ' + dlab(set.through, true) + ' (' + set.days.length + ' sessions' + (set.data ? '; data version ' + dlab(set.data, true) : '') + '). Sessions after ' + dlab(set.through, true) + ' are not in it yet, so this is not a record of a live account.';
    sync(); draw();
  }
  function pick(i) {
    S.set = i; sync(); root.classList.add('pa-busy');
    load(i).then(function () { if (S.set === i) { root.classList.remove('pa-busy'); show(); } })
      .catch(function () { root.classList.remove('pa-busy'); if (!D.ready) { root.hidden = true; return; } $('.pa-demo').hidden = false; $('.pa-demo').textContent = 'Could not load that lineup right now. Try again in a minute.'; });
  }

  D = { sets: LINEUPS.map(function (l) { return { id: l.id, name: l.name, q: l.id.slice(2), days: null }; }) };
  var named = getJSON(API + '/v1/health').then(function (h) {   // StratBoard lineups the server holds, if any
    (h && h.lineups || []).forEach(function (id) {
      if (/^[a-z0-9-]{1,40}$/.test(id)) D.sets.unshift({ id: 'l:' + id, name: LINEUP_NAMES[id] || id, lineup: id, days: null });
    });
  }).catch(function () {});
  named.then(function () { return load(0); }).then(function () {
    $('.pa-acct').innerHTML = ACCTS.map(function (a) { return '<option value="' + a.id + '">' + a.id + ' (+' + usd(a.pt) + ', ' + usd(a.dd) + ' floor)</option>'; }).join('');
    $('.pa-set').innerHTML = D.sets.map(function (s, i) { return '<option value="' + i + '">' + s.name + '</option>'; }).join('');
    $('.pa-set').parentNode.hidden = D.sets.length < 2;
    tip = $('.pa-tip'); root.hidden = false; root.classList.add('pa-on'); D.ready = true;
    wire(); bindPointer(); S.set = 0; show();
  }).catch(function () { root.hidden = true; });
})();
