// Helpdesk v2 - INTERNAL DEPARTMENT TASKS (UI). A workflow separate from IT tickets: own pages (#/tasks, #/task/ID, #/newtask) and own API (/api/tasks*).
// Uses the shared app helpers (api, send, esc, dt, bd, K, bars, ico, me, newView) so it looks and behaves like the rest of the Helpdesk.
IC.tasks='M9 11l3 3L22 4|M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11';
const Tasks={ls:{view:'dept',q:''}},TST=['Open','In Progress','Completed','Cancelled'];
const tMgr=()=>!!(me&&me.is_manager&&me.department_id),tToday=()=>new Date().toISOString().slice(0,10);
const tDue=t=>!t.due_date?'<span class="mu">—</span>':(['Open','In Progress'].includes(t.status)&&t.due_date<tToday()?`<span class="er" title="Overdue">${esc(t.due_date)} ⚠</span>`:esc(t.due_date));

Tasks.route=h=>{if(h==='#/tasks'){Tasks.list();return true}if(h.startsWith('#/task/')){Tasks.detail(h.slice(7));return true}if(h==='#/newtask'){newView('task');return true}return false};
Tasks.refresh=()=>{if(location.hash==='#/tasks'&&$('#tt'))Tasks.load().catch(()=>{})};

// ---- "New" screen: the two workflows side by side, so the user knows which one they are entering
Tasks.chooser=mode=>`<div class="wf">
 <a class="wfc ${mode==='it'?'on':''}" href="#/new"><span class="chip">${ico('ticket',20)}</span><b>IT Support Ticket</b><span class="mu">A technical problem, hardware, software, network, account or access request. It is sent to the IT department.</span></a>
 ${tMgr()?`<a class="wfc ${mode==='task'?'on':''}" href="#/newtask"><span class="chip">${ico('tasks',20)}</span><b>Internal Department Task</b><span class="mu">Assign work to active users in your department or across departments. IT is not involved.</span></a>`
 :`<div class="wfc off" title="Available to department managers"><span class="chip">${ico('tasks',20)}</span><b>Internal Department Task</b><span class="mu">Only department managers or directors can assign internal tasks. Ask an administrator if you need this.</span></div>`}</div>`;

Tasks.form=async el=>{let d;
 try{d=await api('/task-assignees')}catch(e){el.innerHTML=`<div class="card"><h2>Internal department task</h2><p class="mu">${esc(e.message)}</p></div>`;return}
 el.innerHTML=`<div class="card"><h2>New internal department task</h2>
  <p class="notice">${ico('users',16)} Assign tasks to any active eligible user across departments (<b>${esc(d.department.name)}</b> and other departments). Only you, the assignee, and managers of the task's department can see it. The IT department is not notified.</p>
  ${d.users.length?'':'<p class="er">There are no other active eligible users to assign a task to.</p>'}
  <div class="grid"><div><label>Assign to (any active user)</label><select id="tka" class="full">${d.users.map(u=>`<option value="${u.id}">${esc(u.name)}${u.department_name?` (${esc(u.department_name)})`:``}</option>`).join('')}</select></div>
  <div><label>Priority</label><select id="tkp" class="full">${opts(['Low','Normal','High','Urgent'],'Normal')}</select></div>
  <div><label>Due date (optional)</label><input type="date" id="tkd" class="full"></div></div>
  <label>Title</label><input id="tkt" class="full" maxlength="200"><label>Description</label><textarea id="tkx"></textarea>
  <label>Attachments (up to 5, 10MB each)</label><input type="file" id="tkf" multiple>
  <p><button class="p" id="tks" ${d.users.length?'':'disabled'}>Assign task</button></p></div>`;
 $('#tks').onclick=async()=>{const f=new FormData();f.append('assignee_id',$('#tka').value);f.append('priority',$('#tkp').value);f.append('due_date',$('#tkd').value);
  f.append('title',$('#tkt').value);f.append('description',$('#tkx').value);[...$('#tkf').files].forEach(x=>f.append('files',x));
  const r=await send('POST','/tasks',f);location.hash='#/task/'+r.id}};

// ---- list + this user's task summary (its own dashboard, never mixed with the IT dashboard)
const TTABS=[['dept','All my department tasks'],['mine','Assigned to me'],['created','Created by me'],['open','Open'],['progress','In Progress'],['completed','Completed'],['cancelled','Cancelled'],['overdue','Overdue']];
Tasks.list=()=>{const ls=Tasks.ls;
 $('#m').innerHTML=`<div class="ph"><div><h2>Department tasks</h2><p class="mu" id="tsub">Internal tasks – separate from IT support tickets.</p></div><div class="pa">${tMgr()?`<a class="btn p" href="#/newtask">${ico('plus',16)} New task</a>`:''}</div></div>
  <div class="kpis" id="tk"></div>
  <div class="card"><div class="tabs" id="ttabs"></div><div style="margin:10px 0"><input id="tq" class="full" placeholder="Search tasks…" value="${esc(ls.q)}"></div><div id="tt"></div></div>
  <div class="card" id="tbe" hidden><h3>Tasks per employee</h3><div id="tbev"></div></div>`;
 $('#tq').oninput=e=>{ls.q=e.target.value;Tasks.load()};Tasks.load()};
Tasks.load=async()=>{const ls=Tasks.ls,[d,s]=await Promise.all([api(`/tasks?view=${ls.view}&q=${encodeURIComponent(ls.q)}`),api('/tasks/summary')]);if(!$('#tt'))return;
 const c=s.cards;$('#tsub').textContent=s.scope==='department'?`All tasks of the ${s.department} department you manage, plus any you are part of.`:'Tasks you created or that are assigned to you.';
 $('#tk').innerHTML=K('dept','layers','Total tasks',c.total,s.scope==='department'?'In your department':'Yours')+K('open','inbox','Open',c.open,'Awaiting action')+K('progress','clock','In progress',c.progress,'Being worked on')+
  K('completed','check','Completed',c.completed,'Done')+K('cancelled','userx','Cancelled',c.cancelled,'Cancelled')+K('overdue','flame','Overdue',c.overdue,'Past due date and not finished');
 $('#tk').querySelectorAll('.kpi[data-v]').forEach(b=>b.onclick=()=>{ls.view=b.dataset.v;Tasks.load()});
 $('#ttabs').innerHTML=TTABS.map(([k,l])=>`<button class="${ls.view===k?'on':''}" data-v="${k}">${l} (${d.counts[k]})</button>`).join('');
 $('#ttabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{ls.view=b.dataset.v;Tasks.load()});
 $('#tt').innerHTML=d.tasks.length?`<table><tr><th>#</th><th>Title</th><th>Created by</th><th>Assigned to</th><th>Priority</th><th>Due</th><th>Status</th><th>Updated</th></tr>`+
  d.tasks.map(t=>`<tr class="k" onclick="location.hash='#/task/${t.id}'"><td>${t.id}</td><td>${esc(t.title)}<div class="mu">${esc(t.department||'')}</div></td><td>${esc(t.creator_name)}</td><td>${esc(t.assignee_name)}</td><td>${bd(t.priority)}</td><td>${tDue(t)}</td><td>${bd(t.status)}</td><td class="mu">${dt(t.updated_at)}</td></tr>`).join('')+'</table>':'<p class="mu">No tasks here.</p>';
 $('#tbe').hidden=!(s.scope==='department'&&s.byAssignee.length);if(!$('#tbe').hidden)$('#tbev').innerHTML=bars(s.byAssignee)};

// ---- detail: status, reassignment (managers), history, replies + attachments
Tasks.detail=async id=>{let d;
 try{d=await api('/tasks/'+id)}catch{$('#m').innerHTML=`<p><a href="#/tasks">← Back</a></p><div class="card"><h2>Task not available</h2><p class="mu">This task does not exist, or you do not have access to it.</p></div>`;return}
 const t=d.task,c=d.can,as=c.reassign?(await api('/task-assignees')).users:[];
 $('#m').innerHTML=`<p><a href="#/tasks">← Back to department tasks</a></p><div class="card"><h2>#${t.id} ${esc(t.title)}</h2>
  <p>${bd(t.status)} ${bd(t.priority)} <span class="b tag">${ico('tasks',13)} Internal task · ${esc(t.department||'')}</span></p>
  <div class="grid mu"><div>Created by<br><b>${esc(t.creator_name)}</b></div><div>Assigned to<br><b>${esc(t.assignee_name)}</b></div><div>Department<br><b>${esc(t.department||'—')}</b></div><div>Due date<br><b>${tDue(t)}</b></div><div>Created<br><b>${dt(t.created_at)}</b></div></div>
  <p style="white-space:pre-wrap">${esc(t.description)}</p>
  ${d.attachments.length?'<p>'+d.attachments.map(a=>`<a href="/api/task-attachments/${a.id}">📎 ${esc(a.name)}</a>`).join(' &nbsp; ')+'</p>':''}
  ${c.statuses.length||c.manage?`<hr><div class="grid">
   ${c.statuses.length?`<div><label>Status</label><select id="tst" class="full">${opts([...new Set([t.status,...c.statuses])],t.status)}</select></div>`:''}
   ${c.manage?`<div><label>Priority</label><select id="tpr" class="full">${opts(['Low','Normal','High','Urgent'],t.priority)}</select></div><div><label>Due date</label><input type="date" id="tdd" class="full" value="${esc(t.due_date||'')}"></div>`:''}
   ${c.reassign?`<div><label>Assigned to</label><select id="tas" class="full">${as.some(u=>u.id===t.assignee_id)?'':`<option value="${t.assignee_id}" selected>${esc(t.assignee_name)}</option>`}${as.map(u=>`<option value="${u.id}" ${u.id===t.assignee_id?'selected':''}>${esc(u.name)}</option>`).join('')}</select></div>`:''}</div>`:''}
  </div><div class="card"><h3>Activity</h3>${d.comments.map(x=>x.kind==='event'?`<div class="ev">${esc(x.user_name)}: ${esc(x.body)} · ${dt(x.created_at)}</div>`:
   `<div class="cm"><b>${esc(x.user_name)}</b> <span class="mu">${dt(x.created_at)}</span><div style="white-space:pre-wrap">${esc(x.body)}</div></div>`).join('')||'<p class="mu">No activity yet.</p>'}
  <label>Reply</label><textarea id="trb"></textarea><p><input type="file" id="trf" multiple> <button class="p" id="trs">Send reply</button></p></div>`;
 const patch=(k,v)=>async()=>{await send('PATCH','/tasks/'+id,{[k]:v()});Tasks.detail(id)};
 if($('#tst'))$('#tst').onchange=patch('status',()=>$('#tst').value);if($('#tpr'))$('#tpr').onchange=patch('priority',()=>$('#tpr').value);
 if($('#tdd'))$('#tdd').onchange=patch('due_date',()=>$('#tdd').value||null);if($('#tas'))$('#tas').onchange=patch('assignee_id',()=>$('#tas').value);
 $('#trs').onclick=async()=>{const f=new FormData();f.append('body',$('#trb').value);[...$('#trf').files].forEach(x=>f.append('files',x));await send('POST',`/tasks/${id}/comments`,f);Tasks.detail(id)}};
