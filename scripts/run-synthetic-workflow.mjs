import assert from 'node:assert/strict';
import { createPublicStore } from '../src/public-store.mjs';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}
let serial = 0;
const store = createPublicStore({ storage: new MemoryStorage(), workspaceId: 'isolated-synthetic-evidence', randomId: () => `run-${++serial}` });
const userRequest = '합성 Demo FC의 가상 경기를 기록하고, 오늘 참석자 10명으로 GK 미참석 4-3-3 라인업을 추천해 주세요. 잘못된 점수와 중복 등록을 검사하고, 결과는 승인 전에 운영자 검토로 남겨 주세요.';
const toolCalls = [];
const before = await store.read();
toolCalls.push({ tool: 'synthetic.data.read', status: 'completed' });
const integrityBefore = (await store.analytics()).integrity;
assert.equal(integrityBefore.length, 0);
toolCalls.push({ tool: 'synthetic.data.validate', status: 'completed' });

const matchInput = { date:'2026-12-10', opponent:'가상 상대 Z', competition:'합성 시연', format:'11v11', quarters:[{goalsFor:1,goalsAgainst:0},{goalsFor:0,goalsAgainst:0},{goalsFor:1,goalsAgainst:1},{goalsFor:0,goalsAgainst:0}] };
let invalidRecordBlocked = false;
try { await store.addMatch({ ...matchInput, quarters:[{goalsFor:-1,goalsAgainst:0}] }); }
catch (error) { invalidRecordBlocked = /0~99/.test(error.message); }
assert.equal(invalidRecordBlocked, true);
assert.equal((await store.read()).matches.length, before.matches.length);
toolCalls.push({ tool: 'synthetic.match.validate-invalid', status: 'blocked' });

const match = await store.addMatch(matchInput);
toolCalls.push({ tool: 'synthetic.match.create-corrected', status: 'completed' });
let duplicateBlocked = false;
try { await store.addMatch(matchInput); }
catch (error) { duplicateBlocked = /중복 경기/.test(error.message); }
assert.equal(duplicateBlocked, true);
assert.equal((await store.read()).matches.length, before.matches.length + 1);
toolCalls.push({ tool: 'synthetic.match.duplicate-guard', status: 'blocked' });

const attendeeText = '오늘 참석: 선수 03, 선수 04, 선수 05, 선수 06, 선수 07, 선수 08, 선수 09, 선수 12, 선수 13, 선수 14';
const attendeeCheck = await store.resolveAttendees(attendeeText);
assert.equal(attendeeCheck.issues.length, 0);
assert.equal(attendeeCheck.attendeeIds.length, 10);
toolCalls.push({ tool: 'synthetic.attendee.resolve', status: 'completed' });
const { lineup } = await store.recommend({ matchId:match.id, formation:'4-3-3', goalkeeperMode:'field-only', attendeeText });
toolCalls.push({ tool: 'deterministic.lineup.recommend', status: 'completed' });

const independentChecks = lineup.quarters.map(quarter => {
  const ids = quarter.assignments.map(row => row.playerId);
  const counts = Object.fromEntries(['GK','DF','MF','FW'].map(position => [position, quarter.assignments.filter(row => row.position === position).length]));
  return { slots:ids.length, unique:new Set(ids).size===ids.length, attendees:ids.every(id=>attendeeCheck.attendeeIds.includes(id)), noGoalkeeper:counts.GK===0, exactFormation:counts.DF===4&&counts.MF===3&&counts.FW===3 };
});
assert.equal(independentChecks.length, 4);
assert.ok(independentChecks.every(check=>check.slots===10&&check.unique&&check.attendees&&check.noGoalkeeper&&check.exactFormation));
assert.equal(lineup.validation.length, 0);
assert.equal(lineup.reviewStatus, 'pending');
toolCalls.push({ tool: 'independent.lineup.check', status: 'completed' });
toolCalls.push({ tool: 'operator.review.request', status: 'pending' });

console.log(JSON.stringify({
  userRequest, execution:'Node.js deterministic synthetic workflow (not a live Hermes agent invocation)',
  sourceMode:'synthetic-demo', seedPlayers:before.players.length, seedMatches:before.matches.length,
  invalidRecordBlocked, duplicateBlocked, matchCreated:true, attendeeCount:attendeeCheck.attendeeIds.length,
  engine:lineup.engine, formation:lineup.formation, goalkeeperMode:lineup.goalkeeperMode,
  quarters:independentChecks, validationErrors:lineup.validation.length,
  operatorReviewStatus:lineup.reviewStatus, approvalRequested:true, approved:false,
  toolCalls
}, null, 2));
