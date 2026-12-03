// Helpdesk v2 - INTERNAL DEPARTMENT TASKS (a workflow fully separate from IT support tickets).
//
// Isolation design
//  * Own tables (tasks, task_comments, task_attachments, task_email_log). No IT query ever reads them, and this module never reads `tickets`.
//  * Visibility is decided ONLY by participation: the creator, the assignee, or a department manager (users.is_manager=1) of the task's own department.
//    The `admin` role (IT administrators) grants nothing here. A task you may not see answers 404, exactly like a task that does not exist.
//  * Notifications reuse the shared bell table but only ever target creator/assignee. IT admins are never added.
//  * E-mail goes only to creator/assignee (never to the IT "new ticket" recipient list) and is logged in task_email_log, not in the IT email_log.
//  * Audit entries (entity 'task') carry ids and status changes only - no titles or text - and are hidden from the IT audit screen.
const path=require('path');
const STAT=['Open','In Progress','Completed','Cancelled'],PRIS=['Low','Normal','High','Urgent'],ACTIVE="k.status in ('Open','In Progress')";
const bad=(m,s=400)=>Object.assign(new Error(m),{status:s});

// ---- additive, idempotent migration (never drops or rewrites existing data). Also re-run after a restore.
exports.migrate=d=>{
  const col=(t,c)=>d.prepare(`pragma table_info(${t})`).all().some(x=>x.name===c);
  if(!col('users','is_manager'))d.exec('alter table users add column is_manager int default 0');
  if(!col('notifications','task_id'))d.exec('alter table notifications add column task_id int');
  d.exec(`
  create table if not exists tasks(id integer primary key,title text not null,description text not null,priority text default 'Normal',status text default 'Open',due_date text,
    department_id int not null references departments(id),creator_id int not null references users(id),assignee_id int not null references users(id),
    created_at text default(datetime('now')),updated_at text default(datetime('now')));
  create index if not exists tasks_dept on tasks(department_id);create index if not exists tasks_asg on tasks(assignee_id);create index if not exists tasks_cre on tasks(creator_id);
  create table if not exists task_comments(id integer primary key,task_id int not null references tasks(id),user_id int not null references users(id),body text not null,kind text default 'comment',created_at text default(datetime('now')));
  create index if not exists task_comments_t on task_comments(task_id);
  create table if not exists task_attachments(id integer primary key,task_id int not null references tasks(id),user_id int,name text,stored text,created_at text default(datetime('now')));
  create table if not exists task_email_log(id integer primary key,task_id int,recipient text,status text,error text,created_at text default(datetime('now')));`);
};

exports.mount=(app,C)=>{
  const{db,auth,upload,H,UP}=C;
  const fail=(e,r)=>{if(!e.status)console.error(e);r.status(e.status||500).json({error:e.status?e.message:'Server error'})};
  const w=f=>(q,r)=>{try{f(q,r)}catch(e){fail(e,r)}};

  // ---- permissions (all enforced here, server-side)
  const isMgr=u=>!!u.is_manager&&!!u.department_id;                       // department manager / director
  const scope=u=>({me:u.id,mgr:isMgr(u)?1:0,dept:u.department_id||0});
  const VIS='(k.creator_id=@me or k.assignee_id=@me or (@mgr=1 and k.department_id=@dept))';
  const SEL=`select k.*,c.name creator_name,a.name assignee_name,d.name department from tasks k join users c on c.id=k.creator_id join users a on a.id=k.assignee_id left join departments d on d.id=k.department_id`;
  const getT=id=>db.prepare(SEL+' where k.id=?').get(id);
  const roles=(u,t)=>({creator:t.creator_id===u.id,assignee:t.assignee_id===u.id,mgr:isMgr(u)&&u.department_id===t.department_id});
  const canView=(u,t)=>{const x=roles(u,t);return x.creator||x.assignee||x.mgr};
  const perms=(u,t)=>{const x=roles(u,t),full=x.creator||x.mgr;
    return{statuses:full?STAT:(x.assignee&&t.status!=='Cancelled'?['Open','In Progress','Completed']:[]),manage:full,reassign:full&&isMgr(u)&&u.department_id===t.department_id}};
  const visible=(u,id)=>{const t=getT(id);if(!t||!canView(u,t))throw bad('Not found',404);return t};
  // Picks any active user in the system (allows self-assignment and cross-department assignment for managers/directors).
  const pickAssignee=(id,dept,me)=>{const a=Number.isInteger(id)&&db.prepare('select id,name,department_id from users where id=? and active=1').get(id);
    if(!a)throw bad('Invalid assignee: choose an active user');return a};
  const dateOk=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(Date.parse(s+'T00:00:00Z'));

  // ---- notifications (in-app bell, shared table) - recipients are always a subset of {creator, assignee}
  const notifyTask=(map,tid)=>{const s=db.prepare('insert into notifications(user_id,task_id,message) values(?,?,?)');for(const[uid,msg]of map)s.run(uid,tid,msg)};

  // ---- e-mail (own setting + own log; independent from IT notification recipients)
  const tn=()=>({enabled:H.gs('task_email_enabled')!=='0',statuses:(H.gs('task_email_statuses')??'In Progress,Completed,Cancelled').split(',').filter(Boolean)});
  const tlog=(id,to,s,e)=>{try{db.prepare('insert into task_email_log(task_id,recipient,status,error) values(?,?,?,?)').run(id,to,s,e||null)}catch{}};
  async function mailTo(userId,t,actor,subject,intro,base){let to='(none)';
    try{if(!tn().enabled)return;const x=db.prepare('select name,email,notify_email from users where id=? and active=1').get(userId),a=x&&H.addrOf(x.notify_email,x.email);if(!a)return;to=a;
      const url=`${(H.gs('app_url')||base||'').replace(/\/+$/,'')}/#/task/${t.id}`,L=[['Task','#'+t.id],['Title',t.title],['Requester',t.creator_name],['Department',t.department||'-'],['Priority',t.priority],['Status',t.status],['Due date',t.due_date||'-']];
      await H.transport().sendMail({from:H.fromAddr(actor.name),to:H.fmt(x.name,a),subject:`[Helpdesk] ${subject} - task #${t.id}: ${t.title.replace(/[\r\n]+/g,' ')}`,
        text:`${intro}\n\n${L.map(([k,v])=>k+': '+v).join('\n')}\n\nDescription:\n${t.description}\n\nOpen task: ${url}\n`,
        html:`<h2>${H.esc(intro)}</h2><table cellpadding="4">${L.map(([k,v])=>`<tr><td><b>${k}</b></td><td>${H.esc(v)}</td></tr>`).join('')}</table><p><b>Description</b></p><div style="white-space:pre-wrap">${H.esc(t.description)}</div><p><a href="${H.esc(url)}">Open task #${t.id}</a></p>`});
      tlog(t.id,to,'sent')}catch(e){tlog(t.id,to,'failed',e.message)}}
  const mail=(...a)=>mailTo(...a).catch(e=>console.error('task email',e.message));
  const saveFiles=(fs_,tid,uid)=>(fs_||[]).forEach(f=>db.prepare('insert into task_attachments(task_id,user_id,name,stored) values(?,?,?,?)').run(tid,uid,path.basename(f.originalname).slice(0,200),f.filename));
  const base=q=>`${q.protocol}://${q.get('host')}`;

  // ---- who can I assign to? (any active user across departments for managers/directors)
  app.get('/api/task-assignees',auth,w((q,r)=>{const u=q.user;if(!isMgr(u))throw bad('Only department managers or directors can create internal tasks',403);
    r.json({department:db.prepare('select id,name from departments where id=?').get(u.department_id),
      users:db.prepare('select u.id,u.name,u.department_id,d.name department_name from users u left join departments d on d.id=u.department_id where u.active=1 order by u.name').all()})}));

  // ---- list + summary (scoped to what the caller may see)
  const VIEWS={mine:'k.assignee_id=@me',created:'k.creator_id=@me',open:"k.status='Open'",progress:"k.status='In Progress'",completed:"k.status='Completed'",cancelled:"k.status='Cancelled'",
    overdue:ACTIVE+" and k.due_date is not null and k.due_date<date('now')"};
  app.get('/api/tasks',auth,w((q,r)=>{const u=q.user,p=scope(u),wh=[VIS];
    if(VIEWS[q.query.view])wh.push(VIEWS[q.query.view]);
    if(q.query.q){wh.push('(k.title like @s or k.description like @s or c.name like @s or a.name like @s or k.id=@n)');p.s='%'+q.query.q+'%';p.n=parseInt(String(q.query.q).replace('#',''))||0}
    const counts={dept:db.prepare('select count(*) n from tasks k where '+VIS).get(scope(u)).n};
    for(const k in VIEWS)counts[k]=db.prepare('select count(*) n from tasks k where '+VIS+' and '+VIEWS[k]).get(scope(u)).n;
    r.json({tasks:db.prepare(SEL+' where '+wh.join(' and ')+' order by k.updated_at desc,k.id desc limit 500').all(p),counts})}));
  app.get('/api/tasks/summary',auth,w((q,r)=>{const u=q.user,p=scope(u),
    c=db.prepare(`select count(*) total,coalesce(sum(k.status='Open'),0) open,coalesce(sum(k.status='In Progress'),0) progress,coalesce(sum(k.status='Completed'),0) completed,coalesce(sum(k.status='Cancelled'),0) cancelled,
      coalesce(sum(${ACTIVE} and k.due_date is not null and k.due_date<date('now')),0) overdue from tasks k where ${VIS}`).get(p);
    r.json({scope:isMgr(u)?'department':'personal',department:(db.prepare('select name from departments where id=?').get(u.department_id)||{}).name||null,cards:c,
      byAssignee:db.prepare(`select a.name k,count(*) n from tasks k join users a on a.id=k.assignee_id where ${VIS} and k.status!='Cancelled' group by a.id order by n desc,a.name limit 10`).all(p)})}));

  // ---- create
  app.post('/api/tasks',auth,upload.array('files'),w((q,r)=>{const u=q.user,b=q.body;
    if(!isMgr(u))throw bad('Only department managers can create internal tasks',403);
    const title=String(b.title||'').trim(),desc=String(b.description||'').trim();if(!title||!desc)throw bad('Title and description are required');
    const a=pickAssignee(parseInt(b.assignee_id),u.department_id,u.id),pr=PRIS.includes(b.priority)?b.priority:'Normal',due=b.due_date?String(b.due_date):null;
    if(due&&!dateOk(due))throw bad('Invalid due date');
    const taskDept=a.department_id||u.department_id;
    const id=db.prepare('insert into tasks(title,description,priority,due_date,department_id,creator_id,assignee_id) values(?,?,?,?,?,?,?)').run(title.slice(0,200),desc.slice(0,10000),pr,due,taskDept,u.id,a.id).lastInsertRowid;
    saveFiles(q.files,id,u.id);
    notifyTask(new Map([[a.id,`New task #${id} assigned to you by ${u.name}: ${title}`]]),id);
    H.audit(u,'task.create','task',id,null,{department_id:u.department_id,assignee_id:a.id});
    mail(a.id,getT(id),u,'New task assigned to you',`${u.name} assigned a new task to you.`,base(q));
    r.json({id})}));

  // ---- detail
  app.get('/api/tasks/:id',auth,w((q,r)=>{const t=visible(q.user,q.params.id);
    r.json({task:t,can:perms(q.user,t),
      comments:db.prepare('select c.*,u.name user_name from task_comments c join users u on u.id=c.user_id where task_id=? order by c.id').all(t.id),
      attachments:db.prepare('select id,name,user_id,created_at from task_attachments where task_id=?').all(t.id)})}));

  // ---- update (status / assignee / priority / due date)
  app.patch('/api/tasks/:id',auth,w((q,r)=>{const u=q.user,t=visible(u,q.params.id),b=q.body||{},P=perms(u,t),set={},ev=[];let newA=t.assignee_id,reassigned=false;
    if('status' in b&&b.status!==t.status){if(!STAT.includes(b.status))throw bad('Invalid status');if(!P.statuses.includes(b.status))throw bad('You cannot set that status',403);set.status=b.status;ev.push('Status → '+b.status)}
    if('priority' in b&&b.priority!==t.priority){if(!P.manage)throw bad('Forbidden',403);if(!PRIS.includes(b.priority))throw bad('Bad priority');set.priority=b.priority;ev.push('Priority → '+b.priority)}
    if('due_date' in b){const d=b.due_date?String(b.due_date):null;if(d!==t.due_date){if(!P.manage)throw bad('Forbidden',403);if(d&&!dateOk(d))throw bad('Invalid due date');set.due_date=d;ev.push('Due date → '+(d||'none'))}}
    if('assignee_id' in b&&parseInt(b.assignee_id)!==t.assignee_id){if(!P.reassign)throw bad('Only a manager of this department can reassign',403);
      const a=pickAssignee(parseInt(b.assignee_id),t.department_id,u.id);set.assignee_id=a.id;newA=a.id;reassigned=true;ev.push('Assigned to → '+a.name)}
    const k=Object.keys(set);if(!k.length)return r.json({ok:1});
    db.prepare(`update tasks set ${k.map(x=>x+'=@'+x).join(',')},updated_at=datetime('now') where id=@id`).run({...set,id:t.id});
    ev.forEach(e=>db.prepare("insert into task_comments(task_id,user_id,body,kind) values(?,?,?,'event')").run(t.id,u.id,e));
    // one notification per person per action (a Map de-duplicates); the actor never notifies themselves
    const to=new Map(),add=(id,m)=>{if(id&&id!==u.id&&!to.has(id))to.set(id,m)},gen=`Task #${t.id} updated by ${u.name}: ${ev.join('; ')}`;
    if(reassigned)add(newA,`Task #${t.id} was assigned to you by ${u.name}: ${t.title}`);
    add(t.creator_id,gen);add(newA,gen);if(reassigned)add(t.assignee_id,gen);
    notifyTask(to,t.id);
    if('status' in set)H.audit(u,'task.status','task',t.id,t.status,set.status);
    if(reassigned)H.audit(u,'task.assign','task',t.id,t.assignee_id,newA);
    if('priority' in set||'due_date' in set)H.audit(u,'task.update','task',t.id,null,{priority:set.priority,due_date:set.due_date});
    const nt=getT(t.id);
    if(reassigned&&newA!==u.id)mail(newA,nt,u,'Task assigned to you',`${u.name} assigned this task to you.`,base(q));
    if('status' in set&&tn().statuses.includes(set.status))for(const id of to.keys())if(!(reassigned&&id===newA))mail(id,nt,u,`Status: ${set.status}`,`${u.name} changed the status from ${t.status} to ${set.status}.`,base(q));
    r.json({ok:1})}));

  // ---- replies + attachments
  app.post('/api/tasks/:id/comments',auth,upload.array('files'),w((q,r)=>{const u=q.user,t=visible(u,q.params.id),body=String(q.body.body||'').trim();
    if(!body&&!(q.files||[]).length)throw bad('Write a comment or attach a file');
    if(body)db.prepare('insert into task_comments(task_id,user_id,body) values(?,?,?)').run(t.id,u.id,body.slice(0,10000));
    saveFiles(q.files,t.id,u.id);db.prepare("update tasks set updated_at=datetime('now') where id=?").run(t.id);
    const to=new Map();for(const id of[t.creator_id,t.assignee_id])if(id!==u.id)to.set(id,`New reply on task #${t.id} from ${u.name}`);
    notifyTask(to,t.id);r.json({ok:1})}));
  app.get('/api/task-attachments/:id',auth,w((q,r)=>{const a=db.prepare('select * from task_attachments where id=?').get(q.params.id);if(!a)throw bad('Not found',404);
    visible(q.user,a.task_id);r.download(path.join(UP,a.stored),a.name)}));

  // ---- e-mail settings for tasks (admin screen is shared, but the setting only affects task e-mails)
  app.get('/api/settings/tasknotify',auth,C.adminOnly,w((q,r)=>r.json(tn())));
  app.put('/api/settings/tasknotify',auth,C.adminOnly,w((q,r)=>{const st=(Array.isArray(q.body.statuses)?q.body.statuses:[]).filter(x=>STAT.includes(x));
    H.ss('task_email_enabled',q.body.enabled?'1':'0');H.ss('task_email_statuses',st.join(','));H.audit(q.user,'settings.task_email','settings','task_email',null,tn());r.json(tn())}));
};
