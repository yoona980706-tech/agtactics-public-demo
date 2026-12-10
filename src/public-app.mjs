import { POSITIONS, calculateTeamSummary, calculatePlayerAnalytics, validateDataset, validateLineups } from './domain-final.mjs';
import { buildLineupSvg, downloadLineupPng } from './lineup-export.mjs';
import { createPublicStore } from './public-store.mjs';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/gu, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
const titles = { dashboard:'종합 대시보드', players:'선수 분석', matches:'경기 기록 입력', rankings:'기록 순위', lineup:'규칙 기반 라인업', agent:'AI 코치 안내', data:'로컬 데이터', settings:'개인정보 안내' };
const store = createPublicStore();
let state, analytics, activePage = location.hash.slice(1) in titles ? location.hash.slice(1) : 'dashboard';
let activeLineupId = null, selectedQuarter = 1, editingQuarter = false;
globalThis.__agtLineupAssets = {};

function toast(message, error = false) {
  const box = $('#toast'); box.textContent = message; box.hidden = false;
  box.style.background = error ? '#ff9a92' : '#ffd0a6'; box.style.color = '#24160e';
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { box.hidden = true; }, 4200);
}
function header(title, subtitle, actions = '') { return `<div class="page-heading"><div><div class="eyebrow">AGTACTICS / ${esc(title)}</div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ''}</div>`; }
function metric(label, value, foot) { return `<article class="metric"><div class="metric-label">${esc(label)}</div><div class="metric-value">${esc(value)}</div><div class="metric-foot">${esc(foot)}</div></article>`; }
const dateText = value => String(value || '').replaceAll('-', '.');
function teamRows() {
  return analytics.team.recentMatches.map(match => `<div class="match-row"><div class="match-date">${dateText(match.date)}</div><div><b>Demo FC</b> <span class="muted">vs</span> ${esc(match.opponent)}<div class="match-comp">${esc(match.competition)} · ${match.quarters.length}쿼터</div></div><div class="score">${match.goalsFor} : ${match.goalsAgainst}</div></div>`).join('') || '<div class="empty">아직 경기 기록이 없습니다.</div>';
}
function dashboard() {
  const team = analytics.team, recent = team.recentMatches.slice(0, 4);
  const top = [...analytics.players].sort((a,b) => b.attackPoints - a.attackPoints || a.name.localeCompare(b.name)).slice(0,5);
  const months = new Map();
  for (const match of state.matches.filter(row => row.status === 'completed')) {
    const key = match.date.slice(0,7); const sum = months.get(key) || { gf:0, ga:0 };
    sum.gf += match.quarters.reduce((n,q) => n+q.goalsFor,0); sum.ga += match.quarters.reduce((n,q) => n+q.goalsAgainst,0); months.set(key,sum);
  }
  const max = Math.max(1, ...[...months.values()].flatMap(row => [row.gf,row.ga]));
  const trend = [...months.entries()].sort(([a],[b]) => a.localeCompare(b)).slice(-6).map(([month,row]) => `<div class="progress-row"><span class="progress-label">${month.slice(2)}</span><div class="monthly-chart-track"><i class="win" style="width:${row.gf/max*50}%"></i><i style="width:${row.ga/max*50}%;background:#677482"></i></div><span class="progress-value">득 ${row.gf} · 실 ${row.ga}</span></div>`).join('') || '<div class="empty">경기 입력 후 월별 득실점이 표시됩니다.</div>';
  return `${header(titles.dashboard,'모든 기록은 이 브라우저의 개인 합성 데모 공간에 저장됩니다.', '<button class="btn primary" data-go="matches">＋ 가상 경기 입력</button>')}
  <div class="metrics">${metric('완료 경기',team.matches,'결과 확인 경기')}${metric('승 · 무 · 패',`${team.wins} · ${team.draws} · ${team.losses}`,'합성 점수 기준')}${metric('승률',`${team.winRate}%`,'승 ÷ 완료 경기')}${metric('득점 · 실점',`${team.goalsFor} · ${team.goalsAgainst}`,'쿼터 점수 합계')}${metric('가상 선수',state.players.length,'이름은 모두 합성')}</div>
  <div class="grid-main"><article class="panel"><div class="panel-head"><div><div class="panel-title">월별 득점 · 실점</div><div class="panel-sub">확인 완료된 가상 경기만 합산</div></div><span class="tag">SYNTHETIC TREND</span></div><div class="progress-list">${trend}</div><div class="chart-legend"><span>득점</span><span>실점</span></div></article><article class="panel"><div class="panel-head"><div><div class="panel-title">최근 경기</div><div class="panel-sub">가상 기록 · 최신 순</div></div></div>${recent.length ? recent.map(match => `<div class="match-row"><div class="match-date">${dateText(match.date)}</div><div>${esc(match.opponent)}</div><div class="score">${match.goalsFor}:${match.goalsAgainst}</div></div>`).join('') : '<div class="empty">경기 없음</div>'}</article></div>
  <article class="panel"><div class="panel-head"><div><div class="panel-title">주요 개인 기록</div><div class="panel-sub">득점 + 도움 · 합성 입력 이벤트만 사용</div></div><button class="btn ghost" data-go="rankings">순위 보기 →</button></div>${playerTable(top,true)}</article>
  <p class="section-copy">예정 경기나 결과 미확인 경기는 이 공개 데모 입력 흐름에 포함하지 않습니다. 저장 데이터가 없는 지표는 0 또는 미확인으로 표시되며 임의 보정하지 않습니다.</p>`;
}
function playerTable(rows, compact = false) {
  const cols = compact ? '<th>경기</th><th>득점</th><th>도움</th><th>공격P</th>' : '<th>포지션</th><th>경기</th><th>쿼터</th><th>분</th><th>득점</th><th>도움</th><th>MOM</th>';
  return `<div class="table-wrap"><table><thead><tr><th>가상 선수</th>${cols}</tr></thead><tbody>${rows.map(player => `<tr><td><span class="player-name">${esc(player.name)}</span>${player.isGuest ? '<small class="subtext">임시 용병</small>' : ''}</td>${compact ? `<td>${player.matches}</td><td>${player.goals}</td><td>${player.assists}</td><td>${player.attackPoints}</td>` : `<td>${player.preferredPosition}</td><td>${player.matches}</td><td>${player.quarters}</td><td>${player.minutes}</td><td>${player.goals}</td><td>${player.assists}</td><td>${player.mom}</td>`}</tr>`).join('')}</tbody></table></div>`;
}
function matchesPage() {
  return `${header(titles.matches,'가상 경기 점수를 입력하고 날짜·쿼터·중복 여부를 검증합니다.')}
  <div class="grid-main"><article class="panel"><div class="panel-title">새 합성 경기</div><p class="section-copy">입력 값은 브라우저 저장소에서만 처리됩니다. 실전/개인 경기 기록을 입력하지 마세요.</p>
    <form id="match-form" class="form-grid"><div class="form-field"><label>날짜</label><input class="field" name="date" type="date" required value="${new Date().toISOString().slice(0,10)}"></div><div class="form-field"><label>상대 (가상 이름)</label><input class="field" name="opponent" maxlength="80" required placeholder="예: Demo United"></div><div class="form-field"><label>대회</label><input class="field" name="competition" maxlength="80" value="연습 경기"></div><div class="form-field"><label>형태</label><select class="select" name="format"><option>11v11</option><option>7v7</option><option>5v5</option><option value="other">기타</option></select></div>
    ${[1,2,3,4].map(q => `<div class="form-field"><label>Q${q} 득점</label><input class="field" name="gf${q}" type="number" min="0" max="99" value="0"></div><div class="form-field"><label>Q${q} 실점</label><input class="field" name="ga${q}" type="number" min="0" max="99" value="0"></div>`).join('')}<div class="form-field form-span"><button class="btn primary">기록 검증 후 저장</button></div></form></article>
  <article class="panel"><div class="panel-title">최근 경기</div><p class="section-copy">같은 날짜와 상대가 겹치면 중복 등록을 차단합니다.</p>${teamRows()}</article></div>
  <article class="panel"><div class="panel-head"><div><div class="panel-title">선수별 기록 표본</div><div class="panel-sub">실제 선수가 아닌 가상 명단</div></div></div>${playerTable(analytics.players.slice(0,8))}</article>`;
}
function lineupPage() {
  const last = state.lineups.find(item => item.id === activeLineupId) || state.lineups[0];
  const names = state.players.filter(player => player.active !== false).map(player => player.name).join(', ');
  return `${header(titles.lineup,'참석자를 문장/목록으로 입력하고 규칙 기반 4쿼터 추천을 검증합니다.', '<span class="pill">ENGINE · DETERMINISTIC RULES</span>')}
  <div class="grid-main"><article class="panel"><div class="panel-title">경기와 참석자</div><div class="lineup-toolbar"><label>대상 경기 <select class="select" id="lineup-match">${state.matches.map(match => `<option value="${esc(match.id)}">${dateText(match.date)} · ${esc(match.opponent)}</option>`).join('')}</select></label><label>포메이션 <select class="select" id="formation"><option value="4-3-3">4-3-3</option><option value="4-2-3-1">4-2-3-1</option><option value="3-5-2">3-5-2</option></select></label><label>골키퍼 <select class="select" id="goalkeeper-mode"><option value="included">GK 포함</option><option value="field-only">GK 미참석 · 필드 선수만</option></select></label></div>
  <label for="attendee-text">자연어 참석자 목록</label><textarea id="attendee-text" class="match-record-input attendee-name-input" maxlength="10000">${esc(names)}</textarea><p class="section-copy">쉼표 또는 줄바꿈으로 구분하세요. 예: “오늘 참석: 선수 01, 선수 02”. 용병은 별도 줄에 <code>용병: 가상 골키퍼 [GK]</code>처럼 입력합니다. 이름/포지션이 확인되지 않으면 추천을 막습니다.</p><button class="btn primary" id="make-lineup">참석자 검증 및 4쿼터 추천</button><div id="attendee-preview" class="section-copy" aria-live="polite"></div></article>
  <article class="panel"><div class="panel-title">경기 데이터·검토 상태</div><p class="section-copy">추천은 현지 브라우저의 합성 기록만 읽습니다. 결정론적 엔진이 후보를 만들고 운영자가 배정 수정·승인/반려합니다. 서버·LLM·실제 데이터 연결은 없습니다.</p><span class="tag">승인은 현재 브라우저의 데모 상태에만 저장</span></article></div>
  ${last ? renderLineup(last) : '<div id="lineup-result"></div>'}`;
}
function renderLineup(lineup) {
  const q = lineup.quarters.find(row => row.quarter === selectedQuarter) || lineup.quarters[0];
  if (!q) return '<div class="empty">라인업 쿼터가 없습니다.</div>';
  const svg = buildLineupSvg({ lineup, players: state.players, quarter: selectedQuarter, assets: {} });
  const image = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const options = lineup.attendeePlayers.map(player => `<option value="${esc(player.id)}">${esc(player.name)} · ${player.preferredPosition}</option>`).join('');
  const assignments = q.assignments.map((assignment,index) => `<tr><td>${editingQuarter ? `<select class="select edit-assignment" data-index="${index}">${lineup.attendeePlayers.map(player => `<option value="${esc(player.id)}" ${player.id===assignment.playerId?'selected':''}>${esc(player.name)} (${player.preferredPosition})</option>`).join('')}</select>` : esc(assignment.playerName)}</td><td>${esc(assignment.position)}</td><td>${esc(assignment.role)}</td><td>${assignment.score}</td><td>${esc(assignment.reason)}</td></tr>`).join('');
  return `<article class="panel section-gap" id="lineup-result"><div class="panel-head"><div><div class="panel-title">${esc(state.matches.find(match => match.id === lineup.matchId)?.opponent || '경기')} · ${esc(lineup.formation)} · 4쿼터</div><div class="panel-sub">${lineup.goalkeeperMode==='field-only'?'GK는 현장 배정 · 개인 GK 할당 없음':'GK 포함'} · 상태: ${lineup.reviewStatus==='pending'?'검토 대기':lineup.reviewStatus==='approved'?'승인':'반려'}</div></div><span class="status ${lineup.validation.length?'rejected':'pending'}">${lineup.validation.length?`검증 ${lineup.validation.length}건`:'검증 통과'}</span></div>
  <div class="lineup-toolbar">${lineup.quarters.map(row => `<button class="btn ${row.quarter===selectedQuarter?'primary':''}" data-quarter="${row.quarter}">Q${row.quarter} · ${row.assignments.length}/${lineup.slotsPerQuarter}</button>`).join('')}${lineup.reviewStatus==='pending' ? (editingQuarter ? '<button class="btn primary" id="save-edits">수정 저장 및 재검증</button><button class="btn" id="cancel-edits">취소</button>' : '<button class="btn" id="edit-lineup">운영자 수정</button><button class="btn primary" id="approve-lineup">검증 후 승인</button><button class="btn danger" id="reject-lineup">반려</button>') : ''}</div>
  ${lineup.validation.length?`<p class="notice error">${lineup.validation.map(esc).join(' · ')}</p>`:''}<article class="panel section-gap"><div class="panel-head"><div><div class="panel-title">전술 보드 · Q${selectedQuarter}</div><div class="panel-sub">공개용 일반 유니폼 도형 · 로고/외부 이미지 없음</div></div><div class="lineup-toolbar"><button class="btn" id="export-q">현재 쿼터 PNG</button><button class="btn" id="export-all">4쿼터 PNG</button></div></div><img id="board-preview" class="board-preview" src="${image}" alt="${esc(lineup.formation)} Q${selectedQuarter} 가상 전술 보드"></article>
  <div class="table-wrap"><table><thead><tr><th>가상 선수</th><th>포지션</th><th>역할 슬롯</th><th>점수</th><th>설명</th></tr></thead><tbody>${assignments}</tbody></table></div><p class="section-copy">${lineup.goalkeeperMode==='field-only'?'GK는 경기 현장에서 별도로 결정합니다. 이 추천은 필드 선수 10명만 배정하며 GK 신원·출전 기록을 생성하지 않습니다.':'검증 통과는 입력 제약 검사이며 경기 적합성이나 실제 채택을 의미하지 않습니다.'}</p></article>`;
}
function rankings() {
  const leaders = [...analytics.players].sort((a,b) => b.attackPoints-a.attackPoints || a.name.localeCompare(b.name));
  return `${header(titles.rankings,'조회 범위: 현재 브라우저 데모 공간의 모든 완료 경기 · 합성 데이터만')}
  <article class="panel"><div class="panel-title">공격 포인트 순위</div><p class="section-copy">집계 범위: 현재 저장 공간의 입력된 합성 득점·도움 이벤트. 개인별 이벤트가 없는 경기 점수는 선수 기록으로 추정하지 않습니다.</p>${playerTable(leaders,true)}</article>`;
}
function agentInfo() { return `${header(titles.agent,'실제 LLM은 연결되어 있지 않습니다.')}
  <article class="panel coach-placeholder"><div class="eyebrow">NO MODEL CONNECTION</div><h2>추천 엔진은 AI 모델이 아닙니다.</h2><p>라인업 생성은 코드로 실행되는 결정론적 규칙 기반 최적화입니다. Hermes 같은 에이전트가 이 공개 사이트에 연결되거나, 사이트의 브라우저 저장 데이터를 읽지 않습니다.</p><p>외부 API 호출·텔레메트리·실제 팀 데이터 기능은 포함하지 않습니다. 기말 자료의 에이전트 실행 증빙은 별도의 격리된 로컬 합성 환경에서만 수행합니다.</p></article>`; }
function dataPage() { return `${header(titles.data,'개인 브라우저 저장소를 내려받거나 현재 데모 공간을 비웁니다.')}
  <div class="grid-equal"><article class="panel"><div class="panel-title">저장 상태</div><p class="section-copy">저장 위치: 이 사이트의 브라우저 localStorage · 네트워크 전송 없음 · 서버 파일 없음</p><div class="progress-list">${[['가상 선수',state.players.length],['경기',state.matches.length],['출전 기록',state.appearances.length],['이벤트',state.events.length],['라인업',state.lineups.length]].map(([name,count])=>`<div class="progress-row"><span class="progress-label">${name}</span><div class="progress-track"><div class="progress-fill" style="width:100%"></div></div><span class="progress-value">${count}</span></div>`).join('')}</div><div class="lineup-toolbar"><button class="btn" id="export-json">합성 JSON 내보내기</button><button class="btn danger" id="reset-demo">현재 브라우저 공간 초기화</button></div></article><article class="panel"><div class="panel-title">개인정보·보안 경계</div><p class="section-copy">모든 입력은 현재 브라우저에만 저장됩니다. 사이트에 사용자 계정이나 서버 저장소는 없습니다. 같은 브라우저 프로필을 공유하면 그 프로필 사용자도 저장 내용을 볼 수 있으므로, 개인 데이터는 절대로 입력하지 마세요.</p><p class="section-copy">브라우저 데이터 삭제/비공개 창 종료 시 데모 기록이 사라질 수 있습니다. 공용 컴퓨터에서는 입력하지 말고, 사용 후 저장소를 초기화하세요.</p></article></div>`; }
function settings() { return `${header(titles.settings,'실제 선수·경기·연락처·인증 정보를 입력하지 마세요.')}
  <article class="panel real-warning"><div class="panel-title">공개 데모에서 수집하지 않는 항목</div><ul><li>실제 데이터 API 연결 차단: 이 프로젝트에는 실제 운영 모듈이나 API 경로가 포함되지 않습니다.</li><li>외부 네트워크 요청 없음: 페이지 CSP가 connect-src 'none'으로 설정되어 있습니다.</li><li>개인별 구분: 브라우저 프로필별 localStorage 네임스페이스를 사용하지만 인증 기반 계정은 아닙니다.</li><li>공용 기기에서 사용자별 접근을 보장하지 않습니다. 민감정보 입력은 금지합니다.</li><li>공식 로고·스폰서·유니폼 이미지 파일은 저작권/사용권 확인 전까지 배포하지 않습니다.</li></ul></article>`; }
function render() {
  const pages = { dashboard, players:() => `${header(titles.players,'현재 합성 데이터에 대한 누적 선수 지표.')}${playerTable(analytics.players)}`, matches:matchesPage, rankings, lineup:lineupPage, agent:agentInfo, data:dataPage, settings };
  $('#page-content').innerHTML = (pages[activePage] || dashboard)();
  $('#page-crumb').textContent = titles[activePage] || titles.dashboard;
  document.querySelectorAll('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.page===activePage));
  bindPage();
}
async function reload() { try { state = await store.read(); analytics = await store.analytics(); render(); } catch (error) { $('#page-content').innerHTML = `<article class="panel"><h2>브라우저 저장소 오류</h2><p>${esc(error.message)}</p></article>`; } }
function navigate(page) { activePage=page; history.replaceState(null,'',`#${page}`); render(); $('#sidebar').classList.remove('open'); $('.mobile-dimmer').classList.remove('open'); }
function bindPage() {
  document.querySelectorAll('[data-go]').forEach(button => button.onclick=()=>navigate(button.dataset.go));
  document.querySelectorAll('.nav-item').forEach(button => button.onclick=()=>navigate(button.dataset.page));
  const matchForm=$('#match-form');
  if(matchForm) matchForm.onsubmit=async event=>{event.preventDefault();const form=new FormData(matchForm);const quarters=[1,2,3,4].map(q=>({goalsFor:Number(form.get(`gf${q}`)),goalsAgainst:Number(form.get(`ga${q}`))}));try{await store.addMatch({date:form.get('date'),opponent:form.get('opponent'),competition:form.get('competition'),format:form.get('format'),quarters});await reload();toast('가상 경기 기록을 검증하고 저장했습니다.');}catch(error){toast(error.message,true);}};
  $('#make-lineup')?.addEventListener('click',async()=>{const text=$('#attendee-text').value;try{const check=await store.resolveAttendees(text);const preview=$('#attendee-preview');preview.textContent=`확인된 참석자 ${check.attendeeIds.length}명 · 용병 ${check.guests.length}명${check.issues.length?` · 확인 필요 ${check.issues.length}건: ${check.issues.map(issue=>issue.line||issue.code).join(', ')}`:''}`;if(check.issues.length){toast('참석자 이름이나 용병 포지션을 확인해 주세요.',true);return;}const result=await store.recommend({matchId:$('#lineup-match').value,formation:$('#formation').value,goalkeeperMode:$('#goalkeeper-mode').value,attendeeText:text});activeLineupId=result.lineup.id;selectedQuarter=1;editingQuarter=false;await reload();toast(result.lineup.validation.length?'추천에 규칙 위반이 있습니다. 승인할 수 없습니다.':'규칙 기반 추천 생성 · 운영자 검토 대기');}catch(error){toast(error.message,true);}});
  document.querySelectorAll('[data-quarter]').forEach(button=>button.onclick=()=>{selectedQuarter=Number(button.dataset.quarter);editingQuarter=false;render();});
  $('#export-q')?.addEventListener('click',async()=>{try{const result=await downloadLineupPng({lineup:state.lineups.find(item=>item.id===activeLineupId)||state.lineups[0],players:state.players,quarter:selectedQuarter,assets:{}});toast(`현재 쿼터 PNG 생성 완료 · ${result.bytes} bytes`);}catch(error){toast(error.message,true);}});
  $('#export-all')?.addEventListener('click',async()=>{try{const result=await downloadLineupPng({lineup:state.lineups.find(item=>item.id===activeLineupId)||state.lineups[0],players:state.players,quarter:null,assets:{}});toast(`4쿼터 PNG 생성 완료 · ${result.bytes} bytes`);}catch(error){toast(error.message,true);}});
  $('#edit-lineup')?.addEventListener('click',()=>{editingQuarter=true;render();});
  $('#cancel-edits')?.addEventListener('click',()=>{editingQuarter=false;render();});
  $('#save-edits')?.addEventListener('click',async()=>{try{const lineup=state.lineups.find(item=>item.id===activeLineupId)||state.lineups[0];const quarter=lineup.quarters.find(row=>row.quarter===selectedQuarter);const assignments=quarter.assignments.map((assignment,index)=>({...assignment,playerId:$(`.edit-assignment[data-index="${index}"]`).value}));await store.updateQuarter(lineup.id,selectedQuarter,assignments);editingQuarter=false;await reload();toast('운영자 수정 내용을 저장하고 재검증했습니다.');}catch(error){toast(error.message,true);}});
  $('#approve-lineup')?.addEventListener('click',async()=>{try{const lineup=state.lineups.find(item=>item.id===activeLineupId)||state.lineups[0];await store.review(lineup.id,'approved');await reload();toast('현재 브라우저 공간에서 승인 상태를 기록했습니다.');}catch(error){toast(error.message,true);}});
  $('#reject-lineup')?.addEventListener('click',async()=>{try{const lineup=state.lineups.find(item=>item.id===activeLineupId)||state.lineups[0];await store.review(lineup.id,'rejected');await reload();toast('현재 브라우저 공간에서 반려 상태를 기록했습니다.');}catch(error){toast(error.message,true);}});
  $('#export-json')?.addEventListener('click',()=>{const blob=new Blob([JSON.stringify(state,null,2)+'\n'],{type:'application/json'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download='agtactics-synthetic-demo.json';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  $('#reset-demo')?.addEventListener('click',async()=>{if(!confirm('현재 브라우저의 이 데모 공간 데이터를 삭제하고 합성 예제로 다시 시작할까요?'))return;try{await store.resetWorkspace();activeLineupId=null;await reload();toast('현재 데모 공간을 합성 예제로 초기화했습니다.');}catch(error){toast(error.message,true);}});
}
$('#refresh').onclick=reload;
$('#menu-toggle').onclick=()=>{$('#sidebar').classList.toggle('open');$('.mobile-dimmer').classList.toggle('open');};
$('.mobile-dimmer').addEventListener('click',()=>{$('#sidebar').classList.remove('open');$('.mobile-dimmer').classList.remove('open');});
window.addEventListener('hashchange',()=>{const page=location.hash.slice(1);if(page in titles){activePage=page;render();}});
reload();
