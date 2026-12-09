/* غِراس رجب — منطق التطبيق
 * جميع البيانات تُحفظ محليًا في localStorage داخل هذا المتصفح فقط.
 */
(function () {
  'use strict';
  const C = window.GHIRAS_CONTENT;
  const CFG = window.GHIRAS_CONFIG || {};
  let visits = null;
  const KEY = 'ghiras-rajab-v1';
  const H_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  const WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const DHIKR_COLORS = { istighfar: '#1f6b4f', salawat: '#c89b3c', hawqala: '#6b7d3a' };

  /* ================= التخزين ================= */
  let memoryFallback = null;
  const store = {
    ok: true,
    get() { try { return localStorage.getItem(KEY); } catch (e) { this.ok = false; return memoryFallback; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch (e) { this.ok = false; memoryFallback = v; } }
  };

  function defaultReminders() {
    return [
      { id: 'mon-fast', icon: '🌙', title: 'غدًا الاثنين', body: 'تذكّر صيام النافلة إن استطعت.', time: '20:00', days: [0], enabled: true },
      { id: 'thu-fast', icon: '🌙', title: 'غدًا الخميس', body: 'تذكّر صيام النافلة إن استطعت.', time: '20:00', days: [3], enabled: true },
      { id: 'wed-dua', icon: '🤲', title: 'وقت للدعاء', body: 'خصّص وقتًا للدعاء لأهلك وأقاربك ولكل مريض ومهموم.', time: '15:30', days: [3], enabled: true, hint: 'بعد العصر — اضبط الوقت حسب وقت صلاة العصر في بلدك' },
      { id: 'quran', icon: '📖', title: 'وردك من القرآن', body: 'حان وقت جزء اليوم من «رحلتي مع القرآن».', time: '08:00', days: [0, 1, 2, 3, 4, 5, 6], enabled: true },
      { id: 'adhkar', icon: '📿', title: 'غِراس الذكر', body: 'الاستغفار والصلاة على النبي ﷺ والحوقلة.', time: '17:00', days: [0, 1, 2, 3, 4, 5, 6], enabled: true },
      { id: 'qiyam', icon: '✨', title: 'خلوة مع الله', body: 'تذكير بقيام الليل ولو بركعتين.', time: '22:30', days: [0, 1, 2, 3, 4, 5, 6], enabled: true },
      { id: 'iftar-dua', icon: '🤲', title: 'دعاء قبل الإفطار', body: 'تذكير بالدعاء قبل أذان المغرب.', time: '17:15', days: [0, 1, 2, 3, 4, 5, 6], enabled: false, hint: 'في رمضان فقط — اضبطه قبل المغرب بقليل' }
    ];
  }
  function defaultState() {
    return {
      version: 1, created: Date.now(), seed: Math.floor(Math.random() * 1000),
      settings: { tz: 'Asia/Amman', autoStart: true, rajabStart: null, monthLength: null, nightEndHour: 5 },
      days: {}, juz: {}, qiyam: {}, habits: [], favorites: [],
      // إضافات شعبان ورمضان (الإصدار 2) — مفاتيح جديدة فقط، دون تغيير مفاتيح رجب
      khatmas: [], duaBook: [], ramadanGoals: [], taraweeh: {}, seen: {}, letter: null,
      reminders: defaultReminders(), notifLog: [], fired: {}, unread: 0
    };
  }
  function load() {
    const raw = store.get();
    const base = defaultState();
    if (!raw) return base;
    try {
      const s = JSON.parse(raw);
      const merged = Object.assign(base, s);
      merged.settings = Object.assign(defaultState().settings, s.settings || {});
      // دمج التذكيرات: إضافة أي تذكير أساسي جديد دون المساس بإعدادات المستخدم
      const have = new Set((s.reminders || []).map(r => r.id));
      merged.reminders = (s.reminders || []).concat(defaultReminders().filter(r => !have.has(r.id)));
      return merged;
    } catch (e) { return base; }
  }
  let state = load();
  let preview = null, fakeToday = null; // وضع المعاينة
  function save() { if (preview) return; state.updated = Date.now(); store.set(JSON.stringify(state)); }

  /* ================= التاريخ ================= */
  const tz = () => (state.settings.tz === 'device' ? undefined : state.settings.tz);
  const pad = n => String(n).padStart(2, '0');
  function todayKey() {
    if (fakeToday) return fakeToday;
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  }
  function nowHM() {
    try {
      const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
      return { h: +p.find(x => x.type === 'hour').value, m: +p.find(x => x.type === 'minute').value };
    } catch (e) { const d = new Date(); return { h: d.getHours(), m: d.getMinutes() }; }
  }
  const kd = k => new Date(k + 'T12:00:00Z');
  const addDays = (k, n) => { const d = kd(k); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const diff = (a, b) => Math.round((kd(a) - kd(b)) / 864e5);
  const wday = k => kd(k).getUTCDay();
  const dayName = k => WD[wday(k)];
  function gregStr(k, short) {
    try {
      return new Intl.DateTimeFormat('ar-JO-u-nu-latn', short ? { day: 'numeric', month: 'long', timeZone: 'UTC' } : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(kd(k)) + (short ? '' : ' م');
    } catch (e) { return k; }
  }
  let uqFmt = null;
  function umalqura(k) {
    try {
      uqFmt = uqFmt || new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
      const p = uqFmt.formatToParts(kd(k));
      const g = t => parseInt((p.find(x => x.type === t) || {}).value, 10);
      return { d: g('day'), m: g('month'), y: g('year') || g('relatedYear') };
    } catch (e) { return null; }
  }
  function detectRajab(fromKey) {
    for (let i = -59; i < 420; i++) {
      const k = addDays(fromKey, i); const p = umalqura(k);
      if (p && p.m === 7 && p.d === 1) {
        const p30 = umalqura(addDays(k, 29));
        return { start: k, year: p.y, L: p30 && p30.m === 7 ? 30 : 29 };
      }
    }
    // احتياط إن لم يدعم المتصفح التقويم الهجري
    return { start: fromKey, year: null, L: 30 };
  }
  let rajabCache = null;
  function rajabInfo() {
    if (preview && preview.rajab) return preview.rajab;
    if (rajabCache) return rajabCache;
    const s = state.settings;
    const auto = detectRajab(todayKey());
    let start = auto.start, L = auto.L, year = auto.year;
    // التاريخ الرسمي المعتمد من صاحبة التطبيق (config.js) يتقدّم على الحساب التقديري
    const off = CFG.rajabStart && /^\d{4}-\d{2}-\d{2}$/.test(CFG.rajabStart) ? CFG.rajabStart : null;
    if (!s.autoStart && s.rajabStart) start = s.rajabStart;
    else if (off && diff(todayKey(), off) < 90 && diff(off, auto.start) <= 3 && diff(off, auto.start) >= -3) { start = off; if (CFG.rajabLength === 29 || CFG.rajabLength === 30) L = CFG.rajabLength; }
    if (start !== auto.start) { const p = umalqura(addDays(start, 10)); if (p) year = p.y; }
    if (s.monthLength === 29 || s.monthLength === 30) L = s.monthLength;
    // فرق الإزاحة بين الحساب (أم القرى) وبداية الشهر المعتمدة لدى المستخدم
    let shift = 0;
    for (let i = -6; i <= 6; i++) { const p = umalqura(addDays(start, i)); if (p && p.m === 7 && p.d === 1) { shift = -i; break; } }
    rajabCache = { start, L, year, shift, end: addDays(start, L - 1), shaabanEnd: addDays(start, L + 29) };
    return rajabCache;
  }
  function rajabDay(k) { const r = rajabInfo(); const n = diff(k, r.start) + 1; return { n, inRajab: n >= 1 && n <= r.L, before: n < 1, after: n > r.L }; }
  function hijri(k) {
    const r = rajabInfo(); const off = diff(k, r.start);
    if (off >= 0 && off < r.L) return { d: off + 1, m: 7, y: r.year };
    // الشهر السابق لرجب (جمادى الآخرة): يُحسب طوله من بدايته التقديرية حتى بداية رجب المعتمدة
    if (off < 0 && off >= -30) {
      let p6 = null;
      for (let i = 1; i <= 36; i++) { const q = umalqura(addDays(r.start, -i)); if (q && q.m === 6 && q.d === 1) { p6 = addDays(r.start, -i); break; } }
      if (p6) { const len = Math.min(30, Math.max(29, diff(r.start, p6))); if (-off <= len) return { d: len + off + 1, m: 6, y: r.year }; }
    }
    // شعبان: يُحسب من نهاية رجب المعتمدة
    const ram = ramadanInfo(); const rs = ram ? ram.start : null;
    if (rs && k >= rs && diff(k, rs) < 30) return { d: diff(k, rs) + 1, m: 9, y: r.year };
    if (off >= r.L && off < r.L + 30 && (!rs || k < rs)) return { d: off - r.L + 1, m: 8, y: r.year };
    const p = umalqura(addDays(k, -r.shift));
    return p || null;
  }
  function hijriStr(k, noYear) { const h = hijri(k); if (!h) return ''; return h.d + ' ' + H_MONTHS[h.m - 1] + (noYear || !h.y ? '' : ' ' + h.y + ' هـ'); }

  /* ================= رمضان ================= */
  function ramadanInfo() {
    const tk = todayKey(); const st = state.settings;
    let start = null, manual = false;
    if (st.ramadanStart && diff(tk, st.ramadanStart) < 30) { start = st.ramadanStart; manual = true; }
    if (!start) {
      const cr = CFG.ramadanStart && /^\d{4}-\d{2}-\d{2}$/.test(CFG.ramadanStart) && diff(tk, CFG.ramadanStart) < 30 ? CFG.ramadanStart : null;
      if (cr) start = cr;
      else for (let i = -29; i < 420; i++) {
        const k = addDays(tk, i); const p = umalqura(k);
        if (p && p.m === 9 && p.d === 1) { start = k; break; }
      }
    }
    if (!start) return null;
    const days = diff(start, tk);
    return { start, manual, days, inRamadan: days <= 0 && days > -30, dayOf: 1 - days };
  }
  function ramadanPhrase() {
    const list = C.ramadan.phrases; const tk = todayKey();
    const cur = state.ramadanPhrase;
    if (cur && cur.date === tk && list[cur.i]) return list[cur.i];
    let used = (state.ramadanUsed || []).filter(i => i < list.length);
    let pool = list.map((_, i) => i).filter(i => !used.includes(i));
    if (!pool.length) { used = []; pool = list.map((_, i) => i).filter(i => !cur || i !== cur.i); }
    const i = pool[Math.floor(Math.random() * pool.length)];
    used.push(i); state.ramadanUsed = used; state.ramadanPhrase = { date: tk, i }; save();
    return list[i];
  }
  function daysWord(n) { return n === 1 ? 'يومًا واحدًا' : n === 2 ? 'يومان' : (n >= 3 && n <= 10) ? 'أيام' : 'يومًا'; }

  /* ================= أدوات ================= */
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getDay = k => state.days[k] || {};
  const ensureDay = k => (state.days[k] = state.days[k] || {});
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let artN = 0;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } }
  const textBlock = (label, icon, item, green) => item ? `<div class="block ${green ? 'green' : ''}"><div class="block-label">${icon} ${label}</div><p class="sacred sm">${item.text}</p><span class="src">${item.source}</span></div>` : '';

  /* ================= القرآن ================= */
  function planFor(n, L) { if (n < 1 || n > L) return []; if (L === 30 || n < 29) return [n]; return [29, 30]; }
  const plannedDay = (j, L) => (L === 30 ? j : Math.min(j, 29));
  function quranRefDay() { const r = rajabDay(todayKey()); return r.before ? 0 : r.n; }
  function juzStatus(j) {
    const rec = state.juz[j] || {}; const L = rajabInfo().L;
    if (rec.done) return 'done';
    if (rec.missed || plannedDay(j, L) < quranRefDay()) return 'missed';
    if (rec.pct) return 'partial';
    return 'pending';
  }
  function makeupList() {
    const r = rajabInfo(); const list = [];
    for (let j = 1; j <= 30; j++) if (juzStatus(j) === 'missed') list.push(j);
    return list.map((j, i) => ({ j, pct: (state.juz[j] || {}).pct || 0, date: addDays(r.start, r.L + i) }));
  }
  function juzStats() {
    let done = 0, partial = 0; for (let j = 1; j <= 30; j++) { const s = juzStatus(j); if (s === 'done') done++; else if (s === 'partial') partial++; }
    const missed = makeupList().length; return { done, partial, missed, remaining: 30 - done, pct: Math.round(done / 30 * 100) };
  }
  function setJuz(j, patch, key) {
    const cur = state.juz[j] || {};
    if (patch === null) delete state.juz[j];
    else state.juz[j] = Object.assign({}, cur, patch, { date: key || viewKey });
    save();
  }
  function nextUnreadJuz() {
    const m = makeupList(); if (m.length) return m[0].j;
    for (let j = 1; j <= 30; j++) if (juzStatus(j) !== 'done') return j; return null;
  }

  /* ================= غرسة اليوم ================= */
  function usedGhiras(exceptKey) {
    const pd = phaseDay(exceptKey); const from = pd.p === 'rajab' ? addDays(pd.start, -30) : pd.start; const used = new Set();
    Object.keys(state.days).forEach(k => {
      if (k === exceptKey || k < from || k > pd.end) return;
      const g = state.days[k].ghirsa; if (g) { used.add(g.id); (g.skipped || []).forEach(x => used.add(x)); }
    });
    return used;
  }
  function pickGhirsa(k, excludeExtra) {
    const used = usedGhiras(k); (excludeExtra || []).forEach(x => used.add(x));
    let pool = C.ghiras.filter(g => !used.has(g.id));
    if (!pool.length) pool = C.ghiras.filter(g => !(excludeExtra || []).includes(g.id));
    if (!pool.length) pool = C.ghiras;
    return pool[Math.floor(Math.random() * pool.length)].id;
  }
  function getGhirsa(k) {
    const d = ensureDay(k);
    if (!d.ghirsa || !C.ghiras.find(g => g.id === d.ghirsa.id)) { d.ghirsa = { id: pickGhirsa(k), done: false, skipped: [] }; save(); }
    return d.ghirsa;
  }

  /* ================= رسالة إلى قلبك ================= */
  function messageFor(k) { const n = C.messages.length; const i = ((diff(k, '2026-01-01') * 7 + state.seed) % n + n) % n; return C.messages[i]; }

  /* ================= قيام الليل ================= */
  function nightKeyFor(k) {
    if (k !== todayKey()) return k;
    return nowHM().h < (state.settings.nightEndHour || 5) ? addDays(k, -1) : k;
  }

  /* ================= العادات الشخصية ================= */
  function habitDue(h, k) {
    if (h.archived || h.paused) return false;
    if (h.created && k < h.created) return false;
    if (h.freq === 'weekly' || h.freq === 'days') return (h.days || []).includes(wday(k));
    if (h.freq === 'once') { const dk = Object.keys(state.days).find(x => habitDone(h, x)); return !dk || dk === k; }
    return true;
  }
  const habitVal = (h, k) => ((getDay(k).habits || {})[h.id]) || 0;
  const habitDone = (h, k) => h.type === 'count' ? habitVal(h, k) >= (h.target || 1) : habitVal(h, k) >= 1;
  const freqLabel = h => ({ daily: 'يومي', weekly: 'أسبوعي — ' + (h.days || []).map(d => WD[d]).join('، '), days: 'أيام محددة: ' + (h.days || []).map(d => WD[d]).join('، '), once: 'مرة واحدة' }[h.freq] || 'يومي');

  /* ================= المحصلة ================= */
  let summaryRange = null; // rajab | shaban | ramadan | all
  function rangeBounds(rg) { if (rg === 'all') return null; const b = seasonBounds()[rg]; return b ? [b[0], b[1]] : null; }
  function inRange(k) { const rb = rangeBounds(summaryRange || curPhase()); return !rb || (k >= rb[0] && k <= rb[1]); }
  function nightInRange(nk) { const rb = rangeBounds(summaryRange || curPhase()); return !rb || (nk >= addDays(rb[0], -1) && nk <= addDays(rb[1], -1)); }
  function totals() {
    const t = { istighfar: 0, salawat: 0, hawqala: 0, fasts: 0, ghiras: 0, nights: 0, rakaat: 0, habits: {}, activeDays: 0, points: 0,
      steps: 0, rfast: 0, rExcuse: 0, taraNights: 0, taraRakaat: 0, worshipNights: 0, bookPrays: 0, juzRead: 0 };
    Object.keys(state.days).forEach(k => {
      if (!inRange(k)) return; const d = state.days[k]; let any = false;
      if (d.dhikr) C.dhikr.forEach(x => { const v = d.dhikr[x.id] || 0; t[x.id] += v; if (v > 0) { any = true; t.points++; } });
      if (d.fast) { t.fasts++; any = true; t.points++; }
      if (d.ghirsa && d.ghirsa.done) { t.ghiras++; any = true; t.points++; }
      if (d.step && d.step.done) { t.steps++; any = true; t.points++; }
      if (d.rfast === 'done') { t.rfast++; any = true; t.points++; } else if (d.rfast) t.rExcuse++;
      if (d.habits) state.habits.forEach(h => { const v = d.habits[h.id] || 0; if (v > 0) { const o = t.habits[h.id] = t.habits[h.id] || { sum: 0, days: 0, full: 0 }; o.sum += v; o.days++; if (habitDone(h, k)) { o.full++; t.points++; } any = true; } });
      if (any) t.activeDays++;
    });
    const nightsSet = new Set();
    Object.keys(state.qiyam).forEach(nk => { if (nightInRange(nk) && state.qiyam[nk] && state.qiyam[nk].rakaat > 0) { t.nights++; t.rakaat += state.qiyam[nk].rakaat; t.points++; nightsSet.add(nk); } });
    Object.keys(state.taraweeh || {}).forEach(nk => { const v = state.taraweeh[nk]; if (nightInRange(nk) && v && v.rakaat > 0) { t.taraNights++; t.taraRakaat += v.rakaat; t.points++; nightsSet.add(nk); } });
    t.worshipNights = nightsSet.size;
    (state.duaBook || []).forEach(d => Object.keys(d.prayed || {}).forEach(k => { if (inRange(k)) { t.bookPrays++; t.points++; } }));
    Object.values(state.juz).forEach(x => { if (x.done && (!x.date || inRange(x.date))) t.juzRead++; });
    (state.khatmas || []).forEach(km => Object.values(km.juz || {}).forEach(x => { if (x.done && inRange(x.date)) { t.juzRead++; t.points++; } }));
    t.points += juzStats().done;
    return t;
  }
  function gardenPoints() { const prev = summaryRange; summaryRange = 'all'; const p = totals().points; summaryRange = prev; return p; }

  /* ================= الرسوم ================= */
  const ICON = {
    home: '<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z"/>',
    quran: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 7h6M9 10.5h4"/>',
    ghiras: '<path d="M12 21v-8"/><path d="M12 13c-5 0-7-3-7-7 4 0 7 2 7 7z"/><path d="M12 11c0-4 3-7 7-7 0 4-3 7-7 7z"/><path d="M7 21h10"/>',
    summary: '<rect x="4" y="12" width="3.5" height="8" rx="1"/><rect x="10.25" y="6" width="3.5" height="14" rx="1"/><rect x="16.5" y="9" width="3.5" height="11" rx="1"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'
  };
  const svgIcon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function cornerOrn(cls) {
    return `<svg class="corner-orn ${cls}" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="#6b7d3a" stroke-width="2"><path d="M50 6l12 32 32 12-32 12-12 32-12-32-32-12 32-12z"/><circle cx="50" cy="50" r="12"/><rect x="30" y="30" width="40" height="40" transform="rotate(45 50 50)"/></g></svg>`;
  }

  function art(name) {
    const n = ++artN; const A = `a${n}`, G = `g${n}`, O = `o${n}`, D = `d${n}`;
    const defs = `<defs><radialGradient id="${A}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#ecdcaf"/></radialGradient>
      <linearGradient id="${G}" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#7fb08a"/><stop offset=".55" stop-color="#2e7d5b"/><stop offset="1" stop-color="#1a5640"/></linearGradient>
      <linearGradient id="${O}" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#fbe7a8"/><stop offset=".6" stop-color="#d9ae4f"/><stop offset="1" stop-color="#a87b25"/></linearGradient>
      <linearGradient id="${D}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a4a6e"/><stop offset="1" stop-color="#14243a"/></linearGradient></defs>`;
    const bg = `<circle cx="50" cy="50" r="46" fill="url(#${A})"/><circle cx="50" cy="50" r="46" fill="none" stroke="#c89b3c" stroke-opacity=".35"/><ellipse cx="50" cy="86" rx="24" ry="4" fill="#6b5a2b" opacity=".15"/>`;
    const hl = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".35"/>`;
    const shapes = {
      heart: `<path d="M50 80C28 64 20 52 20 40a14 14 0 0 1 30-6 14 14 0 0 1 30 6c0 12-8 24-30 40z" fill="url(#${G})"/>${hl(36, 38, 7, 4)}<path d="M50 30v-8M44 24l6-6 6 6" stroke="url(#${O})" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      hands: `<path d="M48 80c-12 0-22-8-24-22l-3-16c-1-4 5-6 7-2l5 12V30c0-4 6-4 6 0v20h2V26c0-4 6-4 6 0v26z" fill="url(#${G})"/><path d="M52 80c12 0 22-8 24-22l3-16c1-4-5-6-7-2l-5 12V30c0-4-6-4-6 0v20h-2V26c0-4-6-4-6 0v26z" fill="url(#${G})" opacity=".88"/><circle cx="50" cy="16" r="5" fill="url(#${O})"/>${hl(34, 50, 4, 8)}`,
      family: `<circle cx="32" cy="38" r="9" fill="url(#${O})"/><circle cx="68" cy="38" r="9" fill="url(#${O})"/><circle cx="50" cy="50" r="7" fill="url(#${O})"/><path d="M18 78c0-14 6-26 14-26s14 12 14 26z" fill="url(#${G})"/><path d="M54 78c0-14 6-26 14-26s14 12 14 26z" fill="url(#${G})"/><path d="M40 80c0-10 4-18 10-18s10 8 10 18z" fill="#4f9a78"/>${hl(29, 35, 3, 2)}`,
      home: `<path d="M20 48L50 22l30 26v32H20z" fill="url(#${G})"/><path d="M14 50L50 18l36 32" stroke="url(#${O})" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M42 80V64a8 8 0 0 1 16 0v16z" fill="url(#${O})"/><path d="M53 12a6 6 0 1 0 3 11 5 5 0 1 1-3-11z" fill="url(#${O})"/>${hl(32, 56, 5, 8)}`,
      book: `<path d="M50 34C40 26 28 26 16 30v44c12-4 24-4 34 4z" fill="url(#${G})"/><path d="M50 34c10-8 22-8 34-4v44c-12-4-24-4-34 4z" fill="#3b8a66"/><path d="M50 34v44" stroke="url(#${O})" stroke-width="2.5"/><path d="M24 40c7-2 14-2 20 1M24 48c7-2 14-2 20 1M56 41c6-3 13-3 20-1M56 49c6-3 13-3 20-1" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none"/><path d="M50 12l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="url(#${O})"/>`,
      coin: `<ellipse cx="50" cy="70" rx="24" ry="8" fill="#a87b25"/><rect x="26" y="58" width="48" height="12" fill="url(#${O})"/><ellipse cx="50" cy="58" rx="24" ry="8" fill="#f6dc93"/><ellipse cx="50" cy="48" rx="24" ry="8" fill="#a87b25"/><rect x="26" y="38" width="48" height="10" fill="url(#${O})"/><ellipse cx="50" cy="38" rx="24" ry="8" fill="#f8e3a6"/><path d="M50 32c-4 0-7 3-7 6s3 6 7 6a6 6 0 0 1 0-12z" fill="#c89b3c"/><path d="M66 22c0-8 6-12 12-12 0 8-6 12-12 12z" fill="url(#${G})"/>`,
      sun: `<g stroke="url(#${O})" stroke-width="4" stroke-linecap="round"><path d="M50 10v10M50 80v10M10 50h10M80 50h10M22 22l7 7M71 71l7 7M22 78l7-7M71 29l7-7"/></g><circle cx="50" cy="50" r="20" fill="url(#${O})"/>${hl(43, 43, 6, 4)}`,
      moon: `<circle cx="50" cy="50" r="40" fill="url(#${D})"/><path d="M58 22a28 28 0 1 0 14 48 24 24 0 1 1-14-48z" fill="url(#${O})"/><circle cx="30" cy="30" r="2" fill="#fff"/><circle cx="72" cy="40" r="1.6" fill="#fff"/><circle cx="36" cy="70" r="1.4" fill="#fff"/>`,
      handshake: `<path d="M14 50l14-12 14 6 10-6 12 4 22 10-10 14-20 4-18-4z" fill="url(#${G})"/><path d="M40 44l12-6 14 6-8 8c-3 3-8 3-11 0z" fill="url(#${O})"/><path d="M36 64l6 6M44 62l6 6M52 60l5 5" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" stroke-linecap="round"/>${hl(30, 50, 6, 3)}`,
      smile: `${[0, 60, 120, 180, 240, 300].map(a => `<ellipse cx="50" cy="30" rx="10" ry="16" fill="url(#${G})" transform="rotate(${a} 50 50)" opacity=".92"/>`).join('')}<circle cx="50" cy="50" r="12" fill="url(#${O})"/>${hl(46, 46, 4, 3)}`,
      tongue: `<path d="M18 30a10 10 0 0 1 10-10h44a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H44L30 76V64h-2a10 10 0 0 1-10-10z" fill="url(#${G})"/><path d="M38 44c0-8 6-12 14-12 0 8-6 12-14 12z M52 44c0-6 5-9 11-9 0 6-5 9-11 9z" fill="url(#${O})"/>${hl(30, 28, 7, 3)}`,
      leaf: `<path d="M22 78C20 44 44 20 80 20c0 36-24 60-58 58z" fill="url(#${G})"/><path d="M24 76L70 30M40 60l-4-14M50 50l-2-14M58 42l14-2M46 56l16-2" stroke="#fff" stroke-opacity=".5" stroke-width="2.4" fill="none" stroke-linecap="round"/>${hl(52, 34, 10, 4)}`,
      star: `<path d="M50 12l9 22 22-9-9 22 22 9-22 9 9 22-22-9-9 22-9-22-22 9 9-22-22-9 22-9-9-22 22 9z" fill="url(#${O})"/><circle cx="50" cy="56" r="13" fill="url(#${G})"/>${hl(44, 36, 6, 3)}`,
      elder: `<circle cx="36" cy="28" r="9" fill="url(#${O})"/><path d="M24 82l4-28c1-8 6-12 10-12s8 4 9 10l2 30z" fill="url(#${G})"/><path d="M52 44l10 38" stroke="url(#${O})" stroke-width="4" stroke-linecap="round"/><circle cx="68" cy="40" r="7" fill="url(#${O})"/><path d="M60 82l2-20c1-6 4-10 7-10s6 4 7 10l2 20z" fill="#4f9a78"/><path d="M46 52l12-4" stroke="#2e7d5b" stroke-width="4" stroke-linecap="round"/>`
    };
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${defs}${bg}${shapes[name] || shapes.leaf}</svg>`;
  }

  function heroArt() {
    return `<svg class="hero-art" viewBox="0 0 150 170" aria-hidden="true"><defs>
      <linearGradient id="hl1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7a8"/><stop offset="1" stop-color="#c89b3c"/></linearGradient>
      <radialGradient id="hl2" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c8"/><stop offset=".5" stop-color="#ffd76a" stop-opacity=".7"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>
      <path d="M118 10a26 26 0 1 0 14 46 22 22 0 1 1-14-46z" fill="url(#hl1)" opacity=".95"/>
      <g class="sway" style="transform-origin:50px 0"><path d="M50 0v40" stroke="#f1d58c" stroke-width="1.5"/>
        <circle cx="50" cy="78" r="30" fill="url(#hl2)"/>
        <path d="M40 44h20l-4-6H44z" fill="url(#hl1)"/><path d="M38 48h24c4 10 4 34 0 44H38c-4-10-4-34 0-44z" fill="rgba(255,240,190,.25)" stroke="url(#hl1)" stroke-width="2.5"/>
        <path d="M50 48v44M42 52c-2 12-2 24 0 36M58 52c2 12 2 24 0 36" stroke="url(#hl1)" stroke-width="1.5" fill="none"/>
        <path d="M36 92h28l-4 7H40z" fill="url(#hl1)"/><circle cx="50" cy="104" r="3" fill="url(#hl1)"/></g>
      <g class="sway" style="transform-origin:96px 0;animation-delay:-2s"><path d="M96 0v80" stroke="#f1d58c" stroke-width="1.2"/>
        <circle cx="96" cy="104" r="18" fill="url(#hl2)"/>
        <path d="M89 82h14l-3-4h-8z" fill="url(#hl1)"/><path d="M88 85h16c3 7 3 23 0 30H88c-3-7-3-23 0-30z" fill="rgba(255,240,190,.25)" stroke="url(#hl1)" stroke-width="2"/>
        <path d="M86 115h20l-3 5H89z" fill="url(#hl1)"/></g></svg>`;
  }

  function ring(count, target, size, tone) {
    const r = 42, c = 2 * Math.PI * r, p = Math.min(1, count / target);
    const col = count >= target ? '#c89b3c' : (DHIKR_COLORS[tone] || '#1f6b4f');
    return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="#ece4cd" stroke-width="9"/><circle class="ring-fg" cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 50 50)" style="transition:stroke-dashoffset .4s"/></svg>`;
  }

  /* ================= الحديقة ================= */
  function gardenSVG(points, big) {
    const g = Math.min(1, points / 90);
    const scale = 0.5 + 0.5 * Math.pow(g, 0.75);
    const branches = [
      { y: -70, dir: 1, len: 70 }, { y: -92, dir: -1, len: 76 }, { y: -116, dir: 1, len: 64 },
      { y: -136, dir: -1, len: 60 }, { y: -156, dir: 1, len: 50 }, { y: -172, dir: -1, len: 40 }
    ];
    const nb = Math.min(branches.length, Math.floor(points / 7));
    const leafSlots = [];
    // أوراق قمة الجذع أولًا
    const nbPre = Math.min(6, Math.floor(points / 7)); const tTop = -60 - 132 * Math.min(1, nbPre / 6 + (points > 0 ? 0.05 : 0));
    [[0, 0, 0], [-6, 6, -40], [6, 6, 40], [-4, 16, -70], [5, 18, 70]].forEach(s => leafSlots.push({ x: s[0], y: tTop + s[1], r: s[2], b: -1 }));
    branches.forEach((b, bi) => {
      const ex = b.dir * b.len, ey = b.y - b.len * 0.45;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6; const x = ex * t, y = b.y + (ey - b.y) * t - Math.sin(t * Math.PI) * 6;
        const side = i % 2 ? 1 : -1; leafSlots.push({ x, y, r: b.dir * 55 + side * 35 - (side > 0 ? 0 : 20), b: bi });
      }
    });
    const visibleSlots = leafSlots.filter(s => s.b < nb);
    const nLeaves = Math.min(visibleSlots.length, 2 + points);
    const nFlowers = Math.min(nb * 2, Math.floor(points / 5));
    const lanterns = points >= 45 ? (points >= 75 ? 2 : 1) : 0;
    const groundFlowers = Math.min(9, Math.floor(points / 8));
    const trunkTop = -60 - 132 * Math.min(1, nb / 6 + (points > 0 ? 0.05 : 0));
    let leaves = '', flowers = '', br = '';
    branches.slice(0, nb).forEach((b, i) => {
      const ex = b.dir * b.len, ey = b.y - b.len * 0.45;
      br += `<path class="grow-leaf" style="animation-delay:${i * 80}ms" d="M0 ${b.y} Q ${ex * 0.5} ${b.y - 4} ${ex} ${ey}" stroke="url(#gTrunk)" stroke-width="${7 - i * 0.8}" fill="none" stroke-linecap="round"/>`;
    });
    visibleSlots.slice(0, nLeaves).forEach((s, i) => {
      leaves += `<g transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.r})"><path class="grow-leaf" style="animation-delay:${200 + i * 25}ms" d="M0 0C7-4 11-13 0-24C-11-13-7-4 0 0z" fill="url(#${i % 3 ? 'gLeaf' : 'gLeaf2'})"/></g>`;
    });
    for (let i = 0; i < nFlowers; i++) {
      const b = branches[i % nb]; const t = i < nb ? 1 : 0.55; const ex = b.dir * b.len * t, ey = b.y + (-b.len * 0.45) * t - 4;
      flowers += `<g transform="translate(${ex.toFixed(1)} ${ey.toFixed(1)})"><g class="grow-leaf" style="animation-delay:${500 + i * 60}ms">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-5" rx="3.4" ry="5.5" fill="${i % 2 ? '#f6c9d0' : '#fff3d6'}" transform="rotate(${a})"/>`).join('')}<circle r="2.8" fill="#e0a93a"/></g></g>`;
    }
    let lant = '';
    for (let i = 0; i < lanterns; i++) {
      const b = branches[i === 0 ? 1 : 2]; const x = b.dir * b.len * 0.7, y = b.y - b.len * 0.3;
      lant += `<g transform="translate(${x} ${y})"><g class="sway"><path d="M0 0v12" stroke="#c89b3c"/><circle cy="22" r="14" fill="#ffd76a" opacity=".25"/><path d="M-5 12h10l3 4v12l-3 4H-5l-3-4V16z" fill="#f3d488" stroke="#a87b25"/><path d="M-4 32h8l-2 3h-4z" fill="#a87b25"/></g></g>`;
    }
    let gf = '';
    for (let i = 0; i < groundFlowers; i++) {
      const x = 40 + ((i * 97 + 13) % 320), y = 262 + ((i * 37) % 14);
      gf += `<g transform="translate(${x} ${y})"><g class="grow-leaf"><path d="M0 0v-12" stroke="#4f8a4a" stroke-width="2"/>${[0, 90, 180, 270].map(a => `<ellipse cx="0" cy="-15" rx="2.5" ry="4" fill="${i % 2 ? '#f6c9d0' : '#f3d488'}" transform="rotate(${a} 0 -12)"/>`).join('')}</g></g>`;
    }
    return `<svg viewBox="0 0 400 ${big ? 300 : 280}" role="img" aria-label="حديقة غِراسي">
      <defs>
        <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3efe0"/><stop offset="1" stop-color="#fbf5e6"/></linearGradient>
        <linearGradient id="gHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9c48a"/><stop offset="1" stop-color="#6f9a4f"/></linearGradient>
        <linearGradient id="gHill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9dba8"/><stop offset="1" stop-color="#9dbb7a"/></linearGradient>
        <linearGradient id="gTrunk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b4f2a"/><stop offset=".5" stop-color="#9a7444"/><stop offset="1" stop-color="#5a4122"/></linearGradient>
        <linearGradient id="gLeaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9ccf7f"/><stop offset=".6" stop-color="#3f9466"/><stop offset="1" stop-color="#1f6b4f"/></linearGradient>
        <linearGradient id="gLeaf2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c3d98a"/><stop offset="1" stop-color="#6b7d3a"/></linearGradient>
        <radialGradient id="gSun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6d0"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="400" height="300" fill="url(#gSky)"/>
      <circle cx="330" cy="58" r="60" fill="url(#gSun)"/>
      <path d="M338 34a22 22 0 1 0 12 39 19 19 0 1 1-12-39z" fill="#e3bd62"/>
      <path d="M0 230C70 200 140 215 200 228S330 205 400 222V300H0z" fill="url(#gHill2)"/>
      <path d="M0 252C90 236 160 248 220 254S340 240 400 250V300H0z" fill="url(#gHill)"/>
      <ellipse cx="200" cy="262" rx="${40 + 30 * g}" ry="7" fill="#3f5f2a" opacity=".25"/>
      ${gf}
      <g transform="translate(200 262) scale(${scale.toFixed(3)})"><g class="sway">
        <path d="M0 0C-7 -30 6 ${trunkTop * 0.55} 0 ${trunkTop}" stroke="url(#gTrunk)" stroke-width="12" fill="none" stroke-linecap="round"/>
        ${br}${leaves}${flowers}${lant}
      </g></g>
      ${gardenSeasonLayer(curPhase(), points)}
    </svg>`;
  }

  /* ================= مواسم الرحلة: رجب ← شعبان ← رمضان ================= */
  function seasonBounds() {
    if (preview && preview.bounds) return preview.bounds;
    const r = rajabInfo(); const ram = ramadanInfo();
    const shabanStart = addDays(r.start, r.L);
    const ramStart = ram && ram.start > shabanStart ? ram.start : addDays(shabanStart, 29);
    const ramLen = (CFG.ramadanLength === 29 || CFG.ramadanLength === 30) ? CFG.ramadanLength : 30;
    return { rajab: [r.start, r.end, r.L], shaban: [shabanStart, addDays(ramStart, -1), diff(ramStart, shabanStart)], ramadan: [ramStart, addDays(ramStart, ramLen - 1), ramLen], year: r.year };
  }
  function phaseOf(k) { const b = seasonBounds(); if (k >= b.ramadan[0]) return 'ramadan'; if (k >= b.shaban[0]) return 'shaban'; return 'rajab'; }
  const curPhase = () => phaseOf(todayKey());
  function phaseDay(k) { const p = phaseOf(k); const b = seasonBounds()[p]; return { p, n: diff(k, b[0]) + 1, len: b[2], start: b[0], end: b[1] }; }
  function applyTheme() {
    const p = curPhase(); const S = C.seasons[p];
    if (document.body.dataset.phase !== p) document.body.dataset.phase = p;
    const h1 = $('.brand h1'), tg = $('.brand p');
    if (h1 && h1.textContent !== S.name) h1.textContent = S.name;
    if (tg && tg.textContent !== S.tagline) tg.textContent = S.tagline;
    document.title = S.name + ' — ' + S.tagline;
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', S.color);
  }

  /* ---------- خطوة نحو رمضان ---------- */
  function getStep(k) {
    const d = ensureDay(k);
    if (d.step && C.steps[d.step.i] !== undefined) return d.step;
    const b = seasonBounds().shaban; const used = new Set();
    Object.keys(state.days).forEach(x => { if (x !== k && x >= b[0] && x <= b[1] && state.days[x].step) used.add(state.days[x].step.i); });
    let pool = C.steps.map((_, i) => i).filter(i => !used.has(i)); if (!pool.length) pool = C.steps.map((_, i) => i);
    d.step = { i: pool[Math.floor(Math.random() * pool.length)], done: false }; save();
    return d.step;
  }

  /* ---------- الختمات الإضافية (شعبان/رمضان) ---------- */
  function juzForDay(n, len) { if (n < 1 || n > len) return []; const a = Math.floor((n - 1) * 30 / len) + 1, b = Math.floor(n * 30 / len); const out = []; for (let j = a; j <= b; j++) out.push(j); return out; }
  function khatmaStats(k) { const done = Object.values(k.juz || {}).filter(x => x.done).length; return { done, remaining: 30 - done, pct: Math.round(done / 30 * 100) }; }
  function activeKhatma() { const p = curPhase(); const y = seasonBounds().year; return (state.khatmas || []).filter(k => k.phase === p && k.year === y && khatmaStats(k).done < 30).slice(-1)[0] || null; }
  function startKhatma(p) {
    const tk = todayKey(); const b = seasonBounds()[p]; const y = seasonBounds().year;
    const len = Math.max(1, diff(b[1], tk) + 1);
    state.khatmas = state.khatmas || [];
    const n = state.khatmas.filter(k => k.phase === p && k.year === y).length;
    state.khatmas.push({ id: uid(), phase: p, year: y, title: (p === 'shaban' ? 'ختمة شعبان' : 'ختمة رمضان') + (n ? ' ' + (n + 1) : ''), start: tk, len, juz: {} });
    save();
  }

  /* ---------- الحديقة حسب الموسم ---------- */
  function gardenSeasonLayer(p, points) {
    if (p === 'rajab') return '';
    let out = '';
    if (p === 'shaban') {
      for (let i = 0; i < 7; i++) { const x = 120 + i * 27 + (i % 2) * 9; out += `<g class="drop" style="animation-delay:${(i * 0.55).toFixed(2)}s"><path d="M${x} 40c-4 6-6 9-6 12a6 6 0 0 0 12 0c0-3-2-6-6-12z" fill="#8fb6e8" opacity=".85"/></g>`; }
      const buds = Math.min(14, 3 + Math.floor(points / 6));
      for (let i = 0; i < buds; i++) { const a = i * 2.39996, r = 18 + (i * 7) % 60; const x = 200 + Math.cos(a) * r * 1.3, y = 262 - 60 - (16 + ((i * 37) % 120)) * (0.45 + 0.55 * Math.min(1, points / 90)); out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" class="grow-leaf" style="animation-delay:${600 + i * 70}ms"><ellipse rx="4" ry="6" fill="#9b7fd6"/><ellipse rx="2" ry="4" cy="-1" fill="#c9b6f0"/><path d="M0 5l-3 4M0 5l3 4" stroke="#4f8a4a" stroke-width="1.4"/></g>`; }
    } else {
      const fl = Math.min(18, 5 + Math.floor(points / 5));
      for (let i = 0; i < fl; i++) { const a = i * 2.39996, r = 14 + (i * 11) % 66; const x = 200 + Math.cos(a) * r * 1.35, y = 262 - 62 - (14 + ((i * 41) % 124)) * (0.45 + 0.55 * Math.min(1, points / 90)); const c = ['#f6c9d0', '#fff3d6', '#c9d6ff', '#f9e1a8'][i % 4];
        out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="grow-leaf" style="animation-delay:${500 + i * 60}ms">${[0, 72, 144, 216, 288].map(t => `<ellipse cy="-5" rx="3.6" ry="5.8" fill="${c}" transform="rotate(${t})"/>`).join('')}<circle r="2.8" fill="#e0a93a"/></g></g>`; }
      [[120, 70], [292, 58]].forEach(([x, y], i) => { out += `<g transform="translate(${x} ${y})"><g class="sway" style="animation-delay:-${i * 2}s"><path d="M0 -60v52" stroke="#c89b3c" stroke-width="1.3"/><circle cy="20" r="22" fill="#ffd76a" opacity=".35" class="sh-pulse"/><path d="M-7 -8h14l3 5v22l-3 5H-7l-3-5V-3z" fill="#f6dc93" stroke="#a87b25"/><path d="M-5 24h10l-2 4h-6z" fill="#a87b25"/></g></g>`; });
    }
    return out;
  }

  /* ---------- شاشة الانتقال بين الأشهر ---------- */
  let overlayOpen = false;
  function transitionKey(p) { return p + '-' + (seasonBounds().year || ''); }
  function checkTransition() {
    if (overlayOpen) return;
    const p = curPhase(); if (p === 'rajab') return;
    state.seen = state.seen || {};
    if (!state.seen[transitionKey(p)]) { showTransition(p, true); return; }
    if (p === 'ramadan') letterArrival();
  }
  function letterArrival() {
    const L = state.letter; if (!L || !L.savedAt || L.notified) return;
    L.notified = Date.now(); save();
    notify({ icon: '💌', title: C.letter.arrived, body: 'افتح الظرف في صفحة «يومي» واقرأ ما كتبته لنفسك.', key: 'letter' });
  }
  function transitionScene(p) {
    const drops = p === 'shaban' ? Array.from({ length: 9 }, (_, i) => `<path class="t-drop" style="animation-delay:${(0.4 + i * 0.35).toFixed(2)}s" d="M${150 + (i * 23) % 100} 10c-5 8-8 12-8 16a8 8 0 0 0 16 0c0-4-3-8-8-16z" fill="#a9c8f0"/>`).join('') : '';
    const buds = p === 'shaban' ? [[-34, -96], [30, -118], [-20, -150], [24, -70], [2, -172]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><g class="t-bud" style="animation-delay:${(2.6 + i * 0.35).toFixed(2)}s"><ellipse rx="7" ry="10" fill="#9b7fd6"/><ellipse rx="3.5" ry="6.5" cy="-2" fill="#d6c7f5"/></g></g>`).join('') : '';
    const flowers = p === 'ramadan' ? [[-34, -96], [30, -118], [-20, -150], [24, -70], [2, -172], [-44, -130], [44, -150]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><g class="t-bloom" style="animation-delay:${(1.2 + i * 0.3).toFixed(2)}s">${[0, 72, 144, 216, 288].map(t => `<ellipse cy="-7" rx="5" ry="8" fill="${['#f6c9d0', '#fff3d6', '#cfdcff'][i % 3]}" transform="rotate(${t})"/>`).join('')}<circle r="4" fill="#e0a93a"/></g></g>`).join('') : '';
    const lanterns = p === 'ramadan' ? [[70, 0], [330, 0]].map(([x], i) => `<g transform="translate(${x} 0)"><path d="M0 0v58" stroke="#e6c06a" stroke-width="1.5"/><circle cy="88" r="34" fill="#ffd76a" class="t-glow" style="animation-delay:${(0.8 + i * 0.5).toFixed(1)}s"/><path d="M-10 60h20l-4-6h-12z" fill="#f1d58c"/><path d="M-13 64h26c4 10 4 34 0 44h-26c-4-10-4-34 0-44z" fill="rgba(255,236,170,.25)" stroke="#f1d58c" stroke-width="2.4"/><path d="M-16 108h32l-4 7h-24z" fill="#f1d58c"/></g>`).join('') : '';
    const leaves = [[-8, -60, -55], [8, -74, 55], [-8, -100, -60], [8, -112, 60], [-6, -140, -50], [6, -150, 50], [0, -184, 0]].map(([x, y, r], i) => `<g transform="translate(${x} ${y}) rotate(${r})"><path class="t-leaf" style="animation-delay:${(p === 'shaban' ? 1.6 + i * 0.22 : 0).toFixed(2)}s" d="M0 0C9-5 14-17 0-30C-14-17-9-5 0 0z" fill="url(#tLeaf)"/></g>`).join('');
    return `<svg class="t-scene" viewBox="0 0 400 320" aria-hidden="true"><defs>
        <linearGradient id="tLeaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9dc8f"/><stop offset="1" stop-color="#3f8a5c"/></linearGradient>
        <linearGradient id="tGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1bf"/><stop offset="1" stop-color="#c89b3c"/></linearGradient></defs>
      ${p === 'ramadan' ? '<path d="M292 34a30 30 0 1 0 16 53 26 26 0 1 1-16-53z" fill="url(#tGold)" class="t-fade"/>' : ''}
      ${lanterns}${drops}
      <ellipse cx="200" cy="300" rx="120" ry="14" fill="rgba(255,255,255,.12)"/>
      <path d="M150 300c10-14 90-14 100 0z" fill="#7a5a34"/>
      <g transform="translate(200 296)"><g class="t-grow"><path d="M0 0C-6-60 8-120 0-190" stroke="#8a6a3a" stroke-width="7" fill="none" stroke-linecap="round"/>${leaves}${buds}${flowers}</g></g>
    </svg>`;
  }
  function showTransition(p, mark) {
    const T = C.transitions[p]; overlayOpen = true;
    const ov = document.createElement('div'); ov.className = 'transition t-' + p; ov.id = 'transition'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', T.title);
    const base = p === 'shaban' ? 3.0 : 2.4;
    ov.innerHTML = `<div class="t-bg"></div><button class="t-skip" data-act="t-close">تخطٍّ ✕</button>
      <div class="t-inner">${transitionScene(p)}
        <div class="t-lines">${T.lines.map((l, i) => `<p class="t-line" style="animation-delay:${(0.6 + i * 1.4).toFixed(1)}s">${l}</p>`).join('')}</div>
        <h2 class="t-title" style="animation-delay:${(base + T.lines.length * 0.9).toFixed(1)}s">${T.title}</h2>
        <button class="btn t-go" style="animation-delay:${(base + T.lines.length * 0.9 + 0.7).toFixed(1)}s" data-act="t-close">${T.button}</button></div>`;
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    ov._mark = mark ? transitionKey(p) : null; ov._phase = p;
    setTimeout(() => { const b = ov.querySelector('.t-go'); b && b.focus({ preventScroll: true }); }, 200);
  }
  function closeTransition() {
    const ov = $('#transition'); if (!ov) return;
    if (ov._mark) { state.seen = state.seen || {}; state.seen[ov._mark] = Date.now(); save(); }
    const p = ov._phase; ov.classList.add('t-out');
    setTimeout(() => { ov.remove(); overlayOpen = false; document.body.style.overflow = ''; if (p === 'ramadan') letterArrival(); }, 450);
  }

  /* ---------- رسالة إلى نفسي في رمضان ---------- */
  function envelopeSVG(open, glow) {
    return `<svg class="env ${open ? 'open' : ''} ${glow ? 'glow' : ''}" viewBox="0 0 200 140" aria-hidden="true"><defs>
      <linearGradient id="envB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6cc8"/><stop offset="1" stop-color="#5b3f8f"/></linearGradient>
      <linearGradient id="envF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9f84d8"/><stop offset="1" stop-color="#6b4ca5"/></linearGradient>
      <linearGradient id="envG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1bf"/><stop offset="1" stop-color="#c89b3c"/></linearGradient></defs>
      <rect class="env-paper" x="30" y="${open ? 6 : 40}" width="140" height="90" rx="6" fill="#fffdf6" stroke="#e8dcb8"/>
      <path class="env-lines" d="M48 ${open ? 26 : 60}h104M48 ${open ? 40 : 74}h104M48 ${open ? 54 : 88}h70" stroke="#d8c79a" stroke-width="3" stroke-linecap="round"/>
      <rect x="14" y="44" width="172" height="90" rx="10" fill="url(#envB)"/>
      <path d="M14 54l86 56 86-56v74a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6z" fill="url(#envF)"/>
      <path d="M14 134l70-52M186 134l-70-52" stroke="rgba(255,255,255,.18)" stroke-width="2"/>
      <path class="env-flap" d="M14 54a10 10 0 0 1 10-10h152a10 10 0 0 1 10 10l-86 56z" fill="#7b5cbd" stroke="url(#envG)" stroke-width="2"/>
      ${open ? '' : '<circle cx="100" cy="104" r="13" fill="url(#envG)"/><path d="M100 97l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#7a5520"/>'}
      <path d="M22 50h156" stroke="url(#envG)" stroke-width="1.5" opacity=".7"/></svg>`;
  }
  function letterCard(vk) {
    const p = phaseOf(vk); const L = state.letter;
    if (p === 'shaban') {
      return `<article class="card letter-card">${L && L.savedAt
        ? `<div class="letter-row"><div class="letter-env">${envelopeSVG(false)}</div><div><h3>رسالة إلى نفسي في رمضان</h3><p class="letter-phrase">«${C.letter.closed}»</p><button class="btn btn-soft btn-sm" data-act="letter-edit">تعديل الرسالة</button></div></div>`
        : `<div class="letter-row"><div class="letter-env">${envelopeSVG(true)}</div><div><h3>رسالة إلى نفسي في رمضان</h3><p style="color:var(--ink-2)">اكتب لنفسك رسالة تفتحها أول رمضان: ماذا تتمنى، وماذا تعاهد نفسك عليه.</p><button class="btn btn-primary" data-act="letter-edit">اكتب رسالتك</button></div></div>`}
        <p class="note">تُحفظ الرسالة على جهازك فقط، ويمكنك تعديلها طوال شعبان.</p></article>`;
    }
    if (p === 'ramadan' && L && L.savedAt) {
      return `<article class="card letter-card ${L.openedAt ? '' : 'tap'}" ${L.openedAt ? '' : 'data-act="letter-open" role="button" tabindex="0"'}><div class="letter-row"><div class="letter-env">${envelopeSVG(!!L.openedAt, !L.openedAt)}</div><div>
        <h3>${L.openedAt ? 'رسالتك إلى نفسك' : '💌 ' + C.letter.arrived}</h3>
        <p style="color:var(--ink-2)">${L.openedAt ? 'كتبتها في شعبان لتقرأها في رمضان.' : 'اضغط الظرف لفتحه.'}</p>
        ${L.openedAt ? '<button class="btn btn-primary btn-sm" data-act="letter-open">اقرأ رسالتك</button>' : ''}</div></div></article>`;
    }
    return '';
  }
  function openLetterEditor() {
    const L = state.letter || {}; const A = L.answers || {};
    openSheet(`<div class="sheet-head"><h2>💌 رسالة إلى نفسي في رمضان</h2><button class="close-x" data-act="close">×</button></div>
      <p style="color:var(--ink-2)">أسئلة تساعدك على الكتابة، أجب عمّا شئت منها:</p>
      ${C.letter.questions.map((q, i) => `<div class="field"><label for="lq${i}">${q}</label><textarea class="input" id="lq${i}" rows="2" maxlength="600">${esc(A[i] || '')}</textarea></div>`).join('')}
      <div class="field"><label for="lfree">رسالتي إلى نفسي</label><textarea class="input" id="lfree" rows="5" maxlength="3000" placeholder="عزيزي أنا في رمضان...">${esc(L.text || '')}</textarea></div>
      <button class="btn btn-primary btn-block" data-act="letter-save">احفظ رسالتي إلى رمضان</button>`);
  }
  function openLetter() {
    const L = state.letter; if (!L) return;
    if (!L.openedAt) { L.openedAt = Date.now(); save(); }
    const A = L.answers || {};
    const body = C.letter.questions.map((q, i) => A[i] ? `<div class="lt-q"><b>${q}</b><p>${esc(A[i]).replace(/\n/g, '<br>')}</p></div>` : '').join('') + (L.text ? `<div class="lt-free">${esc(L.text).replace(/\n/g, '<br>')}</div>` : '');
    openSheet(`<div class="sheet-head"><h2>💌 رسالة من قلبك</h2><button class="close-x" data-act="close">×</button></div>
      <div class="letter-stage">${envelopeSVG(false)}<div class="letter-paper"><div class="lt-head">كُتبت في ${L.savedAt ? new Date(L.savedAt).toLocaleDateString('ar-JO-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : 'شعبان'}</div>${body || '<p>…</p>'}<div class="lt-sign">— أنت، قبل رمضان 🌙</div></div></div>`);
    requestAnimationFrame(() => { const st = $('.letter-stage'); if (st) setTimeout(() => st.classList.add('opening'), 60); });
  }

  /* ---------- دفتر الدعوات ---------- */
  let bookCat = 'all';
  function duaBookSection() {
    const book = state.duaBook || []; const tk = todayKey();
    const cats = [{ id: 'all', title: 'الكل' }].concat(C.duaBookCats);
    const items = book.filter(d => bookCat === 'all' || d.cat === bookCat);
    const catTitle = id => (C.duaBookCats.find(c => c.id === id) || {}).title || '';
    return `<article class="card">${cornerOrn('tl')}<p style="color:var(--ink-2)">اكتب دعواتك الخاصة وصنّفها، وتنتقل معك تلقائيًا إلى رمضان.</p>
      <div class="tabs" style="margin-top:8px">${cats.map(c => `<button class="chip ${bookCat === c.id ? 'on' : ''}" data-act="book-cat" data-arg="${c.id}">${c.title}${c.id !== 'all' ? ` <small>(${book.filter(d => d.cat === c.id).length})</small>` : ''}</button>`).join('')}</div>
      <div style="margin-top:10px">${items.length ? items.map(d => { const prayed = !!(d.prayed || {})[tk]; return `<div class="dua-item book-item"><span class="tag-personal">دعاء شخصي · ${catTitle(d.cat)}</span><p class="book-text">${esc(d.text).replace(/\n/g, '<br>')}</p>
        <div class="row" style="margin-top:8px"><button class="btn btn-sm ${prayed ? 'btn-primary' : 'btn-soft'}" data-act="book-pray" data-arg="${d.id}">${prayed ? '✓ دعوت بهذا الدعاء اليوم' : 'دعوت بهذا الدعاء اليوم'}</button><button class="btn btn-ghost btn-sm" data-act="book-edit" data-arg="${d.id}">تعديل</button></div>
        <small style="color:var(--muted)">دعوت به ${Object.keys(d.prayed || {}).length} ${Object.keys(d.prayed || {}).length === 1 ? 'مرة' : 'مرات'}</small></div>`; }).join('') : '<div class="empty">لا دعوات في هذا التصنيف بعد.</div>'}</div>
      <button class="btn btn-primary btn-block" style="margin-top:12px" data-act="book-new">＋ أضف دعوة</button></article>`;
  }
  function openBookForm(id) {
    const d = id ? (state.duaBook || []).find(x => x.id === id) : { cat: bookCat === 'all' ? 'self' : bookCat, text: '' };
    if (!d) return;
    openSheet(`<div class="sheet-head"><h2>${id ? 'تعديل الدعوة' : 'دعوة جديدة'}</h2><button class="close-x" data-act="close">×</button></div>
      <div class="field"><label for="bkCat">التصنيف</label><select id="bkCat">${C.duaBookCats.map(c => `<option value="${c.id}" ${d.cat === c.id ? 'selected' : ''}>${c.title}</option>`).join('')}</select></div>
      <div class="field"><label for="bkText">نص الدعوة</label><textarea class="input" id="bkText" rows="5" maxlength="1500" placeholder="اللهم...">${esc(d.text)}</textarea></div>
      <button class="btn btn-primary btn-block" data-act="book-save" data-arg="${id || ''}">حفظ الدعوة</button>
      ${id ? `<button class="btn btn-ghost btn-block" style="margin-top:10px;color:#954634;border-color:#c99" data-act="book-del" data-arg="${id}">حذف الدعوة</button>` : ''}`);
  }

  /* ---------- أهدافي في رمضان ---------- */
  function goalsCard() {
    const g = state.ramadanGoals || [];
    return `<article class="card">${cornerOrn('tl')}<h3>🎯 أهدافي في رمضان</h3>
      ${g.length ? g.map(x => `<div class="habit"><button class="check ${x.done ? 'on' : ''}" data-act="goal-toggle" data-arg="${x.id}" aria-label="تحقق الهدف">${CHECK}</button><div class="info"><b>${esc(x.text)}</b>${x.done ? '<span>تحقق بفضل الله</span>' : ''}</div><button class="close-x goal-x" data-act="goal-del" data-arg="${x.id}" aria-label="حذف">×</button></div>`).join('') : '<p class="note">حدّد أهدافًا شخصية لرمضان: ختمة، أو صدقة يومية، أو صلة رحم...</p>'}
      <div class="row" style="margin-top:10px;flex-wrap:nowrap"><input class="input" id="goalIn" maxlength="120" placeholder="هدف جديد"><button class="btn btn-primary btn-sm" data-act="goal-add" style="flex:none">إضافة</button></div></article>`;
  }

  /* ---------- وضع المعاينة ---------- */
  function demoState(p, b) {
    const s = defaultState(); s.settings = Object.assign({}, state.settings); s.reminders = []; s.seen = { [p + '-' + (b.year || '')]: 1 };
    const t0 = p === 'rajab' ? addDays(b.rajab[0], 9) : p === 'shaban' ? addDays(b.shaban[0], 12) : addDays(b.ramadan[0], 21);
    s.habits = [{ id: 'dh1', name: 'قراءة سورة يس', desc: '', icon: '📖', type: 'check', target: 1, freq: 'daily', days: [], reminderOn: false, reminder: '20:00', duaId: '', created: b.rajab[0] }];
    for (let i = 1; i <= 8; i++) { const k = addDays(t0, -i); s.days[k] = { dhikr: { istighfar: 100, salawat: 60 + i * 5, hawqala: 33 }, fast: i % 4 === 0, ghirsa: { id: C.ghiras[i].id, done: i % 2 === 0, skipped: [] }, habits: { dh1: 1 } }; if (i % 2) s.qiyam[k] = { rakaat: 4 }; }
    for (let j = 1; j <= (p === 'rajab' ? 8 : 24); j++) s.juz[j] = { done: true, date: addDays(t0, -1), pct: 100 };
    s.duaBook = [{ id: 'db1', cat: 'parents', text: 'اللهم احفظ والديّ وبارك في أعمارهما.', prayed: { [addDays(t0, -1)]: 1 } }, { id: 'db2', cat: 'sick', text: 'اللهم اشفِ كل مريض شفاءً لا يغادر سقمًا.', prayed: {} }];
    if (p !== 'rajab') s.khatmas = [{ id: 'dk1', phase: p, year: b.year, title: p === 'shaban' ? 'ختمة شعبان' : 'ختمة رمضان', start: p === 'shaban' ? b.shaban[0] : b.ramadan[0], len: p === 'shaban' ? b.shaban[2] : b.ramadan[2], juz: { 1: { done: true, date: t0 }, 2: { done: true, date: t0 } } }];
    if (p === 'ramadan') { s.letter = { answers: { 0: 'أن أكون أكثر صبرًا ورحمة بمن حولي.', 3: 'اللهم بلّغنا ليلة القدر، واغفر لوالديّ.' }, text: 'تذكّر أن القليل الدائم خير من الكثير المنقطع، فلا تقسُ على نفسك.', savedAt: Date.now() - 864e5 * 30, notified: 1 }; s.ramadanGoals = [{ id: 'g1', text: 'ختمة كاملة', done: false }, { id: 'g2', text: 'صدقة يومية ولو قليلة', done: true }]; for (let i = 1; i <= 6; i++) { const k = addDays(t0, -i); s.days[k] = Object.assign(s.days[k] || {}, { rfast: i === 3 ? 'sick' : 'done' }); s.taraweeh = s.taraweeh || {}; s.taraweeh[addDays(k, -1)] = { rakaat: 8 }; } }
    if (p === 'shaban') { s.letter = null; s.ramadanGoals = [{ id: 'g1', text: 'ختمة كاملة', done: false }]; for (let i = 1; i <= 5; i++) { const k = addDays(t0, -i); s.days[k] = Object.assign(s.days[k] || {}, { step: { i: i, done: i % 2 === 1 } }); } }
    return { s, t0 };
  }
  function startPreview(p, what) {
    if (!preview) { const b = seasonBounds(); preview = { real: state, bounds: b, rajab: rajabInfo() }; }
    const { s, t0 } = demoState(p, preview.bounds);
    preview.phase = p; state = s; fakeToday = t0; viewKey = t0; tab = 'today'; rajabCache = null;
    closeSheetSilently(); render(); window.scrollTo({ top: 0 });
    if (what === 'transition') showTransition(p, false);
    if (what === 'letter') { state.letter.openedAt = null; render(); setTimeout(openLetter, 300); }
  }
  function exitPreview() {
    if (!preview) return; state = preview.real; preview = null; fakeToday = null; rajabCache = null; viewKey = todayKey(); tab = 'settings';
    const ov = $('#transition'); if (ov) { ov.remove(); overlayOpen = false; document.body.style.overflow = ''; }
    closeSheetSilently(); render(); toast('خرجت من وضع المعاينة — بياناتك كما هي');
  }

  /* ---------- بطاقات الصفحة الرئيسية الموسمية ---------- */
  function stepCard(vk) {
    const st = getStep(vk); const text = C.steps[st.i];
    return `<article class="card step-card ${st.done ? 'done' : ''}">${cornerOrn('tl')}<div class="ghirsa-kicker">👣 خطوة نحو رمضان</div>
      <p class="step-text">${text}</p>
      <div class="row" style="margin-top:10px">${st.done ? `<span class="done-pill">✓ أتممت خطوة اليوم</span><button class="btn btn-soft btn-sm" data-act="step-undo">تراجع</button>` : `<button class="btn btn-primary" data-act="step-done">أتممت خطوة اليوم</button>`}</div></article>`;
  }
  function shabanFastCard(vk) {
    const b = seasonBounds(); const sb = b.shaban; const tk = todayKey(); const d = getDay(vk);
    const ramStart = b.ramadan[0]; const near = diff(ramStart, vk) <= 2 && diff(ramStart, vk) >= 1;
    let cal = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'].map(w => `<div class="wd">${w}</div>`).join('');
    for (let i = 0; i < wday(sb[0]); i++) cal += '<div class="cal-day empty"></div>';
    let count = 0;
    for (let i = 0; i < sb[2]; i++) { const k = addDays(sb[0], i); const f = !!getDay(k).fast; if (f) count++; const mt = [1, 4].includes(wday(k)); const fut = k > tk;
      cal += `<button class="cal-day ${f ? 'fasted' : ''} ${mt ? 'mt' : ''} ${k === tk ? 'today' : ''} ${fut ? 'future' : ''}" ${fut ? 'disabled' : ''} data-act="fast-day" data-arg="${k}" aria-label="${dayName(k)} ${i + 1} شعبان">${i + 1}<small>${f ? '☀️' : ''}</small></button>`; }
    const isMT = [1, 4].includes(wday(vk));
    return `<article class="card">${cornerOrn('tl')}<h3>☀️ الصيام في شعبان</h3>
      <div class="row"><span class="fast-day">صمت ${count} ${count === 1 ? 'يومًا' : (count === 2 ? 'يومين' : (count > 2 && count < 11 ? 'أيام' : 'يومًا'))} من شعبان</span>${isMT ? `<span class="fast-day">${dayName(vk)} — صيام نافلة لمن استطاع</span>` : ''}</div>
      <div class="row" style="margin-top:10px">${d.fast ? `<span class="done-pill">✓ تم الصيام — تقبّل الله</span><button class="btn btn-soft btn-sm" data-act="fast">تراجع</button>` : `<button class="btn btn-primary" data-act="fast">تسجيل صيام هذا اليوم</button>`}</div>
      ${near ? `<div class="callout" style="margin-top:10px">${C.shaban.nearNote}</div>${textBlock('من هَدْي النبي ﷺ', '✦', C.shaban.nearRamadan, true)}` : ''}
      <div class="cal mini-cal" style="margin-top:12px">${cal}</div>
      <div class="legend"><span><i style="background:var(--emerald)"></i>يوم صمته</span><span><i style="background:#fff;border:2px solid var(--gold)"></i>اثنين/خميس</span></div>
      ${textBlock('من هَدْي النبي ﷺ', '✦', C.shaban.fastHadith, true)}${textBlock('دعاء', '🤲', C.fasting.dua)}
      <p class="note">اضغط أي يوم مضى في التقويم لتسجيل صيامه أو إلغائه.</p></article>`;
  }
  function ramadanFastCard(vk) {
    const d = getDay(vk); const st = d.rfast; const pd = phaseDay(vk);
    const ex = { sick: 'مرض', travel: 'سفر', excuse: 'عذر شرعي' };
    let body;
    if (st === 'done') body = `<span class="done-pill">✓ صمت اليوم — تقبّل الله صيامك</span><button class="btn btn-soft btn-sm" data-act="rfast" data-arg="">تراجع</button>`;
    else if (ex[st]) body = `<span class="done-pill" style="background:rgba(200,155,60,.14);color:var(--gold-d)">سُجّل: ${ex[st]}</span><button class="btn btn-soft btn-sm" data-act="rfast" data-arg="">تغيير</button>`;
    else body = `<button class="btn btn-primary" data-act="rfast" data-arg="done">صمت اليوم</button><button class="btn btn-ghost" data-act="rfast-ex">لديّ عذر</button>`;
    return `<article class="card ramadan-fast">${cornerOrn('tl')}<h3>🌙 صيام رمضان · اليوم ${pd.n}</h3>
      <div class="row" style="margin-top:8px">${body}</div>
      <div id="rfastEx" class="row" style="margin-top:8px" hidden>${Object.entries(ex).map(([k, v]) => `<button class="chip" data-act="rfast" data-arg="${k}">${v}</button>`).join('')}</div>
      ${ex[st] ? `<div class="callout info" style="margin-top:10px">لا حرج عليك، فالله رخّص لأصحاب الأعذار. ويبقى لك الذكر والدعاء والصدقة وسائر الطاعات.</div>${st === 'sick' || st === 'travel' ? textBlock('من هَدْي النبي ﷺ', '✦', C.ramadan2.excuseHadith, true) : ''}` : textBlock('من هَدْي النبي ﷺ', '✦', C.ramadan2.fastHadith, true)}</article>`;
  }
  let taraPick = 0;
  function taraweehCard(vk) {
    const nk = nightKeyFor(vk); const t = (state.taraweeh || {})[nk]; const sel = t ? t.rakaat : (taraPick || 0);
    const opts = [2, 4, 8, 10, 20];
    return `<article class="card night tara">${'<svg class="moon-art" viewBox="0 0 70 70" aria-hidden="true"><path d="M44 8a26 26 0 1 0 14 46 22 22 0 1 1-14-46z" fill="#f1d58c"/></svg>'}
      <h3 style="font-size:1.3rem">صلاة التراويح</h3>
      <span class="night-date">ليلة ${dayName(addDays(nk, 1))} · مساء ${gregStr(nk, true)}</span>
      <div class="row">${opts.map(n => `<button class="chip ${sel === n ? 'on' : ''}" data-act="tara-pick" data-arg="${n}">${n === 2 ? 'ركعتان' : n + ' ركعات'}</button>`).join('')}
        <input class="input" style="width:100px;min-height:42px" type="number" min="1" max="40" inputmode="numeric" placeholder="عدد آخر" id="taraOther" value="${sel && !opts.includes(sel) ? sel : ''}"></div>
      <div class="row" style="margin-top:12px">${t ? `<span class="done-pill" style="background:rgba(241,213,140,.2);color:#f4e3b2">✓ ${t.rakaat} ركعات — تقبّل الله</span><button class="btn btn-sm" style="background:rgba(255,255,255,.12);color:#fff" data-act="tara-save">تحديث</button><button class="btn btn-sm" style="background:transparent;color:#cdd6e6;border:1px solid rgba(255,255,255,.2)" data-act="tara-clear">إلغاء</button>` : `<button class="btn btn-gold btn-block" data-act="tara-save">أتممت صلاة التراويح</button>`}</div>
      ${textBlock('من هَدْي النبي ﷺ', '✦', C.ramadan2.taraweehHadith)}
      <p class="note">التراويح من قيام الليل: إن كانت صلاتك الليلة هي التراويح نفسها فسجّلها هنا فقط، وسجّل في «خلوة مع الله» ما صليته زيادة عليها، حتى لا تُحتسب الركعات مرتين.</p></article>`;
  }
  function lastTenCard(vk) {
    const b = seasonBounds().ramadan; const tk = todayKey();
    let nights = '';
    for (let n = 21; n <= b[2]; n++) { const nk = addDays(b[0], n - 2); const has = (state.qiyam[nk] && state.qiyam[nk].rakaat) || ((state.taraweeh || {})[nk]); const fut = nk > tk;
      nights += `<div class="ten-night ${n % 2 ? 'odd' : ''} ${has ? 'has' : ''} ${fut ? 'fut' : ''}"><b>${n}</b><small>${has ? '✓' : (n % 2 ? 'وتر' : '')}</small></div>`; }
    return `<article class="card last-ten">${cornerOrn('tl')}${cornerOrn('br')}<h3>✨ العشر الأواخر</h3>
      <div class="ten-row">${nights}</div>
      <p class="note">✓ ليلة سجّلت فيها قيامًا أو تراويح · الليالي الوترية مميّزة</p>
      ${textBlock('من هَدْي النبي ﷺ', '✦', C.ramadan2.lastTen, true)}${textBlock('من هَدْي النبي ﷺ', '✦', C.ramadan2.qadr, true)}${textBlock('دعاء', '🤲', C.ramadan2.qadrDua)}</article>`;
  }
  function bookLinkCard() {
    const n = (state.duaBook || []).length; const tk = todayKey(); const today = (state.duaBook || []).filter(d => (d.prayed || {})[tk]).length;
    return `<article class="card tap book-link" data-act="goto-book" role="button" tabindex="0">${cornerOrn('tl')}<div class="row" style="flex-wrap:nowrap"><div style="width:64px;flex:none">${art('hands')}</div><div>
      <h3>دعوات أحملها إلى رمضان</h3><p style="color:var(--ink-2)">${n ? `${n} ${n === 1 ? 'دعوة' : (n === 2 ? 'دعوتان' : (n < 11 ? 'دعوات' : 'دعوة'))} في دفترك · دعوت اليوم بـ ${today}` : 'دفترك الشخصي لدعواتك الخاصة — ابدأ بكتابة أول دعوة.'}</p></div></div></article>`;
  }
  function heroArtFor(p) {
    if (p === 'rajab') return heroArt();
    if (p === 'shaban') return `<svg class="hero-art" viewBox="0 0 150 170" aria-hidden="true"><defs><linearGradient id="hsG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7a8"/><stop offset="1" stop-color="#c89b3c"/></linearGradient></defs>
      <path d="M118 10a26 26 0 1 0 14 46 22 22 0 1 1-14-46z" fill="url(#hsG)" opacity=".95"/>
      ${[[40, 0], [62, .7], [84, 1.4], [52, 2.1]].map(([x, dl]) => `<path class="drop" style="animation-delay:${dl}s" d="M${x} 20c-4 7-7 10-7 13a7 7 0 0 0 14 0c0-3-3-6-7-13z" fill="#cfe0ff" opacity=".9"/>`).join('')}
      <path d="M10 160C40 130 70 118 110 112" stroke="#d9c7a0" stroke-width="3" fill="none" stroke-linecap="round"/>
      ${[[30, 142, 60], [52, 128, -30], [76, 120, 70], [98, 114, -20]].map(([x, y, r]) => `<path d="M0 0C6-4 9-11 0-20C-9-11-6-4 0 0z" transform="translate(${x} ${y}) rotate(${r})" fill="#b9dc8f"/>`).join('')}
      ${[[42, 132], [66, 120], [92, 112]].map(([x, y]) => `<g transform="translate(${x} ${y - 6})"><ellipse rx="5" ry="7" fill="#b79be6"/><ellipse rx="2.5" ry="4.5" cy="-1" fill="#e6dcfa"/></g>`).join('')}</svg>`;
    return `<svg class="hero-art" viewBox="0 0 150 170" aria-hidden="true"><defs><linearGradient id="hrG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1bf"/><stop offset="1" stop-color="#c89b3c"/></linearGradient><radialGradient id="hrL" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2b8"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>
      <path d="M118 8a28 28 0 1 0 15 50 24 24 0 1 1-15-50z" fill="url(#hrG)"/>
      ${[[40, 0, 1], [82, -2, .75]].map(([x, dl, sc]) => `<g class="sway" style="transform-origin:${x}px 0;animation-delay:${dl}s"><path d="M${x} 0v${36 * sc}" stroke="#f1d58c" stroke-width="1.4"/><circle cx="${x}" cy="${70 * sc}" r="${34 * sc}" fill="url(#hrL)" class="sh-pulse"/><g transform="translate(${x} ${36 * sc}) scale(${sc})"><path d="M-10 4h20l-4-6h-12z" fill="url(#hrG)"/><path d="M-13 8h26c4 10 4 34 0 44h-26c-4-10-4-34 0-44z" fill="rgba(255,236,170,.3)" stroke="url(#hrG)" stroke-width="2.4"/><path d="M-16 52h32l-4 7h-24z" fill="url(#hrG)"/></g></g>`).join('')}
      ${[[22, 150, '#f6c9d0'], [48, 158, '#fff3d6'], [74, 152, '#cfdcff']].map(([x, y, c]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(t => `<ellipse cy="-6" rx="4.5" ry="7" fill="${c}" transform="rotate(${t})"/>`).join('')}<circle r="3.5" fill="#e0a93a"/></g>`).join('')}</svg>`;
  }
  function previewBanner() {
    if (!preview) return '';
    const names = { rajab: 'رجب', shaban: 'شعبان', ramadan: 'رمضان' };
    return `<div class="preview-bar"><span>👁️ وضع المعاينة: ${names[preview.phase]} — بيانات تجريبية لا تؤثر على إنجازاتك</span><button class="btn btn-sm btn-gold" data-act="prev-exit">خروج</button></div>`;
  }


  /* ================= العرض ================= */
  let tab = 'today', viewKey = todayKey(), lastTab = null;
  const TABS = [['today', 'يومي', 'home'], ['quran', 'القرآن', 'quran'], ['ghiras', 'غِراسي', 'ghiras'], ['summary', 'المحصّلة', 'summary'], ['settings', 'الإعدادات', 'settings']];
  function renderNav() {
    const html = TABS.map(t => `<button class="navbtn ${tab === t[0] ? 'active' : ''}" data-act="tab" data-arg="${t[0]}" aria-current="${tab === t[0] ? 'page' : 'false'}">${svgIcon(t[2])}<span>${t[1]}</span></button>`).join('');
    $('.bottomnav').innerHTML = html; $('.sidenav').innerHTML = html;
    const b = $('#bellBadge'); b.hidden = !state.unread; b.textContent = state.unread;
  }
  function render() {
    rajabCache = null;
    const views = { today: renderToday, quran: renderQuran, ghiras: renderGhiras, summary: renderSummary, settings: renderSettings };
    const app = $('#app');
    applyTheme();
    app.innerHTML = `${previewBanner()}<div class="${lastTab !== tab ? 'view' : ''}">${views[tab]()}</div>`;
    lastTab = tab; renderNav();
    const hs = document.getElementById('hitsSlot'); if (hs && hitsImg) hs.appendChild(hitsImg);
    if (!preview) setTimeout(checkTransition, 50);
  }
  const secTitle = (t, small) => `<div class="section-title"><h2>${t}</h2><span class="orn"></span>${small ? `<small>${small}</small>` : ''}</div>`;

  /* ---------- يومي ---------- */
  function renderToday() {
    const tk = todayKey(); const isToday = viewKey === tk; const r = rajabInfo(); const rd = rajabDay(viewKey);
    let s1, s2, s3;
    if (rd.inRajab) { s1 = [rd.n, 'اليوم من رجب']; s2 = [r.L - rd.n, 'يومًا متبقية من الشهر']; }
    else if (rd.before) { s1 = [-rd.n + 1, 'يومًا حتى بداية رجب']; s2 = [r.L, 'عدد أيام رجب المعتمد']; }
    else { const pd = phaseDay(viewKey); const SB = seasonBounds();
      if (pd.p === 'ramadan') { s1 = [pd.n, 'اليوم من رمضان']; s2 = [Math.max(0, pd.len - pd.n), 'يومًا متبقية تقريبًا']; }
      else { s1 = [pd.n, 'اليوم من شعبان']; s2 = [Math.max(0, diff(SB.ramadan[0], viewKey)), 'يومًا إلى رمضان (تقديري)']; } }
    const vp = phaseOf(viewKey); const vpd = phaseDay(viewKey);
    const hero = `<section class="hero">${heroArtFor(vp)}<div class="hero-content">
        <div class="dayname">${dayName(viewKey)}</div>
        <div class="hijri">${hijriStr(viewKey)}</div>
        <div class="greg">${gregStr(viewKey)}</div></div>
        <div class="hero-stats"><div class="hstat"><b>${s1[0]}</b><span>${s1[1]}</span></div><div class="hstat"><b>${s2[0]}</b><span>${s2[1]}</span></div></div>
        ${!isToday ? `<div class="past-banner">تراجع سجلّ يوم سابق — يمكنك تعديل إنجازاته.</div>` : ''}
        <div class="daynav"><button data-act="day" data-arg="-1" aria-label="اليوم السابق">→ السابق</button><span class="spacer"></span>
        ${!isToday ? `<button data-act="day" data-arg="0">العودة إلى اليوم</button>` : ''}
        <button data-act="day" data-arg="1" ${isToday ? 'disabled style="opacity:.4"' : ''} aria-label="اليوم التالي">التالي ←</button></div></section>`;

    // أشواق إلى رمضان
    const shawq = renderShawq();

    // غرسة اليوم
    const g = getGhirsa(viewKey); const item = C.ghiras.find(x => x.id === g.id);
    const ghirsa = `<article class="card ghirsa ${g.done ? 'done' : ''}">${g.done ? '<div class="done-glow"></div>' : ''}${cornerOrn('tl')}
      <div class="ghirsa-head"><div class="ghirsa-art">${art(item.art)}</div><div><div class="ghirsa-kicker">🌱 غَرْسَةُ ${isToday ? 'اليوم' : 'ذلك اليوم'}</div><h3>${item.title}</h3><p class="action">${item.action}</p></div></div>
      <div class="ghirsa-body">
        ${textBlock('من هَدْي النبي ﷺ', '✦', item.hadith, true)}
        ${textBlock('دعاء يرافق غَرْسَتك', '🤲', item.dua)}
        <p class="note">${C.ghirsaNote}</p>
        <div class="row" style="margin-top:12px">${g.done
          ? `<span class="done-pill">${CHECK.replace('<svg', '<svg width="18" height="18"')} أتممت غَرْسَة اليوم — تقبّل الله</span><button class="btn btn-soft btn-sm" data-act="ghirsa-undo">تراجع</button>`
          : `<button class="btn btn-primary" data-act="ghirsa-done">أتممت غَرْسَة اليوم</button><button class="btn btn-ghost" data-act="ghirsa-next">اقترح لي غرسة أخرى</button>`}</div>
      </div></article>`;

    // رسالة
    const m = messageFor(viewKey);
    const msg = `<article class="card message">${cornerOrn('tl')}${cornerOrn('br')}<span class="kind">رسالة إلى قلبك · ${m.type}</span>
      ${m.type === 'عبارة' ? `<p class="plain">${m.text}</p>` : `<p class="sacred">${m.text}</p>`}<span class="src">${m.source}</span></article>`;

    // الأذكار
    const d = getDay(viewKey);
    const dh = `<div class="dhikr-grid">${C.dhikr.map(x => { const v = (d.dhikr || {})[x.id] || 0; return `<article class="card tap dhikr-card" data-act="counter" data-arg="${x.id}" role="button" tabindex="0" aria-label="فتح عداد ${x.title}">
      <div class="ring">${ring(v, x.target, '100%', x.id)}<b>${v}</b></div><h3>${x.title}</h3><div class="phrase">${x.phrase}</div><small style="color:var(--muted)">الهدف ${x.target}</small></article>`; }).join('')}</div>
      <p class="note" style="text-align:center">${C.dhikrNote}</p>`;

    // القرآن المختصر
    const plan = planFor(rd.n, r.L); const js = juzStats(); const akm = vp !== 'rajab' ? activeKhatma() : null;
    const quranMini = akm ? (() => { const ks = khatmaStats(akm); const kp = juzForDay(diff(viewKey, akm.start) + 1, akm.len); return `<article class="card tap" data-act="tab" data-arg="quran"><div class="quran-today">
      <div class="juz-badge">${kp.length ? `<div><small>الجزء</small><b>${kp.length > 2 ? kp[0] + '–' + kp[kp.length - 1] : kp.join('+')}</b></div>` : '<div><small>الختمة</small><b>📖</b></div>'}</div>
      <div style="flex:1"><h3>${esc(akm.title)}</h3><p style="color:var(--ink-2)">${kp.length && kp.every(j => (akm.juz[j] || {}).done) ? 'أتممت ورد هذا اليوم ✓' : 'ورد هذا اليوم بانتظارك'}${js.missed ? ` · ${js.missed} من ختمة رجب للتعويض` : ''}</p>
      <div class="progress" style="margin-top:8px"><i style="width:${ks.pct}%"></i></div><small style="color:var(--muted)">${ks.done} من 30 جزءًا · ${ks.pct}%</small></div></div></article>`; })() : `<article class="card tap" data-act="tab" data-arg="quran"><div class="quran-today">
      <div class="juz-badge">${plan.length ? `<div><small>الجزء</small><b>${plan.join('+')}</b></div>` : '<div><small>الختمة</small><b>📖</b></div>'}</div>
      <div style="flex:1"><h3>رحلتي مع القرآن</h3><p style="color:var(--ink-2)">${plan.length ? (plan.every(j => juzStatus(j) === 'done') ? 'أتممت ورد هذا اليوم ✓' : 'ورد هذا اليوم بانتظارك') : (rd.before ? 'تبدأ خطة الختمة مع أول أيام رجب' : (js.missed ? 'لنُكمل ما بدأناه: ' + js.missed + ' أجزاء للتعويض، ويمكنك بدء ختمة جديدة' : 'ابدأ ختمة جديدة من صفحة القرآن'))}</p>
      <div class="progress" style="margin-top:8px"><i style="width:${js.pct}%"></i></div><small style="color:var(--muted)">${js.done} من 30 جزءًا · ${js.pct}%</small></div></div></article>`;

    // قيام الليل
    const nk = nightKeyFor(viewKey); const q = state.qiyam[nk]; const sel = q ? q.rakaat : (qiyamPick || 0);
    const qiyam = `<article class="card night"><svg class="moon-art" viewBox="0 0 70 70" aria-hidden="true"><path d="M44 8a26 26 0 1 0 14 46 22 22 0 1 1-14-46z" fill="#f1d58c"/><circle cx="14" cy="14" r="1.6" fill="#fff"/><circle cx="60" cy="24" r="1.3" fill="#fff"/></svg>
      <h3 style="font-size:1.35rem">خلوة مع الله</h3><p style="opacity:.85">قيام الليل</p>
      <span class="night-date">تُسجَّل لـ ليلة ${dayName(addDays(nk, 1))} (مساء ${dayName(nk)} ${gregStr(nk, true)} · ${hijriStr(nk, true)})</span>
      <div class="row">${[2, 4, 6, 8].map(n => `<button class="chip ${sel === n ? 'on' : ''}" data-act="qiyam-pick" data-arg="${n}">${n === 2 ? 'ركعتان' : n + ' ركعات'}</button>`).join('')}
        <input class="input" style="width:110px;min-height:42px" type="number" min="1" max="40" inputmode="numeric" placeholder="عدد آخر" id="qiyamOther" value="${sel && ![2, 4, 6, 8].includes(sel) ? sel : ''}"></div>
      <div class="row" style="margin-top:12px">${q ? `<span class="done-pill" style="background:rgba(241,213,140,.2);color:#f4e3b2">✓ سُجّل ${q.rakaat} ركعات — تقبّل الله</span><button class="btn btn-sm" style="background:rgba(255,255,255,.12);color:#fff" data-act="qiyam-save">تحديث</button><button class="btn btn-sm" style="background:transparent;color:#cdd6e6;border:1px solid rgba(255,255,255,.2)" data-act="qiyam-clear">إلغاء</button>` : `<button class="btn btn-gold btn-block" data-act="qiyam-save">أتممت قيام الليل</button>`}</div>
      ${textBlock('من هَدْي النبي ﷺ', '✦', C.qiyam.hadith)}${textBlock('دعاء', '🤲', C.qiyam.dua)}
      ${vp === 'ramadan' ? '<p class="note">في رمضان: سجّل هنا ما صليته من قيام زيادة على التراويح فقط، حتى لا تُحتسب الصلاة نفسها مرتين.</p>' : ''}
      <p class="note">يُسجَّل القيام مرة واحدة لكل ليلة؛ وما بعد منتصف الليل وقبل الساعة ${state.settings.nightEndHour}:00 صباحًا يُحسب لليلة نفسها.</p></article>`;

    // الصيام
    const wdv = wday(viewKey); const isMT = wdv === 1 || wdv === 4; const fasted = !!d.fast;
    const upcoming = []; for (let i = 1; upcoming.length < 4 && i < 20; i++) { const k = addDays(tk, i); if ([1, 4].includes(wday(k))) upcoming.push(k); }
    const fasting = vp === 'shaban' ? shabanFastCard(viewKey) : vp === 'ramadan' ? ramadanFastCard(viewKey) : `<article class="card">${cornerOrn('tl')}<h3>☀️ صيام الاثنين والخميس</h3>
      ${isMT ? `<span class="fast-day">${dayName(viewKey)} — يوم صيام نافلة لمن استطاع</span>` : `<p style="color:var(--ink-2)">هذا اليوم ليس اثنين أو خميس، ويمكنك تسجيل صيام أي يوم آخر.</p>`}
      <div class="row" style="margin-top:10px">${fasted ? `<span class="done-pill">✓ تم الصيام — تقبّل الله</span><button class="btn btn-soft btn-sm" data-act="fast">تراجع</button>` : `<button class="btn btn-primary" data-act="fast">${isMT ? 'تم الصيام' : 'تسجيل صيام هذا اليوم'}</button>`}</div>
      <div class="upcoming-days">${upcoming.map(k => `<span>${dayName(k)} ${gregStr(k, true)} · ${hijriStr(k, true)}</span>`).join('')}</div>
      ${textBlock('من هَدْي النبي ﷺ', '✦', C.fasting.hadith, true)}${textBlock('دعاء', '🤲', C.fasting.dua)}</article>`;

    // الغراس الشخصية
    const due = state.habits.filter(h => habitDue(h, viewKey));
    const habits = `<article class="card">${due.length ? due.map(habitRow).join('') : `<div class="empty">لا توجد غِراس شخصية لهذا اليوم.<br><button class="btn btn-ghost btn-sm" style="margin-top:8px" data-act="habit-new">＋ أضف غرسة شخصية</button></div>`}</article>`;

    const duaCard = `<article class="card tap" data-act="goto-duas" style="background:linear-gradient(160deg,#fffaf0,#eef4e6)">${cornerOrn('tl')}<div class="row" style="flex-wrap:nowrap"><div style="width:70px;flex:none">${art('hands')}</div><div><h3>من القلب إلى السماء</h3><p style="color:var(--ink-2)">أدعية مأثورة من القرآن والسنة، مصنّفة مع إمكانية حفظ المفضّلة.</p></div></div></article>`;

    const pts = gardenPoints();
    const garden = `<div class="garden-wrap">${gardenSVG(pts)}<div class="garden-caption">${gardenCaption()}</div></div>`;
    const letter = letterCard(viewKey);
    const seasonal = vp === 'shaban' || vp === 'ramadan';
    const lastTen = vp === 'ramadan' && vpd.n >= 21 ? `${secTitle('العشر الأواخر')}${lastTenCard(viewKey)}` : '';

    return `${hero}${shawq}${lastTen}${secTitle('غَرْسَةُ اليوم')}${ghirsa}
      ${vp === 'shaban' ? secTitle('خطوة نحو رمضان') + stepCard(viewKey) : ''}
      ${letter ? secTitle('رسالة إلى نفسي في رمضان') + letter : ''}
      <div class="home-grid"><div>${secTitle('غِراس الذكر اليومي', 'اضغط البطاقة لفتح العداد')}${dh}${secTitle('رحلتي مع القرآن')}${quranMini}${secTitle('غِراسي الخاصة')}${habits}${seasonal ? secTitle('أهدافي في رمضان') + goalsCard() : ''}</div>
      <div>${secTitle('رسالة إلى قلبك')}${msg}${vp === 'ramadan' ? secTitle('صيام رمضان') + fasting + secTitle('صلاة التراويح') + taraweehCard(viewKey) : ''}${secTitle('قيام الليل')}${qiyam}${vp !== 'ramadan' ? secTitle('الصيام') + fasting : ''}${secTitle('الدعاء')}${duaCard}${seasonal || (state.duaBook || []).length ? bookLinkCard() : ''}${secTitle('حديقة غِراسي')}${garden}</div></div>`;
  }
  let qiyamPick = 0;

  function shawqArt() {
    const defs = `<defs><linearGradient id="shGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1bf"/><stop offset=".5" stop-color="#e6c06a"/><stop offset="1" stop-color="#b8862e"/></linearGradient>
      <linearGradient id="shLeaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9dc8f"/><stop offset="1" stop-color="#4f9a6a"/></linearGradient>
      <radialGradient id="shGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe7a0" stop-opacity=".9"/><stop offset="1" stop-color="#ffe7a0" stop-opacity="0"/></radialGradient></defs>`;
    const leaf = (x, y, r, sc) => `<path d="M0 0C6-4 9-11 0-20C-9-11-6-4 0 0z" transform="translate(${x} ${y}) rotate(${r}) scale(${sc || 1})" fill="url(#shLeaf)"/>`;
    const branch = `<path d="M-6 92C30 70 70 60 140 56" stroke="#8a6a3a" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      ${leaf(14, 80, 60)}${leaf(32, 72, -30, .9)}${leaf(52, 66, 70)}${leaf(72, 62, -20, .85)}${leaf(94, 59, 75, .8)}${leaf(116, 57, -10, .7)}${leaf(134, 56, 70, .6)}`;
    return `<svg class="sh-moon" viewBox="0 0 120 110" aria-hidden="true">${defs}
        <circle cx="52" cy="52" r="50" fill="url(#shGlow)" class="sh-pulse"/>
        <path d="M62 14a40 40 0 1 0 22 70 34 34 0 1 1-22-70z" fill="url(#shGold)"/>
        <path d="M100 18l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#fff1bf" class="sh-twinkle"/>
        <circle cx="106" cy="62" r="1.8" fill="#fff6d8" class="sh-twinkle" style="animation-delay:-1.5s"/></svg>
      <svg class="sh-lant" viewBox="0 0 90 130" aria-hidden="true">
        <g class="sway" style="transform-origin:30px 0"><path d="M30 0v30" stroke="#e6c06a" stroke-width="1.4"/><circle cx="30" cy="62" r="30" fill="url(#shGlow)" opacity=".55" class="sh-pulse"/>
          <path d="M21 32h18l-4-6H25z" fill="url(#shGold)"/><path d="M18 36h24c4 9 4 33 0 42H18c-4-9-4-33 0-42z" fill="rgba(255,236,170,.22)" stroke="url(#shGold)" stroke-width="2.2"/>
          <path d="M30 36v42M23 40c-2 11-2 23 0 34M37 40c2 11 2 23 0 34" stroke="url(#shGold)" stroke-width="1.2" fill="none"/>
          <path d="M15 78h30l-4 6H19z" fill="url(#shGold)"/><circle cx="30" cy="89" r="3" fill="url(#shGold)"/></g>
        <g class="sway" style="transform-origin:72px 0;animation-delay:-3s"><path d="M72 0v58" stroke="#e6c06a" stroke-width="1.1"/><circle cx="72" cy="78" r="18" fill="url(#shGlow)" opacity=".5"/>
          <path d="M66 60h12l-3-4h-6z" fill="url(#shGold)"/><path d="M64 63h16c3 6 3 22 0 28H64c-3-6-3-22 0-28z" fill="rgba(255,236,170,.22)" stroke="url(#shGold)" stroke-width="1.8"/>
          <path d="M62 91h20l-3 4H65z" fill="url(#shGold)"/></g></svg>
      <svg class="sh-branch sh-branch-l" viewBox="0 0 150 100" aria-hidden="true">${branch}</svg>
      <svg class="sh-branch sh-branch-r" viewBox="0 0 150 100" aria-hidden="true">${branch}</svg>`;
  }
  function renderShawq() {
    const ri = ramadanInfo(); const R = C.ramadan;
    if (!ri) return '';
    const phrase = ramadanPhrase();
    const dateLine = `${dayName(ri.start)} ${gregStr(ri.start)}`;
    const main = ri.inRamadan
      ? `<div class="sh-welcome">${R.welcome}</div><div class="sh-sub">اليوم ${ri.dayOf} من رمضان — تقبّل الله صيامكم وقيامكم</div>`
      : `<div class="sh-row"><div class="sh-count" aria-live="polite"><span class="sh-num">${ri.days}</span><span class="sh-unit">${daysWord(ri.days)}</span></div>
           <div class="sh-side"><div class="sh-lead">بقي لرمضان</div><div class="sh-date"><b>${dateLine}</b><br><span>${ri.manual ? 'موعد مضبوط يدويًا' : 'موعد تقديري حتى ثبوت الرؤية'}</span></div></div></div>`;
    return `<section class="shawq" aria-labelledby="shTitle">${shawqArt()}<div class="sh-glow" aria-hidden="true"></div>
      <div class="sh-inner">
        <h2 id="shTitle" class="sh-title">أشواق إلى رمضان</h2>
        ${main}
        <div class="sh-phrase"><span class="sh-tag">زادُ اليوم</span> ${esc(phrase)}</div>
        <div class="sh-dua"><span>🤲</span><p>«${R.dua}»</p></div>
      </div></section>`;
  }

  function habitRow(h) {
    const v = habitVal(h, viewKey); const done = habitDone(h, viewKey);
    const ctl = h.type === 'count'
      ? `<div class="stepper"><button data-act="habit-dec" data-arg="${h.id}" aria-label="إنقاص">−</button><b>${v}/${h.target}</b><button data-act="habit-inc" data-arg="${h.id}" aria-label="زيادة">+</button></div>`
      : `<button class="check ${done ? 'on' : ''}" data-act="habit-toggle" data-arg="${h.id}" aria-label="تم">${CHECK}</button>`;
    return `<div class="habit"><div class="ic">${esc(h.icon || '🌿')}</div><div class="info"><b>${esc(h.name)}</b><span>${esc(h.desc || freqLabel(h))}${done && h.type === 'count' ? ' · ✓ اكتمل' : ''}</span></div>${ctl}</div>`;
  }

  /* ---------- القرآن ---------- */
  function renderQuran() {
    const r = rajabInfo(); const tk = todayKey(); const rd = rajabDay(tk); const js = juzStats(); const plan = planFor(rd.n, r.L);
    const todayPart = plan.length ? plan.map(j => { const st = juzStatus(j); const rec = state.juz[j] || {}; return `
      <div class="quran-today" style="margin-top:10px"><div class="juz-badge"><div><small>الجزء</small><b>${j}</b></div></div><div style="flex:1">
        <h3>${st === 'done' ? 'تمت قراءة الجزء ✓' : 'جزء اليوم'}</h3>
        ${st === 'partial' || (st === 'missed' && rec.pct) ? `<small style="color:var(--muted)">أنجزت ${rec.pct}% منه</small>` : ''}
        <div class="row" style="margin-top:8px">${st === 'done' ? `<button class="btn btn-soft btn-sm" data-act="juz-reset" data-arg="${j}">تراجع</button>` : `
          <button class="btn btn-primary btn-sm" data-act="juz-done" data-arg="${j}">تمت القراءة</button>
          <button class="btn btn-soft btn-sm" data-act="juz-missed" data-arg="${j}">لم أتم القراءة</button>
          <button class="btn btn-ghost btn-sm" data-act="juz-open" data-arg="${j}">إنجاز جزئي</button>`}</div></div></div>`; }).join('')
      : `<p style="color:var(--ink-2)">${rd.before ? `تبدأ خطة الختمة في 1 رجب (${dayName(r.start)} ${gregStr(r.start)}). يمكنك البدء مبكرًا إن شئت.` : 'انتهت أيام رجب — هذا موسم تعويض ما تأخر من أجزاء.'}</p>`;
    const nxt = nextUnreadJuz();
    const mk = makeupList();
    const grid = Array.from({ length: 30 }, (_, i) => { const j = i + 1; const st = juzStatus(j); const rec = state.juz[j] || {}; const pd = plannedDay(j, r.L);
      return `<button class="juz-cell ${st} ${plan.includes(j) ? 'today' : ''}" style="--p:${rec.pct || 0}%" data-act="juz-open" data-arg="${j}" aria-label="الجزء ${j}">${j}<small>${st === 'done' ? '✓' : pd + ' رجب'}</small></button>`; }).join('');
    return `${khatmasSection()}${secTitle(curPhase() === 'rajab' ? 'رحلتي مع القرآن' : 'ختمة رجب — لنُكمل ما بدأناه')}
      <article class="card">${cornerOrn('tl')}${textBlock('من هَدْي النبي ﷺ', '✦', C.quran.hadith, true)}${textBlock('دعاء', '🤲', C.quran.dua)}</article>
      <article class="card" style="margin-top:14px"><h3>تقدّم الختمة</h3><div class="progress"><i style="width:${js.pct}%"></i></div>
        <div class="stat-row"><div class="mini-stat"><b>${js.done}</b><span>مكتملة</span></div><div class="mini-stat"><b>${js.remaining}</b><span>متبقية</span></div><div class="mini-stat"><b>${js.missed}</b><span>مؤجّلة</span></div></div>
        ${r.L === 29 ? '<p class="note">رجب هذا العام 29 يومًا، لذا جُمع الجزءان 29 و30 في اليوم الأخير لتكتمل الختمة.</p>' : ''}</article>
      <article class="card" style="margin-top:14px"><h3>ورد اليوم ${rd.inRajab ? `· ${rd.n} رجب` : ''}</h3>${todayPart}
        ${nxt ? `<button class="btn btn-gold btn-block" style="margin-top:14px" data-act="juz-extra">أتممت جزءًا إضافيًا (الجزء ${nxt})</button>` : '<div class="congrats" style="margin-top:12px">ما شاء الله، اكتملت الختمة — تقبّل الله منك وزادك من فضله</div>'}</article>
      ${secTitle('قائمة التعويض', 'تُجدول في شعبان')}
      <article class="card">${mk.length ? mk.map(x => `<div class="makeup-item"><div class="num">${x.j}</div><div class="meta"><b>الجزء ${x.j}${x.pct ? ` · أنجزت ${x.pct}%` : ''}</b>${curPhase() === 'rajab' ? `مجدول: ${hijriStr(x.date, true)} (${gregStr(x.date, true)}) — ويمكنك تعويضه قبل انتهاء رجب` : curPhase() === 'shaban' ? `مجدول: ${hijriStr(x.date, true)} (${gregStr(x.date, true)}) — ويمكنك تعويضه في أي يوم` : 'من ختمة رجب — يمكنك إكماله متى شئت'}</div><button class="btn btn-primary btn-sm" data-act="juz-done" data-arg="${x.j}">عوّضته</button></div>`).join('') : '<div class="empty">لا توجد أجزاء مؤجّلة 🌿</div>'}</article>
      ${secTitle('جدول الأجزاء', 'اضغط أي جزء')}
      <article class="card"><div class="juz-grid">${grid}</div>
        <div class="legend"><span><i style="background:var(--emerald)"></i>مكتمل</span><span><i style="background:#fbf0dc;border:1px solid var(--gold)"></i>مؤجّل</span><span><i style="background:#fff;border:1px solid var(--line)"></i>قادم</span><span><i style="outline:2px solid var(--gold);background:#fff"></i>جزء اليوم</span></div></article>`;
  }
  function khatmasSection() {
    const p = curPhase(); if (p === 'rajab' && !(state.khatmas || []).length) return '';
    const tk = todayKey(); const y = seasonBounds().year; const js = juzStats();
    const cards = (state.khatmas || []).slice().reverse().map(km => {
      const ks = khatmaStats(km); const n = diff(tk, km.start) + 1; const plan = juzForDay(n, km.len);
      const nxt = (() => { for (let j = 1; j <= 30; j++) if (!(km.juz[j] || {}).done) return j; return null; })();
      return `<article class="card khatma">${cornerOrn('tl')}<h3>📗 ${esc(km.title)}</h3>
        <div class="progress"><i style="width:${ks.pct}%"></i></div>
        <div class="stat-row"><div class="mini-stat"><b>${ks.done}</b><span>مكتملة</span></div><div class="mini-stat"><b>${ks.remaining}</b><span>متبقية</span></div><div class="mini-stat"><b>${ks.pct}%</b><span>من الختمة</span></div></div>
        ${plan.length ? `<p style="margin-top:10px"><b>ورد اليوم:</b> ${plan.map(j => `<button class="chip ${(km.juz[j] || {}).done ? 'on' : ''}" data-act="kj-toggle" data-arg="${km.id}|${j}">الجزء ${j}${(km.juz[j] || {}).done ? ' ✓' : ''}</button>`).join(' ')}</p>` : ''}
        ${nxt ? `<button class="btn btn-gold btn-block" style="margin-top:10px" data-act="kj-toggle" data-arg="${km.id}|${nxt}">أتممت الجزء ${nxt}</button>` : '<div class="congrats" style="margin-top:10px">ما شاء الله، اكتملت الختمة — تقبّل الله منك</div>'}
        <div class="juz-grid" style="margin-top:12px">${Array.from({ length: 30 }, (_, i) => { const j = i + 1; const r = km.juz[j] || {}; return `<button class="juz-cell ${r.done ? 'done' : ''} ${plan.includes(j) ? 'today' : ''}" data-act="kj-toggle" data-arg="${km.id}|${j}" aria-label="الجزء ${j}">${j}<small>${r.done ? '✓' : ''}</small></button>`; }).join('')}</div>
        <p class="note">سجلّ مستقل لهذه الختمة؛ كل جزء يُحتسب فيها مرة واحدة. اضغط الجزء لتسجيله أو إلغائه.</p></article>`; }).join('');
    const can = (p === 'shaban' || p === 'ramadan');
    const has = (state.khatmas || []).some(k => k.phase === p && k.year === y && khatmaStats(k).done < 30);
    return `${secTitle(p === 'rajab' ? 'ختمات أخرى' : 'ختماتي في ' + (p === 'shaban' ? 'شعبان' : 'رمضان'))}
      ${can ? `<article class="card">${cornerOrn('tl')}<p>${js.missed ? `<b>لنُكمل ما بدأناه:</b> بقي من ختمة رجب ${js.missed} ${js.missed < 11 && js.missed > 2 ? 'أجزاء' : 'جزءًا'} في قائمة التعويض أدناه، ويمكنك إكمالها بالتوازي مع ختمة جديدة.` : 'يمكنك بدء ختمة جديدة بسجلّ مستقل، بالتوازي مع ختمة رجب.'}</p>
        ${has ? '' : `<button class="btn btn-primary btn-block" style="margin-top:10px" data-act="khatma-start">ابدأ ${p === 'shaban' ? 'ختمة شعبان' : 'ختمة رمضان'}</button>`}
        ${has ? `<button class="btn btn-ghost btn-block" style="margin-top:10px" data-act="khatma-start">ابدأ ختمة إضافية</button>` : ''}</article>` : ''}
      ${cards}`;
  }
  function openJuz(j) {
    const rec = state.juz[j] || {}; const st = juzStatus(j); const r = rajabInfo();
    openSheet(`<div class="sheet-head"><h2>الجزء ${j}</h2><button class="close-x" data-act="close">×</button></div>
      <p style="color:var(--ink-2)">مخطط له في ${plannedDay(j, r.L)} رجب · الحالة: <b>${{ done: 'مكتمل', missed: 'مؤجّل للتعويض', partial: 'إنجاز جزئي', pending: 'قادم' }[st]}</b>${rec.done && rec.date ? ` · قُرئ في ${gregStr(rec.date, true)}` : ''}</p>
      <div class="field" style="margin-top:12px"><label>إنجاز جزئي</label><div class="row">${[25, 50, 75].map(p => `<button class="chip ${rec.pct === p && !rec.done ? 'on' : ''}" data-act="juz-pct" data-arg="${j}|${p}">${p}%</button>`).join('')}</div></div>
      <div class="row" style="margin-top:6px"><button class="btn btn-primary" data-act="juz-done" data-arg="${j}">تمت القراءة</button>${!rec.done ? `<button class="btn btn-soft" data-act="juz-missed" data-arg="${j}">لم أتم — إلى التعويض</button>` : ''}</div>
      ${state.juz[j] ? `<button class="btn btn-ghost btn-block" style="margin-top:10px" data-act="juz-reset" data-arg="${j}">إعادة تعيين حالة الجزء</button>` : ''}
      <p class="note">يُحتسب كل جزء مرة واحدة فقط مهما تكرر تسجيله.</p>`);
  }

  /* ---------- غراسي ---------- */
  let duaCat = 'family';
  function renderGhiras() {
    const active = state.habits.filter(h => !h.archived); const archived = state.habits.filter(h => h.archived);
    const list = active.length ? active.map(h => `<div class="habit ${h.paused ? 'paused' : ''}"><div class="ic">${esc(h.icon)}</div><div class="info"><b>${esc(h.name)}${h.paused ? ' · موقوف' : ''}</b><span>${freqLabel(h)} · ${h.type === 'count' ? 'عداد — الهدف ' + h.target : 'تم / لم يتم'}${h.reminderOn ? ' · ⏰ ' + h.reminder : ''}</span></div><button class="btn btn-soft btn-sm" data-act="habit-edit" data-arg="${h.id}">تعديل</button></div>`).join('')
      : '<div class="empty">لم تُضف غِراسًا شخصية بعد. أمثلة: قراءة سورة يس، أذكار الصباح، صلاة الضحى، قراءة كتاب ديني.</div>';
    return `${secTitle('غِراسي الخاصة')}
      <article class="card">${cornerOrn('tl')}${list}<button class="btn btn-primary btn-block" style="margin-top:14px" data-act="habit-new">＋ أضف غرسة شخصية</button></article>
      ${archived.length ? `${secTitle('الأرشيف', 'إنجازاتها محفوظة')}<article class="card">${archived.map(h => `<div class="habit paused"><div class="ic">${esc(h.icon)}</div><div class="info"><b>${esc(h.name)}</b><span>مؤرشفة</span></div><button class="btn btn-soft btn-sm" data-act="habit-edit" data-arg="${h.id}">عرض</button></div>`).join('')}</article>` : ''}
      <div id="duabook"></div>${secTitle('دعوات أحملها إلى رمضان', 'دفتري الشخصي')}${duaBookSection()}
      <div id="duas"></div>${secTitle('من القلب إلى السماء', 'أدعية مأثورة')}${duaLibrary()}`;
  }
  function duaLibrary() {
    const cats = [{ id: 'fav', title: '⭐ المفضّلة' }].concat(C.duaCategories);
    const items = duaCat === 'fav' ? C.duas.filter(d => state.favorites.includes(d.id)) : C.duas.filter(d => d.cat.includes(duaCat));
    return `<article class="card"><div class="tabs">${cats.map(c => `<button class="chip ${duaCat === c.id ? 'on' : ''}" data-act="dua-cat" data-arg="${c.id}">${c.title}</button>`).join('')}</div>
      <div style="margin-top:12px">${items.length ? items.map(d => `<div class="dua-item"><button class="fav ${state.favorites.includes(d.id) ? 'on' : ''}" data-act="fav" data-arg="${d.id}" aria-label="حفظ في المفضّلة">★</button><span class="tag-mathur">مأثور</span><p class="sacred sm">${d.text}</p><span class="src">${d.source}</span></div>`).join('') : '<div class="empty">لم تحفظ أدعية مفضّلة بعد. اضغط ★ بجانب أي دعاء.</div>'}</div></article>`;
  }
  function openHabitForm(id) {
    const h = id ? Object.assign({}, state.habits.find(x => x.id === id)) : { id: null, name: '', desc: '', icon: '📖', type: 'check', target: 1, freq: 'daily', days: [], reminderOn: false, reminder: '20:00', duaId: '' };
    const f = habitDraft = h;
    const body = () => `<div class="sheet-head"><h2>${id ? 'تعديل الغرسة' : 'غرسة شخصية جديدة'}</h2><button class="close-x" data-act="close">×</button></div>
      <div class="field"><label for="hName">اسم العمل</label><input class="input" id="hName" maxlength="60" value="${esc(f.name)}" placeholder="مثال: قراءة سورة يس"></div>
      <div class="field"><label for="hDesc">وصف (اختياري)</label><input class="input" id="hDesc" maxlength="120" value="${esc(f.desc)}"></div>
      <div class="field"><label>الأيقونة</label><div class="icon-pick">${C.habitIcons.map(ic => `<button class="${f.icon === ic ? 'on' : ''}" data-act="hf-icon" data-arg="${ic}">${ic}</button>`).join('')}</div></div>
      <div class="field"><label>نوع المتابعة</label><div class="row"><button class="chip ${f.type === 'check' ? 'on' : ''}" data-act="hf-type" data-arg="check">تم / لم يتم</button><button class="chip ${f.type === 'count' ? 'on' : ''}" data-act="hf-type" data-arg="count">عداد رقمي</button></div></div>
      ${f.type === 'count' ? `<div class="field"><label for="hTarget">الهدف العددي</label><input class="input" id="hTarget" type="number" min="1" inputmode="numeric" value="${f.target || 1}"></div>` : ''}
      <div class="field"><label>التكرار</label><div class="row">${[['daily', 'يومي'], ['weekly', 'أسبوعي'], ['days', 'أيام محددة'], ['once', 'مرة واحدة']].map(o => `<button class="chip ${f.freq === o[0] ? 'on' : ''}" data-act="hf-freq" data-arg="${o[0]}">${o[1]}</button>`).join('')}</div></div>
      ${f.freq === 'weekly' || f.freq === 'days' ? `<div class="field"><label>${f.freq === 'weekly' ? 'يوم الأسبوع' : 'الأيام'}</label><div class="row">${WD.map((w, i) => `<button class="chip ${(f.days || []).includes(i) ? 'on' : ''}" data-act="hf-day" data-arg="${i}">${w}</button>`).join('')}</div></div>` : ''}
      <div class="set-row"><div class="lbl"><b>تذكير اختياري</b><span>يظهر أثناء فتح التطبيق، وكإشعار إن سمح المتصفح</span></div>${f.reminderOn ? `<input class="input" type="time" id="hRem" value="${f.reminder}">` : ''}<label class="switch"><input type="checkbox" id="hRemOn" ${f.reminderOn ? 'checked' : ''} data-act="hf-rem"><span></span></label></div>
      <div class="field" style="margin-top:12px"><label for="hDua">دعاء من مكتبة الأدعية (اختياري)</label><select id="hDua"><option value="">— بدون —</option>${C.duas.map(d => `<option value="${d.id}" ${f.duaId === d.id ? 'selected' : ''}>${d.text.replace(/[«»﴿﴾]/g, '').slice(0, 60)}… (${d.source})</option>`).join('')}</select></div>
      <button class="btn btn-primary btn-block" data-act="hf-save">${id ? 'حفظ التعديلات' : 'إضافة الغرسة'}</button>
      ${id ? `<div class="row" style="margin-top:10px">${!f.archived ? `<button class="btn btn-soft" data-act="hf-pause">${f.paused ? 'استئناف' : 'إيقاف مؤقت'}</button>` : ''}<button class="btn btn-soft" data-act="hf-archive">${f.archived ? 'استعادة من الأرشيف' : 'أرشفة'}</button></div>
        ${f.archived ? `<button class="btn btn-ghost btn-block" style="margin-top:10px;color:#954634;border-color:#c99" data-act="hf-delete">حذف نهائي مع سجلاته</button>` : ''}<p class="note">الإيقاف والأرشفة لا يحذفان الإنجازات السابقة.</p>` : ''}`;
    habitFormRender = () => { captureHabitForm(); $('.sheet-panel').innerHTML = '<div class="sheet-grip"></div>' + body(); };
    openSheet(body());
  }
  let habitDraft = null, habitFormRender = null;
  function captureHabitForm() {
    const f = habitDraft; if (!f) return; const v = s => { const e = $(s); return e ? e.value : null; };
    if (v('#hName') !== null) f.name = v('#hName'); if (v('#hDesc') !== null) f.desc = v('#hDesc');
    if (v('#hTarget') !== null) f.target = Math.max(1, parseInt(v('#hTarget'), 10) || 1);
    if (v('#hRem') !== null) f.reminder = v('#hRem'); if (v('#hDua') !== null) f.duaId = v('#hDua');
  }

  /* ---------- المحصلة ---------- */
  function monthCalendar(start, len, tk) {
    let cal = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'].map(w => `<div class="wd">${w}</div>`).join('');
    for (let i = 0; i < wday(start); i++) cal += '<div class="cal-day empty"></div>';
    const juzDates = new Set(Object.values(state.juz).filter(x => x.done).map(x => x.date));
    (state.khatmas || []).forEach(km => Object.values(km.juz || {}).forEach(x => { if (x.done) juzDates.add(x.date); }));
    for (let i = 0; i < len; i++) {
      const k = addDays(start, i); const d = getDay(k); const future = k > tk; const dots = [];
      if (juzDates.has(k)) dots.push('#1f6b4f');
      if (d.dhikr && Object.values(d.dhikr).some(v => v > 0)) dots.push('#c89b3c');
      if (state.qiyam[k] || (state.taraweeh || {})[k]) dots.push('#1d3557');
      if ((d.ghirsa && d.ghirsa.done) || d.fast || d.rfast === 'done' || (d.step && d.step.done) || (d.habits && Object.values(d.habits).some(v => v > 0))) dots.push('#6b7d3a');
      cal += `<button class="cal-day ${dots.length ? 'has' : ''} ${k === tk ? 'today' : ''} ${future ? 'future' : ''}" ${future ? 'disabled' : ''} data-act="cal-day" data-arg="${k}">${i + 1}<small>${gregStr(k, true).split(' ')[0]}</small><span class="dots">${dots.map(c => `<i style="background:${c}"></i>`).join('')}</span></button>`;
    }
    return cal;
  }
  function renderSummary() {
    const rg = summaryRange || curPhase(); const t = totals(); const js = juzStats(); const SB = seasonBounds(); const tk = todayKey();
    const names = { rajab: 'رجب', shaban: 'شعبان', ramadan: 'رمضان' };
    const stat = (icon, val, label, small) => `<div class="stat"><div class="si">${icon}</div><b>${val}</b><span>${label}</span>${small ? `<small>${small}</small>` : ''}</div>`;
    const habitStats = state.habits.map(h => { const o = t.habits[h.id] || { sum: 0, days: 0, full: 0 }; return stat(esc(h.icon), h.type === 'count' ? o.sum : o.days, esc(h.name), h.type === 'count' ? `أيام بلغت الهدف: ${o.full}` : 'يومًا'); }).join('');
    const calPhase = rg === 'all' ? curPhase() : rg; const mb = SB[calPhase]; const mStart = mb[0], mLen = mb[2];
    const cal = monthCalendar(mStart, mLen, tk);
    // رسم بياني للأذكار
    const W = 600, Hh = 170, bw = W / mLen; let maxV = 100; const rows = [];
    for (let i = 0; i < mLen; i++) { const d = getDay(addDays(mStart, i)).dhikr || {}; const vals = C.dhikr.map(x => d[x.id] || 0); rows.push(vals); maxV = Math.max(maxV, vals.reduce((a, b) => a + b, 0)); }
    let bars = '';
    rows.forEach((vals, i) => { let y = Hh - 20; vals.forEach((v, j) => { const h = v / maxV * (Hh - 36); if (h > 0) { y -= h; bars += `<rect x="${W - (i + 1) * bw + 2}" y="${y.toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${DHIKR_COLORS[C.dhikr[j].id]}"/>`; } }); if ((i + 1) % 5 === 0 || i === 0) bars += `<text x="${W - (i + 0.5) * bw}" y="${Hh - 4}" text-anchor="middle" font-size="11" fill="#7c8774">${i + 1}</text>`; });
    const chart = `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="الأذكار اليومية خلال ${names[calPhase]}"><line x1="0" x2="${W}" y1="${Hh - 20}" y2="${Hh - 20}" stroke="#e2d9c0"/>${bars}</svg>
      <div class="legend">${C.dhikr.map(x => `<span><i style="background:${DHIKR_COLORS[x.id]}"></i>${x.title}</span>`).join('')}</div>`;
    let streak = ''; for (let i = 0; i < mLen; i++) { const k = addDays(mStart, i); const d = getDay(k); const any = (d.dhikr && Object.values(d.dhikr).some(v => v > 0)) || d.fast || d.rfast === 'done' || (d.step && d.step.done) || (d.ghirsa && d.ghirsa.done) || state.qiyam[k] || (state.taraweeh || {})[k] || Object.values(state.juz).some(x => x.done && x.date === k) || (d.habits && Object.values(d.habits).some(v => v > 0)); streak += `<rect x="${W - (i + 1) * bw + 2}" y="4" width="${bw - 4}" height="22" rx="6" fill="${any ? '#4f9a78' : (k > tk ? '#f3eedf' : '#e7dfc8')}"/>`; }
    const khatmaStatsHtml = (state.khatmas || []).filter(km => rg === 'all' || km.phase === rg).map(km => { const ks = khatmaStats(km); return stat('📗', ks.done + '/30', esc(km.title), ks.pct + '% من الختمة'); }).join('');
    const quranSec = rg === 'rajab'
      ? `${stat('📖', js.done, 'جزءًا مكتملًا')}${stat('🌙', js.pct + '%', 'نسبة إتمام الختمة')}${stat('⏳', js.remaining, 'جزءًا متبقيًا')}${stat('🗓️', js.missed, 'جزءًا مؤجّلًا')}`
      : `${stat('📖', t.juzRead, rg === 'all' ? 'جزءًا قُرئ في الرحلة' : 'جزءًا قُرئ في ' + names[rg])}${stat('🌱', js.done + '/30', 'ختمة رجب', js.missed ? js.missed + ' أجزاء للتعويض' : 'مكتملة الأجزاء المسجّلة')}${khatmaStatsHtml}`;
    const worship = [stat('🌌', t.nights, 'ليلة قيام'), stat('🕌', t.rakaat, 'ركعة في قيام الليل')];
    if (rg === 'ramadan' || rg === 'all') worship.push(stat('🏮', t.taraNights, 'ليلة تراويح', t.taraRakaat + ' ركعة'), stat('🌃', t.worshipNights, 'ليلة قيام أو تراويح', 'تُحسب الليلة مرة واحدة'), stat('🌙', t.rfast, 'يومًا صمته من رمضان', t.rExcuse ? 'أيام العذر: ' + t.rExcuse : ''));
    if (rg !== 'ramadan') worship.push(stat('☀️', t.fasts, rg === 'shaban' ? 'يوم صيام في شعبان' : 'يوم صيام نافلة'));
    worship.push(stat('🌱', t.ghiras, 'غرسة يوم مكتملة'));
    if (rg === 'shaban' || rg === 'all') worship.push(stat('👣', t.steps, 'خطوة نحو رمضان'));
    worship.push(stat('🤲', t.bookPrays, 'مرة دعوت من دفتري'));
    const extras = [];
    if ((rg === 'shaban' || rg === 'all') && state.letter && state.letter.savedAt) extras.push(stat('💌', '✓', 'كتبت رسالتك إلى رمضان'));
    if ((rg === 'ramadan' || rg === 'all') && (state.ramadanGoals || []).length) { const g = state.ramadanGoals; extras.push(stat('🎯', g.filter(x => x.done).length + '/' + g.length, 'من أهدافي في رمضان')); }
    const title = rg === 'all' ? 'محصّلة الرحلة كاملة' : 'محصّلة ' + names[rg];
    return `${secTitle(title)}
      <div class="range-toggle tabs">${[['rajab', 'محصّلة رجب'], ['shaban', 'محصّلة شعبان'], ['ramadan', 'محصّلة رمضان'], ['all', 'الرحلة كاملة']].map(([k, l]) => `<button class="chip ${rg === k ? 'on' : ''}" data-act="range" data-arg="${k}">${l}</button>`).join('')}</div>
      <div class="callout info">هذه الأرقام تنظيمية لمتابعة الاستمرارية فقط، ولا تُجمع في درجة واحدة، وليست مقياسًا للأجر أو التقوى.</div>
      ${secTitle('القرآن')}<div class="stats-grid">${quranSec}</div>
      ${secTitle('الذكر')}<div class="stats-grid">${stat('📿', t.istighfar.toLocaleString('en'), 'مجموع الاستغفار')}${stat('💚', t.salawat.toLocaleString('en'), 'الصلاة على النبي ﷺ')}${stat('✨', t.hawqala.toLocaleString('en'), 'مجموع الحوقلة')}</div>
      ${secTitle('العبادات والأعمال')}<div class="stats-grid">${worship.join('')}${extras.join('')}</div>
      ${state.habits.length ? `${secTitle('غِراسي الخاصة')}<div class="stats-grid">${habitStats}</div>` : ''}
      ${secTitle('تقويم ' + names[calPhase], 'اضغط يومًا لمراجعته')}<article class="card"><div class="cal">${cal}</div>
        <div class="legend"><span><i style="background:#1f6b4f"></i>قرآن</span><span><i style="background:#c89b3c"></i>أذكار</span><span><i style="background:#1d3557"></i>قيام وتراويح</span><span><i style="background:#6b7d3a"></i>غِراس وصيام</span></div></article>
      ${secTitle('الأذكار اليومية')}<article class="card">${chart}</article>
      ${secTitle('الاستمرارية', 'كل يوم فيه عمل مسجّل')}<article class="card"><svg class="chart" viewBox="0 0 ${W} 30">${streak}</svg><p class="note">أيام فيها عمل مسجّل: ${t.activeDays} — كل خطوة محفوظة، ولا لوم على ما فات.</p></article>
      ${secTitle('حديقة غِراسي')}<div class="garden-wrap">${gardenSVG(gardenPoints(), true)}<div class="garden-caption">${gardenCaption()}</div></div>`;
  }
  function gardenCaption() {
    const p = curPhase();
    const lead = p === 'shaban' ? '💧 موسم السُّقيا: تنبت البراعم على غِراسك' : p === 'ramadan' ? '🌸 موسم الإزهار: تتفتح الأزهار وتضيء الفوانيس' : '🌿 موسم الغرس: شتلتك تكبر مع ما تسجّله';
    return lead + '. الحديقة ترافقك من رجب إلى رمضان ولا تذبل أبدًا، وهي تمثيل بصري لما سجّلته فقط، وليست مقياسًا للأجر أو قبول الأعمال.';
  }
  function openDayDetail(k) {
    const d = getDay(k); const g = d.ghirsa && C.ghiras.find(x => x.id === d.ghirsa.id);
    const juzRead = Object.keys(state.juz).filter(j => state.juz[j].done && state.juz[j].date === k);
    const pdk = phaseDay(k);
    const q = state.qiyam[k];
    const lines = [
      ['📖 ختمة رجب', juzRead.length ? 'الجزء ' + juzRead.join('، ') : '—'],
      ...C.dhikr.map(x => ['📿 ' + x.title, (d.dhikr || {})[x.id] || 0]),
      ['🌌 قيام الليل (مساء هذا اليوم)', q ? q.rakaat + ' ركعات' : '—'],
      ['☀️ الصيام', d.fast ? 'تم' : (d.rfast === 'done' ? 'صيام رمضان ✓' : (d.rfast ? 'عذر' : '—'))],
      ...((state.taraweeh || {})[k] ? [['🏮 التراويح (مساء هذا اليوم)', state.taraweeh[k].rakaat + ' ركعات']] : []),
      ...(d.step ? [['👣 خطوة نحو رمضان', C.steps[d.step.i] + (d.step.done ? ' ✓' : '')]] : []),
      ...(state.khatmas || []).map(km => [esc('📗 ' + km.title), Object.keys(km.juz || {}).filter(j => km.juz[j].done && km.juz[j].date === k).map(j => 'الجزء ' + j).join('، ') || '—']),
      ['🌱 غرسة اليوم', g ? g.title + (d.ghirsa.done ? ' ✓' : ' (لم تُتم)') : '—'],
      ...state.habits.filter(h => (d.habits || {})[h.id]).map(h => [esc(h.icon + ' ' + h.name), h.type === 'count' ? d.habits[h.id] + '/' + h.target : '✓'])
    ];
    openSheet(`<div class="sheet-head"><h2>${dayName(k)} ${hijriStr(k, true)}</h2><button class="close-x" data-act="close">×</button></div><p style="color:var(--muted)">${gregStr(k)}</p>
      <article class="card" style="margin-top:8px">${lines.map(l => `<div class="set-row"><div class="lbl"><b>${l[0]}</b></div><span>${l[1]}</span></div>`).join('')}</article>
      <button class="btn btn-primary btn-block" style="margin-top:12px" data-act="edit-day" data-arg="${k}">فتح هذا اليوم وتعديل إنجازاته</button>`);
  }

  /* ---------- الإعدادات ---------- */
  let installEvt = null;
  function renderSettings() {
    const s = state.settings; const r = rajabInfo(); const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    const tzs = [['Asia/Amman', 'الأردن (عمّان) — افتراضي'], ['device', 'توقيت الجهاز'], ['Asia/Riyadh', 'السعودية'], ['Asia/Jerusalem', 'فلسطين (القدس)'], ['Asia/Damascus', 'سوريا'], ['Asia/Baghdad', 'العراق'], ['Asia/Kuwait', 'الكويت'], ['Asia/Dubai', 'الإمارات'], ['Asia/Qatar', 'قطر'], ['Africa/Cairo', 'مصر'], ['Africa/Casablanca', 'المغرب'], ['Europe/Istanbul', 'تركيا'], ['Europe/London', 'المملكة المتحدة']];
    return `${secTitle('بداية شهر رجب')}
      <article class="card"><p style="color:var(--ink-2)">بداية الشهر المعتمدة: <b>${dayName(r.start)} ${gregStr(r.start)}</b> · عدد الأيام: <b>${r.L}</b></p>
        <div class="callout" style="margin:10px 0">التاريخ الهجري المحسوب (تقويم أم القرى) قد لا يطابق الرؤية الشرعية في بلدك. اضبط بداية الشهر وعدد أيامه وفق الإعلان الرسمي عن رؤية الهلال.</div>
        <div class="field"><label for="sStart">تاريخ 1 رجب (ميلادي)</label><input class="input" type="date" id="sStart" value="${r.start}" data-act="set-start"></div>
        <div class="field"><label>عدد أيام رجب</label><div class="row"><button class="chip ${r.L === 29 ? 'on' : ''}" data-act="set-len" data-arg="29">29 يومًا</button><button class="chip ${r.L === 30 ? 'on' : ''}" data-act="set-len" data-arg="30">30 يومًا</button></div></div>
        <button class="btn btn-ghost btn-block" data-act="set-auto">الرجوع إلى الحساب التلقائي</button></article>
      ${secTitle('موعد رمضان')}
      <article class="card">${(() => { const ri = ramadanInfo(); return ri ? `<p style="color:var(--ink-2)">أول رمضان المعتمد في العداد: <b>${dayName(ri.start)} ${gregStr(ri.start)}</b> ${ri.manual ? '(مضبوط يدويًا)' : '(تقديري — تقويم أم القرى)'}</p>` : ''; })()}
        <div class="callout" style="margin:10px 0">الموعد تقديري حتى ثبوت رؤية الهلال. عدّله هنا وفق الإعلان الرسمي في بلدك.</div>
        <div class="field"><label for="sRam">تاريخ 1 رمضان (ميلادي)</label><input class="input" type="date" id="sRam" value="${(ramadanInfo() || {}).start || ''}" data-act="set-ram"></div>
        <button class="btn btn-ghost btn-block" data-act="set-ram-auto">الرجوع إلى الموعد التقديري التلقائي</button></article>
      ${(() => { const SB = seasonBounds(); const f = k => `${dayName(k)} ${gregStr(k)}`; return `${secTitle('مواسم الرحلة')}
      <article class="card"><div class="set-row"><div class="lbl"><b>🌱 رجب</b><span>${f(SB.rajab[0])} · ${SB.rajab[2]} يومًا</span></div></div>
        <div class="set-row"><div class="lbl"><b>💧 شعبان</b><span>يبدأ تلقائيًا بعد رجب: ${f(SB.shaban[0])} · ${SB.shaban[2]} يومًا</span></div></div>
        <div class="set-row"><div class="lbl"><b>🌙 رمضان</b><span>${f(SB.ramadan[0])} (تقديري حتى ثبوت الرؤية)</span></div></div>
        <p class="note">تتغير هوية التطبيق (الاسم والألوان والزخارف) تلقائيًا مع كل شهر. لتصحيح البدايات وفق الإعلان الرسمي: عدّل «تاريخ 1 رجب» و«عدد أيام رجب» (فيتحدد أول شعبان)، و«تاريخ 1 رمضان».</p></article>
      ${secTitle('وضع المعاينة', 'تجريبي')}
      <article class="card"><p style="color:var(--ink-2)">عاين تصميم كل شهر وشاشات الانتقال ببيانات تجريبية منفصلة، دون تغيير التاريخ الحقيقي أو التأثير على إنجازاتك.</p>
        <div class="row" style="margin-top:10px"><button class="btn btn-soft btn-sm" data-act="prev" data-arg="rajab">🌱 تصميم رجب</button><button class="btn btn-soft btn-sm" data-act="prev" data-arg="shaban">💧 تصميم شعبان</button><button class="btn btn-soft btn-sm" data-act="prev" data-arg="ramadan">🌙 تصميم رمضان</button></div>
        <div class="row" style="margin-top:8px"><button class="btn btn-ghost btn-sm" data-act="prev" data-arg="shaban|transition">انتقال رجب ← شعبان</button><button class="btn btn-ghost btn-sm" data-act="prev" data-arg="ramadan|transition">انتقال شعبان ← رمضان</button><button class="btn btn-ghost btn-sm" data-act="prev" data-arg="ramadan|letter">💌 فتح رسالة رمضان</button></div></article>`; })()}
      ${secTitle('التوقيت')}
      <article class="card"><div class="field"><label for="sTz">المنطقة الزمنية</label><select id="sTz" data-act="set-tz">${tzs.map(t => `<option value="${t[0]}" ${s.tz === t[0] ? 'selected' : ''}>${t[1]}</option>`).join('')}</select></div>
        <div class="field"><label for="sNight">نهاية ليلة القيام (قبل الفجر)</label><select id="sNight" data-act="set-night">${[3, 4, 5, 6].map(h => `<option value="${h}" ${s.nightEndHour === h ? 'selected' : ''}>الساعة ${h}:00 صباحًا</option>`).join('')}</select></div></article>
      ${secTitle('تذكيرات الخير')}
      <article class="card"><div class="callout info">تظهر التذكيرات داخل التطبيق أثناء فتحه، وتصل كإشعارات نظام إن سمحت بذلك وكان المتصفح يدعمها. لا يضمن هذا التطبيق وصول الإشعارات المجدولة والتطبيق مغلق تمامًا، لأنه لا يستخدم خادمًا خارجيًا.</div>
        <div class="row" style="margin:12px 0">${perm === 'granted' ? '<span class="done-pill">✓ إشعارات النظام مفعّلة</span>' : perm === 'denied' ? '<span class="note">إشعارات النظام مرفوضة من إعدادات المتصفح.</span>' : perm === 'unsupported' ? '<span class="note">المتصفح لا يدعم إشعارات النظام.</span>' : '<button class="btn btn-gold" data-act="notif-perm">السماح بإشعارات النظام</button>'}<button class="btn btn-soft btn-sm" data-act="notif-test">تجربة تذكير</button></div>
        ${state.reminders.map(rm => `<div class="set-row"><div class="lbl"><b>${rm.icon} ${rm.title}</b><span>${rm.days.length === 7 ? 'يوميًا' : rm.days.map(d => (rm.id.includes('fast') ? 'مساء ' : '') + WD[d]).join('، ')}${rm.hint ? ' · ' + rm.hint : ''}</span></div><input class="input" type="time" value="${rm.time}" data-act="rem-time" data-arg="${rm.id}"><label class="switch"><input type="checkbox" ${rm.enabled ? 'checked' : ''} data-act="rem-toggle" data-arg="${rm.id}"><span></span></label></div>`).join('')}
        <p class="note">لا يُنسب لوقت الأربعاء بعد العصر فضيلة مخصوصة أو ضمان لاستجابة الدعاء؛ هو تذكير تنظيمي. تذكيرات الغِراس الشخصية تُضبط من صفحة «غِراسي».</p></article>
      ${CFG.showVisitorCount !== false ? `${secTitle('زوار التطبيق')}<article class="card">${SITE_OK
        ? `<div id="hitsSlot" class="hits-slot"></div><p style="margin-top:8px">الرقم الأول: مرات فتح التطبيق <b>اليوم</b>، والثاني: <b>الإجمالي</b> منذ تفعيل العداد.</p><a class="btn btn-soft btn-sm" style="margin-top:8px;text-decoration:none" href="${HITS_BASE}/" target="_blank" rel="noopener">عرض الإحصاءات المفصّلة ↗</a>`
        : '<p class="note">يظهر عدد الزوار على رابط الموقع المنشور فقط (github.io).</p>'}
        <p class="note">يُعدّ كل فتح للتطبيق مرة واحدة، دون جمع أي إنجازات أو بيانات شخصية.</p></article>` : ''}
      ${CFG.goatcounterCode && CFG.showVisitorCount !== false ? `${secTitle('زوار التطبيق')}<article class="card"><div class="visits"><span style="font-size:2rem">👥</span><div><b id="visitCount">${visits ? esc(visits.unique || visits.count) : '…'}</b><div style="color:var(--muted);font-size:.85rem">${visits ? 'زائرًا فتحوا التطبيق' + (visits.count ? ' · ' + esc(visits.count) + ' مرة فتح' : '') : (navigator.onLine ? 'جارٍ التحميل' : 'يظهر العدد عند الاتصال بالإنترنت')}</div></div></div><p class="note">يُعدّ عدد مرات فتح التطبيق فقط، دون أي إنجازات أو بيانات شخصية.</p></article>` : ''}
      ${secTitle('بياناتك وخصوصيتك')}
      <article class="card"><div class="callout info">جميع إنجازاتك محفوظة محليًا في هذا المتصفح على هذا الجهاز فقط، دون حسابات أو خوادم. إن مسحت بيانات المتصفح أو انتقلت إلى جهاز آخر فلن تظهر بياناتك هناك، لذا صدّر نسخة احتياطية بين حين وآخر.</div>
        ${!store.ok ? '<div class="callout" style="margin-top:8px">⚠️ التخزين المحلي غير متاح في هذا المتصفح الآن؛ ستبقى البيانات حتى إغلاق الصفحة فقط.</div>' : ''}
        <div class="row" style="margin-top:12px"><button class="btn btn-primary" data-act="export">تصدير نسخة احتياطية</button><button class="btn btn-soft" data-act="import">استعادة نسخة</button></div>
        <input type="file" id="importFile" accept="application/json,.json" hidden>
        <button class="btn btn-ghost btn-block" style="margin-top:12px;color:#954634;border-color:#c99" data-act="reset">مسح جميع البيانات</button></article>
      ${installEvt ? `${secTitle('التثبيت')}<article class="card"><button class="btn btn-gold btn-block" data-act="install">تثبيت «غِراس رجب» على الجهاز</button></article>` : ''}
      ${secTitle('عن المحتوى')}
      <article class="card"><p>تعتمد بطاقات الفضائل على أحاديث صحيحة موثّقة المصدر، ولا يُخصّ شهر رجب بعبادة أو فضيلة لم يثبت تخصيصها به؛ فالأعمال هنا أعمال صالحة عامة نستعد بها لرمضان.</p>
        <p class="note">${C.ghirsaNote} المحتوى الشرعي محفوظ في ملف مستقل (js/content.js) لتسهيل مراجعته وإضافة محتوى معتمد.</p></article>`;
  }

  /* ================= النافذة السفلية ================= */
  let sheetClose = null;
  function openSheet(html, onClose) {
    const sh = $('#sheet'); sh.hidden = false;
    sh.innerHTML = `<div class="sheet-backdrop" data-act="close"></div><div class="sheet-panel" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div>`;
    sheetClose = onClose || null; document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    const sh = $('#sheet'); if (sh.hidden) return; sh.hidden = true; sh.innerHTML = ''; document.body.style.overflow = '';
    habitDraft = null; habitFormRender = null; const cb = sheetClose; sheetClose = null; if (cb) cb(); render();
  }

  /* ---------- العداد ---------- */
  let counterId = null;
  function openCounter(id) {
    counterId = id; const x = C.dhikr.find(d => d.id === id);
    const mode = state.settings.counterMode === 'type' ? 'type' : 'tap';
    const display = (tag) => `<${tag} class="tapper ${tag === 'div' ? 'static' : ''}" id="tapper" ${tag === 'button' ? 'aria-label="اضغط مع كل ذكر"' : ''}><span id="cRing"></span><span class="inner"><span class="count" id="cCount">0</span><span class="of">من ${x.target}</span>${tag === 'button' ? '<span class="hint">اضغط مع كل ذكر</span>' : ''}</span></${tag}>`;
    const tapUI = `${display('button')}<div id="cMsg"></div>
        <div class="row" style="width:100%"><button class="btn btn-soft" data-act="c-undo">↶ تراجع عن ضغطة</button></div>`;
    const typeUI = `${display('div')}<div id="cMsg"></div>
        <div class="field" style="width:100%;margin:0"><label for="cManual">كم مرة ${x.verb || 'ذكرت'} اليوم؟</label>
          <input class="input type-big" id="cManual" type="number" min="0" max="100000" inputmode="numeric" placeholder="اكتب العدد هنا"></div>
        <div class="row" style="width:100%">${[33, 70, 100, 200].map(n => `<button class="chip" data-act="c-quick" data-arg="${n}">${n}</button>`).join('')}</div>
        <button class="btn btn-primary btn-block" data-act="c-set">اعتماد العدد في العداد</button>
        <p class="note" style="text-align:center;margin:0">يصبح عدّاد اليوم مساويًا للعدد الذي كتبته.</p>`;
    openSheet(`<div class="sheet-head"><h2>${x.title}</h2><button class="close-x" data-act="close">×</button></div>
      <div class="counter"><div class="phrase">${x.phrase}</div>
        <div class="seg" role="tablist" aria-label="طريقة التسجيل">
          <button class="${mode === 'tap' ? 'on' : ''}" data-act="c-mode" data-arg="tap" role="tab" aria-selected="${mode === 'tap'}">📿 ${x.tapLabel || 'أذكر الآن'}</button>
          <button class="${mode === 'type' ? 'on' : ''}" data-act="c-mode" data-arg="type" role="tab" aria-selected="${mode === 'type'}">✍️ أكتب العدد</button>
        </div>
        ${mode === 'tap' ? tapUI : typeUI}
        ${viewKey !== todayKey() ? `<p class="note">تسجّل ليوم ${dayName(viewKey)} ${gregStr(viewKey, true)}</p>` : ''}
      </div>
      ${textBlock('من هَدْي النبي ﷺ', '✦', x.hadith, true)}${textBlock(x.dua && x.dua.label ? x.dua.label : 'دعاء', '🤲', x.dua)}
      ${x.extra ? `<details class="block" style="margin-top:12px"><summary style="font-weight:800;color:var(--olive-d);cursor:pointer">عرض ${x.extra.title} الكاملة</summary><p class="sacred sm">${x.extra.text}</p><span class="src">${x.extra.source}</span></details>` : ''}
      <p class="note">${C.dhikrNote}</p>`);
    updateCounter(false);
    if (mode === 'tap') {
      const tp = $('#tapper');
      tp.addEventListener('pointerdown', e => { e.preventDefault(); bumpCounter(1); });
      tp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bumpCounter(1); } });
    } else {
      const inp = $('#cManual'); inp.value = counterVal() || ''; inp.addEventListener('keydown', e => { if (e.key === 'Enter') act('c-set'); });
    }
  }
  function counterVal() { return ((getDay(viewKey).dhikr || {})[counterId]) || 0; }
  function bumpCounter(n) {
    const d = ensureDay(viewKey); d.dhikr = d.dhikr || {}; const before = d.dhikr[counterId] || 0;
    d.dhikr[counterId] = Math.max(0, before + n); save(); vibrate(8);
    const t = C.dhikr.find(x => x.id === counterId).target;
    updateCounter(before < t && d.dhikr[counterId] >= t);
  }
  function updateCounter(justReached) {
    const v = counterVal(); const t = C.dhikr.find(x => x.id === counterId).target;
    $('#cCount').textContent = v; $('#cRing').innerHTML = ring(v, t, '100%', counterId);
    const m = $('#cMsg');
    if (v >= t) { if (justReached || !m.innerHTML) { m.innerHTML = '<div class="congrats">تقبّل الله منك وزادك من فضله 🌿</div>'; if (justReached) vibrate([20, 40, 20]); } }
    else m.innerHTML = '';
  }

  /* ================= التذكيرات ================= */
  function remindersToday() {
    const tk = todayKey(); const w = wday(tk);
    const ph = phaseOf(tk); const tomorrow = addDays(tk, 1); const ramS = seasonBounds().ramadan[0]; const toRam = diff(ramS, tomorrow);
    const base = state.reminders.filter(r => r.enabled && r.days.includes(w)).filter(r => {
      if (r.id === 'iftar-dua') return ph === 'ramadan';
      if (r.id === 'mon-fast' || r.id === 'thu-fast') return phaseOf(tomorrow) !== 'ramadan'; // لا تذكير بصيام النافلة في رمضان
      return true;
    }).map(r => {
      const o = { id: r.id, icon: r.icon, title: r.title, body: r.body, time: r.time };
      if ((r.id === 'mon-fast' || r.id === 'thu-fast') && toRam >= 1 && toRam <= 2) o.body = 'إن كان صيام الاثنين والخميس عادتك فصُمه إن استطعت؛ فقد نُهي عن تقدّم رمضان بصوم يوم أو يومين إلا لمن كانت له عادة.';
      return o;
    });
    const hab = state.habits.filter(h => h.reminderOn && h.reminder && habitDue(h, tk)).map(h => ({ id: 'h-' + h.id, icon: h.icon, title: h.name, body: 'تذكير بغرستك الشخصية.', time: h.reminder }));
    return base.concat(hab).sort((a, b) => a.time.localeCompare(b.time)).map(r => Object.assign(r, { key: r.id + '|' + tk, fired: !!state.fired[r.id + '|' + tk] }));
  }
  function notify(r) {
    state.notifLog.unshift({ icon: r.icon, title: r.title, body: r.body, at: Date.now() }); state.notifLog = state.notifLog.slice(0, 40);
    state.unread = (state.unread || 0) + 1; save(); renderNav(); toast(r.icon + ' ' + r.title + ' — ' + r.body);
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const opts = { body: r.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', dir: 'rtl', lang: 'ar', tag: r.key || r.id };
        if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(reg => reg.showNotification(r.title, opts)).catch(() => { new Notification(r.title, opts); });
        else new Notification(r.title, opts);
      }
    } catch (e) { }
  }
  function tick() {
    const tk = todayKey();
    if (tick.last && tick.last !== tk) { if (viewKey === tick.last) viewKey = tk; qiyamPick = 0; render(); }
    tick.last = tk;
    if (preview) return;
    const now = nowHM(); const nowMin = now.h * 60 + now.m;
    remindersToday().forEach(r => {
      if (r.fired) return; const [h, m] = r.time.split(':').map(Number); const tm = h * 60 + m;
      if (nowMin >= tm) { state.fired[r.key] = 1; if (nowMin - tm <= 90) notify(r); else save(); }
    });
    // تنظيف مفاتيح التذكير القديمة
    const ks = Object.keys(state.fired); if (ks.length > 200) { ks.filter(k => k.split('|')[1] < addDays(tk, -3)).forEach(k => delete state.fired[k]); save(); }
  }
  function openBell() {
    state.unread = 0; save(); renderNav();
    const list = remindersToday(); const nowM = (() => { const n = nowHM(); return n.h * 60 + n.m; })();
    openSheet(`<div class="sheet-head"><h2>🔔 تذكيرات الخير</h2><button class="close-x" data-act="close">×</button></div>
      <h3 style="font-size:1rem;margin:6px 0">تذكيرات اليوم</h3>
      ${list.length ? list.map(r => { const [h, m] = r.time.split(':').map(Number); const passed = h * 60 + m <= nowM; return `<div class="notif ${r.fired ? 'fired' : ''} ${passed && !r.fired ? 'passed' : ''}"><div class="ni">${esc(r.icon)}</div><div class="nt"><b>${esc(r.title)}</b><span>${esc(r.body)}</span></div><span style="font-weight:800;color:var(--olive-d)">${r.time}</span></div>`; }).join('') : '<div class="empty">لا توجد تذكيرات مفعّلة لهذا اليوم.</div>'}
      <h3 style="font-size:1rem;margin:16px 0 6px">آخر التنبيهات</h3>
      ${state.notifLog.length ? state.notifLog.slice(0, 12).map(n => `<div class="notif"><div class="ni">${esc(n.icon)}</div><div class="nt"><b>${esc(n.title)}</b><span>${esc(n.body)} · ${new Date(n.at).toLocaleString('ar-JO-u-nu-latn', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: tz() })}</span></div></div>`).join('') : '<div class="empty">لا تنبيهات بعد.</div>'}
      <button class="btn btn-soft btn-block" style="margin-top:14px" data-act="goto-settings">ضبط أوقات التذكيرات</button>`);
  }

  /* ================= النسخ الاحتياطي ================= */
  function exportData() {
    const data = JSON.stringify(Object.assign({ app: 'ghiras-rajab', exportedAt: new Date().toISOString() }, state), null, 2);
    const name = 'ghiras-rajab-backup-' + todayKey() + '.json';
    try {
      const blob = new Blob([data], { type: 'application/json' }); const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { }
    openSheet(`<div class="sheet-head"><h2>نسخة احتياطية</h2><button class="close-x" data-act="close">×</button></div>
      <p>بدأ تنزيل الملف <b>${name}</b>. إن لم يبدأ التنزيل، انسخ النص التالي واحفظه في مكان آمن.</p>
      <textarea class="input" id="exportText" rows="6" readonly style="direction:ltr;font-size:.75rem">${esc(data)}</textarea>
      <button class="btn btn-primary btn-block" style="margin-top:10px" data-act="copy-export">نسخ النص</button>`);
  }
  function openImport() {
    openSheet(`<div class="sheet-head"><h2>استعادة نسخة احتياطية</h2><button class="close-x" data-act="close">×</button></div>
      <div class="callout">ستحلّ النسخة المستعادة محلّ البيانات الحالية في هذا المتصفح.</div>
      <button class="btn btn-primary btn-block" style="margin-top:12px" data-act="pick-file">اختيار ملف النسخة (.json)</button>
      <p class="note" style="text-align:center">أو الصق نص النسخة:</p>
      <textarea class="input" id="importText" rows="5" style="direction:ltr;font-size:.8rem"></textarea>
      <button class="btn btn-soft btn-block" style="margin-top:10px" data-act="import-text">استعادة من النص</button>`);
  }
  function applyImport(text) {
    try {
      const s = JSON.parse(text);
      if (!s || typeof s !== 'object' || !s.days || !s.settings) throw new Error('bad');
      delete s.app; delete s.exportedAt;
      const base = defaultState(); state = Object.assign(base, s); state.settings = Object.assign(defaultState().settings, s.settings);
      save(); closeSheet(); toast('تمت استعادة النسخة الاحتياطية بنجاح'); render();
    } catch (e) { toast('تعذّرت قراءة النسخة — تأكد من صحة الملف'); }
  }

  /* ================= الأحداث ================= */
  function act(name, arg, el) {
    switch (name) {
      case 'tab': tab = arg; if (arg === 'today') { } closeSheetSilently(); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
      case 'close': closeSheet(); break;
      case 'day': {
        const tk = todayKey();
        if (arg === '0') viewKey = tk; else { const k = addDays(viewKey, +arg); if (k <= tk) viewKey = k; }
        qiyamPick = 0; render(); break;
      }
      case 'ghirsa-done': { const g = getGhirsa(viewKey); g.done = true; g.doneAt = Date.now(); save(); vibrate(15); toast('تقبّل الله غَرْسَتك 🌱'); render(); break; }
      case 'ghirsa-undo': { const g = getGhirsa(viewKey); g.done = false; save(); render(); break; }
      case 'ghirsa-next': { const g = getGhirsa(viewKey); if (g.done) break; g.skipped = g.skipped || []; g.skipped.push(g.id); g.id = pickGhirsa(viewKey, g.skipped); save(); render(); break; }
      case 'counter': openCounter(arg); break;
      case 'c-undo': bumpCounter(-1); break;
      case 'c-manual': { const v = parseInt($('#cManual').value, 10); if (v > 0) { bumpCounter(Math.min(v, 100000)); $('#cManual').value = ''; toast('أُضيف ' + v + ' — تقبّل الله'); } else toast('اكتب العدد أولًا'); break; }
      case 'c-quick': $('#cManual').value = arg; $('#cManual').focus(); break;
      case 'c-set': { const v = parseInt($('#cManual').value, 10); if (v >= 0 && !isNaN(v)) { bumpCounter(Math.min(v, 100000) - counterVal()); toast('صار العداد ' + counterVal() + ' — تقبّل الله'); } else toast('اكتب العدد أولًا'); break; }
      case 'c-mode': state.settings.counterMode = arg; save(); openCounter(counterId); break;
      case 'qiyam-pick': qiyamPick = +arg; { const o = $('#qiyamOther'); if (o) o.value = ''; } document.querySelectorAll('[data-act="qiyam-pick"]').forEach(b => b.classList.toggle('on', b.dataset.arg === arg)); break;
      case 'qiyam-save': {
        const other = parseInt(($('#qiyamOther') || {}).value, 10); const nk = nightKeyFor(viewKey);
        const n = other > 0 ? other : (qiyamPick || (state.qiyam[nk] || {}).rakaat || 0);
        if (!n) { toast('اختر عدد الركعات أولًا'); break; }
        state.qiyam[nk] = { rakaat: Math.min(n, 100), at: Date.now() }; save(); qiyamPick = 0; toast('تقبّل الله قيامك ✨'); render(); break;
      }
      case 'qiyam-clear': delete state.qiyam[nightKeyFor(viewKey)]; save(); qiyamPick = 0; render(); break;
      case 'fast': { const d = ensureDay(viewKey); d.fast = !d.fast; if (!d.fast) delete d.fast; else toast('تقبّل الله صيامك ☀️'); save(); render(); break; }
      case 'habit-toggle': case 'habit-inc': case 'habit-dec': {
        const h = state.habits.find(x => x.id === arg); const d = ensureDay(viewKey); d.habits = d.habits || {};
        const v = d.habits[arg] || 0;
        d.habits[arg] = name === 'habit-toggle' ? (v ? 0 : 1) : Math.max(0, v + (name === 'habit-inc' ? 1 : -1));
        if (!d.habits[arg]) delete d.habits[arg];
        save(); if (h && habitDone(h, viewKey) && !(name === 'habit-dec')) vibrate(10); render(); break;
      }
      case 'habit-new': openHabitForm(null); break;
      case 'habit-edit': openHabitForm(arg); break;
      case 'hf-icon': habitDraft.icon = arg; habitFormRender(); break;
      case 'hf-type': habitDraft.type = arg; habitFormRender(); break;
      case 'hf-freq': habitDraft.freq = arg; if (arg === 'weekly') habitDraft.days = (habitDraft.days || []).slice(0, 1); if ((arg === 'weekly' || arg === 'days') && !habitDraft.days.length) habitDraft.days = [wday(todayKey())]; habitFormRender(); break;
      case 'hf-day': { const i = +arg; if (habitDraft.freq === 'weekly') habitDraft.days = [i]; else { const s = new Set(habitDraft.days || []); s.has(i) ? s.delete(i) : s.add(i); habitDraft.days = [...s].sort(); } habitFormRender(); break; }
      case 'hf-rem': habitDraft.reminderOn = el.checked; habitFormRender(); break;
      case 'hf-save': {
        captureHabitForm(); const f = habitDraft;
        if (!f.name.trim()) { toast('اكتب اسم العمل'); break; }
        if ((f.freq === 'weekly' || f.freq === 'days') && !f.days.length) { toast('اختر يومًا واحدًا على الأقل'); break; }
        f.name = f.name.trim();
        if (f.id) { const i = state.habits.findIndex(x => x.id === f.id); state.habits[i] = f; }
        else { f.id = uid(); f.created = todayKey(); state.habits.push(f); }
        save(); toast('تم حفظ الغرسة 🌿'); closeSheet(); break;
      }
      case 'hf-pause': captureHabitForm(); habitDraft.paused = !habitDraft.paused; saveDraftOnly(); break;
      case 'hf-archive': captureHabitForm(); habitDraft.archived = !habitDraft.archived; habitDraft.paused = false; saveDraftOnly(); break;
      case 'hf-delete': {
        const id = habitDraft.id;
        confirmSheet('حذف الغرسة نهائيًا؟', 'سيُحذف العمل وجميع سجلاته من هذا المتصفح، ولا يمكن التراجع.', 'حذف نهائي', () => {
          state.habits = state.habits.filter(x => x.id !== id); Object.values(state.days).forEach(d => { if (d.habits) delete d.habits[id]; }); save(); toast('تم الحذف');
        }); break;
      }
      case 'goto-duas': tab = 'ghiras'; render(); setTimeout(() => { const e = $('#duas'); e && e.scrollIntoView({ behavior: 'smooth' }); }, 60); break;
      case 'dua-cat': duaCat = arg; render(); break;
      case 'fav': { const i = state.favorites.indexOf(arg); if (i >= 0) state.favorites.splice(i, 1); else { state.favorites.push(arg); toast('حُفظ في المفضّلة ⭐'); } save(); render(); break; }
      case 'juz-open': openJuz(+arg); break;
      case 'juz-done': { const j = +arg; if ((state.juz[j] || {}).done) { toast('هذا الجزء محتسب مسبقًا'); break; } setJuz(j, { done: true, pct: 100, missed: false }, todayKeyIfFuture()); toast('تقبّل الله — تمت قراءة الجزء ' + j + ' 📖'); closeSheetSilently(); render(); break; }
      case 'juz-missed': setJuz(+arg, { missed: true, done: false }, todayKeyIfFuture()); toast('أُضيف الجزء ' + arg + ' إلى قائمة التعويض'); closeSheetSilently(); render(); break;
      case 'juz-pct': { const [j, p] = arg.split('|').map(Number); setJuz(j, { pct: p, done: false }, todayKeyIfFuture()); toast('سُجّل إنجاز ' + p + '% من الجزء ' + j); closeSheetSilently(); render(); break; }
      case 'juz-reset': setJuz(+arg, null); closeSheetSilently(); render(); break;
      case 'juz-extra': { const j = nextUnreadJuz(); if (j) { setJuz(j, { done: true, pct: 100, missed: false }, todayKey()); toast('تقبّل الله — الجزء ' + j + ' 📖'); render(); } break; }
      case 'range': summaryRange = arg; render(); break;
      case 't-close': closeTransition(); break;
      case 'step-done': case 'step-undo': { const st = getStep(viewKey); st.done = name === 'step-done'; if (st.done) { st.doneAt = Date.now(); toast('خطوة مباركة نحو رمضان 👣'); vibrate(12); } save(); render(); break; }
      case 'letter-edit': openLetterEditor(); break;
      case 'letter-save': {
        const answers = {}; C.letter.questions.forEach((_, i) => { const v = ($('#lq' + i) || {}).value; if (v && v.trim()) answers[i] = v.trim(); });
        const text = (($('#lfree') || {}).value || '').trim();
        if (!text && !Object.keys(answers).length) { toast('اكتب شيئًا في رسالتك أولًا'); break; }
        state.letter = Object.assign(state.letter || {}, { answers, text, savedAt: Date.now(), year: seasonBounds().year }); save();
        closeSheet(); toast('حُفظت رسالتك — تنتظرك في رمضان 💌'); break;
      }
      case 'letter-open': openLetter(); break;
      case 'goto-book': tab = 'ghiras'; render(); setTimeout(() => { const e = $('#duabook'); e && e.scrollIntoView({ behavior: 'smooth' }); }, 60); break;
      case 'book-cat': bookCat = arg; render(); break;
      case 'book-new': openBookForm(null); break;
      case 'book-edit': openBookForm(arg); break;
      case 'book-save': {
        const text = (($('#bkText') || {}).value || '').trim(); const cat = ($('#bkCat') || {}).value || 'other';
        if (!text) { toast('اكتب نص الدعوة'); break; }
        state.duaBook = state.duaBook || [];
        if (arg) { const d = state.duaBook.find(x => x.id === arg); if (d) { d.text = text; d.cat = cat; d.updated = Date.now(); } }
        else state.duaBook.push({ id: uid(), cat, text, created: todayKey(), prayed: {} });
        save(); closeSheet(); toast('حُفظت الدعوة في دفترك 🤲'); break;
      }
      case 'book-del': { const id = arg; confirmSheet('حذف الدعوة؟', 'ستُحذف هذه الدعوة من دفترك.', 'حذف', () => { state.duaBook = (state.duaBook || []).filter(x => x.id !== id); save(); }); break; }
      case 'book-pray': { const d = (state.duaBook || []).find(x => x.id === arg); if (!d) break; const tk = todayKey(); d.prayed = d.prayed || {}; if (d.prayed[tk]) delete d.prayed[tk]; else { d.prayed[tk] = Date.now(); toast('تقبّل الله دعاءك 🤲'); } save(); render(); break; }
      case 'goal-add': { const v = (($('#goalIn') || {}).value || '').trim(); if (!v) { toast('اكتب الهدف أولًا'); break; } state.ramadanGoals = state.ramadanGoals || []; state.ramadanGoals.push({ id: uid(), text: v.slice(0, 120), done: false }); save(); render(); break; }
      case 'goal-toggle': { const g = (state.ramadanGoals || []).find(x => x.id === arg); if (g) { g.done = !g.done; save(); if (g.done) toast('ما شاء الله، تحقق هدفك 🎯'); render(); } break; }
      case 'goal-del': state.ramadanGoals = (state.ramadanGoals || []).filter(x => x.id !== arg); save(); render(); break;
      case 'rfast': { const d = ensureDay(viewKey); if (arg) d.rfast = arg; else delete d.rfast; if (arg === 'done') { toast('تقبّل الله صيامك 🌙'); vibrate(12); } save(); render(); break; }
      case 'rfast-ex': { const e = $('#rfastEx'); if (e) e.hidden = !e.hidden; break; }
      case 'tara-pick': taraPick = +arg; { const o = $('#taraOther'); if (o) o.value = ''; } document.querySelectorAll('[data-act="tara-pick"]').forEach(b => b.classList.toggle('on', b.dataset.arg === arg)); break;
      case 'tara-save': {
        const other = parseInt(($('#taraOther') || {}).value, 10); const nk = nightKeyFor(viewKey); state.taraweeh = state.taraweeh || {};
        const n = other > 0 ? other : (taraPick || (state.taraweeh[nk] || {}).rakaat || 0);
        if (!n) { toast('اختر عدد الركعات أولًا'); break; }
        state.taraweeh[nk] = { rakaat: Math.min(n, 100), at: Date.now() }; save(); taraPick = 0; toast('تقبّل الله قيامك 🏮'); render(); break;
      }
      case 'tara-clear': delete (state.taraweeh || {})[nightKeyFor(viewKey)]; save(); taraPick = 0; render(); break;
      case 'fast-day': { if (arg > todayKey()) break; const d = ensureDay(arg); if (d.fast) delete d.fast; else { d.fast = true; toast('سُجّل صيام ' + dayName(arg)); } save(); render(); break; }
      case 'khatma-start': startKhatma(curPhase()); toast('بدأت ختمة جديدة — بارك الله فيك 📗'); render(); break;
      case 'kj-toggle': {
        const [kid, js] = arg.split('|'); const km = (state.khatmas || []).find(x => x.id === kid); if (!km) break; const j = +js;
        if ((km.juz[j] || {}).done) delete km.juz[j]; else { km.juz[j] = { done: true, date: todayKey(), at: Date.now() }; toast('تقبّل الله — الجزء ' + j + ' من ' + km.title + ' 📖'); }
        save(); render(); break;
      }
      case 'prev': { const [ph, what] = arg.split('|'); startPreview(ph, what); break; }
      case 'prev-exit': exitPreview(); break;
      case 'cal-day': openDayDetail(arg); break;
      case 'edit-day': viewKey = arg; tab = 'today'; closeSheet(); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
      case 'set-len': state.settings.monthLength = +arg; if (state.settings.autoStart) { state.settings.autoStart = false; state.settings.rajabStart = rajabInfo().start; } save(); toast('تم ضبط عدد أيام رجب: ' + arg); render(); break;
      case 'set-ram-auto': state.settings.ramadanStart = null; save(); toast('عاد الموعد التقديري لرمضان'); render(); break;
      case 'set-auto': state.settings.autoStart = true; state.settings.rajabStart = null; state.settings.monthLength = null; save(); toast('عاد الحساب التلقائي'); render(); break;
      case 'notif-perm': try { Notification.requestPermission().then(() => render()); } catch (e) { toast('تعذّر طلب الإذن'); } break;
      case 'notif-test': notify({ icon: '🔔', title: 'تذكير تجريبي', body: 'هكذا ستظهر تذكيرات الخير.', key: 'test' + Date.now() }); break;
      case 'goto-settings': tab = 'settings'; closeSheet(); break;
      case 'export': if (preview) { toast('اخرج من وضع المعاينة أولًا'); break; } exportData(); break;
      case 'copy-export': { const t = $('#exportText'); t.select(); try { navigator.clipboard.writeText(t.value).then(() => toast('تم النسخ'), () => { document.execCommand('copy'); toast('تم النسخ'); }); } catch (e) { document.execCommand('copy'); } break; }
      case 'import': if (preview) { toast('اخرج من وضع المعاينة أولًا'); break; } openImport(); break;
      case 'pick-file': $('#importFile').click(); break;
      case 'import-text': applyImport($('#importText').value); break;
      case 'reset': if (preview) { toast('اخرج من وضع المعاينة أولًا'); break; } confirmSheet('مسح جميع البيانات؟', 'ستُحذف جميع الإنجازات والإعدادات من هذا المتصفح. ننصح بتصدير نسخة احتياطية أولًا.', 'مسح الكل', () => { state = defaultState(); save(); viewKey = todayKey(); toast('تم مسح البيانات'); }); break;
      case 'confirm-yes': { const f = confirmFn; confirmFn = null; f && f(); closeSheet(); break; }
      case 'install': if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); } break;
    }
  }
  function todayKeyIfFuture() { return tab === 'today' ? viewKey : todayKey(); }
  function saveDraftOnly() { const i = state.habits.findIndex(x => x.id === habitDraft.id); if (i >= 0) { state.habits[i] = habitDraft; save(); } toast(habitDraft.archived ? 'أُرشفت الغرسة مع حفظ إنجازاتها' : habitDraft.paused ? 'أُوقفت الغرسة مؤقتًا' : 'تم التحديث'); closeSheet(); }
  function closeSheetSilently() { const sh = $('#sheet'); if (!sh.hidden) { sh.hidden = true; sh.innerHTML = ''; document.body.style.overflow = ''; habitDraft = null; habitFormRender = null; } }
  let confirmFn = null;
  function confirmSheet(title, text, yes, fn) {
    confirmFn = fn;
    openSheet(`<div class="sheet-head"><h2>${title}</h2><button class="close-x" data-act="close">×</button></div><p>${text}</p>
      <div class="row" style="margin-top:14px"><button class="btn btn-danger" data-act="confirm-yes">${yes}</button><button class="btn btn-soft" data-act="close">إلغاء</button></div>`);
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (['rem-time', 'rem-toggle', 'set-start', 'set-ram', 'set-tz', 'set-night', 'hf-rem'].includes(a) && el.tagName === 'INPUT' && a !== 'hf-rem' && a !== 'rem-toggle') return;
    if (el.tagName === 'SELECT') return;
    if (a === 'hf-rem' || a === 'rem-toggle') return; // تُعالج في change
    if (el.id === 'tapper') return;
    act(a, el.dataset.arg, el);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if ($('#transition')) closeTransition(); else closeSheet(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card.tap[data-act]')) { e.preventDefault(); act(e.target.dataset.act, e.target.dataset.arg, e.target); }
  });
  document.addEventListener('change', e => {
    const el = e.target; const a = el.dataset.act;
    if (el.id === 'importFile') { const f = el.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => applyImport(rd.result); rd.readAsText(f); el.value = ''; return; }
    if (!a) return;
    if (a === 'hf-rem') { act(a, null, el); return; }
    if (a === 'rem-toggle' || a === 'rem-time') { const r = state.reminders.find(x => x.id === el.dataset.arg); if (a === 'rem-toggle') r.enabled = el.checked; else if (el.value) r.time = el.value; save(); toast('تم حفظ التذكير'); return; }
    if (a === 'set-start') { if (!el.value) return; state.settings.autoStart = false; state.settings.rajabStart = el.value; if (!state.settings.monthLength) state.settings.monthLength = rajabInfo().L; save(); toast('تم ضبط بداية رجب'); render(); return; }
    if (a === 'set-ram') { if (!el.value) return; state.settings.ramadanStart = el.value; save(); toast('تم ضبط موعد رمضان'); render(); return; }
    if (a === 'set-tz') { state.settings.tz = el.value; save(); viewKey = todayKey(); toast('تم تحديث المنطقة الزمنية'); render(); return; }
    if (a === 'set-night') { state.settings.nightEndHour = +el.value; save(); toast('تم الحفظ'); return; }
  });
  document.addEventListener('input', e => { if (e.target.id === 'qiyamOther' && e.target.value) { qiyamPick = 0; document.querySelectorAll('[data-act="qiyam-pick"]').forEach(b => b.classList.remove('on')); } });
  $('#bellBtn').addEventListener('click', openBell);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'settings') render(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); } });

  /* ================= البدء ================= */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    const hadCtrl = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl && !reloaded) { reloaded = true; location.reload(); } });
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').then(r => r.update && r.update()).catch(() => { }); });
  }
  // عدّاد الزوار عبر hits.sh — مجاني وبلا حساب، يعدّ مرات فتح التطبيق فقط (دون أي بيانات شخصية)
  const SITE_OK = location.protocol === 'https:' && /github\.io$/.test(location.hostname);
  const HITS_BASE = 'https://hits.sh/' + location.host + location.pathname.replace(/\/(index\.html)?$/, '');
  let hitsImg = null;
  if (SITE_OK && CFG.showVisitorCount !== false) {
    try { hitsImg = new Image(); hitsImg.alt = 'عدد مرات فتح التطبيق: اليوم / الإجمالي'; hitsImg.className = 'hits-badge';
      hitsImg.src = HITS_BASE + '.svg?view=today-total&label=' + encodeURIComponent('visits today / total') + '&color=%231f6b4f&labelColor=%23555555'; } catch (e) { }
  }
  // عدّاد GoatCounter (اختياري) — يعمل فقط على الموقع المنشور
  (function visitorCounter() {
    const code = (CFG.goatcounterCode || '').trim(); if (!/^[a-z0-9-]+$/i.test(code)) return;
    if (location.protocol !== 'https:' || /claude\.ai$|claudeusercontent|localhost/.test(location.hostname)) return;
    try {
      const sc = document.createElement('script'); sc.async = true; sc.src = 'https://gc.zgo.at/count.js';
      sc.dataset.goatcounter = 'https://' + code + '.goatcounter.com/count'; document.head.appendChild(sc);
    } catch (e) { }
    fetch('https://' + code + '.goatcounter.com/counter/TOTAL.json').then(r => r.ok ? r.json() : null).then(j => {
      if (!j) return; visits = { count: j.count, unique: j.count_unique };
      const el = document.getElementById('visitCount'); if (el && tab === 'settings') render();
    }).catch(() => { });
  })();
  tick.last = todayKey();
  render();
  tick();
  setInterval(tick, 20000);
  window.__ghiras = { get state() { return state; }, rajabInfo, ramadanInfo, hijriStr, juzStats, totals };
})();
