import { createFinalSeed, validateDataset, calculateTeamSummary, calculatePlayerAnalytics, recommendMatchLineups, validateLineups } from './domain-final.mjs';

const WORKSPACE_POINTER = 'agtactics.public-demo.workspace.v1';
const DATA_PREFIX = 'agtactics.public-demo.data.v1:';
const POSITIONS = new Set(['GK', 'DF', 'MF', 'FW']);
const defaultRandomId = () => globalThis.crypto?.randomUUID?.() ?? `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const clean = value => String(value ?? '').trim().replace(/\s+/gu, ' ');
const norm = value => clean(value).toLocaleLowerCase('ko-KR');

function validateMatchInput(input) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(input.date) || Number.isNaN(Date.parse(`${input.date}T00:00:00Z`))) throw new Error('경기 날짜를 확인해 주세요.');
  if (!input.opponent || input.opponent.length > 80) throw new Error('상대 팀 이름은 1~80자로 입력해 주세요.');
  if (!Array.isArray(input.quarters) || input.quarters.length < 1 || input.quarters.length > 4) throw new Error('1~4개 쿼터 점수를 입력해 주세요.');
  for (const quarter of input.quarters) for (const key of ['goalsFor', 'goalsAgainst']) if (!Number.isInteger(Number(quarter[key])) || Number(quarter[key]) < 0 || Number(quarter[key]) > 99) throw new Error('득점과 실점은 0~99의 정수여야 합니다.');
}

function parseRole(text) {
  const allowed = new Set(['GK', 'DF', 'MF', 'FW', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LWB', 'RWB', 'LW', 'RW', 'ST']);
  const tokens = String(text || '').toUpperCase().split(/[\s,，/、|]+/u).filter(Boolean);
  if (!tokens.length || tokens.some(token => !allowed.has(token))) return null;
  const broad = tokens.map(token => ({ CB:'DF', LB:'DF', RB:'DF', LWB:'MF', RWB:'MF', CDM:'MF', CM:'MF', CAM:'FW', LW:'FW', RW:'FW', ST:'FW' })[token] || token);
  const roles = [...new Set(broad)];
  return roles.length ? roles : null;
}

export function createPublicStore({ storage = globalThis.localStorage, workspaceId = null, randomId = defaultRandomId } = {}) {
  if (!storage) throw new Error('이 브라우저는 로컬 저장소를 사용할 수 없습니다.');
  let activeWorkspace = workspaceId;
  const workspace = () => {
    if (activeWorkspace) return activeWorkspace;
    activeWorkspace = storage.getItem(WORKSPACE_POINTER);
    if (!activeWorkspace) {
      activeWorkspace = randomId();
      storage.setItem(WORKSPACE_POINTER, activeWorkspace);
    }
    return activeWorkspace;
  };
  const storageKey = () => `${DATA_PREFIX}${workspace()}`;
  const read = async () => {
    const raw = storage.getItem(storageKey());
    if (raw === null) {
      const seed = createFinalSeed();
      storage.setItem(storageKey(), JSON.stringify(seed));
      return seed;
    }
    const data = JSON.parse(raw);
    const errors = validateDataset(data);
    if (errors.length) throw new Error(`브라우저 저장 데이터 검증 실패: ${errors[0].message}`);
    return data;
  };
  const save = async data => {
    const errors = validateDataset(data);
    if (errors.length) throw new Error(`저장 거부: ${errors[0].message}`);
    storage.setItem(storageKey(), JSON.stringify(data));
  };
  const resolveAttendees = async text => {
    if (typeof text !== 'string' || text.length > 10_000) throw new Error('참석자 입력은 10,000자 이하여야 합니다.');
    const data = await read();
    const players = [...data.players];
    const byName = new Map(players.map(player => [norm(player.name), player]));
    const ids = [];
    const guests = [];
    const issues = [];
    const seen = new Set();
    const guestMatches = [];
    let remaining = text.replace(/(?:오늘\s*)?(?:참석자|참가자|참석|출전)\s*[:：]/giu, '');
    remaining = remaining.replace(/용병\s*[:：]\s*([^\n;；]+?\s*\[[^\]]+\])/giu, (full, captured) => { guestMatches.push({ full, captured }); return ' '; });
    for (const { captured } of guestMatches) {
      const match = captured.match(/^(.*?)\s*\[([^\]]+)\]\s*$/u);
      const name = clean(match?.[1]);
      const roles = parseRole(match?.[2]);
      if (!name || !roles || name.length > 60) { issues.push({ code: 'INVALID_GUEST', line: captured }); continue; }
      const key = `guest:${norm(name)}`;
      if (seen.has(key)) { issues.push({ code: 'DUPLICATE_ATTENDEE', line: name }); continue; }
      const existingName = byName.get(norm(name));
      if (existingName && !existingName.isGuest) { issues.push({ code: 'GUEST_NAME_CONFLICT', line: name }); continue; }
      let player = players.find(row => row.isGuest && norm(row.name) === norm(name));
      if (!player) {
        const preferredPosition = roles.includes('GK') ? 'GK' : roles[0];
        player = { id: `guest-${randomId()}`, name, preferredPosition, active: true, isGuest: true, guestRoles: roles };
      }
      seen.add(key); seen.add(player.id);
      guests.push(player); ids.push(player.id); byName.set(norm(name), player);
    }
    remaining = remaining.replace(/용병\s*[:：][^\n,;；]*/giu, ' ');
    const tokens = remaining.split(/[\r\n,，、;；]+|\s+(?:과|와|및|그리고)\s+/u).map(clean).filter(Boolean);
    for (const token of tokens) {
      const player = byName.get(norm(token));
      if (!player) { issues.push({ code: 'UNRESOLVED_ATTENDEE', line: token }); continue; }
      if (seen.has(player.id)) { issues.push({ code: 'DUPLICATE_ATTENDEE', line: token }); continue; }
      seen.add(player.id); ids.push(player.id);
    }
    return { attendeeIds: ids, players, guests, issues };
  };
  const addMatch = async input => {
    const date = clean(input?.date); const opponent = clean(input?.opponent);
    const quarters = Array.isArray(input?.quarters) ? input.quarters.map(q => ({ durationMinutes: 25, goalsFor: Number(q.goalsFor), goalsAgainst: Number(q.goalsAgainst) })) : [];
    const candidate = { date, opponent, quarters };
    validateMatchInput(candidate);
    const data = await read();
    if (data.matches.some(match => match.date === date && norm(match.opponent) === norm(opponent))) throw new Error('같은 날짜와 상대의 중복 경기 기록입니다. 기존 경기를 확인해 주세요.');
    const match = { id: `m-${randomId()}`, date, opponent, competition: clean(input.competition) || '일반 경기', format: ['5v5','7v7','11v11','other'].includes(input.format) ? input.format : 'other', status: 'completed', momPlayerId: null, quarters: quarters.map((q, i) => ({ number: i + 1, ...q })) };
    data.matches.push(match);
    const errors = validateDataset(data);
    if (errors.length) throw new Error(errors[0].message);
    await save(data);
    return match;
  };
  const recommend = async ({ matchId, formation = '4-3-3', goalkeeperMode = 'included', attendeeText }) => {
    const data = await read();
    const parsed = await resolveAttendees(attendeeText);
    if (parsed.issues.length) throw new Error(`참석자 확인 필요: ${parsed.issues.map(issue => issue.code === 'UNRESOLVED_ATTENDEE' ? `미등록 이름 “${issue.line}”` : issue.code === 'DUPLICATE_ATTENDEE' ? `중복 “${issue.line}”` : issue.code === 'GUEST_NAME_CONFLICT' ? `용병 이름이 합성 선수와 중복 “${issue.line}”` : '용병 포지션 형식 오류').join(' · ')}`);
    for (const guest of parsed.guests) if (!data.players.some(player => player.id === guest.id)) data.players.push(guest);
    const result = recommendMatchLineups(data, matchId, parsed.attendeeIds, { formation, goalkeeperMode });
    const lineup = { id: `lineup-${randomId()}`, createdAt: new Date().toISOString(), ...result, attendeePlayers: data.players.filter(player => parsed.attendeeIds.includes(player.id)), validation: [], reviewStatus: 'pending' };
    lineup.validation = [...validateLineups(lineup, lineup.attendeeIds), ...lineup.quarters.flatMap(quarter => quarter.errors || [])];
    data.lineups.unshift(lineup);
    await save(data);
    return { lineup, parsed };
  };
  const updateQuarter = async (lineupId, quarterNumber, assignments) => {
    const data = await read();
    const lineup = data.lineups.find(item => item.id === lineupId);
    if (!lineup || lineup.reviewStatus !== 'pending') throw new Error('검토 대기 중인 추천만 수정할 수 있습니다.');
    if (!Array.isArray(assignments)) throw new Error('수정할 선수 배정 형식이 올바르지 않습니다.');
    const quarter = lineup.quarters.find(row => row.quarter === Number(quarterNumber));
    if (!quarter || assignments.length !== quarter.assignments.length) throw new Error('쿼터 또는 배정 인원이 일치하지 않습니다.');
    const attendeeSet = new Set(lineup.attendeeIds);
    const playerById = new Map(data.players.map(player => [player.id, player]));
    quarter.assignments = assignments.map((assignment, index) => {
      const player = playerById.get(assignment.playerId);
      if (!player || !attendeeSet.has(player.id)) throw new Error('참석 명단에 확인된 선수만 배정할 수 있습니다.');
      const roleEvidence = player.preferredPosition === quarter.assignments[index].position || player.guestRoles?.includes(quarter.assignments[index].position) || data.appearances.some(row => row.playerId === player.id && row.position === quarter.assignments[index].position);
      if (!roleEvidence) throw new Error(`해당 선수의 ${quarter.assignments[index].position} 포지션이 기록된 포지션에서 확인되지 않습니다.`);
      return { ...quarter.assignments[index], playerId: player.id, playerName: player.name };
    });
    lineup.validation = [...validateLineups(lineup, lineup.attendeeIds), ...lineup.quarters.flatMap(row => row.errors || [])];
    await save(data);
    return lineup;
  };
  const review = async (lineupId, status) => {
    if (!['approved', 'rejected'].includes(status)) throw new Error('검토 상태가 올바르지 않습니다.');
    const data = await read();
    const lineup = data.lineups.find(item => item.id === lineupId);
    if (!lineup || lineup.reviewStatus !== 'pending') throw new Error('검토 대기 중인 추천을 찾을 수 없습니다.');
    if (status === 'approved' && lineup.validation.length) throw new Error('검증 통과 후 승인할 수 있습니다.');
    lineup.reviewStatus = status;
    lineup.reviewedAt = new Date().toISOString();
    await save(data);
    return lineup;
  };
  const resetWorkspace = async () => {
    storage.removeItem(storageKey());
    activeWorkspace = randomId();
    if (!workspaceId) storage.setItem(WORKSPACE_POINTER, activeWorkspace);
    const seed = createFinalSeed();
    await save(seed);
    return seed;
  };
  const analytics = async () => {
    const data = await read();
    return { team: calculateTeamSummary(data), players: calculatePlayerAnalytics(data), integrity: validateDataset(data) };
  };
  return { read, save, addMatch, resolveAttendees, recommend, updateQuarter, review, resetWorkspace, analytics, getWorkspaceId: workspace };
}

export const publicStoreKeys = { WORKSPACE_POINTER, DATA_PREFIX };
