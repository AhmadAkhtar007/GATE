{
  const $ = (id) => document.getElementById(id),
    root = document.documentElement;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
  const fmt = (n) => n.toLocaleString('en-US');
  const short = (n) =>
    n >= 1e6
      ? (n / 1e6).toFixed(2).replace(/0$/, '') + 'M'
      : n >= 1e4
        ? Math.round(n / 1e3) + 'K'
        : n >= 1e3
          ? (n / 1e3).toFixed(1).replace('.0', '') + 'K'
          : String(n);
  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const icon = (n) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="24" height="24" fill="${ICONS[n][0]}"/>${ICONS[n][1]}</svg>`;
  const masked = (k) => TYPES[k.type].prefix + '····' + k.end;
  const tag = (k) => `<span class="tag ${k.type === 'live' ? 'live' : ''}">${TYPES[k.type].tag}</span>`;
  const clock = (m) => {
    const h = 13 + Math.floor((30 + m) / 60),
      x = (30 + m) % 60;
    return `${h - 12}:${String(x).padStart(2, '0')} PM`;
  };
  const BANDS = [
    'over 2 s',
    '1 to 2 s',
    '500 ms to 1 s',
    '250 to 500 ms',
    '100 to 250 ms',
    '50 to 100 ms',
    'under 50 ms',
  ];

  /* colour ramp, level 0 to 10 */
  const RAMP = [
    '1f2324',
    '254540',
    '265b4e',
    '26806c',
    '25a287',
    '2ecdaa',
    '50dabb',
    '69e7cb',
    '88f0d9',
    'b8fbec',
    'f4fffd',
  ].map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const ramp = (l) => {
    const a = Math.min(9, Math.floor(l)),
      f = l - a;
    return `rgb(${RAMP[a].map((v, i) => Math.round(v + (RAMP[a + 1][i] - v) * f))})`;
  };
  const LV = [0, 25, 70, 170, 290, 420, 560, 640, 730, 830, 960];

  /* fill in what each key does not spell out: heat levels, sparkline, requests */
  function prepare(k) {
    if (k.rows) return k;
    const r = rng(k.seed || 3),
      live = k.today > 0;
    if (k.heat)
      k.rows = k.heat.map((s) =>
        [...s].map((c) => {
          const l = (c.charCodeAt() - 65) / 4;
          return l === 10 ? 10 : l;
        }),
      );
    else {
      const mid = k.p50 > 100 ? 4 : 5;
      k.rows = BANDS.map((_, b) =>
        Array.from({ length: 45 }, (_, m) => {
          if (!live || (k.sparse && m % 9 > 3)) return 0;
          const burst = k.burst && m % k.burst === 4,
            d = Math.abs(b - mid);
          let l =
            d === 0
              ? 4.6 + r() * 1.8
              : d === 1
                ? b > mid
                  ? 1.7 + r() * 0.7
                  : 2.6 + r() * 1
                : d === 2 && r() > 0.8
                  ? 1 + r() * 0.6
                  : 0;
          if (burst) l = b >= 2 && b <= 4 ? 7 + r() * 2 : l * 0.5;
          else if (k.burst) l *= 0.5;
          return l < 0.7 ? 0 : l;
        }),
      );
    }
    k.lim429 = k.lim429 || {};
    const raw = k.rows.map((row) =>
      row.map((l) => {
        const a = Math.min(9, Math.floor(l));
        return LV[a] + (LV[a + 1] - LV[a]) * (l - a);
      }),
    );
    const last =
      raw.reduce((s, row) => s + row[44], 0) ||
      Math.max(...raw[0].map((_, m) => raw.reduce((s, row) => s + row[m], 0))) ||
      1;
    const peak = Math.max(...raw[0].map((_, m) => raw.reduce((s, row) => s + row[m], 0))) || 1;
    const scale = Math.min(k.used / last, k.limit / peak);
    k.counts = raw.map((row, b) =>
      row.map((v, m) => Math.round(v * scale * (v ? 0.97 + 0.06 * rng(b * 97 + m)() : 1))),
    );
    k.over = Array.from({ length: 45 }, (_, m) => (k.lim429[m] ? Math.round(k.lim429[m] * 420) : 0));
    k.bars =
      k.bars ||
      Array.from({ length: 44 }, (_, i) =>
        live ? (k.sparse && i % 7 > 3 ? 3 : 8 + Math.round(r() * 14)) : 2,
      );
    k.reqs = live
      ? Array.from({ length: 48 }, (_, i) => {
          const w = r(),
            c =
              k.callers.find((c, j) => w * 100 < k.callers.slice(0, j + 1).reduce((s, x) => s + x[2], 0)) ||
              k.callers[0];
          const allowed = PATHS.filter((p) => k.type !== 'read' || p[0] === 'GET'),
            p =
              i === 0 && k.type !== 'read'
                ? PATHS[0]
                : i === 1
                  ? PATHS[1]
                  : allowed[Math.floor(r() * allowed.length)];
          const bad = i > 3 && r() < 0.1,
            sec = 58 * 60 + 41 - Math.round(i * (k.today > 5e5 ? 1.4 : 7) + r()) - 44 * 60,
            t = 14 * 3600 + sec;
          return {
            key: k,
            m: p[0],
            path: p[1],
            st: bad ? [400, 401, 404][Math.floor(r() * 3)] : p[2],
            ms: Math.max(18, Math.round(k.p50 * (0.6 + r() * 0.9))),
            who: c[0],
            t,
            id:
              'req_demo_' +
              Math.floor(r() * 1e6)
                .toString(36)
                .padStart(4, '0'),
          };
        })
      : [];
    return k;
  }
  const time = (t) => {
    const h = Math.floor(t / 3600),
      m = Math.floor(t / 60) % 60,
      s = t % 60;
    return `${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} PM`;
  };

  const S = {
    sel: 'prod',
    tab: 'keys',
    ws: 'Tidewater',
    view: 'angle',
    q: '',
    logs: { key: '', m: '', st: '', q: '' },
    open: '',
  };
  try {
    const v = localStorage.getItem('gate-view');
    if (v === 'flat' || v === 'angle') S.view = v;
  } catch {}
  const isAngle = () => root.classList.contains('angle');
  const mine = () => KEYS.filter((k) => k.ws === S.ws);
  const cur = () => prepare(KEYS.find((k) => k.id === S.sel));

  /* ---------- side list and top bar ---------- */
  const TABS = ['keys', 'webhooks', 'logs', 'usage', 'docs'];
  function drawTabs() {
    $('tabs').innerHTML = TABS.map(
      (t) =>
        `<button type="button" id="tab-${t}" data-tab="${t}" ${t === S.tab ? 'aria-current="page"' : ''}>${t[0].toUpperCase() + t.slice(1)}</button>`,
    ).join('');
  }
  function drawKeys() {
    const list = mine().filter((k) =>
      (k.name + masked(k) + TYPES[k.type].tag).toLowerCase().includes(S.q.toLowerCase()),
    );
    $('count').textContent = mine().length;
    $('keys').innerHTML =
      list
        .map((k) => {
          prepare(k);
          return `<button type="button" class="key" id="key-${k.id}" data-key="${k.id}" aria-pressed="${k.id === S.sel}"><b>${esc(k.name)}</b>${tag(k)}<code>${masked(k)}</code><small>${short(k.today)} today</small><span class="spark" aria-hidden="true">${k.bars.map((h) => `<i style="height:${h}px"></i>`).join('')}</span></button>`;
        })
        .join('') || '<p class="none">No key matches that.</p>';
  }
  function drawWs() {
    $('wsName').textContent = S.ws;
    $('wsMenu').innerHTML = [...new Set(KEYS.map((k) => k.ws))]
      .map(
        (w) =>
          `<button type="button" role="menuitemradio" aria-checked="${w === S.ws}" data-ws="${esc(w)}">${esc(w)}</button>`,
      )
      .join('');
  }
  const wsOpen = (on) => {
    $('wsMenu').hidden = !on;
    $('wsBtn').setAttribute('aria-expanded', on);
  };

  /* ---------- main column ---------- */
  const FACES = {
    'Nathan Cole': ['#7d93a3', '#e6b797', '#2c221d', '#22282d'],
    'Priya Raman': ['#8c7a9c', '#b9805c', '#1c1514', '#3c6a62'],
    'Jonas Beck': ['#8a9a86', '#efc6a6', '#a97838', '#2f3c56'],
    'Mei Tanaka': ['#a58a83', '#f0cdb0', '#17171a', '#6b3a48'],
    You: ['#3f6b60', '#d9a888', '#2a2220', '#16211e'],
  };
  const face = (n) => {
    const f = FACES[n] || FACES.You;
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="${f[0]}"/><path d="M4 25c0-5 3.5-7 8-7s8 2 8 7z" fill="${f[3]}"/><path d="M10 14h4v5a2 2 0 0 1-4 0z" fill="${f[1]}"/><ellipse cx="12" cy="11" rx="4.2" ry="5.2" fill="${f[1]}"/><path d="M7.3 11C6.5 5.5 9 3.8 12.3 3.8s5.4 2 4.4 7.2c-.5-2-1-3.3-2-3.8-2 .8-4.6.4-5.8.3-.9.9-1.3 2-1.6 3.5z" fill="${f[2]}"/></svg>`;
  };
  const row = (q) =>
    `<button type="button" class="req" data-req="${q.id}"><span class="verb ${q.m === 'POST' ? 'p' : ''}">${q.m}</span><code>${q.path}</code><span class="st ${q.st > 399 ? 'bad' : ''}">${q.st}</span><span>${q.ms} ms</span><span class="c">${esc(q.who)}</span><span class="t">${time(q.t)}</span></button>`;

  function heat(k) {
    const cells =
      k.rows
        .map((r, b) =>
          r
            .map(
              (l, m) =>
                `<i data-b="${b}" data-m="${m}" style="--c:${l ? ramp(l) : 'rgba(255,255,255,.052)'}"></i>`,
            )
            .join(''),
        )
        .join('') +
      k.over
        .map(
          (n, m) =>
            `<i data-b="7" data-m="${m}" style="--c:${n ? `rgba(255,111,145,${k.lim429[m]})` : 'rgba(255,255,255,.032)'}"></i>`,
        )
        .join('');
    const x = (m) => `calc(51px + (100% - 51px)*${(m + 0.5) / 45})`;
    return `<div class="heat" id="heat" tabindex="0" role="group" aria-label="Latency heatmap, 1:30 PM to 2:15 PM. Use the arrow keys to read each square." aria-describedby="heatRead">
    ${k.deploy ? `<div class="flag" style="left:${x(k.deploy + 0.05)}">${icon('rocket')}Deploy at 1:57 PM</div><div class="dash" style="left:${x(k.deploy - 0.05)}"></div>` : ''}
    <div class="yl" aria-hidden="true">${['2 s', '1 s', '500', '250', '100', '50 ms'].map((t, i) => `<span style="top:${53.5 + 24 * i}px">${t}</span>`).join('')}<span class="r" style="top:206px">429s</span></div>
    <div class="cells" id="cells" aria-hidden="true">${cells}</div>
    <div class="xl" aria-hidden="true"><span style="left:1px">1:30 PM</span><span style="left:34.3%;transform:translateX(-50%)">1:45</span><span style="left:67.7%;transform:translateX(-50%)">2:00</span><span style="right:0">2:15</span></div>
    <div class="tip" id="tip" aria-hidden="true" hidden></div><p class="sr" id="heatRead" aria-live="polite"></p></div>`;
  }
  function keysView() {
    const k = cur(),
      n = Math.min(59, Math.floor((k.used / k.limit) * 60));
    return `<div class="head"><h2>${esc(k.name)}</h2>${tag(k)}<div class="by">${face(k.by)}<span>Created by ${esc(k.by)}</span><button type="button" class="ghost" id="rotate">Rotate</button></div></div>
  <section class="panel hero" aria-label="Traffic"><canvas class="silk" id="silk" aria-hidden="true"></canvas>
    <div><div class="stat"><div><p>Requests today</p><strong class="big">${short(k.today)}</strong></div><div class="lat"><span>p50 <b>${k.p50 ? k.p50 + ' ms' : 'none yet'}</b></span><span>p99 <b>${k.p99 ? k.p99 + ' ms' : 'none yet'}</b></span><span>Errors <b>${k.err}%</b></span></div></div>${heat(k)}</div>
    <div class="right"><div class="hd"><h3>Rate limit</h3><span>per minute</span></div>
      <p class="rate"><strong class="big">${fmt(k.used)}</strong> of ${fmt(k.limit)}</p>
      <div class="gauge" role="img" aria-label="${fmt(k.used)} of ${fmt(k.limit)} requests per minute used">${Array.from({ length: 60 }, (_, i) => `<i class="${i < n ? 'f' : i === n ? 'n' : ''}"></i>`).join('')}</div>
      <p class="hit ${k.hit ? '' : 'ok'}">${k.hit ? 'Hit the limit at ' + k.hit : 'Under the limit all day'}</p><hr>
      <div class="hd"><h3>Callers</h3><span>today</span></div>
      <div class="callers">${k.callers.map((c) => `<div class="who">${icon(c[1])}<span>${esc(c[0])}</span><em><i style="width:${c[2]}%"></i></em><output>${c[2]}%</output></div>`).join('') || '<p class="dim" style="padding-top:8px">No one has used this key yet.</p>'}</div></div>
  </section>
  <div class="low"><section class="rows"><div class="lh"><h3>Latest requests</h3><button type="button" class="link" id="openLogs">Open logs<svg class="i" viewBox="0 0 14 14"><path d="M8.5 2.5h3v3M11.5 2.5 7 7M6 3H3.5v7.5H11V8"/></svg></button></div>${k.reqs.slice(0, 7).map(row).join('') || '<p class="none">Requests show up here as soon as the key is used.</p>'}</section>
  <section class="scopes"><div class="lh"><h3>Scopes</h3></div>${SCOPES.map((s, i) => `<div class="scope"><code>${s}</code><button type="button" class="sw" role="switch" aria-checked="${!!k.scopes[i]}" aria-label="${s}" data-scope="${i}" ${k.type === 'read' && s.endsWith('write') ? 'disabled' : ''}></button></div>`).join('')}</section></div>`;
  }
  function webhooksView() {
    return `<div class="head"><h2>Webhooks</h2><div class="by solo"><button type="button" class="ghost" id="ping">Send test event</button></div></div>
  <section class="panel pad">${HOOKS.map((h, i) => {
    return `<div class="hook ${h.on ? '' : 'off'}"><div><code>${h.url}</code><span class="dim">${h.events}</span></div><span class="bars" aria-hidden="true">${Array.from({ length: 28 }, (_, b) => `<i class="${!h.ok || (h.ok < 99 && b === 19) ? 'bad' : ''}"></i>`).join('')}</span><span class="pct">${h.on ? h.ok + '%' : 'Off'}</span><button type="button" class="ghost" data-ping="${i}" ${h.on ? '' : 'disabled'}>Test</button><button type="button" class="sw" role="switch" aria-checked="${!!h.on}" aria-label="${h.url}" data-hook="${i}"></button></div>`;
  }).join('')}</section>
  <div class="low" style="grid-template-columns:1fr"><section><div class="lh"><h3>Latest deliveries</h3></div>${DELIV.map((d) => `<div class="req" style="cursor:default"><span class="verb p">POST</span><code>${d[0]}</code><span class="st ${d[1] > 299 ? 'bad' : ''}">${d[1]}</span><span>${d[2]} ms</span><span class="c">${d[3]}</span><span class="t">${d[4]}</span></div>`).join('')}</section></div>`;
  }
  const DELIV = [
    ['payment.succeeded', 200, 118, 'payments', '2:14:39 PM'],
    ['payment.succeeded', 200, 96, 'payments', '2:14:36 PM'],
    ['refund.created', 200, 143, 'refunds', '2:14:02 PM'],
    ['key.rate_limited', 200, 204, 'alerts', '2:00:41 PM'],
    ['key.rate_limited', 503, 812, 'alerts', '2:00:11 PM'],
  ];
  function logsRows() {
    const f = S.logs,
      all = mine()
        .map(prepare)
        .flatMap((k) => k.reqs)
        .filter(
          (q) =>
            (!f.key || q.key.id === f.key) &&
            (!f.m || q.m === f.m) &&
            (!f.st || (f.st === 'bad') === q.st > 399) &&
            (!f.q || (q.path + q.who + q.id).toLowerCase().includes(f.q.toLowerCase())),
        )
        .sort((a, b) => b.t - a.t);
    return (
      `<p class="dim" style="margin-bottom:4px">${all.length} request${all.length === 1 ? '' : 's'}</p>` +
      all
        .slice(0, 60)
        .map(
          (q) =>
            row(q) +
            (S.open === q.id
              ? `<div class="detail">${esc(JSON.stringify({ id: q.id, key: masked(q.key), method: q.m, path: q.path, status: q.st, duration_ms: q.ms, caller: q.who, ...(q.st > 399 ? { error: { 400: 'invalid_request', 401: 'scope_missing', 404: 'not_found' }[q.st] } : {}) }, null, 2))}</div>`
              : ''),
        )
        .join('')
    );
  }
  const opt = (v, t, c) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(t)}</option>`;
  function logsView() {
    const f = S.logs;
    return `<div class="head"><h2>Logs</h2></div><section class="panel pad"><div class="filters"><input type="search" id="lq" placeholder="Path, caller or request" aria-label="Search logs" value="${esc(f.q)}"><select id="lk" aria-label="Key">${opt('', 'All keys', f.key)}${mine()
      .map((k) => opt(k.id, k.name, f.key))
      .join(
        '',
      )}</select><select id="lm" aria-label="Method">${opt('', 'Any method', f.m)}${opt('GET', 'GET', f.m)}${opt('POST', 'POST', f.m)}</select><select id="ls" aria-label="Status">${opt('', 'Any status', f.st)}${opt('ok', 'Succeeded', f.st)}${opt('bad', 'Failed', f.st)}</select></div><div id="logRows">${logsRows()}</div></section>`;
  }
  function usageView() {
    const ks = mine(),
      total = ks.reduce((s, k) => s + k.today, 0),
      r = rng(S.ws.length * 9);
    const days = Array.from({ length: 30 }, (_, i) =>
        i === 29
          ? total
          : Math.round(total * (1.02 + r() * 0.34) * (i % 7 > 4 ? 0.62 : 1) * (0.8 + i * 0.008)),
      ),
      max = Math.max(...days),
      top = Math.max(...ks.map((k) => k.today), 1);
    return `<div class="head"><h2>Usage</h2></div><section class="panel pad"><div class="sum"><div><p id="uLabel">Today so far</p><strong class="big" id="uVal">${short(total)}</strong></div><div><p>Last 30 days</p><strong class="big">${short(days.reduce((a, b) => a + b))}</strong></div></div>
  <div class="chart" id="uChart">${days.map((d, i) => `<button type="button" class="${i === 29 ? 'now' : ''}" data-day="${i}" data-n="${d}" aria-label="${i === 29 ? 'Today' : 29 - i + ' days ago'}: ${fmt(d)} requests"><i style="height:${(d / max) * 100}%"></i></button>`).join('')}</div><div class="axis"><span>29 days ago</span><span>Today</span></div></section>
  <div class="low" style="grid-template-columns:1fr"><section><div class="lh"><h3>By key, today</h3></div>${[
    ...ks,
  ]
    .sort((a, b) => b.today - a.today)
    .map(
      (k) =>
        `<button type="button" class="share" data-goto="${k.id}"><span>${esc(k.name)}</span><em><i style="width:${(k.today / top) * 100}%"></i></em><output>${short(k.today)}</output></button>`,
    )
    .join('')}</section></div>`;
  }
  function docsView() {
    const k = cur(),
      steps = [
        [
          'Send your key with each request',
          `These samples use ${esc(k.name)}. The key stays masked, so paste your own in its place.`,
          `curl https://api.gate.example/v1/payments \\\n  -H "Authorization: Bearer ${masked(k)}"`,
        ],
        [
          'Create a payment',
          'Amounts are in cents. The answer comes back with status 201.',
          `curl https://api.gate.example/v1/payments \\\n  -H "Authorization: Bearer ${masked(k)}" \\\n  -d amount=4200 \\\n  -d currency=usd`,
        ],
        [
          'Slow down on a 429',
          `This key allows ${fmt(k.limit)} requests a minute. Past that, wait for the time in Retry-After.`,
          `if (res.status === 429) {\n  const wait = Number(res.headers.get("Retry-After"));\n  await new Promise(r => setTimeout(r, wait * 1000));\n}`,
        ],
      ];
    return `<div class="head"><h2>Docs</h2></div><section class="panel pad">${steps.map((s, i) => `<div class="step"><h3>${s[0]}</h3><p>${s[1]}</p><div class="codebox"><pre class="code">${esc(s[2])}</pre><button type="button" class="ghost" data-copy="${i}">Copy</button></div></div>`).join('')}</section>`;
  }
  const VIEWS = { keys: keysView, webhooks: webhooksView, logs: logsView, usage: usageView, docs: docsView };
  function draw() {
    $('main').innerHTML = VIEWS[S.tab]();
    if (S.tab === 'keys') silk($('silk'));
    if (isAngle()) clampPan();
  }
  function all() {
    drawTabs();
    drawWs();
    drawKeys();
    draw();
  }
  function go(tab) {
    S.tab = tab;
    drawTabs();
    draw();
    if (isAngle()) pan(0);
    else if (innerWidth <= 860) scrollTo(0, 0);
  }
  function pick(id) {
    S.sel = id;
    S.open = '';
    document.querySelectorAll('.key').forEach((e) => e.setAttribute('aria-pressed', e.dataset.key === id));
    if (S.tab === 'logs') S.logs.key = id;
    else if (S.tab !== 'docs') {
      S.tab = 'keys';
      drawTabs();
    }
    draw();
  }

  /* ---------- heatmap reading ---------- */
  let at = null;
  function read(b, m) {
    const k = cur(),
      n = b === 7 ? k.over[m] : k.counts[b][m],
      cells = $('cells').children;
    $('cells').querySelector('.on')?.classList.remove('on');
    const el = cells[b * 45 + m];
    el.classList.add('on');
    at = [b, m];
    const tip = $('tip'),
      what = b === 7 ? `${fmt(n)} turned away (429)` : `${fmt(n)} request${n === 1 ? '' : 's'}`,
      sub = `${clock(m)}, ${b === 7 ? 'over the rate limit' : BANDS[b]}`;
    tip.innerHTML = `<b>${what}</b>${sub}`;
    tip.hidden = false;
    $('heatRead').textContent = `${what}, ${sub}`;
    const box = $('heat').clientWidth,
      x = el.offsetLeft + el.offsetWidth / 2,
      w = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(box - w, x - w / 2)) + 'px';
    tip.style.top =
      (el.offsetTop > 62 ? el.offsetTop - tip.offsetHeight - 8 : el.offsetTop + el.offsetHeight + 8) + 'px';
  }
  function unread() {
    at = null;
    const t = $('tip');
    if (t) {
      t.hidden = true;
      $('cells').querySelector('.on')?.classList.remove('on');
    }
  }
  const main = $('main');
  main.addEventListener('pointermove', (e) => {
    const d = e.target.closest('.cells i')?.dataset;
    if (d) read(+d.b, +d.m);
    else if (at && e.pointerType === 'mouse' && !e.target.closest('.cells')) unread();
  });
  main.addEventListener('pointerdown', (e) => {
    const d = e.target.closest('.cells i')?.dataset;
    if (d) read(+d.b, +d.m);
    else if (at) unread();
  });
  main.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') unread();
  });
  main.addEventListener('focusout', (e) => {
    if (e.target.id === 'heat') unread();
  });
  main.addEventListener('keydown', (e) => {
    if (e.target.id !== 'heat') return;
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (e.key === 'Escape') unread();
    if (!d) return;
    e.preventDefault();
    const [b, m] = at || [3, 29];
    read(Math.max(0, Math.min(7, b + d[0])), Math.max(0, Math.min(44, m + d[1])));
  });

  /* ---------- actions ---------- */
  let toastT;
  const toast = (t) => {
    const e = $('toast');
    e.textContent = t;
    e.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => e.classList.remove('show'), 2600);
  };
  const hex4 = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(2)), (b) => b.toString(16).padStart(2, '0')).join('');
  main.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset,
      k = cur();
    if (t.id === 'openLogs') {
      S.logs = { key: S.sel, m: '', st: '', q: '' };
      S.open = '';
      go('logs');
    } else if (t.id === 'rotate') askRotate(k);
    else if (d.scope) {
      const i = +d.scope;
      k.scopes[i] = k.scopes[i] ? 0 : 1;
      t.setAttribute('aria-checked', !!k.scopes[i]);
      toast(`${SCOPES[i]} is ${k.scopes[i] ? 'on' : 'off'} for ${k.name}`);
    } else if (d.hook) {
      const h = HOOKS[+d.hook];
      h.on = h.on ? 0 : 1;
      if (h.on && !h.ok) h.ok = 100;
      draw();
      $('main').querySelector(`[data-hook="${d.hook}"]`).focus({ preventScroll: true });
    } else if (d.ping || t.id === 'ping') {
      const h = HOOKS[+(d.ping || 0)];
      DELIV.unshift([
        'test.event',
        200,
        90 + Math.floor(Math.random() * 60),
        h.url.split('/')[1],
        'Just now',
      ]);
      DELIV.length = Math.min(DELIV.length, 7);
      draw();
      toast('Demo event added. Nothing was sent.');
    } else if (d.req) {
      if (S.tab === 'keys') {
        S.logs = { key: S.sel, m: '', st: '', q: '' };
        S.open = d.req;
        go('logs');
      } else {
        S.open = S.open === d.req ? '' : d.req;
        $('logRows').innerHTML = logsRows();
        $('logRows').querySelector(`[data-req="${d.req}"]`)?.focus({ preventScroll: true });
      }
    } else if (d.goto) {
      S.tab = 'keys';
      drawTabs();
      pick(d.goto);
    } else if (d.copy)
      navigator.clipboard
        .writeText(t.previousElementSibling.textContent)
        .then(() => {
          t.textContent = 'Copied';
          setTimeout(() => (t.textContent = 'Copy'), 1400);
        })
        .catch(() => toast('Copying is blocked here. Select the text instead.'));
  });
  main.addEventListener('input', (e) => {
    const f = { lq: 'q', lk: 'key', lm: 'm', ls: 'st' }[e.target.id];
    if (f) {
      S.logs[f] = e.target.value;
      $('logRows').innerHTML = logsRows();
    }
  });
  const day = (e) => {
    const b = e.target.closest?.('[data-day]');
    if (b) {
      $('uLabel').textContent =
        b.dataset.day === '29'
          ? 'Today so far'
          : 29 - b.dataset.day + ' day' + (b.dataset.day === '28' ? '' : 's') + ' ago';
      $('uVal').textContent = short(+b.dataset.n);
    }
  };
  for (const ev of ['pointerover', 'focusin', 'click']) main.addEventListener(ev, day);

  $('keys').addEventListener('click', (e) => {
    const b = e.target.closest('.key');
    if (b) pick(b.dataset.key);
  });
  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) {
      const t = b.dataset.tab;
      go(t);
      $('tab-' + t).focus({ preventScroll: true });
    }
  });
  $('find').addEventListener('input', (e) => {
    S.q = e.target.value;
    drawKeys();
  });
  $('wsBtn').addEventListener('click', () => {
    const o = $('wsMenu').hidden;
    wsOpen(o);
    if (o) $('wsMenu').querySelector('[aria-checked=true]').focus({ preventScroll: true });
  });
  $('wsMenu').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    S.ws = b.dataset.ws;
    S.sel = mine()[0].id;
    S.logs.key = '';
    S.q = $('find').value = '';
    wsOpen(false);
    all();
    $('wsBtn').focus({ preventScroll: true });
  });
  $('wsMenu').addEventListener('keydown', (e) => {
    const b = [...$('wsMenu').children],
      i = b.indexOf(document.activeElement),
      d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d) {
      e.preventDefault();
      b[(i + d + b.length) % b.length].focus({ preventScroll: true });
    }
  });
  addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.ws')) wsOpen(false);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('wsMenu').hidden) {
      wsOpen(false);
      $('wsBtn').focus({ preventScroll: true });
    }
    if (e.key === '/' && !/INPUT|SELECT/.test(document.activeElement.tagName) && !dlg.open) {
      e.preventDefault();
      $('find').focus();
    }
  });

  /* ---------- dialogs ---------- */
  const dlg = $('dlg');
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
  $('newKey').addEventListener('click', () => {
    dlg.innerHTML = `<form><h2 id="dlgTitle">New key</h2><p>This is a demo, so no real key is made.</p><label class="field"><span>Name</span><input id="nkName" maxlength="28" placeholder="Billing worker" autocomplete="off" required></label>
  <div class="field"><span>Type</span><div class="pick" role="radiogroup" aria-label="Type">${Object.entries(
    TYPES,
  )
    .map(
      ([v, t], i) =>
        `<label><input type="radio" name="nkType" value="${v}" ${i ? '' : 'checked'}>${t.tag}</label>`,
    )
    .join('')}</div></div>
  <div class="acts"><button type="button" data-close>Cancel</button><button class="go">Create key</button></div></form>`;
    dlg.showModal();
    $('nkName').focus();
  });
  dlg.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('nkName').value.trim();
    if (!name) return $('nkName').focus();
    const type = dlg.querySelector('[name=nkType]:checked').value,
      id = 'new' + Date.now();
    KEYS.push(
      prepare({
        id,
        ws: S.ws,
        name,
        type,
        end: hex4(),
        today: 0,
        p50: 0,
        p99: 0,
        err: 0,
        by: 'You',
        used: 0,
        limit: 600,
        callers: [],
        scopes: type === 'read' ? [0, 1, 1, 0, 0, 0] : [1, 1, 0, 0, 0, 0],
      }),
    );
    S.q = $('find').value = '';
    S.tab = 'keys';
    S.sel = id;
    all();
    dlg.innerHTML = `<h2 id="dlgTitle">${esc(name)} is ready</h2><p>It is selected in your list. It is a made-up key that opens nothing.</p><code class="fake">${masked(cur())}</code><div class="acts"><button type="button" class="go" data-close>Done</button></div>`;
    dlg.querySelector('.go').focus();
    $('key-' + id).scrollIntoView({ block: 'nearest', inline: 'center' });
    resetScroll();
  });
  function askRotate(k) {
    dlg.innerHTML = `<h2 id="dlgTitle">Rotate ${esc(k.name)}?</h2><p>The key ending in ${k.end} is swapped for a new one. In this demo only the last four characters change.</p><div class="acts"><button type="button" data-close>Cancel</button><button type="button" class="go" id="doRotate">Rotate key</button></div>`;
    dlg.showModal();
    $('doRotate').onclick = () => {
      k.end = hex4();
      dlg.close();
      drawKeys();
      toast(`${k.name} now ends in ${k.end}`);
    };
  }

  /* ---------- flowing light in the panel ---------- */
  let stopSilk;
  function silk(cv) {
    stopSilk?.();
    const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) {
      cv.style.background = 'radial-gradient(60% 60% at 100% 95%,rgba(28,100,83,.8),transparent)';
      return;
    }
    cv.width = 832;
    cv.height = 382;
    gl.viewport(0, 0, 832, 382);
    const sh = (t, s) => {
        const o = gl.createShader(t);
        gl.shaderSource(o, s);
        gl.compileShader(o);
        gl.attachShader(p, o);
      },
      p = gl.createProgram();
    sh(
      gl.VERTEX_SHADER,
      'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}',
    );
    sh(gl.FRAGMENT_SHADER, SILK);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(p, 0, 'a');
    gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
    const T = gl.getUniformLocation(p, 't'),
      N = gl.getUniformLocation(p, 'n'),
      still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let id,
      prev = 0;
    const frame = (now) => {
      if (now - prev > 48) {
        prev = now;
        gl.uniform1f(T, now / 1000);
        gl.uniform1f(N, innerWidth <= 860 ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (!still) id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    stopSilk = () => {
      cancelAnimationFrame(id);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      stopSilk = null;
    };
  }
  const SILK = `precision highp float;varying vec2 v;uniform float t,n;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float o(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*o(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.;a*=.5;}return s;}
void main(){vec2 q=v*vec2(2.18,1.);
 if(n>.5)q=vec2(.9+v.x*1.28,v.y*1.);
 q.y+=.16*sin(q.x*2.1+.6)+q.x*.17;
 float s=t*.035;
 vec2 w=vec2(f(q*vec2(1.3,2.6)+s),f(q*vec2(1.1,2.2)+vec2(5.2,1.3)-s*.7));
 float a=f(vec2(q.x*1.15+w.x*1.1,q.y*8.+w.y*4.2)+vec2(s,-s*.6)),b=f(vec2(q.x*2.2-w.y,q.y*15.+w.x*5.)+9.);
 float g=smoothstep(.33,.66,a*.78+b*.24);
 float e=n>.5?v.y*1.25-.42+v.x*.2:smoothstep(1.32,1.68,v.x+.94*v.y+(w.x-.5)*.22);
 e=n>.5?smoothstep(.2,.95,e):e;
 float k=e*(.26+.86*g);
 vec3 c=mix(vec3(.07,.33,.27),vec3(.19,.40,.35),smoothstep(.3,1.,g*e)*smoothstep(.78,1.,v.x));
 float al=clamp(k,0.,.92);gl_FragColor=vec4(c*al,al);}`;

  /* ---------- angled camera ----------
   C maps a point on the flat app (CSS px) to a 2576 x 1403 px frame, as a
   projective matrix. place() scales that frame to fit the window. */
  const C = [
    0.88523025, -0.25042165, 154.1036, -0.27778169, 1.6718386, 122.41109, -0.00042422774, -7.7794006e-5, 1,
  ];
  const PW = 2576,
    PH = 1403,
    Z = 2;
  let ty = 0;
  const mul = (a, b) =>
    [0, 1, 2].flatMap((r) =>
      [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]),
    );
  const css = (m) =>
    `matrix3d(${[m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, m[8]].map((v) => +v.toFixed(9)).join()})`;
  function lens() {
    const s = Math.min(innerWidth / PW, innerHeight / PH);
    return { s, x: (innerWidth - PW * s) / 2, y: (innerHeight - PH * s) / 2 };
  }
  function place() {
    const { s, x, y } = lens(),
      M = mul(mul([s, 0, x, 0, s, y, 0, 0, 1], C), [1 / Z, 0, -25, 0, 1 / Z, -29 - ty, 0, 0, 1]);
    $('win').style.transform = css(M.map((v) => v / M[8]));
    $('glow').style.transform = `translate(${x}px,${y}px) scale(${s})`;
    $('dof').style.setProperty('--k', s * 1.6);
  }
  const maxPan = () => Math.max(0, $('app').scrollHeight - 560);
  function pan(v) {
    ty = Math.max(-150, Math.min(maxPan(), v));
    place();
  }
  const clampPan = () => pan(ty);
  const resetScroll = () => {
    if (isAngle()) {
      $('app').scrollTop = 0;
      $('win').scrollTop = 0;
      scrollTo(0, 0);
    }
  };
  function setView(v, save) {
    S.view = v;
    const angle = v === 'angle' && matchMedia('(min-width:1000px) and (min-height:480px)').matches;
    root.classList.toggle('angle', angle);
    root.classList.toggle('flat', !angle);
    document
      .querySelectorAll('[data-view]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === v));
    if (angle) pan(ty);
    else {
      $('win').style.transform = $('glow').style.transform = '';
    }
    if (save)
      try {
        localStorage.setItem('gate-view', v);
      } catch {}
  }
  $('views').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) {
      ty = 0;
      setView(b.dataset.view, true);
    }
  });
  addEventListener('resize', () => setView(S.view));
  const angled = () => isAngle() && !dlg.open;
  addEventListener(
    'wheel',
    (e) => {
      if (angled()) pan(ty + e.deltaY * (e.deltaMode ? 16 : 1) * 0.5);
    },
    { passive: true },
  );
  let drag = null;
  addEventListener(
    'touchstart',
    (e) => {
      drag = angled() ? e.touches[0].clientY + ty : null;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      if (drag !== null) pan(drag - e.touches[0].clientY);
    },
    { passive: true },
  );
  /* bring a control reached with the keyboard into view */
  addEventListener('focusin', (e) => {
    if (!angled() || !$('win').contains(e.target) || !e.target.matches(':focus-visible')) return;
    resetScroll();
    for (let i = 0; i < 60; i++) {
      const r = e.target.getBoundingClientRect();
      if (r.top < 0 && ty > -150) pan(ty - 20);
      else if (r.bottom > innerHeight && r.top > 40 && ty < maxPan()) pan(ty + 20);
      else break;
    }
  });
  /* the left side is out of focus; pointing at it pulls it sharp */
  $('app').addEventListener('pointermove', (e) =>
    root.classList.toggle('focus', !!e.target.closest('.side,.top')),
  );
  document.addEventListener('pointerleave', () => root.classList.remove('focus'));
  addEventListener('focusin', (e) => {
    if (e.target.closest('.side,.top') && e.target.matches(':focus-visible')) root.classList.add('focus');
    else root.classList.remove('focus');
  });

  setView(S.view);
  all();
}
