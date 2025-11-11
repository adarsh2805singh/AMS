// Robust client-only attendance app (defensive wiring)
(() => {
  const STORAGE_KEYS = { USERS: 'ams_users', ATT: 'ams_attendance', APP_INIT: 'ams_init' }

  const $ = sel => document.querySelector(sel)
  const $$ = sel => Array.from(document.querySelectorAll(sel))
  const safe = sel => { try { return document.querySelector(sel) } catch(e) { return null } }

  function loadJSON(key, fallback){ try { const v = localStorage.getItem(key); return v? JSON.parse(v) : fallback } catch(e){ console.error(e); return fallback } }
  function saveJSON(key, val){ localStorage.setItem(key, JSON.stringify(val)) }
  function genId(){ return 'id_' + Math.random().toString(36).slice(2,9) }
  function isoDate(d){ const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0'); return `${y}-${m}-${day}` }

  let users = []
  let attendance = {}

  function seedIfNeeded(){
    if(localStorage.getItem(STORAGE_KEYS.APP_INIT)) return
    const seedUsers = [
      {id: genId(), name: 'Alice Johnson', roll: 'S001', role: 'student'},
      {id: genId(), name: 'Bob Smith', roll: 'S002', role: 'student'},
      {id: genId(), name: 'Carol Lee', roll: 'S003', role: 'student'},
      {id: genId(), name: 'Admin User', roll: 'A001', role: 'admin'},
    ]
    saveJSON(STORAGE_KEYS.USERS, seedUsers)
    saveJSON(STORAGE_KEYS.ATT, {})
    localStorage.setItem(STORAGE_KEYS.APP_INIT, '1')
  }

  function reloadState(){ users = loadJSON(STORAGE_KEYS.USERS, []); attendance = loadJSON(STORAGE_KEYS.ATT, {}) }

  // Rendering helpers
  function renderUsersTable(){
    const tbody = safe('#users-table tbody'); if(!tbody) return
    tbody.innerHTML = ''
    users.forEach(u => {
      const tr = document.createElement('tr')
      tr.innerHTML = `<td>${u.roll}</td><td>${u.name}</td><td>${u.role}</td><td>\n        <button type="button" class="btn-edit" data-id="${u.id}">Edit</button>\n        <button type="button" class="btn-del" data-id="${u.id}">Delete</button>\n      </td>`
      tbody.appendChild(tr)
    })
  }

  function renderAttendanceTable(dateStr){
    const tbody = safe('#attendance-table tbody'); if(!tbody) return
    tbody.innerHTML = ''
    const day = attendance[dateStr] || {}
    users.filter(u=>u.role==='student').forEach(u=>{
      const tr = document.createElement('tr')
      const checked = day[u.id] ? 'checked' : ''
      tr.innerHTML = `<td>${u.roll}</td><td>${u.name}</td><td><input type="checkbox" data-id="${u.id}" ${checked}></td>`
      tbody.appendChild(tr)
    })
  }

  function renderDashboardStats(){
    const total = users.filter(u=>u.role==='student').length
    const today = isoDate(new Date())
    const present = attendance[today]? Object.values(attendance[today]).filter(Boolean).length : 0
    const elTotal = safe('#stat-total-users'); if(elTotal) elTotal.textContent = total
    const elPresent = safe('#stat-today-present'); if(elPresent) elPresent.textContent = present
    const elAbsent = safe('#stat-today-absent'); if(elAbsent) elAbsent.textContent = Math.max(0, total - present)
  }

  function populateReportUserSelect(){
    const sel = safe('#report-user'); if(!sel) return
    sel.innerHTML = '<option value="all">All Users</option>'
    users.filter(u=>u.role==='student').forEach(u=>{
      const o = document.createElement('option'); o.value = u.id; o.textContent = `${u.roll} — ${u.name}`; sel.appendChild(o)
    })
  }

  // Actions
  function addUser(name, roll, role){ users.push({id: genId(), name, roll, role}); saveJSON(STORAGE_KEYS.USERS, users); renderUsersTable(); populateReportUserSelect(); renderDashboardStats(); showToast('User added') }
  function updateUser(id, name, roll, role){ const i = users.findIndex(u=>u.id===id); if(i===-1) return; users[i].name=name; users[i].roll=roll; users[i].role=role; saveJSON(STORAGE_KEYS.USERS, users); renderUsersTable(); populateReportUserSelect(); renderAttendanceTable(safe('#att-date')? safe('#att-date').value : isoDate(new Date())); renderDashboardStats(); showToast('User updated') }
  function deleteUser(id){ users = users.filter(u=>u.id!==id); Object.keys(attendance).forEach(d=>{ if(attendance[d] && attendance[d][id]) delete attendance[d][id] }); saveJSON(STORAGE_KEYS.USERS, users); saveJSON(STORAGE_KEYS.ATT, attendance); renderUsersTable(); renderAttendanceTable(safe('#att-date')? safe('#att-date').value : isoDate(new Date())); populateReportUserSelect(); renderDashboardStats(); showToast('User deleted') }

  function saveAttendanceForDate(dateStr){ const rows = Array.from(document.querySelectorAll('#attendance-table tbody tr')); attendance[dateStr] = attendance[dateStr] || {}; rows.forEach(r=>{ const cb = r.querySelector('input[type="checkbox"]'); if(cb) attendance[dateStr][cb.dataset.id] = cb.checked }); saveJSON(STORAGE_KEYS.ATT, attendance); renderDashboardStats(); showToast('Attendance saved') }
  function loadAttendanceForDate(dateStr){ renderAttendanceTable(dateStr) }
  function markAllPresent(dateStr){ attendance[dateStr] = attendance[dateStr] || {}; users.filter(u=>u.role==='student').forEach(u=> attendance[dateStr][u.id] = true); saveJSON(STORAGE_KEYS.ATT, attendance); renderAttendanceTable(dateStr); renderDashboardStats(); showToast('Marked all present') }

  // CSV helpers
  function downloadCSV(rows, filename){ const csv = rows.map(r=> r.map(c=> `"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n'); const blob = new Blob([csv], {type:'text/csv'}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href) }
  function exportSummaryCSV(){ const dates = Object.keys(attendance).sort(); const totalDays = dates.length; const rows = [['Roll','Name','PresentCount','TotalDays','Percent']]; users.filter(u=>u.role==='student').forEach(u=>{ const present = dates.reduce((acc,d)=> acc + ((attendance[d] && attendance[d][u.id])?1:0), 0); const pct = totalDays? Math.round((present/totalDays)*100):0; rows.push([u.roll, u.name, present, totalDays, pct+'%']) }); downloadCSV(rows, 'attendance-summary.csv') }
  function exportReportCSV(start,end,userId){ const sD=new Date(start), eD=new Date(end); const dates=[]; for(let d=new Date(sD); d<=eD; d.setDate(d.getDate()+1)) dates.push(isoDate(new Date(d))); const rows=[]; if(userId==='all'){ rows.push(['Roll','Name',...dates]); users.filter(u=>u.role==='student').forEach(u=>{ const r=[u.roll,u.name]; dates.forEach(dt=> r.push((attendance[dt]&&attendance[dt][u.id])?'P':'')); rows.push(r) }) } else { const u = users.find(x=>x.id===userId); rows.push(['Date','Status']); dates.forEach(dt=> rows.push([dt, (attendance[dt]&&attendance[dt][u.id])?'Present':'Absent'])) } downloadCSV(rows, 'attendance-report.csv') }

  // Toast and modal
  function showToast(msg, timeout=2200){ const t = safe('#toast'); if(!t) return; t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._tm); t._tm = setTimeout(()=> t.classList.add('hidden'), timeout) }

  let _editing = null
  function openEditModal(id){ const u = users.find(x=>x.id===id); if(!u) return; const m = safe('#modal-edit'); if(!m) return; safe('#edit-name') && (safe('#edit-name').value = u.name); safe('#edit-roll') && (safe('#edit-roll').value = u.roll); safe('#edit-role') && (safe('#edit-role').value = u.role); m.classList.remove('hidden'); _editing = id }
  function closeEditModal(){ const m = safe('#modal-edit'); if(m) m.classList.add('hidden'); _editing = null }

  // Generate reports (render)
  function generateReport(start,end,userId){ const startD=new Date(start), endD=new Date(end); if(startD> endD) return alert('Start must be before end'); const dates=[]; for(let d=new Date(startD); d<=endD; d.setDate(d.getDate()+1)) dates.push(isoDate(new Date(d))); const container = safe('#report-results'); if(!container) return; if(userId==='all'){ let html='<table><thead><tr><th>Roll</th><th>Name</th>'+ dates.map(dt=>`<th>${dt}</th>`).join('') + '</tr></thead><tbody>'; users.filter(u=>u.role==='student').forEach(u=>{ html+=`<tr><td>${u.roll}</td><td>${u.name}</td>`; dates.forEach(dt=> html+=`<td>${(attendance[dt]&&attendance[dt][u.id])?'P':''}</td>`); html+='</tr>' }); html+='</tbody></table>'; container.innerHTML = html } else { const u = users.find(x=>x.id===userId); if(!u) return alert('User not found'); let html = '<table><thead><tr><th>Date</th><th>Status</th></tr></thead><tbody>'; dates.forEach(dt=> html+=`<tr><td>${dt}</td><td>${(attendance[dt]&&attendance[dt][u.id])?'Present':'Absent'}</td></tr>`); html+='</tbody></table>'; container.innerHTML = html } }

  // Wiring (attach listeners defensively)
  function wireEvents(){
    // nav buttons
    ;['dashboard','manage','attendance','reports'].forEach(pid=>{ const b = safe('#nav-'+pid); if(b) b.addEventListener('click', ()=>{ document.querySelectorAll('.panel').forEach(p=>p.classList.add('hidden')); const panel = safe('#'+pid); if(panel) panel.classList.remove('hidden'); document.querySelectorAll('.nav-btn').forEach(n=> n.classList.toggle('active', n.id === 'nav-'+pid)) }) })

    // add user
    const formAdd = safe('#form-add-user'); if(formAdd) formAdd.addEventListener('submit', e=>{ e.preventDefault(); const name = safe('#input-name')? safe('#input-name').value.trim() : ''; const roll = safe('#input-roll')? safe('#input-roll').value.trim() : ''; const role = safe('#input-role')? safe('#input-role').value : 'student'; if(!name||!roll) return alert('Name and Roll are required'); addUser(name, roll, role); if(safe('#input-name')) safe('#input-name').value=''; if(safe('#input-roll')) safe('#input-roll').value='' })

    // users table actions
    const usersTable = safe('#users-table'); if(usersTable) usersTable.addEventListener('click', e=>{ const t = e.target; if(t.classList.contains('btn-del')){ const id = t.dataset.id; if(confirm('Delete user?')) deleteUser(id) } if(t.classList.contains('btn-edit')){ const id = t.dataset.id; openEditModal(id) } })

    // modal close / cancel
    document.addEventListener('click', e=>{ if(e.target.matches('.modal-close') || e.target.matches('.modal-cancel')) closeEditModal() })
    const formEdit = safe('#form-edit-user'); if(formEdit) formEdit.addEventListener('submit', e=>{ e.preventDefault(); const name = safe('#edit-name')? safe('#edit-name').value.trim() : ''; const roll = safe('#edit-roll')? safe('#edit-roll').value.trim() : ''; const role = safe('#edit-role')? safe('#edit-role').value : 'student'; if(!_editing) return closeEditModal(); updateUser(_editing, name, roll, role); closeEditModal() })

    // attendance controls
    const btnLoad = safe('#btn-load-attendance'); if(btnLoad) btnLoad.addEventListener('click', ()=>{ const d = safe('#att-date')? safe('#att-date').value : isoDate(new Date()); loadAttendanceForDate(d) })
    const btnSave = safe('#btn-save-attendance'); if(btnSave) btnSave.addEventListener('click', ()=>{ const d = safe('#att-date')? safe('#att-date').value : isoDate(new Date()); saveAttendanceForDate(d) })

    const atTable = safe('#attendance-table'); if(atTable) atTable.addEventListener('change', e=>{ if(e.target && e.target.matches('input[type="checkbox"]')){ const id = e.target.dataset.id; const dateStr = safe('#att-date')? safe('#att-date').value : isoDate(new Date()); attendance[dateStr] = attendance[dateStr] || {}; attendance[dateStr][id] = e.target.checked; saveJSON(STORAGE_KEYS.ATT, attendance); renderDashboardStats() } })

    const btnMarkAll = safe('#btn-mark-all-present'); if(btnMarkAll) btnMarkAll.addEventListener('click', ()=>{ const d = isoDate(new Date()); markAllPresent(d); if(safe('#att-date')) safe('#att-date').value = d })
    const btnExportSum = safe('#btn-export-summary'); if(btnExportSum) btnExportSum.addEventListener('click', ()=> exportSummaryCSV())

    // reports
    const gen = safe('#btn-generate-report'); if(gen) gen.addEventListener('click', ()=>{ const s = safe('#report-start')? safe('#report-start').value : ''; const e = safe('#report-end')? safe('#report-end').value : ''; const u = safe('#report-user')? safe('#report-user').value : 'all'; if(!s||!e) return alert('Select start and end dates'); generateReport(s,e,u) })
    const exp = safe('#btn-export-report'); if(exp) exp.addEventListener('click', ()=>{ const s = safe('#report-start')? safe('#report-start').value : ''; const e = safe('#report-end')? safe('#report-end').value : ''; const u = safe('#report-user')? safe('#report-user').value : 'all'; if(!s||!e) return alert('Select start and end dates'); exportReportCSV(s,e,u) })

    // hero CTAs
    const qa = safe('#quick-attend'); if(qa) qa.addEventListener('click', ()=>{ const d = isoDate(new Date()); markAllPresent(d); if(safe('#att-date')) safe('#att-date').value = d; showToast('All students marked present for today') })
    const qr = safe('#quick-report'); if(qr) qr.addEventListener('click', ()=>{ const end = isoDate(new Date()); const s = new Date(); s.setDate(s.getDate()-7); const start = isoDate(s); if(safe('#report-start')) safe('#report-start').value = start; if(safe('#report-end')) safe('#report-end').value = end; if(safe('#report-user')) safe('#report-user').value = 'all'; generateReport(start,end,'all'); showToast('Report generated for last 7 days') })
  }

  // Init
  function init(){ seedIfNeeded(); reloadState(); if(safe('#att-date')) safe('#att-date').value = isoDate(new Date()); if(safe('#report-end')) safe('#report-end').value = isoDate(new Date()); const s = new Date(); s.setDate(s.getDate()-7); if(safe('#report-start')) safe('#report-start').value = isoDate(s); renderUsersTable(); renderAttendanceTable(safe('#att-date')? safe('#att-date').value : isoDate(new Date())); renderDashboardStats(); populateReportUserSelect(); wireEvents(); const y = safe('#year'); if(y) y.textContent = (new Date()).getFullYear(); const m = safe('#modal-edit'); if(m) m.classList.add('hidden') }

  // start
  init()

  // expose small helpers for console debugging (optional)
  window.AMS = { reloadState, renderUsersTable, renderAttendanceTable, renderDashboardStats }
})();
