async function api(path, opts = {}){
  const res = await fetch(path, Object.assign({credentials: 'same-origin', headers: {'Content-Type':'application/json'}}, opts));
  if (res.status === 401) { window.location = '/'; return null }
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function escapeHTML(str){ return String(str||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;"); }
function formatDate(d){ if (!d) return '—'; const dt = new Date(d + (d.length === 10 ? 'T00:00:00' : '')); return dt.toLocaleDateString(); }

function renderTaskList(container, tasks){
  const el = document.getElementById(container);
  if (!tasks || tasks.length === 0) { el.innerHTML = `<div class='empty'>Пусто</div>`; return }
  el.innerHTML = '';
  for (const t of tasks){
    const it = document.createElement('div'); it.className = 'list-item';
    it.innerHTML = `<div><b>${escapeHTML(t.title)}</b> — ${escapeHTML(t.subject)} <div class='muted'>Бюджет: ${t.budget||0} сом · Срок: ${formatDate(t.deadline)}</div></div>`;
    el.appendChild(it);
  }
}

async function init(){
  try{
    const res = await api('/api/profile');
    if (!res) return; // api redirected to / for unauthorized
    const u = res.user;
    if (!u) { document.getElementById('userInfo').textContent = 'Не авторизован'; return }
    const ui = document.getElementById('userInfo');
    ui.innerHTML = `<div><b>${escapeHTML(u.name)}</b><div class='muted'>${escapeHTML(u.bio||'')}</div></div>`;
    // populate edit form
    const edit = document.getElementById('userEdit');
    const editBtn = document.getElementById('editProfileBtn');
    const cancelBtn = document.getElementById('cancelEditBtn');
    const saveBtn = document.getElementById('saveProfileBtn');
    const nameInput = document.getElementById('nameInput');
    const bioInput = document.getElementById('bioInput');
    const avatarImg = document.getElementById('avatarImg');
    const changePhotoBtn = document.getElementById('changePhotoBtn');
    const photoInput = document.getElementById('photoInput');
    // set values
    nameInput.value = u.name || '';
    bioInput.value = u.bio || '';
    if (u.photo) {
      avatarImg.innerHTML = '';
      avatarImg.style.backgroundImage = `url(${u.photo})`;
      avatarImg.style.backgroundSize = 'cover';
      avatarImg.style.color = 'transparent';
    } else {
      avatarImg.style.backgroundImage = '';
      avatarImg.textContent = (u.name||'').slice(0,1).toUpperCase();
      avatarImg.style.color = '';
    }
    // handlers
    editBtn.addEventListener('click', () => { edit.style.display = 'block'; editBtn.style.display = 'none'; });
    cancelBtn.addEventListener('click', () => { edit.style.display = 'none'; editBtn.style.display = 'inline-block'; });
    saveBtn.addEventListener('click', async () => {
      try {
        const res2 = await api('/api/profile', { method: 'PUT', body: JSON.stringify({ name: nameInput.value, bio: bioInput.value }) });
        if (res2 && res2.user) {
          ui.innerHTML = `<div><b>${escapeHTML(res2.user.name)}</b><div class='muted'>${escapeHTML(res2.user.bio||'')}</div></div>`;
          edit.style.display = 'none'; editBtn.style.display = 'inline-block';
          // reload to sync header and main page state
          setTimeout(()=>location.reload(), 300);
        }
      } catch(e){ console.error(e); alert('Ошибка сохранения: '+e.message) }
    });
    changePhotoBtn.addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      // preview
      const url = URL.createObjectURL(file);
      avatarImg.style.backgroundImage = `url(${url})`; avatarImg.textContent = '';
      // upload
      try {
        const fd = new FormData(); fd.append('photo', file);
        const r = await fetch('/api/profile/photo', { method: 'POST', body: fd, credentials: 'same-origin' });
        if (!r.ok) throw new Error(await r.text());
        const res3 = await r.json();
        if (res3.user && res3.user.photo) {
          avatarImg.style.backgroundImage = `url(${res3.user.photo})`;
          // reload to update header avatar and other pages
          setTimeout(()=>location.reload(), 300);
        }
      } catch(e){ console.error(e); alert('Ошибка загрузки фото: '+e.message) }
    });
    renderTaskList('createdList', res.created);
    renderTaskList('assignedList', res.assigned);
    const bids = res.bids || [];
    const bl = document.getElementById('bidsList');
    if (!bids.length) bl.innerHTML = `<div class='empty'>Пусто</div>`;
    else {
      bl.innerHTML = '';
      for (const b of bids) {
        const it = document.createElement('div'); it.className = 'list-item';
        it.innerHTML = `<div><b>${escapeHTML(b.from.name)}</b> — ${b.price||0} сом <div class='muted'>На: ${new Date(b.at).toLocaleString()}</div></div>`;
        bl.appendChild(it);
      }
    }
  }catch(e){
    console.error(e); alert('Ошибка: '+e.message);
  }
}

init();
