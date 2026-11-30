'use strict';
(() => {
/* 광고 운영 에이전트 샘플 기록 (데모 전용 · 가상 브랜드·가상 금액).
   실제 대시보드에서는 서버가 실행 기록으로 만들어 넣는 ops.agent 칸을, 데모에서는 이 파일이 샘플 자료로 채운다.
   에이전트 1단계는 네이버 쇼핑검색 효율화라서 커머스 업종에만 붙인다 — 기록이 없는 업종은 화면이 알아서 숨긴다.
   매출이 난 그룹·소재 숫자는 지어내지 않고 data.js 가 만든 샘플 소재 일별 자료를 그대로 합산한다. */
const D = window.MARTISAN_DATA;
if (!D || D.LIVE || !D.DATA || !D.DATA.commerce) return;

const NAME = 'MARTISAN 운영 에이전트';
const TARGET_ROAS = 300;
const WEEK = 7, MONTH = 28, TOP_ADS = 5;
const iso = (d) => d.toISOString().slice(0, 10);
const shift = (day, n) => iso(new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 864e5));
const md = (day) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
const won = (n) => Math.round(n).toLocaleString('ko-KR');
const roasOf = (rev, cost) => (cost ? Math.round((rev / cost) * 100) : 0);

const ind = D.DATA.commerce;
const today = D.END_DATE, yesterday = shift(today, -1);
const ads = ind.creatives.ads, daily = ind.creatives.daily;

/* 기간 합산 — daily[날짜] = [[소재 번호, 클릭, 광고비, 구매, 매출] …] */
const sumRange = (from, to) => {
  const byAd = ads.map(() => ({ cost: 0, conv: 0, rev: 0 }));
  Object.keys(daily).filter((d) => d >= from && d <= to).forEach((d) => daily[d].forEach(([i, , cost, conv, rev]) => {
    byAd[i] = { cost: byAd[i].cost + cost, conv: byAd[i].conv + conv, rev: byAd[i].rev + rev };
  }));
  return byAd;
};
const total = (rows) => rows.reduce((t, r) => ({ cost: t.cost + r.cost, conv: t.conv + r.conv, rev: t.rev + r.rev }), { cost: 0, conv: 0, rev: 0 });
const groupRows = (byAd) => {
  const names = [...new Set(ads.map((a) => a.group))];
  return names.map((name) => {
    const t = total(byAd.filter((_, i) => ads[i].group === name));
    const roas = roasOf(t.rev, t.cost);
    const state = t.rev <= 0 ? '매출 없음' : roas >= TARGET_ROAS ? '매출 남' : '효율 낮음';
    return { name, rev: t.rev, conv: t.conv, cost: t.cost, roas, state, note: '' };
  }).filter((g) => g.cost > 0).sort((a, b) => b.rev - a.rev || b.cost - a.cost);
};

const since = shift(yesterday, -(WEEK - 1));
const weekByAd = sumRange(since, yesterday), dayByAd = sumRange(yesterday, yesterday), monthByAd = sumRange(shift(yesterday, -(MONTH - 1)), yesterday);
const week = total(weekByAd), day = total(dayByAd), month = total(monthByAd);
const weekGroups = groupRows(weekByAd);
const weekAds = weekByAd.map((r, i) => ({ name: ads[i].name, rev: r.rev, conv: r.conv, cost: r.cost })).filter((a) => a.rev > 0)
  .sort((a, b) => b.rev - a.rev).slice(0, TOP_ADS);

/* 광고비 잔액 — 하루 평균 소진은 최근 7일 광고비에서 계산 */
const dailyUse = Math.round(week.cost / WEEK);
const balance = { balance: Math.round((dailyUse * 2.4) / 100) * 100, daily_use: dailyUse, days_left: 2.4 };
const balanceIssue = { kind: 'balance', level: 'warn', title: `광고비 잔액이 약 ${balance.days_left}일분 남았어요`,
  text: `잔액 ${won(balance.balance)}원 · 하루 평균 ${won(dailyUse)}원 소진. 충전하지 않으면 ${md(shift(today, 2))}쯤 광고가 중단됩니다.` };

/* 주간 점검(제안이 올라온 날) — 승인 대기 중인 제안과 같은 날짜 */
const appr = ind.ops.approvals, reviewDay = appr.date, reviewAt = `${reviewDay}T09:20:00+09:00`;
const count = (dir) => appr.items.filter((it) => it.dir === dir).length;
const applied = shift(today, -4);
const cooling = [
  { name: '십자가 레이어드 실버925 남자 반지', applied_at: applied, bid: 320, new: 370 },
  { name: '데이지 이단체인 팔찌', applied_at: applied, bid: 250, new: 210 },
  { name: '볼체인 각인 팔찌', applied_at: applied, bid: 150, new: 130 },
  { name: '유기견 후원 하트 커플 써지컬 목걸이', applied_at: applied, bid: 140, new: 120, held: true },
];
const protectedAds = [
  { name: '페이퍼 체인 실버925 팔찌', year_roas: 642, year_conv: 18 },
  { name: '십자가 앙크 실버925 반지', year_roas: 508, year_conv: 40 },
];
const findings = [
  { kind: 'summary', level: 'info', title: `최근 28일 성과`, text: `광고비 ${won(month.cost)}원 · 구매 ${won(month.conv)}건 · 매출 ${won(month.rev)}원 · ROAS ${roasOf(month.rev, month.cost)}% (목표 ${TARGET_ROAS}%)` },
  { kind: 'underfunded', level: 'info', title: '지출이 부족한 고효율 소재 1개', text: '포에버링 실버925 반지(최근 1년 ROAS 1,120%·구매 17건) — 성과가 좋은데 최근 광고비가 평소 속도의 절반에 못 미칩니다. 입찰 상향이나 노출 순위 점검으로 지출을 늘릴 여지가 있습니다.' },
  { kind: 'protected', level: 'info', title: `단기 부진이지만 인하하지 않은 소재 ${protectedAds.length}개`, text: `${protectedAds.map((p) => `${p.name}(최근 1년 ROAS ${p.year_roas}%·구매 ${p.year_conv}건)`).join('; ')} — 최근 구매가 적어도 장기 성과가 목표 이상이라 입찰을 내리지 않았습니다.` },
  { kind: 'cooling', level: 'info', title: `최근 변경 — 관찰 중인 소재 ${cooling.length}개`, text: `입찰을 바꾼 지 7일이 지나지 않아 이번 제안에서 뺐습니다. 변경 효과를 지켜본 뒤 다시 판정합니다.` },
];

/* 제안별 근거 조각 + 한 줄 이유 (실제 화면에서는 프로그램이 사실 묶음으로 쓴다) */
const WHY = {
  '타이니 은 팔찌': [['올해 구매 0건(기대 4.1건)', '광고비 3.1만 원', '최근 1년 ROAS 0%'], '장기간 구매가 없어 OFF 를 제안합니다.'],
  '유기동물 후원 팔찌': [['최근 90일 ROAS 480%', '구매 21건(기대 9.8건)', '평균 순위 4.6위'], '목표의 1.6배 성과인데 노출 순위가 낮아 상향 여지가 있습니다.'],
  '실버925 각인 반지': [['최근 1년 ROAS 180%', '구매 6건(기대 11.2건)', '2주 연속 목표 미달'], '장기 기록으로도 목표에 못 미쳐 하향합니다.'],
  '포에버링 실버925 반지': [['최근 1년 ROAS 1,120%', '구매 17건(기대 5.3건)', '최근 28일 광고비 부족'], '성과가 좋은데 지출이 평소의 절반 아래입니다.'],
  '미니 하트 목걸이': [['최근 90일 ROAS 210%', '구매 4건(기대 7.5건)'], '목표 미달이 3개월 이어졌습니다.'],
  '골드 하트 써지컬 귀걸이': [['최근 1년 ROAS 160%', '구매 3건(기대 6.9건)'], '1년 기록으로도 목표에 못 미칩니다.'],
  '실버 볼 체인 팔찌': [['최근 90일 ROAS 410%', '구매 12건(기대 6.0건)'], '기대보다 구매가 2배 많습니다.'],
  '레이어드 실반지 세트': [['최근 90일 ROAS 390%', '구매 9건(기대 5.2건)'], '목표 이상 성과가 3개월 유지됐습니다.'],
  '오닉스 써지컬 반지': [['최근 1년 ROAS 520%', '구매 14건(기대 7.7건)', '평균 순위 5.1위'], '장기 성과가 좋고 순위가 낮습니다.'],
  '페이퍼 체인 팔찌': [['최근 1년 ROAS 190%', '구매 5건(기대 9.4건)'], '1년 기록으로도 목표에 못 미칩니다.'],
  '오픈링 써지컬 반지': [['최근 90일 ROAS 170%', '구매 3건(기대 6.1건)'], '3개월 기록이 목표의 60% 수준입니다.'],
  '타이니 십자가 목걸이': [['최근 1년 ROAS 140%', '구매 2건(기대 5.8건)'], '장기 기록으로도 목표에 못 미칩니다.'],
};
const items = appr.items.map((it) => (WHY[it.name] ? { ...it, chips: WHY[it.name][0], why: WHY[it.name][1] } : it));

const checkAt = `${today}T12:00:00+09:00`, prevAt = `${yesterday}T12:00:00+09:00`;
const nProposed = count('up') + count('down') + count('off');
const alerts = [
  { id: `check-${today}`, at: checkAt, level: '주의', title: balanceIssue.title, body: balanceIssue.text, go: 'check' },
  { id: `check-${yesterday}`, at: prevAt, level: '정상', title: '계정 상태는 정상이에요', body: '잔액 3.4일분 · 새로 멈춘 소재 없음', go: 'check' },
  { id: `apply-${applied}`, at: `${applied}T00:00`, level: '성과', title: `승인 ${cooling.length}건 적용 완료`, body: '상향 1 · 하향 3 · OFF 0', go: 'score' },
  { id: `review-${reviewDay}`, at: reviewAt, level: '제안', title: `주간 점검을 마치고 제안 ${nProposed}건을 올렸어요`, body: `상향 ${count('up')} · 하향 ${count('down')} · OFF ${count('off')}`, go: 'inbox' },
  { id: `protect-${reviewDay}`, at: reviewAt, level: '보호', title: `최근 부진한 소재 ${protectedAds.length}개를 깎지 않았어요`, body: '1년 성과가 목표 이상이라 지켜봅니다.', go: 'protected' },
];

const agent = {
  name: NAME, date: reviewDay, until: shift(reviewDay, -1), ai: true,
  summary: `최근 28일 광고비는 ${won(month.cost)}원, 구매는 ${won(month.conv)}건, 매출은 ${won(month.rev)}원이며 ROAS는 ${roasOf(month.rev, month.cost)}%입니다. 성과가 좋은데 지출이 부족한 소재가 1개 있어 입찰가와 평균 노출 순위 점검이 필요합니다.`,
  findings,
  today: { at: reviewAt, ads: ads.length, up: count('up'), down: count('down'), off: count('off'), cooling: cooling.length, protected: protectedAds.length, anomalies: 1, anomaly_names: ['잔액 부족'] },
  cooling, protected: protectedAds,
  status: { at: checkAt, level: 'warn', warn: 1, next: `${shift(today, 1)}T12:00` },
  check: { date: today, at: checkAt, level: 'warn', issues: [balanceIssue], balance, stopped: 0, notes: [],
    yesterday: { date: yesterday, cost: day.cost, conv: day.conv, rev: day.rev, collected: true, groups: groupRows(dayByAd).filter((g) => g.rev > 0) },
    week: { since, until: yesterday, collected_until: yesterday, cost: week.cost, conv: week.conv, rev: week.rev, groups: weekGroups, ads: weekAds } },
  alerts,
};
const events = [
  { date: today, type: 'agent', title: `계정 확인: ${balanceIssue.title}`, detail: '12:00 · 그 외 정상' },
  { date: yesterday, type: 'agent', title: '계정 확인: 이상 없음', detail: '12:00 · 잔액 3.4일분' },
  { date: reviewDay, type: 'agent', title: `소재 ${ads.length}개 점검, 제안 ${nProposed}건 등록`, detail: `09:20 · 지켜보는 소재 ${cooling.length}개 · 보호한 소재 ${protectedAds.length}개` },
];
const timeline = [...ind.ops.timeline, ...events].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

/* 월간 리뷰 샘플(가상 브랜드)의 '이번 달 에이전트가 한 일' */
const reviewAgent = {
  checks: 30, reviews: 4, proposed: 46, applied: 38, held: 5, anomalies: 2, anomaly_names: ['잔액 부족', '노출 중단'], protected: 2,
  notes: [
    { kind: '잘 본 것', text: '최근 부진했지만 1년 성과가 목표 이상인 소재 2개를 인하하지 않고 지켰습니다.' },
    { kind: '찾아낸 것', text: '광고비 잔액 부족을 9/12에 먼저 알렸습니다(이달 2일 확인).' },
    { kind: '찾아낸 것', text: '상품 연동·검수 문제로 노출이 멈춘 소재를 9/21에 찾아냈습니다.' },
    { kind: '놓친 것', text: '계정 확인이 1일 실패했습니다(9/7).' },
  ],
  sa: { proposed: 46, applied: 38, before_roas: 421, after_roas: 468 },
  watch: { cooling: cooling.length, underfunded: 1 },
};
const reviews = (D.REVIEWS || []).map((rv, i) => (i === 0 ? { ...rv, agent: reviewAgent } : rv));

window.MARTISAN_DATA = { ...D, REVIEWS: reviews,
  DATA: { ...D.DATA, commerce: { ...ind, ops: { ...ind.ops, agent, timeline, approvals: { ...appr, items } } } } };
})();
