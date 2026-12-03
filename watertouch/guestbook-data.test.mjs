import test from 'node:test';
import assert from 'node:assert/strict';
import {validateNote,mergeNotes,olderThan,friendlyError} from './guestbook-data.js';

const row = (id, time = '2026-12-03T10:00:00.000Z') => ({id:`00000000-0000-4000-8000-${String(id).padStart(12,'0')}`,name:'방문자',message:'안녕하세요',created_at:time});
test('blank and oversized messages are rejected before saving; text is trimmed',() => {
  assert.deepEqual(validateNote('  친구  ',' 안녕\n '),{name:'친구',message:'안녕'});
  assert.throws(() => validateNote(' \n','안녕'));
  assert.throws(() => validateNote('친구','\n '));
  assert.throws(() => validateNote('가'.repeat(21),'안녕'));
  assert.throws(() => validateNote('친구','가'.repeat(501)));
});
test('saved response, realtime INSERT, and refresh display the same UUID only once',() => {
  const saved = row(1);
  assert.equal(mergeNotes(mergeNotes([],[saved]),[saved,saved]).length,1);
});
test('new realtime posts are sorted before older pages; timestamp ties are deterministic',() => {
  assert.deepEqual(mergeNotes([row(1)],[row(2),row(3,'2026-12-03T11:00:00.000Z')]).map(r => r.id),[row(3).id,row(2).id,row(1).id]);
});
test('invalid realtime payloads are ignored and cannot become pagination filters',() => {
  assert.deepEqual(mergeNotes([],[{}, {...row(1),created_at:'bad'}, {...row(1),id:'injected)'}]),[]);
  assert.throws(() => olderThan({...row(1),id:'injected)'}));
  assert.equal(olderThan(row(1)),`created_at.lt.2026-12-03T10:00:00.000Z,and(created_at.eq.2026-12-03T10:00:00.000Z,id.lt.${row(1).id})`);
});
test('missing database and denied writes have actionable error messages',() => {
  assert.match(friendlyError({code:'PGRST205'}),/SQL/);
  assert.match(friendlyError({code:'42501'}),/권한/);
  assert.match(friendlyError(new Error('offline')),/그대로/);
});
