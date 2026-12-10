import { recommendLineup as recommendVerifiedSingleXI, FORMATION_COUNTS } from './domain-mvp-reference.mjs';
export const POSITIONS = ['GK', 'DF', 'MF', 'FW'];
export const FORMATION = { GK: 1, DF: 4, MF: 3, FW: 3 };
const FORMATION_ROLE_SLOTS = {
  '4-3-3':[
    {position:'GK',role:'GK',x:50,y:88},{position:'DF',role:'LB',x:18,y:70},{position:'DF',role:'CB',x:40,y:72},{position:'DF',role:'CB',x:60,y:72},{position:'DF',role:'RB',x:82,y:70},
    {position:'MF',role:'CDM',x:50,y:55},{position:'MF',role:'CM',x:34,y:40},{position:'MF',role:'CM',x:66,y:40},{position:'FW',role:'LW',x:20,y:21},{position:'FW',role:'ST',x:50,y:15},{position:'FW',role:'RW',x:80,y:21},
  ],
  '4-2-3-1':[
    {position:'GK',role:'GK',x:50,y:88},{position:'DF',role:'LB',x:18,y:70},{position:'DF',role:'CB',x:40,y:72},{position:'DF',role:'CB',x:60,y:72},{position:'DF',role:'RB',x:82,y:70},
    {position:'MF',role:'CDM',x:38,y:56},{position:'MF',role:'CDM',x:62,y:56},{position:'FW',role:'LW',x:20,y:38},{position:'FW',role:'CAM',x:50,y:34},{position:'FW',role:'RW',x:80,y:38},{position:'FW',role:'ST',x:50,y:16},
  ],
  '3-5-2':[
    {position:'GK',role:'GK',x:50,y:88},{position:'DF',role:'CB',x:25,y:72},{position:'DF',role:'CB',x:50,y:75},{position:'DF',role:'CB',x:75,y:72},
    {position:'MF',role:'LWB',x:15,y:50},{position:'MF',role:'CDM',x:38,y:50},{position:'MF',role:'CM',x:62,y:50},{position:'MF',role:'CAM',x:50,y:32},{position:'MF',role:'RWB',x:85,y:50},{position:'FW',role:'ST',x:38,y:15},{position:'FW',role:'ST',x:62,y:15},
  ],
};

const playerNames = Array.from({ length: 15 }, (_, i) => `선수 ${String(i + 1).padStart(2, '0')}`);
const preferred = ['GK', 'GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW', 'FW'];

export function createFinalSeed() {
  const players = playerNames.map((name, i) => ({ id: `p${String(i + 1).padStart(2, '0')}`, name, preferredPosition: preferred[i], active: true }));
  const matches = [
    { id: 'm01', date: '2026-09-05', opponent: '상대팀 A', competition: '연습 경기', format: '11v11', status: 'completed', momPlayerId: 'p09', quarters: [0, 1, 2, 3].map((q, i) => ({ number: q + 1, durationMinutes: 25, goalsFor: [1, 0, 2, 1][i], goalsAgainst: [0, 1, 0, 1][i] })) },
    { id: 'm02', date: '2026-09-12', opponent: '상대팀 B', competition: '연습 경기', format: '11v11', status: 'completed', momPlayerId: 'p03', quarters: [0, 1, 2, 3].map((q, i) => ({ number: q + 1, durationMinutes: 25, goalsFor: [0, 1, 0, 1][i], goalsAgainst: [1, 0, 1, 0][i] })) },
    { id: 'm03', date: '2026-09-19', opponent: '상대팀 C', competition: '연습 경기', format: '11v11', status: 'completed', momPlayerId: 'p12', quarters: [0, 1, 2, 3].map((q, i) => ({ number: q + 1, durationMinutes: 25, goalsFor: [2, 0, 1, 0][i], goalsAgainst: [0, 0, 1, 0][i] })) },
  ];
  const appearances = [];
  let n = 1;
  for (let m = 0; m < matches.length; m++) for (let q = 1; q <= 4; q++) {
    for (let slot = 0; slot < 11; slot++) {
      const player = players[(slot + q - 1 + m * 2) % players.length];
      appearances.push({ id: `a${String(n++).padStart(3, '0')}`, matchId: matches[m].id, playerId: player.id, quarter: q, position: player.preferredPosition, minutes: 25 });
    }
  }
  const events = [];
  for (const match of matches) for (const q of match.quarters) for (let i = 0; i < q.goalsFor; i++) {
    const scorer = players[(q.number * 3 + i) % players.length];
    const assister = players[(q.number * 3 + i + 1) % players.length];
    events.push({ id: `e${String(events.length + 1).padStart(3, '0')}`, matchId: match.id, quarter: q.number, minute: Math.min(24, 4 + i * 7), type: 'goal', scorerId: scorer.id, assistId: assister.id });
  }
  return {
    schemaVersion: 2,
    meta: { teamId: 'demo-fc', teamName: 'Demo FC', dataMode: 'synthetic-demo', generatedAt: '2026-12-09T00:00:00+09:00', note: '모든 선수·경기·이벤트는 가상 시연 데이터입니다.' },
    players, matches, appearances, events, lineups: [], agentRuns: [],
  };
}

export function validateDataset(data) {
  const errors = [];
  if (!data || data.schemaVersion !== 2) return [{ code: 'SCHEMA_VERSION', message: '지원하지 않는 데이터 스키마입니다.' }];
  for (const key of ['players', 'matches', 'appearances', 'events', 'lineups', 'agentRuns']) if (!Array.isArray(data[key])) errors.push({ code: 'ARRAY_REQUIRED', message: `${key}는 배열이어야 합니다.` });
  if (errors.length) return errors;
  const ids = (rows, key) => {
    const seen = new Set();
    for (const row of rows) {
      if (!row?.id || seen.has(row.id)) errors.push({ code: 'DUPLICATE_ID', message: `${key} ID가 비어 있거나 중복되었습니다.` });
      seen.add(row?.id);
    }
  };
  ids(data.players, '선수'); ids(data.matches, '경기'); ids(data.appearances, '출전'); ids(data.events, '이벤트');
  const players = new Set(data.players.map(x => x.id)); const matches = new Map(data.matches.map(x => [x.id, x]));
  for (const p of data.players) if (!p.name?.trim() || !POSITIONS.includes(p.preferredPosition)) errors.push({ code: 'INVALID_PLAYER', message: `선수 ${p.id}의 이름 또는 기본 포지션이 올바르지 않습니다.` });
  for (const match of data.matches) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(match.date) || !Array.isArray(match.quarters) || match.quarters.length < 1) errors.push({ code: 'INVALID_MATCH', message: `경기 ${match.id}의 날짜 또는 쿼터 정보가 올바르지 않습니다.` });
    if (match.momPlayerId && !players.has(match.momPlayerId)) errors.push({ code: 'UNKNOWN_MOM', message: `경기 ${match.id}의 MOM 선수를 찾을 수 없습니다.` });
    const qnums = new Set();
    for (const q of match.quarters || []) {
      if (qnums.has(q.number)) errors.push({ code: 'DUPLICATE_QUARTER', message: `경기 ${match.id}의 쿼터 번호가 중복되었습니다.` });
      qnums.add(q.number);
      if (!Number.isInteger(q.number) || q.number < 1 || q.number > 8 || !Number.isInteger(q.durationMinutes) || q.durationMinutes < 1 || !Number.isInteger(q.goalsFor) || q.goalsFor < 0 || !Number.isInteger(q.goalsAgainst) || q.goalsAgainst < 0) errors.push({ code: 'INVALID_QUARTER', message: `경기 ${match.id}의 쿼터 수치가 올바르지 않습니다.` });
    }
  }
  const uniqueAppearance = new Set();
  for (const row of data.appearances) {
    const key = `${row.matchId}:${row.playerId}:${row.quarter}`;
    if (uniqueAppearance.has(key)) errors.push({ code: 'DUPLICATE_APPEARANCE', message: `${key} 출전 기록이 중복되었습니다.` });
    uniqueAppearance.add(key);
    if (!players.has(row.playerId)) errors.push({ code: 'UNKNOWN_PLAYER', message: `출전 기록의 선수 ${row.playerId}를 찾을 수 없습니다.` });
    if (!matches.has(row.matchId)) errors.push({ code: 'UNKNOWN_MATCH', message: `출전 기록의 경기 ${row.matchId}를 찾을 수 없습니다.` });
    if (!POSITIONS.includes(row.position) || !Number.isInteger(row.quarter) || row.quarter < 1 || row.quarter > 8 || !Number.isFinite(row.minutes) || row.minutes < 0 || row.minutes > 60) errors.push({ code: 'INVALID_APPEARANCE', message: `${row.id} 출전 수치가 올바르지 않습니다.` });
  }
  for (const event of data.events) {
    const match = matches.get(event.matchId);
    if (!match) errors.push({ code: 'UNKNOWN_MATCH', message: `이벤트 경기 ${event.matchId}를 찾을 수 없습니다.` });
    else if (!match.quarters.some(q => q.number === event.quarter)) errors.push({ code: 'UNKNOWN_QUARTER', message: `이벤트 쿼터 ${event.quarter}를 찾을 수 없습니다.` });
    if (!['goal','conceded'].includes(event.type)) errors.push({ code: 'INVALID_EVENT', message: `이벤트 ${event.id} 유형이 올바르지 않습니다.` });
    if (event.type === 'goal' && !players.has(event.scorerId)) errors.push({ code: 'UNKNOWN_SCORER', message: `득점자 ${event.scorerId}를 찾을 수 없습니다.` });
    if (event.type === 'conceded' && event.scorerId) errors.push({ code: 'INVALID_SCORER', message: '실점 이벤트에는 득점 선수를 연결할 수 없습니다.' });
    if (event.assistId && !players.has(event.assistId)) errors.push({ code: 'UNKNOWN_ASSIST', message: `도움 선수 ${event.assistId}를 찾을 수 없습니다.` });
    if (!Number.isInteger(event.minute) || event.minute < 0 || event.minute > (match?.quarters.find(q => q.number === event.quarter)?.durationMinutes || 0)) errors.push({ code: 'INVALID_MINUTE', message: `이벤트 ${event.id} 분 입력이 경기 시간을 벗어났습니다.` });
  }
  return errors;
}

export function calculateTeamSummary(data) {
  const completed = data.matches.filter(m => m.status === 'completed');
  const rows = completed.map(match => {
    const goalsFor = match.quarters.reduce((n, q) => n + q.goalsFor, 0);
    const goalsAgainst = match.quarters.reduce((n, q) => n + q.goalsAgainst, 0);
    return { ...match, goalsFor, goalsAgainst, result: goalsFor > goalsAgainst ? 'W' : goalsFor === goalsAgainst ? 'D' : 'L' };
  });
  const wins = rows.filter(x => x.result === 'W').length, draws = rows.filter(x => x.result === 'D').length, losses = rows.filter(x => x.result === 'L').length;
  return { matches: rows.length, wins, draws, losses, winRate: rows.length ? Math.round(wins / rows.length * 100) : 0, goalsFor: rows.reduce((n, x) => n + x.goalsFor, 0), goalsAgainst: rows.reduce((n, x) => n + x.goalsAgainst, 0), matches: rows.length, recentMatches: rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6) };
}

export function calculatePlayerAnalytics(data) {
  return data.players.map(player => {
    const appearances = data.appearances.filter(a => a.playerId === player.id);
    const events = data.events.filter(e => e.scorerId === player.id || e.assistId === player.id);
    const goals = data.events.filter(e => e.scorerId === player.id && e.type === 'goal').length;
    const assists = data.events.filter(e => e.assistId === player.id).length;
    const matchIds = new Set(appearances.map(a => a.matchId));
    const positions = Object.fromEntries(POSITIONS.map(pos => [pos, appearances.filter(a => a.position === pos).length]));
    let teamGoalsConceded = 0;
    for (const a of appearances) teamGoalsConceded += data.matches.find(m => m.id === a.matchId)?.quarters.find(q => q.number === a.quarter)?.goalsAgainst || 0;
    const mom = data.matches.filter(m => m.momPlayerId === player.id).length;
    const gkMatches = new Set(appearances.filter(a => a.position === 'GK').map(a => a.matchId));
    const cleanSheets = [...gkMatches].filter(id => { const m = data.matches.find(x => x.id === id); return m && m.quarters.reduce((n, q) => n + q.goalsAgainst, 0) === 0; }).length;
    return { id: player.id, name: player.name, preferredPosition: player.preferredPosition, matches: matchIds.size, quarters: appearances.length, minutes: appearances.reduce((n, a) => n + a.minutes, 0), goals, assists, attackPoints: goals + assists, mom, cleanSheets, positions, goalsConcededContext: appearances.length ? teamGoalsConceded / appearances.length : 0, concededMetricLabel: '출전 중 팀 실점 맥락 지표', involvementCount: events.length };
  });
}

export function recommendMatchLineups(data, matchId, attendeeIds, {formation='4-3-3',goalkeeperMode='included'}={}) {
  const match = data.matches.find(m => m.id === matchId);
  if (!match) throw new Error('대상 경기를 찾을 수 없습니다.');
  const activeIds=data.players.filter(p=>p.active!==false&&attendeeIds.includes(p.id)).map(p=>p.id);
  const requiredCounts={...FORMATION_COUNTS[formation]};
  if(!requiredCounts)throw new RangeError('지원 포메이션은 4-3-3, 4-2-3-1, 3-5-2입니다.');
  if(goalkeeperMode==='field-only')requiredCounts.GK=0;
  const slotCount=Object.values(requiredCounts).reduce((sum,count)=>sum+count,0);
  let previousQuarterIds = new Set();
  const quarters = match.quarters.map(q => {
    // Reuse the tested maximum-weight matcher; mode and formation determine its slots.
    const quarterPlayers = data.players.map(p => previousQuarterIds.has(p.id) ? { ...p, preferredPosition: 'ROTATION' } : p);
    const base = recommendVerifiedSingleXI(quarterPlayers, activeIds, data.appearances,{formation,goalkeeperMode});
    const assignments = base.assignments.map(a => {
      const player = data.players.find(p => p.id === a.playerId);
      const appearancesAtPosition = data.appearances.filter(x => x.playerId === a.playerId && x.position === a.position).length;
      return { ...a, playerName: player?.name || a.playerName, reason: player?.preferredPosition === a.position ? `선호 포지션 일치${appearancesAtPosition ? ` · 해당 포지션 ${appearancesAtPosition}회 출전` : ''}` : `과거 ${a.position} 포지션 출전 ${appearancesAtPosition}회` };
    });
    const roleSlots=FORMATION_ROLE_SLOTS[formation].filter(slot=>goalkeeperMode!=='field-only'||slot.position!=='GK');
    const rowIndexes=new Map();
    const positionedAssignments=assignments.map(assignment=>{
      const index=rowIndexes.get(assignment.position)||0;rowIndexes.set(assignment.position,index+1);
      const slot=roleSlots.filter(row=>row.position===assignment.position)[index];
      return {...assignment,role:slot?.role??assignment.position,x:slot?.x??50,y:slot?.y??50};
    });
    const counts = Object.fromEntries(POSITIONS.map(pos => [pos, assignments.filter(p => p.position === pos).length]));
    const roleCounts=Object.fromEntries([...new Set(roleSlots.map(slot=>slot.role))].map(role=>[role,positionedAssignments.filter(assignment=>assignment.role===role).length]));
    const errors = [];
    const eligibleAttendees=activeIds.length;
    if (eligibleAttendees < slotCount) errors.push(`${formation} ${goalkeeperMode==='field-only'?'필드 선수':'전체 선수'} ${slotCount}명이 필요하지만 참석 선택은 ${eligibleAttendees}명입니다.`);
    for (const [pos, n] of Object.entries(requiredCounts)) if (counts[pos] < n) errors.push(`${pos} ${n}명 중 ${counts[pos]}명만 배정`);
    for(const [role,count] of Object.entries(roleSlots.reduce((result,slot)=>({...result,[slot.role]:(result[slot.role]||0)+1}),{})))if(roleCounts[role]!==count)errors.push(`세부 포지션 ${role} ${count}명 중 ${roleCounts[role]||0}명만 배정`);
    previousQuarterIds = new Set(assignments.map(p => p.playerId));
    return { quarter: q.number, complete: base.complete && errors.length === 0, assignments:positionedAssignments, counts, roleCounts, errors, method: 'rule-based-max-weight-with-rotation-heuristic', requiresHumanApproval: true };
  });
  return { matchId, attendeeIds:activeIds, formation, goalkeeperMode, slotsPerQuarter:slotCount, engine: 'rule-based', quarters, generatedAt: new Date().toISOString(), note: '검증된 규칙 기반 추천이며, 연속 쿼터에서 직전 선발을 완화해 교대 후보를 제안합니다. AI 모델 호출 없음. 감독 승인 필요.' };
}

export function validateLineups(result, attendeeIds) {
  const errors = [];
  const formation=result?.formation??'4-3-3';
  const goalkeeperMode=result?.goalkeeperMode??'included';
  const requiredCounts=FORMATION_COUNTS[formation];
  if(!requiredCounts||!['included','field-only'].includes(goalkeeperMode))return ['포메이션 또는 GK 모드가 올바르지 않습니다.'];
  const expected={...requiredCounts};
  if(goalkeeperMode==='field-only')expected.GK=0;
  const roleSlots=FORMATION_ROLE_SLOTS[formation].filter(slot=>goalkeeperMode!=='field-only'||slot.position!=='GK');
  const expectedRoleCounts=roleSlots.reduce((result,slot)=>({...result,[slot.role]:(result[slot.role]||0)+1}),{});
  for (const q of result.quarters) {
    const ids = q.assignments.map(a => a.playerId);
    if (new Set(ids).size !== ids.length) errors.push(`Q${q.quarter}: 중복 선수`);
    if (ids.some(id => !attendeeIds.includes(id))) errors.push(`Q${q.quarter}: 불참 선수가 포함됨`);
    for(const assignment of q.assignments)if(!roleSlots.some(slot=>slot.role===assignment.role&&slot.position===assignment.position))errors.push(`Q${q.quarter}: 세부 포지션과 기준 위치가 일치하지 않습니다.`);
    const actual=Object.fromEntries(POSITIONS.map(pos=>[pos,q.assignments.filter(a=>a.position===pos).length]));
    if(ids.length!==Object.values(expected).reduce((sum,count)=>sum+count,0))errors.push(`Q${q.quarter}: 총 배정 인원 불일치`);
    for (const [pos, count] of Object.entries(expected)) if(actual[pos]!==count)errors.push(`Q${q.quarter}: ${pos} 인원 불일치`);
    const actualRoles=Object.fromEntries([...new Set([...Object.keys(expectedRoleCounts),...q.assignments.map(a=>a.role)])].map(role=>[role,q.assignments.filter(a=>a.role===role).length]));
    for(const [role,count] of Object.entries(expectedRoleCounts))if(actualRoles[role]!==count)errors.push(`Q${q.quarter}: 세부 포지션 ${role} 인원 불일치`);
    for(const role of Object.keys(actualRoles))if(!Object.hasOwn(expectedRoleCounts,role))errors.push(`Q${q.quarter}: 세부 포지션 ${role} 인원 불일치`);
  }
  return errors;
}
