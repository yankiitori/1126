import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './guestbook-config.js';
import { PAGE_SIZE, validateNote, isNote, mergeNotes, olderThan, friendlyError } from './guestbook-data.js';
import { createDrawingEditor, paintDrawing } from './guestbook-drawing.js';

const $ = selector => document.querySelector(selector);
const form = $('#guestbook-form'), nameInput = $('#guest-name'), messageInput = $('#guest-message');
const submit = $('#submit-note'), refresh = $('#refresh-notes'), more = $('#load-more');
const board = $('#notes'), boardStatus = $('#board-status'), formStatus = $('#form-status'), connection = $('#connection-status');
let client, channel, rows = [], cursor = null, loading = false, saving = false, subscribed = false, hasLoaded = false, pending = null;
const elements = new Map();
const papers = ['#fff5d3','#e8f0d9','#e6f0f7','#fae6ee','#eee5f5'];
const dateFormat = new Intl.DateTimeFormat('ko-KR', {year:'numeric',month:'2-digit',day:'2-digit'});
const textTab = $('#text-tab'), drawTab = $('#draw-tab'), caption = $('#drawing-caption');
let mode = 'text', drawingEditor;
try {drawingEditor = createDrawingEditor();} catch (error) {drawTab.disabled = true;$('#drawing-status').textContent = error.message;}
function setMode(next) {
  if (saving || (next === 'drawing' && !drawingEditor)) return;
  mode = next;
  for (const [tab,active] of [[textTab,next === 'text'],[drawTab,next === 'drawing']]) {
    tab.setAttribute('aria-selected',String(active));tab.tabIndex = active ? 0 : -1;
  }
  $('#text-panel').hidden = next !== 'text';$('#draw-panel').hidden = next !== 'drawing';messageInput.required = next === 'text';
}
textTab.addEventListener('click',() => setMode('text'));drawTab.addEventListener('click',() => setMode('drawing'));
for (const tab of [textTab,drawTab]) tab.addEventListener('keydown',e => {
  if (['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) {
    e.preventDefault();setMode(e.key === 'Home' ? 'text' : e.key === 'End' ? 'drawing' : mode === 'text' ? 'drawing' : 'text');
    (mode === 'text' ? textTab : drawTab).focus();
  }
});

function render(incoming, animate = false) {
  rows = mergeNotes(rows, incoming);
  for (const row of rows) {
    let article = elements.get(row.id);
    if (!article) {
      article = document.createElement('article');
      article.className = 'sticky-note' + (animate ? ' is-new' : '');
      article.addEventListener('animationend',() => article.classList.remove('is-new'),{once:true});
      const color = parseInt(row.id.replaceAll('-','').slice(0,8),16);
      article.style.setProperty('--paper',papers[color % papers.length]);
      article.style.setProperty('--tilt',`${((color % 7)-3)*.6}deg`);
      const text = document.createElement('p'), meta = document.createElement('div');
      const author = document.createElement('strong'), time = document.createElement('time');
      text.textContent = row.message;
      if (row.drawing) {
        const canvas = document.createElement('canvas');canvas.className = 'saved-drawing';
        canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${row.name}님의 손그림`);
        if (paintDrawing(canvas,row.drawing)) article.append(canvas);
        else {const fallback = document.createElement('p');fallback.className = 'invalid-drawing';fallback.textContent = '그림을 표시할 수 없어요.';article.append(fallback);}
      }
      author.textContent = row.name;
      meta.className = 'note-meta';
      time.dateTime = row.created_at;
      time.textContent = dateFormat.format(new Date(row.created_at));
      meta.append(author,time);article.append(text,meta);elements.set(row.id,article);
    }
  }
  // Only move notes whose position actually changed, preserving ongoing animations.
  let next = board.firstElementChild;
  for (const row of rows) {
    const article = elements.get(row.id);
    if (article === next) next = next.nextElementSibling;
    else board.insertBefore(article,next);
  }
  if (hasLoaded || rows.length) boardStatus.textContent = rows.length ? '' : '아직 붙어 있는 인사가 없어요. 첫 번째 포스트잇을 남겨 주세요.';
}

async function load(older = false) {
  if (loading || !client) return;
  loading = true;refresh.disabled = true;more.disabled = true;board.setAttribute('aria-busy','true');
  if (!hasLoaded && !rows.length) boardStatus.textContent = '방명록을 불러오고 있어요.';
  try {
    let query = client.from('guestbook_entries').select('*')
      .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(PAGE_SIZE);
    if (older && cursor) query = query.or(olderThan(cursor));
    const {data,error} = await query.abortSignal(AbortSignal.timeout(15000));
    if (error) throw error;
    if (!Array.isArray(data) || !data.every(isNote)) throw new Error('Invalid rows');
    // Refresh resets the pagination cursor; older pages remain visible, and the next
    // requests fill any gap created while the connection was unavailable.
    cursor = data.at(-1) || cursor;
    more.hidden = data.length < PAGE_SIZE;
    hasLoaded = true;render(data);
  } catch (error) {
    boardStatus.textContent = friendlyError(error);
  } finally {
    loading = false;refresh.disabled = false;more.disabled = false;board.setAttribute('aria-busy','false');
  }
}

form.addEventListener('submit',async event => {
  event.preventDefault();if (saving || !client) return;
  let value;
  try {
    const drawing = mode === 'drawing' ? drawingEditor.getDrawing() : null;
    if (mode === 'drawing' && !drawing) throw new Error('도화지에 글씨나 그림을 먼저 그려 주세요.');
    value = validateNote(nameInput.value,mode === 'drawing' ? caption.value.trim() || '손그림을 남겼어요 ♡' : messageInput.value);
    if (drawing) value.drawing = drawing;
  } catch (error) {
    formStatus.dataset.error = 'true';formStatus.textContent = error.message;return;
  }
  if (!pending || pending.name !== value.name || pending.message !== value.message || JSON.stringify(pending.drawing) !== JSON.stringify(value.drawing)) pending = {id:crypto.randomUUID(),...value};
  saving = true;submit.disabled = true;submit.textContent = '붙이는 중…';nameInput.readOnly = true;messageInput.readOnly = true;
  caption.readOnly = true;textTab.disabled = true;drawTab.disabled = true;drawingEditor?.setDisabled(true);
  formStatus.dataset.error = 'false';formStatus.textContent = '인사를 저장하고 있어요.';
  try {
    let {data,error} = await client.from('guestbook_entries').insert(pending).select('*').single().abortSignal(AbortSignal.timeout(15000));
    // The response may be lost after a successful INSERT. Retrying the same UUID
    // lets us recover the saved row without creating a duplicate post-it.
    if (error) {
      const existing = await client.from('guestbook_entries').select('*').eq('id',pending.id).maybeSingle().abortSignal(AbortSignal.timeout(10000));
      if (existing.data) {data = existing.data;error = null;}
    }
    if (error) throw error;
    if (!isNote(data)) throw new Error('Invalid saved row');
    render([data],true);pending = null;messageInput.value = '';$('#message-count').textContent = '0 / 500';
    caption.value = '';drawingEditor?.clear();
    formStatus.textContent = '인사가 포스트잇으로 붙었어요. 고마워요!';
  } catch (error) {
    formStatus.dataset.error = 'true';formStatus.textContent = ['PGRST204','42703'].includes(error?.code) && value.drawing ? '그림 저장 설정이 필요해요. 관리자가 guestbook-drawing.sql을 실행한 뒤 다시 시도해 주세요. 그림은 그대로 남아 있어요.' : friendlyError(error);
  } finally {
    saving = false;submit.disabled = false;submit.textContent = '작성하기 ♡';nameInput.readOnly = false;messageInput.readOnly = false;
    caption.readOnly = false;textTab.disabled = false;drawTab.disabled = !drawingEditor;drawingEditor?.setDisabled(false);
  }
});
messageInput.addEventListener('input',() => {$('#message-count').textContent = `${messageInput.value.length} / 500`;});
refresh.addEventListener('click',() => load());more.addEventListener('click',() => load(true));
window.addEventListener('online',() => load());
document.addEventListener('visibilitychange',() => {if (!document.hidden) load();});

try {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !window.supabase?.createClient) throw new Error('Missing configuration or SDK');
  client = window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  });
  submit.disabled = false;
  channel = client.channel('digital-nature-guestbook')
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'guestbook_entries'},payload => {
      if (isNote(payload.new)) render([payload.new],true);
    }).subscribe(status => {
      subscribed = status === 'SUBSCRIBED';
      connection.textContent = subscribed ? '새로운 인사가 실시간으로 도착해요.' : '실시간 연결 중 · 연결이 지연되면 30초마다 새 글을 확인해요.';
      if (subscribed) load();
    });
  load();
} catch {
  board.setAttribute('aria-busy','false');connection.textContent = '방명록에 연결할 수 없어요.';
  boardStatus.textContent = '연결 설정 또는 파일을 확인한 뒤 페이지를 새로고침해 주세요.';
}
const poll = window.setInterval(() => {if (!subscribed && !document.hidden) load();},30000);
window.addEventListener('pagehide',event => {
  if (!event.persisted) {clearInterval(poll);if (channel) client.removeChannel(channel);}
});
