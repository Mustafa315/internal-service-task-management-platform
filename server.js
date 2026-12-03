// Organization-wide helpdesk backend. All permission checks live here.
const express=require('express'),Database=require('better-sqlite3'),multer=require('multer'),crypto=require('crypto'),path=require('path'),fs=require('fs');
const DBFILE=path.resolve(process.env.DB||'helpdesk.db'),V2=require('./v2server');
V2.preBackup(DBFILE,path.join(__dirname,'uploads')); // v2: safety backup BEFORE touching the existing database
let real=new Database(DBFILE);real.pragma('foreign_keys=ON');
const db=new Proxy({},{get:(_,k)=>{const v=real[k];return typeof v==='function'?v.bind(real):v}}); // lets restore swap the DB without a restart
fs.mkdirSync('uploads',{recursive:true});
db.exec(`
create table if not exists departments(id integer primary key,name text unique not null,active int default 1);
create table if not exists users(id integer primary key,name text not null,email text unique not null,pw text not null,role text default 'employee',department_id int references departments(id),active int default 1);
create table if not exists sessions(token text primary key,user_id int not null references users(id));
create table if not exists tickets(id integer primary key,title text not null,description text not null,category text,priority text default 'Normal',status text default 'Open',
 creator_id int not null references users(id),assignee_id int references users(id),created_at text default(datetime('now')),updated_at text default(datetime('now')));
create table if not exists comments(id integer primary key,ticket_id int not null references tickets(id),user_id int not null references users(id),body text not null,kind text default 'comment',created_at text default(datetime('now')));
create table if not exists attachments(id integer primary key,ticket_id int not null references tickets(id),user_id int,name text,stored text,created_at text default(datetime('now')));
create table if not exists notifications(id integer primary key,user_id int not null,ticket_id int,message text,is_read int default 0,created_at text default(datetime('now')));`);
V2.migrate(db);

const CATS=['Issue','Consultation','Request','Other'],PRIS=['Low','Normal','High','Urgent'],STAT=['Open','In Progress','Resolved','Closed'];
const hash=(p,s=crypto.randomBytes(16).toString('hex'))=>s+':'+crypto.scryptSync(p,s,32).toString('hex');
const check=(p,h)=>{const[s,x]=h.split(':');return crypto.timingSafeEqual(Buffer.from(hash(p,s).split(':')[1],'hex'),Buffer.from(x,'hex'))};
const pub=u=>({id:u.id,name:u.name,email:u.email,role:u.role,department_id:u.department_id,is_manager:u.is_manager?1:0});

// Admin bootstrap: creates admin on first run. Set RESET_ADMIN=1 (with ADMIN_PASSWORD) to force-reset the admin login.
const AEMAIL=(process.env.ADMIN_EMAIL||'admin@example.com').trim().toLowerCase(),APASS=process.env.ADMIN_PASSWORD;
if(!db.prepare('select 1 from users').get()){
if(!APASS)throw new Error('ADMIN_PASSWORD is required to create the initial administrator.');
 ['IT','Administration','Research','Finance','HR','Archaeology'].forEach(n=>db.prepare('insert into departments(name) values(?)').run(n));
  db.prepare("insert into users(name,email,pw,role,department_id) values('Administrator',?,?,'admin',1)").run(AEMAIL,hash(APASS));
  console.log('Seeded admin:',AEMAIL,'- change the password after first login.');
}else if(process.env.RESET_ADMIN==='1'){
  const a=db.prepare("select id from users where role='admin' order by id limit 1").get();
  if(a){db.prepare('update users set email=?,pw=?,active=1 where id=?').run(AEMAIL,hash(APASS),a.id);db.prepare('delete from sessions where user_id=?').run(a.id);
    console.log('Admin reset:',AEMAIL,'- now restart WITHOUT RESET_ADMIN.')}
}

const app=express();app.use(express.json());app.use(express.static(path.join(__dirname,'public')));
const upload=multer({dest:path.join(__dirname,'uploads'),limits:{fileSize:10*1024*1024,files:5}});
const bad=(m,s=400)=>Object.assign(new Error(m),{status:s});
const wrap=f=>(q,r,n)=>{try{f(q,r,n)}catch(e){if(!e.status)console.error(e);
  const uq=String(e.code).includes('UNIQUE');r.status(uq?409:e.status||500).json({error:uq?'Already exists':e.status?e.message:'Server error'})}};
const auth=(q,r,n)=>{const m=/sid=([a-f0-9]+)/.exec(q.headers.cookie||'');
  const u=m&&db.prepare('select u.* from sessions s join users u on u.id=s.user_id where s.token=? and u.active=1').get(m[1]);
  if(!u)return r.status(401).json({error:'Please log in'});q.user=u;n()};
const adminOnly=(q,r,n)=>q.user.role==='admin'?n():r.status(403).json({error:'Admins only'});

// ---- helpers
const SEL=`select t.*,c.name creator_name,d.name department,a.name assignee_name from tickets t join users c on c.id=t.creator_id
 left join departments d on d.id=c.department_id left join users a on a.id=t.assignee_id`;
const getT=id=>db.prepare(SEL+' where t.id=?').get(id);
const canView=(u,t)=>u.role==='admin'||t.creator_id===u.id||t.assignee_id===u.id;
const admins=()=>db.prepare("select id from users where role='admin' and active=1").all().map(x=>x.id);
const notify=(ids,tid,msg,except)=>{const s=db.prepare('insert into notifications(user_id,ticket_id,message) values(?,?,?)');[...new Set(ids)].forEach(i=>i&&i!==except&&s.run(i,tid,msg))};
const touch=id=>db.prepare("update tickets set updated_at=datetime('now') where id=?").run(id);
const saveFiles=(fs_,tid,uid)=>(fs_||[]).forEach(f=>db.prepare('insert into attachments(ticket_id,user_id,name,stored) values(?,?,?,?)').run(tid,uid,path.basename(f.originalname).slice(0,200),f.filename));
const permsFor=(u,t)=>{const A=u.role==='admin',As=t.assignee_id===u.id;
  return{statuses:A||As?STAT:t.creator_id===u.id?['Open','Closed']:[],priority:A||As,assign:A}};

// ---- auth
const fails=new Map(); // simple brute-force protection: 8 failures / 10 min per IP
app.post('/api/login',wrap((q,r)=>{const ip=q.ip,f=fails.get(ip);
  if(f&&f.n>=8&&Date.now()-f.t<6e5)throw bad('Too many attempts. Try again in a few minutes.',429);
  let id=String(q.body.email||'').trim().toLowerCase();
  // allow short username (e.g. "admin") if it matches exactly one account
  if(id&&!id.includes('@')){const m=db.prepare("select email from users where active=1 and lower(email) like ?").all(id+'@%');if(m.length===1)id=m[0].email.toLowerCase()}
  const u=db.prepare('select * from users where lower(email)=? and active=1').get(id);
  if(!u||!check(String(q.body.password||''),u.pw)){fails.set(ip,{n:(f&&Date.now()-f.t<6e5?f.n:0)+1,t:Date.now()});
    console.log('Login failed for',id||'(empty)',u?'(wrong password)':'(no such active user)');throw bad('Invalid email or password',401)}
  fails.delete(ip);
  const t=crypto.randomBytes(32).toString('hex');db.prepare('insert into sessions values(?,?)').run(t,u.id);
  r.setHeader('Set-Cookie',`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${process.env.COOKIE_SECURE==='1'?'; Secure':''}`);r.json(pub(u))}));
app.post('/api/logout',auth,wrap((q,r)=>{db.prepare('delete from sessions where user_id=?').run(q.user.id);r.json({ok:1})}));
app.get('/api/me',auth,(q,r)=>r.json(pub(q.user)));
app.post('/api/me/password',auth,wrap((q,r)=>{const{current,password}=q.body;if(!check(String(current||''),q.user.pw))throw bad('Current password is wrong');
  if(String(password||'').length<8)throw bad('Password must be 8+ characters');db.prepare('update users set pw=? where id=?').run(hash(password),q.user.id);r.json({ok:1})}));

// ---- departments (configurable, never restrict ticket creation)
app.get('/api/departments',auth,(q,r)=>r.json(db.prepare('select * from departments order by name').all()));
app.post('/api/departments',auth,adminOnly,wrap((q,r)=>{const n=String(q.body.name||'').trim();if(!n)throw bad('Name required');
  const id=db.prepare('insert into departments(name) values(?)').run(n).lastInsertRowid;V2.audit(q.user,'department.create','department',id,null,{name:n});r.json({id})}));
app.patch('/api/departments/:id',auth,adminOnly,wrap((q,r)=>{const d=db.prepare('select * from departments where id=?').get(q.params.id);if(!d)throw bad('Not found',404);
  db.prepare('update departments set name=?,active=? where id=?').run(String(q.body.name??d.name).trim()||d.name,'active' in q.body?+!!q.body.active:d.active,d.id);V2.audit(q.user,'department.update','department',d.id,{name:d.name,active:d.active},db.prepare('select name,active from departments where id=?').get(d.id));r.json({ok:1})}));

// ---- users (admin)
app.get('/api/users',auth,adminOnly,(q,r)=>r.json(db.prepare('select id,name,email,notify_email,role,department_id,active,is_manager from users order by name').all()));
app.get('/api/assignees',auth,adminOnly,(q,r)=>r.json(db.prepare("select u.id,u.name from users u join departments d on d.id=u.department_id where u.active=1 and d.active=1 and d.name='IT' order by u.name").all()));
app.post('/api/users',auth,adminOnly,wrap((q,r)=>{const b=q.body,n=String(b.name||'').trim(),e=String(b.email||'').trim().toLowerCase();
  if(!n||!e||String(b.password||'').length<8)throw bad('Name, email and a password of 8+ characters are required');
  const ne=b.notify_email?V2.vemail(b.notify_email):null;
  const id=db.prepare('insert into users(name,email,pw,role,department_id,notify_email,is_manager) values(?,?,?,?,?,?,?)').run(n,e,hash(b.password),b.role==='admin'?'admin':'employee',b.department_id||null,ne,+!!b.is_manager).lastInsertRowid;V2.audit(q.user,'user.create','user',id,null,{name:n,email:e,role:b.role==='admin'?'admin':'employee',department_id:b.department_id||null});r.json({id})}));
app.patch('/api/users/:id',auth,adminOnly,wrap((q,r)=>{const u=db.prepare('select * from users where id=?').get(q.params.id),b=q.body;if(!u)throw bad('Not found',404);
  const role='role' in b?(b.role==='admin'?'admin':'employee'):u.role,active='active' in b?+!!b.active:u.active;
  if(u.id===q.user.id&&(role!=='admin'||!active))throw bad("You can't demote or deactivate yourself");
  const ne='notify_email' in b?(b.notify_email?V2.vemail(b.notify_email):null):u.notify_email;
  const mg='is_manager' in b?+!!b.is_manager:(u.is_manager||0);
  db.prepare('update users set name=?,role=?,active=?,department_id=?,pw=?,notify_email=?,is_manager=? where id=?').run(String(b.name||u.name).trim(),role,active,'department_id' in b?b.department_id||null:u.department_id,b.password?hash(String(b.password)):u.pw,ne,mg,u.id);
  if(!active)db.prepare('delete from sessions where user_id=?').run(u.id);
  V2.userChanged(q.user,u,{name:String(b.name||u.name).trim(),role,active,department_id:'department_id' in b?b.department_id||null:u.department_id,notify_email:ne,is_manager:mg},!!b.password);r.json({ok:1})}));

// ---- tickets
const UNA=V2.UNASSIGNED; // shared definition (v2server.js): no assignee, whatever the ticket's status
const VIEWS={open:"t.status='Open'",overdue:"t.status in ('Open','In Progress') and julianday('now')-julianday(t.created_at)>7",unassigned:UNA,mine:'t.assignee_id=@me',others:'not '+UNA+' and t.assignee_id!=@me',
  working:"t.status='In Progress'",done:"t.status in ('Resolved','Closed')",active:"t.status in ('Open','In Progress')",created:'t.creator_id=@me'};
app.get('/api/tickets',auth,wrap((q,r)=>{const u=q.user,A=u.role==='admin',p={me:u.id},w=[A?'1':'(t.creator_id=@me or t.assignee_id=@me)'];
  if(VIEWS[q.query.view])w.push(VIEWS[q.query.view]);
  if(A&&q.query.dept){w.push('c.department_id=@d');p.d=+q.query.dept}
  if(q.query.q){w.push('(t.title like @s or t.description like @s or c.name like @s or a.name like @s or t.id=@n)');p.s='%'+q.query.q+'%';p.n=parseInt(String(q.query.q).replace('#',''))||0}
  const out={tickets:db.prepare(SEL+' where '+w.join(' and ')+' order by t.updated_at desc,t.id desc limit 500').all(p)};
  if(A){out.counts={};for(const k in VIEWS)out.counts[k]=db.prepare('select count(*) n from tickets t where '+VIEWS[k]).get({me:u.id}).n}
  r.json(out)}));
app.post('/api/tickets',auth,upload.array('files'),wrap((q,r)=>{const b=q.body,title=String(b.title||'').trim(),desc=String(b.description||'').trim();
  if(!title||!desc)throw bad('Title and description are required');
  const id=db.prepare('insert into tickets(title,description,category,priority,creator_id) values(?,?,?,?,?)').run(title.slice(0,200),desc.slice(0,10000),CATS.includes(b.category)?b.category:'Issue',PRIS.includes(b.priority)?b.priority:'Normal',q.user.id).lastInsertRowid;
  saveFiles(q.files,id,q.user.id);notify(admins(),id,`New ticket #${id} from ${q.user.name}: ${title}`,q.user.id);
  V2.audit(q.user,'ticket.create','ticket',id,null,{title,priority:b.priority,category:b.category});V2.emailNewTicket(id,`${q.protocol}://${q.get('host')}`);r.json({id})}));
app.get('/api/tickets/:id',auth,wrap((q,r)=>{const t=getT(q.params.id);if(!t||!canView(q.user,t))throw bad('Not found',404);
  r.json({ticket:t,can:permsFor(q.user,t),
   comments:db.prepare('select c.*,u.name user_name from comments c join users u on u.id=c.user_id where ticket_id=? order by c.id').all(t.id),
   attachments:db.prepare('select id,name,user_id,created_at from attachments where ticket_id=?').all(t.id)})}));
app.patch('/api/tickets/:id',auth,wrap((q,r)=>{const u=q.user,t=getT(q.params.id);if(!t||!canView(u,t))throw bad('Not found',404);
  const b=q.body,P=permsFor(u,t),set={},ev=[];let newA=t.assignee_id;
  if('status' in b&&b.status!==t.status){if(!P.statuses.includes(b.status))throw bad('You cannot set that status',403);set.status=b.status;ev.push('Status → '+b.status)}
  if('priority' in b&&b.priority!==t.priority){if(!P.priority)throw bad('Forbidden',403);if(!PRIS.includes(b.priority))throw bad('Bad priority');set.priority=b.priority;ev.push('Priority → '+b.priority)}
  if('assignee_id' in b){if(!P.assign)throw bad('Only the administrator can assign',403);
    const id=b.assignee_id===null||b.assignee_id===''?null:+b.assignee_id;
    if(id!==t.assignee_id){let nm='Unassigned';if(id!==null){const a=db.prepare('select id,name from users where id=? and active=1').get(id);if(!a)throw bad('Invalid assignee');nm=a.name}
      set.assignee_id=id;newA=id;ev.push('Assigned to → '+nm)}}
  const k=Object.keys(set);if(!k.length)return r.json({ok:1});
  db.prepare(`update tickets set ${k.map(x=>x+'=@'+x).join(',')},updated_at=datetime('now') where id=@id`).run({...set,id:t.id});
  V2.ticketChanged(t,set,u,`${q.protocol}://${q.get('host')}`);ev.forEach(e=>db.prepare("insert into comments(ticket_id,user_id,body,kind) values(?,?,?,'event')").run(t.id,u.id,e));
  const asg='assignee_id' in set&&newA; // newly assigned person gets a dedicated message, everyone else the general one
  if(asg)notify([newA],t.id,`Ticket #${t.id} was assigned to you by ${u.name}: ${t.title}`,u.id);
  notify([t.creator_id,t.assignee_id,newA,...admins()].filter(i=>!(asg&&i===newA)),t.id,`Ticket #${t.id} updated by ${u.name}: ${ev.join('; ')}`,u.id);r.json({ok:1})}));
app.post('/api/tickets/:id/comments',auth,upload.array('files'),wrap((q,r)=>{const t=getT(q.params.id);if(!t||!canView(q.user,t))throw bad('Not found',404);
  const body=String(q.body.body||'').trim();if(!body&&!(q.files||[]).length)throw bad('Write a comment or attach a file');
  if(body)db.prepare('insert into comments(ticket_id,user_id,body) values(?,?,?)').run(t.id,q.user.id,body.slice(0,10000));
  saveFiles(q.files,t.id,q.user.id);touch(t.id);notify([t.creator_id,t.assignee_id,...admins()],t.id,`New reply on #${t.id} from ${q.user.name}`,q.user.id);r.json({ok:1})}));
app.get('/api/attachments/:id',auth,wrap((q,r)=>{const a=db.prepare('select * from attachments where id=?').get(q.params.id),t=a&&getT(a.ticket_id);
  if(!t||!canView(q.user,t))throw bad('Not found',404);r.download(path.join(__dirname,'uploads',a.stored),a.name)}));

// ---- notifications
// `latest` = newest notification id (read or not): the client compares it to what it has already seen to detect genuinely new arrivals.
app.get('/api/notifications',auth,(q,r)=>r.json({items:db.prepare('select * from notifications where user_id=? order by id desc limit 50').all(q.user.id),
  unread:db.prepare('select count(*) n from notifications where user_id=? and is_read=0').get(q.user.id).n,
  latest:db.prepare('select coalesce(max(id),0) n from notifications where user_id=?').get(q.user.id).n}));
// body {ids:[..]} marks only those (own) notifications as read; no body marks all of the user's notifications as read.
app.post('/api/notifications/read',auth,(q,r)=>{const ids=Array.isArray(q.body&&q.body.ids)?q.body.ids.map(Number).filter(Number.isInteger).slice(0,200):null;
  if(ids){const s=db.prepare('update notifications set is_read=1 where id=? and user_id=?');ids.forEach(i=>s.run(i,q.user.id))}
  else db.prepare('update notifications set is_read=1 where user_id=?').run(q.user.id);
  r.json({ok:1,unread:db.prepare('select count(*) n from notifications where user_id=? and is_read=0').get(q.user.id).n})});

V2.mount(app,{auth,adminOnly,DBFILE,UPLOADS:path.join(__dirname,'uploads'),close:()=>real.close(),reopen:()=>{real=new Database(DBFILE);real.pragma('foreign_keys=ON')}});
require('./v2tasks-api').mount(app,{db,auth,adminOnly,upload,H:V2.helpers(),UP:path.join(__dirname,'uploads')}); // internal department tasks (separate workflow)
app.use((e,q,r,n)=>r.status(400).json({error:e.message||'Bad request'}));
app.listen(process.env.PORT||3000,()=>console.log('Helpdesk on http://localhost:'+(process.env.PORT||3000)));
