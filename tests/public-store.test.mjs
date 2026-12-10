import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicStore } from '../src/public-store.mjs';
import { downloadLineupPng } from '../src/lineup-export.mjs';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

let serial = 0;
const nextId = () => `test-${++serial}`;
const tenFieldPlayers = '선수 03, 선수 04, 선수 05, 선수 06, 선수 07, 선수 08, 선수 09, 선수 12, 선수 13, 선수 14';

test('workspace data is isolated by local namespace and starts with fictional fixtures', async () => {
  const storage = new MemoryStorage();
  const first = createPublicStore({ storage, workspaceId: 'browser-a', randomId: nextId });
  const second = createPublicStore({ storage, workspaceId: 'browser-b', randomId: nextId });
  const a = await first.read();
  assert.equal(a.meta.dataMode, 'synthetic-demo');
  assert.ok(a.players.every(player => new RegExp('^선수 [0-9]{2}$').test(player.name)));
  await first.addMatch({ date: '2026-12-10', opponent: '가상 상대', quarters: [{goalsFor:1,goalsAgainst:0},{goalsFor:0,goalsAgainst:0},{goalsFor:1,goalsAgainst:1},{goalsFor:0,goalsAgainst:0}] });
  assert.equal((await first.read()).matches.length, a.matches.length + 1);
  assert.equal((await second.read()).matches.length, a.matches.length);
});

test('natural attendee input resolves synthetic names, explicit mercenaries and duplicate/unknown warnings', async () => {
  const store = createPublicStore({ storage: new MemoryStorage(), workspaceId: 'attendees', randomId: nextId });
  const data = await store.read();
  const parsed = await store.resolveAttendees(['참석자: 선수 01, 선수 02', '용병: 가상 골키퍼 [GK, DF]', '없는 이름'].join(String.fromCharCode(10)));
  assert.equal(parsed.attendeeIds.length, 3);
  assert.deepEqual(parsed.guests.map(player => player.preferredPosition), ['GK']);
  assert.deepEqual(parsed.issues.map(issue => issue.code), ['UNRESOLVED_ATTENDEE']);
  const duplicate = await store.resolveAttendees('선수 01, 선수 01');
  assert.deepEqual(duplicate.issues.map(issue => issue.code), ['DUPLICATE_ATTENDEE']);
  const duplicateGuest = await store.resolveAttendees(['용병: 테스트 용병 [DF]', '테스트 용병'].join(String.fromCharCode(10)));
  assert.deepEqual(duplicateGuest.issues.map(issue => issue.code), ['DUPLICATE_ATTENDEE']);
  const guestNameConflict = await store.resolveAttendees('용병: 선수 01 [DF]');
  assert.deepEqual(guestNameConflict.issues.map(issue => issue.code), ['GUEST_NAME_CONFLICT']);
  assert.equal(data.players.length, 15);
});

test('field-only recommendation produces four quarters of ten field players without GK identity and remains pending review', async () => {
  const store = createPublicStore({ storage: new MemoryStorage(), workspaceId: 'lineup', randomId: nextId });
  const result = await store.recommend({ matchId: 'm01', formation: '4-3-3', goalkeeperMode: 'field-only', attendeeText: tenFieldPlayers });
  assert.equal(result.lineup.quarters.length, 4);
  assert.ok(result.lineup.quarters.every(quarter => quarter.assignments.length === 10 && quarter.assignments.every(player => player.position !== 'GK')));
  assert.equal(result.lineup.reviewStatus, 'pending');
  assert.equal(result.lineup.validation.length, 0);
  assert.equal(result.lineup.attendeePlayers.some(player => player.preferredPosition === 'GK'), false);
});

test('field-only synthetic recommendation reaches the four-quarter PNG download path', async () => {
  const store = createPublicStore({ storage: new MemoryStorage(), workspaceId: 'png-pipeline', randomId: nextId });
  const result = await store.recommend({ matchId:'m01', formation:'4-3-3', goalkeeperMode:'field-only', attendeeText:tenFieldPlayers });
  const oldImage=globalThis.Image,oldDocument=globalThis.document,oldRevoke=URL.revokeObjectURL,oldTimeout=globalThis.setTimeout;
  let svgText='',download=null;
  class FakeImage { async decode(){svgText=decodeURIComponent(this.src.split(',')[1]);} }
  try {
    globalThis.Image=FakeImage;
    globalThis.document={createElement(type){
      if(type==='a')return{click(){download={href:this.href,name:this.download};}};
      if(type==='canvas')return{width:0,height:0,getContext(){return{drawImage(image){assert.ok(image instanceof FakeImage);}};},toBlob(callback,mime){assert.equal(mime,'image/png');callback(new Blob(['synthetic-png']));}};
      throw new Error(`unexpected element: ${type}`);
    }};
    URL.revokeObjectURL=()=>{};
    globalThis.setTimeout=callback=>{callback();return 0;};
    const saved=await downloadLineupPng({lineup:result.lineup,players:result.lineup.attendeePlayers,quarter:null,assets:{}});
    assert.deepEqual(saved,{bytes:13,width:1600,height:1120});
    assert.equal((svgText.match(/class="marker-name"/gu)||[]).length,40);
    assert.equal((svgText.match(/data-goalkeeper-assignment="field-only"/gu)||[]).length,4);
    assert.equal(download.name,'agt-fc-4-3-3-all-quarters-home.png');
    assert.match(download.href,/^blob:/u);
  } finally {
    if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage;
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
    URL.revokeObjectURL=oldRevoke;globalThis.setTimeout=oldTimeout;
  }
});

test('duplicate match records are rejected without changing the saved state', async () => {
  const store = createPublicStore({ storage: new MemoryStorage(), workspaceId: 'matches', randomId: nextId });
  const before = await store.read();
  await assert.rejects(() => store.addMatch({ date: before.matches[0].date, opponent: before.matches[0].opponent, quarters: [{goalsFor:0,goalsAgainst:0}] }), /중복 경기/);
  assert.equal((await store.read()).matches.length, before.matches.length);
});

test('operator cannot move a player into an unsupported broad position', async () => {
  const store = createPublicStore({ storage: new MemoryStorage(), workspaceId: 'role-edit', randomId: nextId });
  const { lineup } = await store.recommend({ matchId: 'm01', formation: '4-3-3', goalkeeperMode: 'field-only', attendeeText: tenFieldPlayers });
  const q1 = lineup.quarters[0];
  const index = q1.assignments.findIndex(item => item.position === 'DF');
  const unsupported = lineup.attendeePlayers.find(player => player.preferredPosition === 'MF');
  const assignments = q1.assignments.map((item, i) => i === index ? { ...item, playerId: unsupported.id } : item);
  await assert.rejects(() => store.updateQuarter(lineup.id, 1, assignments), /기록된 포지션/);
});

test('reset deletes only the active browser demo namespace and seeds a fresh space', async () => {
  const storage = new MemoryStorage();
  const ids = ['space-a', 'match-id', 'space-b'];
  const store = createPublicStore({ storage, randomId: () => ids.shift() });
  const before = await store.read();
  await store.addMatch({ date: '2026-12-10', opponent: '임시 경기', quarters: [{goalsFor:0,goalsAgainst:0}] });
  const oldKey = `agtactics.public-demo.data.v1:${store.getWorkspaceId()}`;
  assert.ok(storage.getItem(oldKey));
  const reset = await store.resetWorkspace();
  assert.equal(storage.getItem(oldKey), null);
  assert.equal(reset.matches.length, before.matches.length);
  assert.equal(store.getWorkspaceId(), 'space-b');
});

test('operator edits remain attendee-bound and invalid duplicate assignment blocks approval', async () => {
  const store = createPublicStore({ storage: new MemoryStorage(), workspaceId: 'review', randomId: nextId });
  const { lineup } = await store.recommend({ matchId: 'm01', formation: '4-3-3', goalkeeperMode: 'field-only', attendeeText: tenFieldPlayers });
  const q1 = lineup.quarters[0];
  const duplicateAssignments = q1.assignments.map(item => {
    const player = lineup.attendeePlayers.find(candidate => candidate.preferredPosition === item.position);
    return { ...item, playerId: player.id, playerName: player.name };
  });
  const invalid = await store.updateQuarter(lineup.id, 1, duplicateAssignments);
  assert.ok(invalid.validation.length > 0);
  await assert.rejects(() => store.review(lineup.id, 'approved'), /검증 통과/);
  const fresh = await store.read();
  assert.equal(fresh.lineups[0].reviewStatus, 'pending');
});
