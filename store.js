// 저장소 선택: Firebase(실제 운영) → Claude 미리보기 → 이 기기에만 저장(체험)
// 모든 저장소는 같은 함수를 제공합니다.
//   start({onMe, onMembers, onOnline, onError})
//   watchWeek(시작일, 종료일, 콜백) → 해제 함수
//   register, updateMe, link, code, book, cancel
{
const fail = code => Object.assign(new Error(code), { code });

// 설정 전 체험용: localStorage
const localStore = () => {
  const K = 'lab-booking-demo';
  const read = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  let d = { me: null, members: {}, bookings: {}, ...read() }, h, week;
  const save = () => { try { localStorage.setItem(K, JSON.stringify(d)); } catch {} h.onMembers(d.members); h.onMe(d.me); week?.(); };
  return {
    kind: 'local',
    async start(handlers) { h = handlers; h.onOnline(true); h.onMe(d.me); h.onMembers(d.members); },
    watchWeek(a, b, cb) {
      week = () => cb(Object.fromEntries(Object.entries(d.bookings).filter(([k]) => k.slice(0, 10) >= a && k.slice(0, 10) <= b)));
      week(); return () => { week = null; };
    },
    async register(p) { d.me = 'me'; d.members.me = p; save(); },
    async updateMe(p) { d.members[d.me] = p; save(); },
    async book(date, t) { d.bookings[`${date}_${t}`] = d.me; save(); },
    async cancel(date, t) { delete d.bookings[`${date}_${t}`]; save(); },
  };
};

// Claude 아티팩트로 열었을 때
const claudeStore = () => {
  let db, uid, h;
  const tab = Math.random().toString(36).slice(2);
  const slot = (date, t) => db.doc(`bookings/${date}_${t}`);
  // 빈 칸을 두 사람이 동시에 누르는 경우를 막기 위해 잠깐 잠근 뒤 확인하고 씁니다.
  const locked = async (ref, work) => {
    const got = await ref.acquire({ holder: `${uid}.${tab}`, ttlMs: 4000 });
    if (!got.acquired) throw fail('taken');
    const s = await ref.get();
    return work(s.exists ? s.data().by : undefined);
  };
  return {
    kind: 'claude',
    async start(handlers) {
      h = handlers;
      const [d, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      db = d; uid = await user?.id();
      if (!db || !uid) throw fail('signin');
      h.onOnline(true);
      h.onMe(uid);
      db.collection('members').onSnapshot(s => {
        if (s.metadata.fromCache && s.empty) return;
        h.onMembers(Object.fromEntries(s.docs.map(x => [x.id, x.data()])));
      }, e => h.onError(e));
    },
    watchWeek(a, b, cb) {
      return db.collection('bookings').where('date', '>=', a).where('date', '<=', b)
        .onSnapshot(s => {
          if (s.metadata.fromCache && s.empty) return;
          cb(Object.fromEntries(s.docs.filter(x => x.data().by).map(x => [x.id, x.data().by])));
        }, e => h.onError(e));
    },
    register: p => db.doc(`members/${uid}`).set(p),
    updateMe: p => db.doc(`members/${uid}`).set(p),
    book: (date, t) => locked(slot(date, t), by => {
      if (by && by !== uid) throw fail('taken');
      return slot(date, t).set({ date, tool: t, by: uid });
    }),
    cancel: async (date, t) => {
      const s = await slot(date, t).get();
      if (s.exists && s.data().by === uid) await slot(date, t).delete();
    },
  };
};

window.openStore = async () => {
  if (typeof firebaseConfig !== 'undefined' && firebaseConfig.apiKey) {
    if (!firebaseConfig.databaseURL) throw fail('no-database-url');
    const { firebaseStore } = await import('./firebase-store.js');
    return firebaseStore(firebaseConfig);
  }
  return window.claude?.use ? claudeStore() : localStore();
};
}
