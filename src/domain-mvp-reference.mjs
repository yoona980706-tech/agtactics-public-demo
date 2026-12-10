export const POSITIONS = ['GK', 'DF', 'MF', 'FW'];
export const FORMATION = { GK: 1, DF: 4, MF: 3, FW: 3 };

export function createSeedState() {
  const preferred = ['GK', 'GK', 'DF', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW', 'FW'];
  const players = preferred.map((preferredPosition, i) => ({
    id: `p${String(i + 1).padStart(2, '0')}`,
    name: `Player ${String(i + 1).padStart(2, '0')}`,
    preferredPosition,
  }));
  const matches = [
    { id: 'm01', date: '2026-09-05', name: 'Sample match 01', quarters: { 1: { goalsAgainst: 0 }, 2: { goalsAgainst: 1 }, 3: { goalsAgainst: 0 }, 4: { goalsAgainst: 1 } } },
    { id: 'm02', date: '2026-09-12', name: 'Sample match 02', quarters: { 1: { goalsAgainst: 1 }, 2: { goalsAgainst: 0 }, 3: { goalsAgainst: 1 }, 4: { goalsAgainst: 0 } } },
    { id: 'm03', date: '2026-09-19', name: 'Sample match 03', quarters: { 1: { goalsAgainst: 0 }, 2: { goalsAgainst: 0 }, 3: { goalsAgainst: 1 }, 4: { goalsAgainst: 0 } } },
  ];
  const records = [];
  let sequence = 1;
  for (let m = 0; m < matches.length; m += 1) {
    for (let q = 1; q <= 4; q += 1) {
      // Rotate the 15-player synthetic squad; every active slot has one record per quarter.
      for (let offset = 0; offset < 11; offset += 1) {
        const playerIndex = (offset + q - 1 + m * 2) % players.length;
        const player = players[playerIndex];
        records.push({
          id: `r${String(sequence++).padStart(3, '0')}`,
          matchId: matches[m].id,
          playerId: player.id,
          position: player.preferredPosition,
          quarter: q,
          goals: (sequence + playerIndex + m) % 11 === 0 ? 1 : 0,
          assists: (sequence + playerIndex + m) % 13 === 0 ? 1 : 0,
        });
      }
    }
  }
  return { schemaVersion: 1, players, matches, records };
}

export function calculatePlayerStats(players, matches, records) {
  const matchIds = new Set(matches.map((match) => match.id));
  return players.map((player) => {
    const rows = records.filter((record) => record.playerId === player.id && matchIds.has(record.matchId));
    const matchSet = new Set(rows.map((record) => record.matchId));
    const quarterSet = new Set(rows.map((record) => `${record.matchId}:${record.quarter}`));
    const positionCounts = {};
    const positionPeriods = new Set();
    for (const record of rows) {
      const key = `${record.matchId}:${record.quarter}:${record.position}`;
      if (!positionPeriods.has(key)) {
        positionPeriods.add(key);
        positionCounts[record.position] = (positionCounts[record.position] || 0) + 1;
      }
    }
    return {
      playerId: player.id,
      name: player.name,
      matchesPlayed: matchSet.size,
      quartersPlayed: quarterSet.size,
      goals: rows.reduce((total, row) => total + Number(row.goals || 0), 0),
      assists: rows.reduce((total, row) => total + Number(row.assists || 0), 0),
      positionCounts,
    };
  });
}

/**
 * Position context metric, not individual responsibility:
 * numerator = team goals conceded in each unique match/quarter where at least one player
 * appeared at that position; denominator = those unique position-quarters.
 */
export function calculatePositionConceded(matches, records) {
  const matchById = new Map(matches.map((match) => [match.id, match]));
  const periods = new Map();
  for (const record of records) {
    const match = matchById.get(record.matchId);
    if (!match) continue;
    const key = `${record.matchId}:${record.quarter}:${record.position}`;
    if (periods.has(key)) continue;
    const conceded = Number(match.quarters?.[record.quarter]?.goalsAgainst ?? 0);
    periods.set(key, { position: record.position, goalsAgainst: Number.isFinite(conceded) ? conceded : 0 });
  }
  const totals = Object.fromEntries(POSITIONS.map((position) => [position, { position, quarters: 0, goalsAgainst: 0, average: null }]));
  for (const period of periods.values()) {
    const total = totals[period.position];
    if (!total) continue;
    total.quarters += 1;
    total.goalsAgainst += period.goalsAgainst;
  }
  for (const total of Object.values(totals)) {
    total.average = total.quarters ? Math.round((total.goalsAgainst / total.quarters) * 100) / 100 : null;
  }
  return totals;
}

function eligibleScore(player, position, records) {
  const appearances = records.filter((row) => row.playerId === player.id && row.position === position).length;
  if (player.preferredPosition === position) return 100 + Math.min(appearances, 10) * 5;
  if (appearances > 0) return 40 + Math.min(appearances, 10) * 5;
  return null;
}

function addEdge(graph, from, to, capacity, cost, meta = null) {
  const forward = { to, rev: graph[to].length, capacity, cost, meta };
  const reverse = { to: from, rev: graph[from].length, capacity: 0, cost: -cost, meta: null };
  graph[from].push(forward);
  graph[to].push(reverse);
}

function minCostMaxFlow(graph, source, sink, maxFlow) {
  let flow = 0;
  let cost = 0;
  while (flow < maxFlow) {
    const dist = Array(graph.length).fill(Infinity);
    const prevNode = Array(graph.length).fill(-1);
    const prevEdge = Array(graph.length).fill(-1);
    dist[source] = 0;
    // Bellman-Ford handles negative preference scores and residual reverse edges.
    for (let pass = 0; pass < graph.length - 1; pass += 1) {
      let changed = false;
      for (let node = 0; node < graph.length; node += 1) {
        if (!Number.isFinite(dist[node])) continue;
        for (let edgeIndex = 0; edgeIndex < graph[node].length; edgeIndex += 1) {
          const edge = graph[node][edgeIndex];
          if (edge.capacity > 0 && dist[edge.to] > dist[node] + edge.cost) {
            dist[edge.to] = dist[node] + edge.cost;
            prevNode[edge.to] = node;
            prevEdge[edge.to] = edgeIndex;
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    if (!Number.isFinite(dist[sink])) break;
    for (let node = sink; node !== source; node = prevNode[node]) {
      const edge = graph[prevNode[node]][prevEdge[node]];
      edge.capacity -= 1;
      graph[node][edge.rev].capacity += 1;
    }
    flow += 1;
    cost += dist[sink];
  }
  return { flow, cost };
}

export const FORMATION_COUNTS = {
  '4-3-3': { GK: 1, DF: 4, MF: 3, FW: 3 },
  '4-2-3-1': { GK: 1, DF: 4, MF: 2, FW: 4 },
  '3-5-2': { GK: 1, DF: 3, MF: 5, FW: 2 },
};

export function recommendLineup(players, attendeeIds, records, { formation = '4-3-3', goalkeeperMode = 'included' } = {}) {
  if (!Object.hasOwn(FORMATION_COUNTS, formation)) throw new RangeError('지원 포메이션은 4-3-3, 4-2-3-1, 3-5-2입니다.');
  if (!['included','field-only'].includes(goalkeeperMode)) throw new RangeError('GK 모드는 included 또는 field-only여야 합니다.');
  const formationCounts = { ...FORMATION_COUNTS[formation] };
  if (goalkeeperMode === 'field-only') formationCounts.GK = 0;
  const wanted = Object.entries(formationCounts).flatMap(([position, count]) => Array(count).fill(position));
  const attendees = [...new Set(attendeeIds)].map((id) => players.find((player) => player.id === id)).filter(Boolean);
  if (attendees.length < wanted.length) {
    return { complete: false, assignments: [], openPositions: wanted, counts: Object.fromEntries(Object.keys(FORMATION).map(position=>[position,0])), formation, goalkeeperMode, slotsPerQuarter: wanted.length, message: `${formation} ${goalkeeperMode==='field-only'?'필드 선수':'전체 선수'} ${wanted.length}명이 필요하지만 참석 가능 인원은 ${attendees.length}명입니다.` };
  }

  const source = 0;
  const playerOffset = 1;
  const slotOffset = playerOffset + attendees.length;
  const sink = slotOffset + wanted.length;
  const graph = Array.from({ length: sink + 1 }, () => []);
  for (let i = 0; i < attendees.length; i += 1) {
    addEdge(graph, source, playerOffset + i, 1, 0);
    for (let slot = 0; slot < wanted.length; slot += 1) {
      const position = wanted[slot];
      const score = eligibleScore(attendees[i], position, records);
      if (score !== null) addEdge(graph, playerOffset + i, slotOffset + slot, 1, -score, { player: attendees[i], position, score });
    }
  }
  for (let slot = 0; slot < wanted.length; slot += 1) addEdge(graph, slotOffset + slot, sink, 1, 0);
  const result = minCostMaxFlow(graph, source, sink, wanted.length);
  const assignments = [];
  for (let i = 0; i < attendees.length; i += 1) {
    for (const edge of graph[playerOffset + i]) {
      if (edge.meta && edge.capacity === 0) {
        const { player, position, score } = edge.meta;
        const historical = records.filter((row) => row.playerId === player.id && row.position === position).length;
        assignments.push({
          playerId: player.id,
          playerName: player.name,
          position,
          score,
          reason: player.preferredPosition === position
            ? `선호 포지션 일치${historical ? ` · 해당 포지션 ${historical}회 출전` : ''}`
            : `과거 ${position} 포지션 출전 ${historical}회`,
        });
      }
    }
  }
  const assignedCounts = Object.fromEntries(POSITIONS.map((position) => [position, assignments.filter((a) => a.position === position).length]));
  const openPositions = Object.entries(formationCounts).flatMap(([position, count]) => Array(Math.max(0, count - assignedCounts[position])).fill(position));
  return {
    complete: result.flow === wanted.length,
    formation,
    goalkeeperMode,
    slotsPerQuarter: wanted.length,
    counts: assignedCounts,
    assignments,
    openPositions,
    score: -result.cost,
    message: result.flow === wanted.length ? '설명 가능한 규칙 기반 추천입니다. 최종 라인업은 운영진이 검토하세요.' : `포지션 조건에 맞는 선수 구성이 부족합니다. 미배정 포지션: ${openPositions.join(', ')}.`,
  };
}
