export const PAGE_SIZE = 30;
export function validateNote(name, message) {
  const note = { name: name.trim(), message: message.trim() };
  if (!note.name || !note.message) throw new Error('이름과 하고 싶은 말을 모두 입력해 주세요.');
  if (note.name.length > 20 || note.message.length > 500) throw new Error('이름은 20자, 하고 싶은 말은 500자까지 적을 수 있어요.');
  return note;
}
export function isNote(row) {
  return row && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id) && typeof row.name === 'string' && typeof row.message === 'string' && Number.isFinite(Date.parse(row.created_at));
}
export function mergeNotes(current, incoming) {
  const map = new Map(current.map(row => [row.id, row]));
  for (const row of incoming) if (isNote(row)) map.set(row.id, row);
  return [...map.values()].sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
}
export function olderThan(row) {
  // Only database-returned ISO timestamps and UUIDs become a PostgREST filter.
  if (!isNote(row)) throw new Error('방명록의 날짜 정보를 확인할 수 없어요.');
  const timestamp = new Date(row.created_at).toISOString();
  return `created_at.lt.${timestamp},and(created_at.eq.${timestamp},id.lt.${row.id})`;
}
export function friendlyError(error) {
  if (['PGRST205','42P01','42703'].includes(error?.code)) return '방명록 데이터베이스 설정이 필요해요. 관리자가 Supabase 설정 SQL을 실행한 뒤 다시 시도해 주세요.';
  if (['42501','PGRST301'].includes(error?.code)) return '방명록 접근 권한을 확인해 주세요. 관리자의 Supabase 권한 설정이 필요해요.';
  return '연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요. 입력한 글은 그대로 남아 있어요.';
}
