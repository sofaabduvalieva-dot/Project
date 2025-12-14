// Frontend adapted to call backend API
const $ = (q, root = document) => root.querySelector(q);
const $$ = (q, root = document) => Array.from(root.querySelectorAll(q));
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const nowISO = () => new Date().toISOString();

async function api(path, opts = {}){
  const res = await fetch(path, Object.assign({credentials: 'same-origin', headers: {'Content-Type':'application/json'}}, opts));
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

let state = { user: null, tasks: [] };

async function load(){
  state = await api('/api/state');
}

function setUser(user){ state.user = user; renderAuth(); render(); }

async function login(name){
  const res = await api('/api/login', {method:'POST', body: JSON.stringify({name})});
  setUser(res.user);
}
async function logout(){ await api('/api/logout', {method:'POST'}); setUser(null); }

async function createTask(t){
  const res = await api('/api/tasks', {method:'POST', body: JSON.stringify(t)});
  await load();
}

async function bidTask(taskId, price, message){
  const res = await api(`/api/tasks/${taskId}/bid`, {method:'POST', body: JSON.stringify({price, message})});
  await load();
}

async function assignBid(taskId, bidId){
  await api(`/api/tasks/${taskId}/assign`, {method:'POST', body: JSON.stringify({bidId})});
  await load();
}

async function completeTask(taskId){
  await api(`/api/tasks/${taskId}/complete`, {method:'POST'});
  await load();
}

// UI wiring (keep largely same as original)
const loginBtn = $('#loginBtn');
const logoutBtn = $('#logoutBtn');
const helloUser = $('#helloUser');
const authBox = $('#authBox');
const userBox = $('#userBox');
const profileBtn = $('#profileBtn');
const cards = $('#cards');
const heroCreate = $('#heroCreate');
const heroBrowse = $('#heroBrowse');

const nameInput = $('#nameInput');
loginBtn.addEventListener('click', async () => {
  const name = nameInput.value.trim();
  if (!name) return alert('Введите имя');
  try { await login(name); await load(); render(); } catch (e){ alert('Ошибка: '+e.message) }
});
logoutBtn.addEventListener('click', async () => { await logout(); state = {user:null,tasks:[]}; render(); });

function renderAuth(){
  if (state.user){
    authBox.style.display = 'none'; userBox.style.display = 'flex'; helloUser.textContent = `${state.user.name}`; $('#actionsBar').style.display = 'block';
    if (profileBtn) profileBtn.addEventListener('click', () => { location.href = '/profile' });
    // avatar in header
    const av = $('.profile-mini .avatar');
    if (av) {
      if (state.user.photo) { av.style.backgroundImage = `url(${state.user.photo})`; av.textContent = ''; av.style.backgroundSize = 'cover'; }
      else { av.style.backgroundImage = ''; av.textContent = (state.user.name||'').slice(0,1).toUpperCase(); }
    }
  } else { authBox.style.display = 'flex'; userBox.style.display = 'none'; $('#actionsBar').style.display = 'none'; }

}

// task modal
const taskModal = $('#taskModal');
const newTaskBtn = $('#newTaskBtn');
const saveTaskBtn = $('#saveTaskBtn');
const taskTitle = $('#taskTitle');
const taskSubject = $('#taskSubject');
const taskBudget = $('#taskBudget');
const taskDeadline = $('#taskDeadline');
const taskDesc = $('#taskDesc');

newTaskBtn?.addEventListener('click', () => {
  if (!state.user) return alert('Требуется вход');
  $('#taskModalTitle').textContent = 'Новая задача';
  taskTitle.value = ''; taskSubject.value = 'Математика'; taskBudget.value = ''; taskDeadline.value = ''; taskDesc.value = '';
  openModal('taskModal');
});
saveTaskBtn.addEventListener('click', async () => {
  if (!state.user) return alert('Требуется вход');
  if (!taskTitle.value.trim()) return alert('Заполните название');
  try{
    await createTask({title: taskTitle.value.trim(), subject: taskSubject.value, budget: Number(taskBudget.value || 0), deadline: taskDeadline.value || null, desc: taskDesc.value.trim()});
    closeModal('taskModal');
  }catch(e){ alert('Ошибка: '+e.message) }
});

// filters
const searchInput = $('#searchInput');
const subjectFilter = $('#subjectFilter');
const sortSelect = $('#sortSelect');
let statusFilter = '';
$$('#statusChips .chip').forEach(ch => ch.addEventListener('click', () => { $$('#statusChips .chip').forEach(c => c.classList.remove('active')); ch.classList.add('active'); statusFilter = ch.dataset.status || ''; render(); }));
;[searchInput, subjectFilter, sortSelect].forEach(el => el?.addEventListener('input', render));

function filteredTasks(){
  let items = [...(state.tasks||[])];
  const q = (searchInput?.value || '').toLowerCase();
  const subj = subjectFilter?.value || '';
  if (q) items = items.filter(t => t.title.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q));
  if (subj) items = items.filter(t => t.subject === subj);
  if (statusFilter) items = items.filter(t => t.status === statusFilter);
  if (sortSelect?.value === 'budget') items.sort((a,b) => b.budget - a.budget);
  else if (sortSelect?.value === 'deadline') items.sort((a,b) => (a.deadline||'9999').localeCompare(b.deadline||'9999'));
  else items.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
  return items;
}

function formatDate(d){ if (!d) return '—'; const dt = new Date(d + (d.length === 10 ? 'T00:00:00' : '')); return dt.toLocaleDateString(); }

function escapeHTML(str){ return String(str||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;"); }
function statusTitle(s){ return s==='open'?'Открыта': s==='assigned'?'В работе':'Завершена'; }

function openModal(id){ $('#'+id).classList.add('open'); }
function closeModal(id){ $('#'+id).classList.remove('open'); }

async function openBids(taskId){
  const t = (state.tasks||[]).find(x=>x.id===taskId);
  if (!t) return;
  if (!state.user || t.customer.id !== state.user.id) return alert('Только автор может управлять откликами');
  const bidsList = $('#bidsList'); bidsList.innerHTML = '';
  if (!t.bids?.length) { bidsList.innerHTML = `<div class='empty'>Откликов пока нет</div>`; openModal('bidsModal'); return; }
  for (const b of t.bids){
    const it = document.createElement('div'); it.className = 'list-item';
    it.innerHTML = `<div class='row' style='justify-content: space-between;'><div><div><b>${escapeHTML(b.from.name)}</b> предлагает <b>${b.price||0} сом</b></div><div class='muted'>Сообщение: ${escapeHTML(b.message||'')}</div></div><div class='row'>${t.status==='open' ? `<button class='btn' data-act='assign' data-bid='${b.id}'>Назначить</button>`: ''}</div></div>`;
    it.querySelector('[data-act="assign"]')?.addEventListener('click', async (ev) => { if (!confirm(`Назначить исполнителя ${b.from.name}?`)) return; await assignBid(taskId, b.id); closeModal('bidsModal'); render(); });
    bidsList.appendChild(it);
  }
  openModal('bidsModal');
}

let _currentBidTask = null;
const bidModal = $('#bidModal');
const bidPrice = $('#bidPrice');
const bidMessage = $('#bidMessage');
const sendBidBtn = $('#sendBidBtn');

function flash(msg){
  const f = document.createElement('div');
  f.style.position = 'fixed'; f.style.left = '50%'; f.style.top = '12px'; f.style.transform = 'translateX(-50%)';
  f.style.background = 'linear-gradient(180deg,#2a5bd1,#2047a3)'; f.style.color = 'white'; f.style.padding = '8px 14px'; f.style.borderRadius = '12px';
  f.style.boxShadow = '0 6px 20px rgba(0,0,0,.3)'; f.textContent = msg; document.body.appendChild(f);
  setTimeout(()=>{ f.style.transition = 'opacity .4s'; f.style.opacity = '0'; setTimeout(()=>f.remove(),400); }, 1400);
}

async function bidFlow(taskId){
  const t = (state.tasks||[]).find(x=>x.id===taskId);
  if (!t) return;
  if (!state.user) return alert('Требуется вход');
  _currentBidTask = taskId;
  bidPrice.value = String(t.budget||0);
  bidMessage.value = 'Готов взять в работу. Есть опыт.';
  openModal('bidModal');
}

sendBidBtn?.addEventListener('click', async () => {
  if (!_currentBidTask) return;
  const price = Number(bidPrice.value || 0);
  const message = bidMessage.value || '';
  try{
    sendBidBtn.disabled = true; sendBidBtn.textContent = 'Отправка...';
    await bidTask(_currentBidTask, price, message);
    sendBidBtn.textContent = 'Отправлено';
    flash('Отклик отправлен!');
    setTimeout(()=>{ closeModal('bidModal'); sendBidBtn.disabled = false; sendBidBtn.textContent = 'Отправить'; _currentBidTask = null; render(); }, 600);
  }catch(e){ sendBidBtn.disabled = false; sendBidBtn.textContent = 'Отправить'; alert('Ошибка: '+e.message) }
});

async function init(){
  try{ await load(); renderAuth(); render(); }catch(e){ console.error(e); alert('Не удалось загрузить данные: '+e.message) }
  document.getElementById('year').textContent = new Date().getFullYear();

  if (heroCreate) heroCreate.addEventListener('click', () => { if (!state.user) return alert('Требуется вход'); openModal('taskModal') });
  if (heroBrowse) heroBrowse.addEventListener('click', (e) => { e.preventDefault(); statusFilter = ''; render(); const el = document.getElementById('actionsBar'); if (el) window.scrollTo({top: el.offsetTop - 60, behavior: 'smooth'}) });
}


function render(){
  // When user is not logged in, keep the cards area empty (no placeholder text)
  if (!state.user){ cards.innerHTML = ''; return; }
  const tasks = filteredTasks();
  if (!tasks.length){ cards.innerHTML = `<div class='empty'>Задач пока нет. Нажмите «Новая задача», чтобы создать первую.</div>`; return; }
  cards.innerHTML = '';
  for (const t of tasks){
    const el = document.createElement('article'); el.className = 'card';
    const youAreCustomer = state.user && t.customer.id === state.user.id;
    const youAreExecutor = state.user && t.executor && t.executor.id === state.user.id;
    const canBid = state.user && t.status === 'open' && !youAreCustomer;
    el.innerHTML = `
          <div class="row" style="justify-content: space-between; align-items: start; gap:12px;">
            <div>
              <h3>${escapeHTML(t.title)}</h3>
              <div class="row muted" style="gap: 12px">
                <span class="badge">${t.subject}</span>
                <span class="badge">Бюджет: <span class="price">${t.budget||0}</span> сом</span>
                <span class="badge">Срок: ${formatDate(t.deadline)}</span>
                <span class="badge">Автор: ${escapeHTML(t.customer.name)}</span>
                <span class="pill ${t.status==='open'?'status-open':t.status==='assigned'?'status-assigned':'status-completed'}">${statusTitle(t.status)}</span>
              </div>
            </div>
            <div class="row">
              ${youAreCustomer && t.status==='open' ? `<button class='btn' data-act='openBids'>Отклики (${t.bids?.length||0})</button>`: ''}
              ${youAreExecutor && t.status==='assigned' ? `<button class='btn' data-act='complete'>Сдать работу</button>`: ''}
              ${canBid ? `<button class='btn primary' data-act='bid'>Откликнуться</button>`: ''}
            </div>
          </div>
          <div class='space'></div>
          <div class='muted'>${escapeHTML(t.desc)}</div>
          ${t.executor ? `<div class='space'></div><div class='row muted'><span>Исполнитель: <b>${escapeHTML(t.executor.name)}</b></span></div>`: ''}
        `;
    el.querySelector('[data-act="openBids"]')?.addEventListener('click', () => openBids(t.id));
    el.querySelector('[data-act="complete"]')?.addEventListener('click', async () => { if (!confirm('Отметить задачу как завершённую?')) return; await completeTask(t.id); });
    el.querySelector('[data-act="bid"]')?.addEventListener('click', () => bidFlow(t.id));
    cards.appendChild(el);
  }
}

init();