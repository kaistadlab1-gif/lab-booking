{
const $ = id => document.getElementById(id);
const DAY = ['일', '월', '화', '수', '목', '금', '토'];
const COLORS = [['빨강', '#e5484d'], ['주황', '#f76b15'], ['노랑', '#ffc53d'], ['연두', '#a5d63f'], ['초록', '#30a46c'], ['청록', '#0fb5a5'], ['하늘', '#7cd9fa'], ['파랑', '#0090ff'],
  ['남색', '#3a4fc4'], ['보라', '#8e4ec6'], ['연보라', '#c3b1f5'], ['분홍', '#f7a8d0'], ['자주', '#d6409f'], ['갈색', '#a0694a'], ['베이지', '#e6c9a0'], ['회색', '#8b8d98']];
const inClaude = !!window.claude?.use;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/* ---------- 날짜 (기기의 현지 시각 기준) ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sunday = d => plus(d, -d.getDay());

/* ---------- 상태 ---------- */
let store, base = sunday(new Date()), shownToday = iso(new Date());
let myId, members, bookings, stopWeek;   // undefined = 아직 못 받음
const pending = new Map();               // 저장 중인 칸: 키 → 표시할 사람(null = 비움)
const me = () => (myId && members?.[myId]) || null;
const ready = () => myId !== undefined && members && bookings;
const ownerOf = k => {
  const id = pending.has(k) ? pending.get(k) : bookings?.[k];
  return id && members?.[id] ? id : null;
};

/* ---------- 색 ---------- */
const lum = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
};
const safe = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#8b8d98';
const textOn = c => (lum(c) + .05) / .0562 > 1.05 / (lum(c) + .05) ? '#101418' : '#ffffff';
const tint = (el, c) => { c = safe(c); el.style.setProperty('--c', c); el.style.setProperty('--t', textOn(c)); };

/* ---------- 표 ---------- */
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const heads = [], cells = [];
const buildBoard = () => {
  document.title = $('title').textContent = TITLE;
  const corner = el('th', 'corner', '도구'); corner.scope = 'col'; $('days').append(corner);
  for (let c = 0; c < 7; c++) {
    const th = el('th'); th.scope = 'col';
    th.append(el('span', '', DAY[c]), el('b')); heads.push(th); $('days').append(th);
  }
  TOOLS.forEach((name, i) => {
    const tr = el('tr'), th = el('th', '', name); th.scope = 'row'; tr.append(th);
    for (let c = 0; c < 7; c++) {
      const td = el('td'), b = el('button'); b.type = 'button'; b.dataset.t = i + 1; b.dataset.c = c;
      b.append(el('span')); td.append(b); tr.append(td); cells.push(b);
    }
    $('rows').append(tr);
  });
};
// 가장 긴 단어의 폭(한글 1, 영문·숫자 0.62). 휴대전화에서 영문 이름이 중간에 끊기지 않게 글자 크기를 맞춥니다.
const widest = name => Math.max(1, ...String(name).split(/\s+/).map(w => [...w].reduce((n, ch) => n + (ch.charCodeAt(0) < 256 ? .62 : 1), 0)));
const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const paint = () => {
  const today = iso(new Date()), last = plus(base, 6);
  const md = d => `${d.getMonth() + 1}월 ${d.getDate()}일`;
  const y = base.getFullYear() === last.getFullYear() ? `${base.getFullYear()}년` : `${base.getFullYear()}년–${last.getFullYear()}년`;
  if ($('range').dataset.k !== iso(base)) {
    $('range').dataset.k = iso(base);
    $('range').replaceChildren(el('small', '', y), `${md(base)} – ${md(last)}`);
  }
  $('today').disabled = iso(base) === iso(sunday(new Date()));
  heads.forEach((th, c) => {
    const d = plus(base, c), now = iso(d) === today;
    th.className = `${['sun', '', '', '', '', '', 'sat'][c]}${now ? ' now' : ''}`;
    if (now) th.setAttribute('aria-current', 'date'); else th.removeAttribute('aria-current');
    put(th.lastChild, `${d.getMonth() + 1}/${d.getDate()}`);
  });
  const ok = ready();
  $('board').classList.toggle('loading', !ok);
  for (const b of cells) {
    const d = plus(base, +b.dataset.c), k = `${iso(d)}_${b.dataset.t}`, id = ok ? ownerOf(k) : null, who = id && members[id];
    b.parentNode.className = iso(d) === today ? 'now' : '';
    b.className = who ? `on ${id === myId ? 'mine' : 'other'}${pending.has(k) ? ' wait' : ''}` : '';
    if (who) tint(b, who.color);
    put(b.firstChild, who ? who.name : '');
    if (who) b.firstChild.style.setProperty('--n', widest(who.name));
    const label = `도구 ${TOOLS[b.dataset.t - 1]}, ${md(d)} ${DAY[d.getDay()]}요일, ${who ? (id === myId ? '내 예약, 누르면 취소' : `${who.name} 예약`) : '비어 있음, 누르면 예약'}`;
    if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
  }
  const m = me();
  $('me').hidden = !m;
  if (m) {
    put($('me').lastChild, m.name);
    $('me').firstChild.style.background = safe(m.color);
    $('me').setAttribute('aria-label', `내 정보: ${m.name}`);
    document.documentElement.style.setProperty('--mine', safe(m.color));
  }
};

/* ---------- 알림 ---------- */
let toastTimer;
const toast = (text, action, run) => {
  const [span, btn] = $('toast').children;
  span.textContent = text; btn.hidden = !action; btn.textContent = action || ''; btn.onclick = () => { $('toast').hidden = true; run?.(); };
  $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, action ? 6000 : 3500);
};
const note = text => { $('note').hidden = !text; if (text) put($('note'), text); };
const explain = e => ({
  taken: '방금 다른 사람이 먼저 예약한 칸입니다.',
  offline: '인터넷에 연결되지 않아 저장하지 못했습니다.',
  'bad-code': '맞는 코드가 없습니다. 다시 확인해 주세요.',
}[e?.code] || '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
const fatal = e => {
  console.error(e);
  note(e?.code === 'no-database-url' ? 'config.js의 firebaseConfig에 databaseURL이 없습니다. 설치 안내 4단계를 확인해 주세요.'
    : e?.code === 'signin' ? 'Claude에 로그인한 상태에서만 예약표를 볼 수 있습니다.'
    : /operation-not-allowed|configuration-not-found/.test(e?.code) ? 'Firebase에서 익명 로그인이 꺼져 있습니다. 설치 안내 2단계를 확인해 주세요.'
    : /permission.denied/i.test(`${e?.code} ${e?.message}`) ? 'Firebase 보안 규칙이 적용되지 않았습니다. 설치 안내 3단계를 확인해 주세요.'
    : /network/.test(e?.code) ? '인터넷에 연결되지 않았습니다. 연결한 뒤 다시 열어 주세요.'
    : '예약표를 불러오지 못했습니다. 페이지를 다시 열어 주세요.');
};

/* ---------- 예약과 취소 ---------- */
const setCell = async (date, t, on) => {
  const k = `${date}_${t}`;
  if (pending.has(k)) return;
  pending.set(k, on ? myId : null); paint();
  try {
    await (on ? store.book(date, t) : store.cancel(date, t));
    if (!on) toast('예약을 취소했습니다.', '되돌리기', () => setCell(date, t, true));
  } catch (e) { toast(explain(e)); }
  pending.delete(k); paint();
};
const tap = b => {
  if (!ready()) return;
  if (!me()) return openJoin();
  const date = iso(plus(base, +b.dataset.c)), t = +b.dataset.t, id = ownerOf(`${date}_${t}`);
  if (id && id !== myId) return toast(`${members[id].name} 님이 예약한 칸입니다.`);
  setCell(date, t, !id);
};

/* ---------- 주 이동 ---------- */
const showWeek = d => {
  base = sunday(d);
  if (store) {
    bookings = undefined; stopWeek?.();
    stopWeek = store.watchWeek(iso(base), iso(plus(base, 6)), x => { bookings = x; paint(); });
  }
  paint();
};

/* ---------- 이름과 색 고르기 ---------- */
const picker = (box, start) => {
  let value = start;
  const taken = Object.fromEntries(Object.entries(members || {}).filter(([id]) => id !== myId).map(([, m]) => [safe(m.color).toLowerCase(), m.name]));
  const wrap = el('label', '', '직접 고르기'), input = el('input'); input.type = 'color'; input.id = `${box.id}-custom`; wrap.append(input);
  const buttons = COLORS.map(([name, c]) => {
    const b = el('button'); b.type = 'button'; tint(b, c);
    b.disabled = c in taken; b.title = c in taken ? `${taken[c]} 님이 쓰는 색` : name; b.setAttribute('aria-label', b.title);
    b.onclick = () => { value = c; show(); };
    return b;
  });
  const show = () => {
    COLORS.forEach(([, c], i) => { buttons[i].setAttribute('aria-pressed', c === value); buttons[i].textContent = c === value ? '✓' : ''; });
    const custom = !!value && !COLORS.some(([, c]) => c === value);
    wrap.classList.toggle('sel', custom);
    if (custom) tint(wrap, value); else { wrap.style.setProperty('--c', 'var(--bg)'); wrap.style.setProperty('--t', 'var(--ink)'); }
    input.value = value || '#8b8d98';
  };
  input.oninput = () => { value = input.value.toLowerCase(); show(); };
  if (!value) value = COLORS.find(([, c]) => !(c in taken))?.[1] || null;
  box.replaceChildren(...buttons, wrap); show();
  return () => value;
};
const check = (name, color) => {
  if (!name) return '이름을 입력해 주세요.';
  if (!color) return '색을 골라 주세요.';
  const same = Object.entries(members).some(([id, m]) => id !== myId && m.name === name);
  if (same) return store.link ? '이미 등록된 이름입니다. 본인이면 아래에서 연결 코드로 이어서 쓰고, 다른 사람이면 구분되는 이름을 써 주세요.' : '이미 등록된 이름입니다. 구분되는 이름을 써 주세요.';
  return '';
};
const submit = (form, err, work) => {
  form.onsubmit = async ev => {
    ev.preventDefault(); err.textContent = '';
    const btn = form.querySelector('.main'); btn.disabled = true;
    try { await work(); } catch (e) { err.textContent = e.say || explain(e); if (!e.say && !e.code) console.error(e); }
    btn.disabled = false;
  };
};
const say = text => Object.assign(new Error(text), { say: text });
let joinColor, profileColor;
const openJoin = () => {
  if ($('join').open || $('link').open) return;
  const kept = window.claude?.hot?.data;
  if (kept?.name && !$('join-name').value) $('join-name').value = kept.name;
  joinColor = picker($('join-colors'), kept?.color);
  $('to-link').hidden = !store.link;
  $('join').showModal();
};
submit($('join-form'), $('join-err'), async () => {
  const name = $('join-name').value.trim(), color = joinColor(), bad = check(name, color);
  if (bad) throw say(bad);
  await store.register({ name, color });
  $('join').close();
  if (store.code) toast('등록했습니다. 다른 기기에서도 쓰려면 연결 코드가 필요합니다.', '코드 보기', openProfile);
});
submit($('link-form'), $('link-err'), async () => { await store.link($('link-code').value); $('link').close(); });
submit($('profile-form'), $('profile-err'), async () => {
  const name = $('profile-name').value.trim(), color = profileColor(), bad = check(name, color);
  if (bad) throw say(bad);
  await store.updateMe({ name, color });
  $('profile').close();
});
const showCode = () => {
  const c = store.code && `${store.code.slice(0, 4)}-${store.code.slice(4)}`;
  document.querySelectorAll('.mycode').forEach(b => { b.textContent = c || ''; });
  $('profile-code').hidden = $('how-code').hidden = !c;
};
const openProfile = () => {
  const m = me(); if (!m) return;
  $('profile-name').value = m.name; $('profile-err').textContent = '';
  profileColor = picker($('profile-colors'), safe(m.color).toLowerCase());
  showCode(); $('profile').showModal();
};

/* ---------- 휴대전화 앱으로 설치 ---------- */
let installEvent;
const ua = navigator.userAgent, kakao = /KAKAOTALK/i.test(ua);
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const setupInstall = () => {
  if (inClaude || standalone) return;
  $('install').hidden = false;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
  addEventListener('appinstalled', () => { $('install').hidden = true; });
  $('how-kakao').hidden = !kakao; $('how-ios').hidden = kakao || !ios; $('how-etc').hidden = kakao || ios;
  $('how-open').href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`;
  $('install').onclick = async () => {
    if (installEvent) { const e = installEvent; installEvent = null; return e.prompt(); }
    showCode(); $('how').showModal();
  };
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(console.error);
};

/* ---------- 연결 ---------- */
$('rows').onclick = e => { const b = e.target.closest('button'); if (b) tap(b); };
$('prev').onclick = () => showWeek(plus(base, -7));
$('next').onclick = () => showWeek(plus(base, 7));
$('today').onclick = () => showWeek(new Date());
$('me').onclick = openProfile;
$('profile-close').onclick = () => $('profile').close();
$('how-close').onclick = () => $('how').close();
$('to-link').onclick = () => { $('join').close(); $('link-err').textContent = ''; $('link').showModal(); };
$('link-back').onclick = () => { $('link').close(); openJoin(); };
for (const id of ['join', 'link']) $(id).addEventListener('cancel', e => e.preventDefault());
document.querySelectorAll('.copy').forEach(b => {
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.previousElementSibling.textContent); b.textContent = '복사됨'; } catch { b.textContent = '길게 눌러 복사'; }
    setTimeout(() => { b.textContent = '복사'; }, 2000);
  };
});

// 다시 접속하거나 날짜가 바뀌면 항상 그 시점의 주로 돌아갑니다.
let hiddenAt = 0;
const refreshDay = away => {
  const now = iso(new Date());
  if (now !== shownToday || away) { shownToday = now; showWeek(new Date()); }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  refreshDay(hiddenAt && Date.now() - hiddenAt > 5 * 60e3 && iso(base) !== iso(sunday(new Date())));
});
setInterval(() => { if (!document.hidden) refreshDay(false); }, 60e3);
window.claude?.hot?.snapshot?.(() => ($('join').open ? { name: $('join-name').value, color: joinColor?.() } : {}));

const settle = () => {
  paint();
  if (myId === undefined || !members) return;
  if (!me()) openJoin(); else for (const id of ['join', 'link']) if ($(id).open) $(id).close();
};
const boot = async () => {
  buildBoard(); paint(); setupInstall();
  const slow = setTimeout(() => note('연결이 늦어지고 있습니다. 인터넷 연결을 확인해 주세요.'), 10e3);
  let offline;
  try {
    store = await window.openStore();
    if (store.kind === 'claude') $('tip').textContent += ' 이 화면은 Claude 미리보기이며, 여기서 한 예약은 실제 사이트로 옮겨지지 않습니다.';
    if (store.kind === 'local') note('체험 모드입니다. 예약이 이 기기에만 저장되고 다른 사람에게는 보이지 않습니다.');
    const base0 = $('note').hidden ? '' : $('note').textContent;
    await store.start({
      onMe: id => { myId = id; settle(); },
      onMembers: x => { members = x; clearTimeout(slow); note(base0); settle(); },
      onOnline: ok => { clearTimeout(offline); if (ok) { if (members) note(base0); } else offline = setTimeout(() => note('인터넷 연결이 끊겼습니다. 연결되면 자동으로 다시 표시됩니다.'), 4000); },
      onError: e => { clearTimeout(slow); fatal(e); },
    });
    showWeek(new Date());
  } catch (e) { clearTimeout(slow); fatal(e); }
};
boot();
}
