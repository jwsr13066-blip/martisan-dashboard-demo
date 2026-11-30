'use strict';
(() => {
/* 에이전트 활동 — 상태 줄 · 오늘 한 일 · 12시 계정 확인(어디서 매출이 나는지) · 알림 팝업 3가지 · 제안 탭(지켜보는/보호한 소재).
   전부 data.json 의 agent 칸(실행 기록)만 그린다. 기록이 없으면 아무것도 그리지 않는다. 화면에 넣는 글은 모두 esc. */
const U = window.UI, R = window.RANGE;
const { esc, cnt, card } = U;
const LV = { 주의: 'solid-warn', 참고: 'tone-info', 정상: 'tone-good', 제안: 'tone-acc', 보호: 'tone-mute', 성과: 'tone-good' };
const ST = { '매출 남': 'tone-good', '효율 낮음': 'tone-warn', '매출 없음': 'tone-mute' };
const SEEN = 'martisan-agent-seen', READ = 'martisan-agent-read';
const mem = {};  // 저장이 막힌 환경에서도 이번 화면 안에서는 기억
const get = (k) => { if (k in mem) return mem[k]; try { return window.localStorage.getItem(k); } catch (e) { return null; } };
const set = (k, v) => { mem[k] = v; try { window.localStorage.setItem(k, v); } catch (e) { /* 저장 불가 환경 */ } };
const nowKst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16);
const hm = (at) => ((at || '').slice(11, 16) === '00:00' ? '' : (at || '').slice(11, 16));
const dayWord = (d, today) => (d === today ? '오늘' : d === R.addDays(today, -1) ? '어제' : d === R.addDays(today, 1) ? '내일' : R.md(d));
const when = (at, today) => `${dayWord(at.slice(0, 10), today)}${hm(at) ? ` ${hm(at)}` : ''}`;
const agentOf = (cx) => cx.ind.ops && cx.ind.ops.agent;
const badge = (lv) => `<span class="badge b ${LV[lv] || 'tone-mute'}">${esc(lv)}</span>`;

/* 지난 방문 이후(저장이 없으면 오늘) 알림 · 읽지 않은 알림 */
const since = (ag, key, today) => { const t = get(key); return (ag.alerts || []).filter((a) => (t ? a.at.slice(0, 16) > t : a.at.slice(0, 10) === today)); };
const unread = (ag, today) => since(ag, READ, today);
const markSeen = () => set(SEEN, nowKst());
const markRead = () => set(READ, nowKst());
/* 처음 열 때 띄울 팝업: 새 알림이 12시 확인 하나뿐이면 확인 결과, 여러 건이면 요약, 없으면 없음(방문 시각만 갱신) */
const firstPop = (ind, today) => {
  const ag = ind.ops && ind.ops.agent;
  if (!ag) return null;
  const fresh = since(ag, SEEN, today);
  if (!fresh.length) { markSeen(); return null; }
  return fresh.length === 1 && fresh[0].go === 'check' && ag.check ? 'check' : 'visit';
};

const bell = (cx) => {
  const ag = agentOf(cx);
  if (!ag || !(ag.alerts || []).length) return '';
  const n = unread(ag, cx.st.today).length;
  return `<button type="button" class="chip ag-bell" data-agent-pop="box" aria-label="알림 ${n}건">${U.icon('bell', 14)}알림${n ? `<b class="ag-n">${n}</b>` : ''}</button>`;
};

const statusBar = (cx) => {
  const ag = agentOf(cx), s = ag && ag.status;
  if (!s) return '';
  const today = cx.st.today, warn = s.level === 'warn';
  return `<button type="button" class="ag-bar" data-agent-pop="check"><span class="dot ${warn ? 'warn' : 'good'}"></span>
    <span><b>${esc(when(s.at, today))} 계정 상태를 확인했어요</b> · ${warn ? `주의 ${cnt(s.warn)}건` : '이상 없음'} · 다음 확인 ${esc(when(s.next, today))}</span>
    <span class="sm">${esc(ag.name || '')} · 자세히 ›</span></button>`;
};

const todayCard = (cx) => {
  const ag = agentOf(cx), t = ag && ag.today;
  if (!t) return '';
  const today = cx.st.today, d = (t.at || ag.date || '').slice(0, 10), last = (ag.cooling || []).map((c) => c.applied_at).sort().pop();
  const tile = (label, big, sub) => `<div class="ag-tile"><div class="sm">${label}</div><b class="num">${big}</b><div class="sm">${esc(sub)}</div></div>`;
  return card({ id: 'agent-today', title: `에이전트가 ${d === today ? '오늘' : '최근'} 한 일`,
    sub: `${t.ads ? `소재 ${cnt(t.ads)}개를 1주·4주·3개월·1년 기준으로 점검 · ` : ''}${esc(R.md(d))}${hm(t.at) ? ` ${esc(hm(t.at))}` : ''}`,
    body: `<div class="ag-tiles">${tile('올린 제안', `${cnt(t.up + t.down + t.off)}건`, `상향 ${t.up} · 하향 ${t.down} · OFF ${t.off}`)}
      ${tile('지켜보는 소재', `${cnt(t.cooling)}개`, last ? `${R.md(last)} 변경 후 관찰` : '최근 바꾼 소재 없음')}
      ${tile('깎지 않고 보호한 소재', `${cnt(t.protected)}개`, t.protected ? '최근 부진 · 1년 성과 우수' : '해당 없음')}
      ${tile('찾아낸 이상 징후', `${cnt(t.anomalies)}건`, (t.anomaly_names || []).join(' · ') || '없음')}</div>` });
};

const groupLine = (g) => (g.rev > 0 ? `매출 ${cnt(g.rev)}원 · 구매 ${cnt(g.conv)}건 · ROAS ${cnt(g.roas)}%` : `광고비 ${cnt(g.cost)}원 · 구매 0건${g.note ? `. ${g.note}` : ''}`);
// 최근 7일 표기 — 어제분 구매완료가 아직 수집 전이면 어디까지 반영됐는지 함께 적는다
const weekSpan = (w) => `최근 7일(${esc(R.md(w.since))}~${esc(R.md(w.until))})${w.collected_until && w.collected_until < w.until ? ` · 구매완료는 ${esc(R.md(w.collected_until))}까지 반영` : ''}`;

const salesCard = (cx) => {
  const ag = agentOf(cx), c = ag && ag.check, w = c && c.week;
  if (!w || !(w.groups || []).length) return '';
  const y = c.yesterday || {}, today = cx.st.today;
  const groups = w.groups.map((g) => `<div class="li"><span class="badge b ${ST[g.state] || 'tone-mute'}">${esc(g.state)}</span><div class="grow"><div class="t">${esc(g.name)}</div><div class="sm">${esc(groupLine(g))}</div></div></div>`).join('');
  const ads = (w.ads || []).map((a, i) => `<div class="li"><span class="badge tone-mute">${i + 1}</span><div class="grow"><div class="t">${esc(a.name)}</div><div class="sm">매출 ${cnt(a.rev)}원 · 구매 ${cnt(a.conv)}건 · 광고비 ${cnt(a.cost)}원</div></div></div>`).join('');
  return card({ id: 'agent-check', title: `${esc(when(c.at, today))} 계정 확인 — 어디서 매출이 나고 있나`,
    sub: `구매완료 기준${y.date ? (y.collected === false ? ` · 어제(${esc(R.md(y.date))}) 자료는 아직 수집 전` : ` · 어제(${esc(R.md(y.date))}) 광고비 ${cnt(y.cost)}원, 구매 ${cnt(y.conv)}건${(y.groups || []).length ? ` (${y.groups.map((g) => `${esc(g.name)} ${cnt(g.rev)}원`).join(' · ')})` : ''}`) : ''} · 아래는 ${weekSpan(w)}`,
    body: `<div class="ag-cols"><div><div class="sm b">광고그룹</div>${groups}</div><div><div class="sm b">매출이 난 소재</div>${ads || '<div class="empty">최근 7일에 구매가 난 소재가 없습니다.</div>'}</div></div>` });
};

/* ---------- 알림 팝업 ---------- */
const alertRow = (a, today, fresh) => `<div class="li">${badge(a.level)}<div class="grow"><div class="t">${esc(a.title)}${fresh ? ' <span class="dot warn" title="읽지 않음"></span>' : ''}</div>
  <div class="sm">${esc(when(a.at, today))}${a.body ? ` · ${esc(a.body)}` : ''}</div></div></div>`;
const modal = (label, inner) => `<div class="ag-dim" data-agent-close="1"><div class="ag-modal" role="dialog" aria-modal="true" aria-label="${esc(label)}">${inner}</div></div>`;
const closeBtn = '<button type="button" class="btn2" data-agent-close="1">닫기</button>';

const visitPop = (ag, today) => {
  const fresh = since(ag, SEEN, today), seen = get(SEEN);
  const go = fresh.some((a) => a.go === 'inbox') ? '<button type="button" class="btn" data-agent-go="inbox">제안 보러 가기</button>' : '';
  return modal('지난 방문 이후 에이전트가 한 일', `<div class="sm">${esc(ag.name || '')}</div><h3>${seen ? '지난 방문 이후' : '오늘'} ${fresh.length}건을 처리했어요</h3>
    ${seen ? `<div class="sm">마지막 방문 ${esc(R.md(seen.slice(0, 10)))} ${esc(seen.slice(11, 16))}</div>` : ''}
    <div>${fresh.map((a) => alertRow(a, today)).join('')}</div><div class="ag-acts">${go}${closeBtn}</div>`);
};

const checkPop = (ag, today) => {
  const c = ag.check;
  if (!c) return '';
  const w = c.week || {}, sold = (w.groups || []).filter((g) => g.rev > 0), none = (w.groups || []).filter((g) => g.rev <= 0), bal = c.balance;
  const facts = [
    sold.length ? `<div class="sm"><b>매출이 난 광고그룹</b> ${sold.map((g) => `${esc(g.name)} ${cnt(g.rev)}원(ROAS ${cnt(g.roas)}%)`).join(' · ')}</div>` : '',
    (w.ads || []).length ? `<div class="sm"><b>매출이 난 소재</b> ${w.ads.slice(0, 2).map((a) => `${esc(a.name)} ${cnt(a.rev)}원`).join(' · ')}</div>` : '',
    none.length ? `<div class="sm"><b>매출이 없는 그룹</b> ${none.map((g) => `${esc(g.name)}(광고비 ${cnt(g.cost)}원)`).join(' · ')}</div>` : ''].join('');
  const head = c.level === 'warn'
    ? c.issues.map((i) => `<h3>${esc(i.title)}</h3><div class="sm">${esc(i.text)}</div>`).join('')
    : `<h3>${c.date === today ? '오늘 ' : ''}계정 상태는 정상이에요</h3><div class="sm">${bal && bal.days_left != null ? `잔액 ${esc(String(bal.days_left))}일분 · ` : ''}새로 멈춘 소재 ${c.stopped ? `${cnt(c.stopped)}개` : '없음'}</div>`;
  const notes = (c.notes || []).map((n) => `<div class="sm">${badge('참고')} ${esc(n.title)}</div>`).join('');
  return modal('계정 확인 결과', `<div>${badge(c.level === 'warn' ? '주의' : '정상')} <span class="sm">${esc(when(c.at, today))} 계정 확인 · ${esc(ag.name || '')}</span></div>${head}${notes}
    ${facts ? `<div class="ag-facts"><div class="sm">${weekSpan(w)} · 구매완료 기준</div>${facts}</div>` : ''}
    <div class="ag-acts"><button type="button" class="btn" data-agent-go="check">자세히 보기</button>${closeBtn}</div>`);
};

const boxPop = (ag, today) => {
  const fresh = new Set(unread(ag, today).map((a) => a.id));
  return modal('알림함', `<div class="card-h"><h3>알림 ${ag.alerts.length}건</h3>${fresh.size ? '<button type="button" class="link" data-agent-read="1">모두 읽음으로</button>' : '<span class="sm">모두 읽었어요</span>'}</div>
    <div class="ag-list">${ag.alerts.map((a) => alertRow(a, today, fresh.has(a.id))).join('')}</div><div class="ag-acts">${closeBtn}</div>`);
};

const popups = (cx) => {
  const ag = agentOf(cx), kind = cx.st.agentPop;
  if (!ag || !kind) return '';
  return kind === 'visit' ? visitPop(ag, cx.st.today) : kind === 'check' ? checkPop(ag, cx.st.today) : boxPop(ag, cx.st.today);
};

/* ---------- 최적화 제안 탭 ---------- */
const hasLists = (cx) => { const ag = agentOf(cx); return !!ag && Array.isArray(ag.cooling) && Array.isArray(ag.protected); };
const tabs = (cx, nItems) => {
  const ag = agentOf(cx), on = cx.st.inboxTab || 'items';
  return `<div class="ag-tabs" role="tablist">${[['items', '제안', nItems], ['cooling', '지켜보는 소재', ag.cooling.length], ['protected', '보호한 소재', ag.protected.length]]
    .map(([k, nm, n]) => `<button type="button" role="tab" class="chip${on === k ? ' on' : ''}" aria-selected="${on === k}" data-inbox-tab="${k}">${nm} ${cnt(n)}</button>`).join('')}</div>`;
};
const coolRow = (c) => {
  const day = R.md(c.applied_at), after = R.md(R.addDays(c.applied_at, 7)), off = c.bid === c.new, up = c.new > c.bid;
  const text = c.held ? `${day} OFF 대신 ${cnt(c.bid)} → ${cnt(c.new)}원으로 내리기로 정하셨어요. 그 결정을 따라 OFF 제안을 내지 않습니다.`
    : off ? `${day} OFF 적용. ${after}에 전후 성과를 확인합니다.` : `${day} ${cnt(c.bid)} → ${cnt(c.new)}원 ${up ? '상향' : '하향'}. ${after}에 전후 성과를 확인합니다.`;
  return `<div class="li"><span class="badge b ${c.held ? 'tone-acc' : 'tone-info'}">${c.held ? '결정 반영' : '관찰 중'}</span><div class="grow"><div class="t">${esc(c.name)}</div><div class="sm">${esc(text)}</div></div></div>`;
};
const FOLD = 5;  // 목록은 5줄까지 보이고 나머지는 펼치기 (제안 목록과 같은 '펼치기' 상태를 쓴다)
const fold = (rows, st, unit) => `${(st.inboxAll ? rows : rows.slice(0, FOLD)).join('')}${rows.length > FOLD ? `<button type="button" class="link" data-toggle="inboxAll">${st.inboxAll ? '접기' : `외 ${rows.length - FOLD}${unit} 펼치기`}</button>` : ''}`;
const tabBody = (cx) => {
  const ag = agentOf(cx), on = cx.st.inboxTab;
  if (on === 'cooling') return `<div class="sm">최근 7일 안에 바꾼 소재는 다시 건드리지 않고 효과를 봅니다</div>${fold(ag.cooling.map(coolRow), cx.st, '개') || '<div class="empty">지금 지켜보는 소재가 없습니다.</div>'}`;
  if (on === 'protected') return `<div class="sm">최근 구매가 적어도 1년 성과가 목표 이상이면 인하하지 않습니다</div>${fold(ag.protected.map((p) => `<div class="li"><span class="badge b tone-mute">보호</span><div class="grow"><div class="t">${esc(p.name)}</div>
    <div class="ag-chips"><span>최근 4주 부진</span><span>최근 1년 ROAS ${cnt(p.year_roas)}%</span><span>구매 ${cnt(p.year_conv)}건</span></div></div></div>`), cx.st, '개') || '<div class="empty">이번에 보호한 소재가 없습니다.</div>'}`;
  return null;
};
/* 제안 한 건의 근거 조각 + 한 줄 이유 (프로그램이 쓴 문장). 없으면 빈 문자열 → 기존 사유 줄이 그대로 보인다 */
const why = (it) => ((it.chips || []).length ? `<div class="ag-chips">${it.chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>${it.why ? `<div class="sm">왜: ${esc(it.why)}</div>` : ''}` : '');

window.AGENT_UI = { statusBar, bell, todayCard, salesCard, popups, firstPop, markSeen, markRead, hasLists, tabs, tabBody, why };
})();
