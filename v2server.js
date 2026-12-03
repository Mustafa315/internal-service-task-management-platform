// Helpdesk v2 (phase 1): safe migrations, audit log, email notifications, backup/restore, dashboard.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),Database=require('better-sqlite3');
const ROOT=__dirname,CFG=path.join(ROOT,'backup-config.json'),STATUS=path.join(ROOT,'backup-status.json');
const STAT=['Open','In Progress','Resolved','Closed'],PRIS=['Low','Normal','High','Urgent'];
let db,ctx;
const rj=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}};
const wj=(f,o)=>fs.writeFileSync(f,JSON.stringify(o,null,1));
const stamp=()=>new Date().toISOString().replace(/[-:]/g,'').replace('T','-').slice(0,15);
const cfg=()=>({local:path.join(ROOT,'backups'),remote:'',hour:2,...rj(CFG,{})});
const size=d=>{let n=0;for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);n+=e.isDirectory()?size(p):fs.statSync(p).size}return n};
const integrity=f=>{const t=new Database(f,{readonly:true});try{return t.pragma('integrity_check',{simple:true})==='ok'&&['users','tickets'].every(n=>t.prepare("select 1 from sqlite_master where name=?").get(n))}finally{t.close()}};
const bad=(m,s=400)=>Object.assign(new Error(m),{status:s});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---- 1. mandatory backup before the first v2 start (runs BEFORE the database is opened)
exports.preBackup=(dbf,up)=>{
  if(!fs.existsSync(dbf)||!fs.statSync(dbf).size)return;
  const c=cfg();if(fs.existsSync(c.local)&&fs.readdirSync(c.local).some(n=>n.startsWith('pre-v2-')))return;
  const dir=path.join(c.local,'pre-v2-'+stamp());fs.mkdirSync(dir,{recursive:true});
  fs.copyFileSync(dbf,path.join(dir,'helpdesk.db'));
  if(fs.existsSync(up))fs.cpSync(up,path.join(dir,'uploads'),{recursive:true});
  if(!integrity(path.join(dir,'helpdesk.db')))throw new Error('Pre-upgrade backup failed verification - startup aborted, nothing was changed.');
  wj(path.join(dir,'manifest.json'),{label:'pre-v2',created:new Date().toISOString(),ok:true,bytes:size(dir)});
  console.log('Pre-upgrade backup created:',dir);
};

// ---- 2. additive-only migrations (never drops or rewrites existing data)
exports.migrate=d=>{db=d;
  const col=(t,c)=>d.prepare(`pragma table_info(${t})`).all().some(x=>x.name===c);
  if(!col('tickets','resolved_at')){d.exec('alter table tickets add column resolved_at text');d.exec("update tickets set resolved_at=updated_at where status in ('Resolved','Closed')")}
  d.exec(`
  create table if not exists settings(key text primary key,value text);
  create table if not exists email_recipients(id integer primary key,email text unique collate nocase not null,active int default 1,created_at text default(datetime('now')));
  create table if not exists email_log(id integer primary key,ticket_id int,recipient text,status text,error text,created_at text default(datetime('now')));
  create table if not exists audit_log(id integer primary key,user_id int,user_name text,action text,entity text,entity_id text,old_value text,new_value text,details text,created_at text,prev_hash text,hash text);
  create index if not exists audit_idx on audit_log(created_at);
  create trigger if not exists audit_no_update before update on audit_log begin select raise(abort,'audit log is append-only'); end;
  create trigger if not exists audit_no_delete before delete on audit_log begin select raise(abort,'audit log is append-only'); end;`);
  if(!col('users','notify_email'))d.exec('alter table users add column notify_email text');
  if(!col('email_recipients','name'))d.exec('alter table email_recipients add column name text');
  require('./v2tasks-api').migrate(d); // internal department tasks: additive tables/columns (separate workflow)
};
// A ticket is UNASSIGNED when it has no assignee: NULL, empty string, 0, or an id that no longer matches a user.
// Single source of truth - the ticket list, tab counts, dashboard cards, filters and alerts all use this exact condition.
const UNA="(t.assignee_id is null or t.assignee_id in ('',0) or not exists(select 1 from users ux where ux.id=t.assignee_id))";
exports.UNASSIGNED=UNA;
const gs=k=>(db.prepare('select value from settings where key=?').get(k)||{}).value;
const ss=(k,v)=>db.prepare('insert into settings(key,value) values(?,?) on conflict(key) do update set value=excluded.value').run(k,String(v));

// ---- 3. audit log (append-only triggers + hash chain to detect tampering)
function audit(user,action,entity,eid,oldV,newV,details){try{
  const last=db.prepare('select hash from audit_log order by id desc limit 1').get(),prev=last?last.hash:'';
  const j=v=>v==null?null:JSON.stringify(v);
  const row=[user?user.id:null,user?user.name:'system',action,entity,eid==null?'':String(eid),j(oldV),j(newV),j(details),new Date().toISOString()];
  const h=crypto.createHash('sha256').update(prev+JSON.stringify(row)).digest('hex');
  db.prepare('insert into audit_log(user_id,user_name,action,entity,entity_id,old_value,new_value,details,created_at,prev_hash,hash) values(?,?,?,?,?,?,?,?,?,?,?)').run(...row,prev,h);
}catch(e){console.error('AUDIT FAILED:',e.message)}}
exports.audit=audit;
exports.userChanged=(actor,u,nv,pw)=>{const o={name:u.name,role:u.role,active:u.active,department_id:u.department_id,notify_email:u.notify_email,is_manager:u.is_manager||0};
  const act=nv.role!==u.role?'user.role_change':nv.active!==u.active?(nv.active?'user.activate':'user.deactivate'):'user.update';
  audit(actor,act,'user',u.id,o,nv,pw?{password:'reset'}:null)};
exports.ticketChanged=(t,set,u,base)=>{
  const nm=id=>id?(db.prepare('select name from users where id=?').get(id)||{}).name:'Unassigned';
  if('status' in set){const done=['Resolved','Closed'].includes(set.status);
    db.prepare('update tickets set resolved_at='+(done?"coalesce(resolved_at,datetime('now'))":'null')+' where id=?').run(t.id);
    const act=set.status==='Closed'?'ticket.close':(['Resolved','Closed'].includes(t.status)&&!done)?'ticket.reopen':'ticket.status';
    audit(u,act,'ticket',t.id,t.status,set.status);emailRequester(t,set.status,u,base)}
  if('priority' in set)audit(u,'ticket.priority','ticket',t.id,t.priority,set.priority);
  if('assignee_id' in set)audit(u,'ticket.assign','ticket',t.id,nm(t.assignee_id),nm(set.assignee_id));
};

// ---- 4. secrets: SMTP password is AES-256-GCM encrypted; key lives outside the database
const KEY=(()=>{if(process.env.SECRET_KEY)return crypto.createHash('sha256').update(process.env.SECRET_KEY).digest();
  const f=path.join(ROOT,'secret.key');if(!fs.existsSync(f))fs.writeFileSync(f,crypto.randomBytes(32).toString('hex'),{mode:0o600});
  return Buffer.from(fs.readFileSync(f,'utf8').trim(),'hex')})();
const enc=s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',KEY,iv),e=Buffer.concat([c.update(s,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),e]).toString('base64')};
const dec=s=>{const b=Buffer.from(s,'base64'),c=crypto.createDecipheriv('aes-256-gcm',KEY,b.subarray(0,12));c.setAuthTag(b.subarray(12,28));return Buffer.concat([c.update(b.subarray(28)),c.final()]).toString('utf8')};

// ---- 5. email
const EM=/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/;
const vname=n=>String(n||'').replace(/[\r\n"<>]/g,' ').trim().slice(0,100);
const addrOf=(notify,login)=>notify&&EM.test(notify)?notify:(EM.test(login||'')?login:null);
const fmt=(n,e)=>n?`"${vname(n)}" <${e}>`:e;
const vemail=e=>{e=String(e||'').trim().toLowerCase();if(!EM.test(e)||e.length>254)throw bad('Invalid email address');return e};
exports.vemail=e=>vemail(e);
const smtpGet=()=>({host:gs('smtp_host')||'',port:+(gs('smtp_port')||587),security:gs('smtp_security')||'starttls',user:gs('smtp_user')||'',
  from_email:gs('smtp_from_email')||'',from_name:gs('smtp_from_name')||'Service & Task Management',app_url:gs('app_url')||'',allow_self_signed:gs('smtp_self_signed')==='1',password_set:!!gs('smtp_pass_enc')});
function transport(){let nm;try{nm=require('nodemailer')}catch{throw new Error('nodemailer is not installed - run "npm install"')}
  const c=smtpGet();if(!c.host||!c.from_email)throw new Error('SMTP is not configured (host and sender address are required)');
  const pw=gs('smtp_pass_enc');
  return nm.createTransport({host:c.host,port:c.port,secure:c.security==='ssl',requireTLS:c.security==='starttls',ignoreTLS:c.security==='none',
    auth:c.user?{user:c.user,pass:pw?dec(pw):''}:undefined,tls:{rejectUnauthorized:!c.allow_self_signed},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000})}
const fromAddr=label=>{const c=smtpGet();return `"${vname(label?label+' via '+c.from_name:c.from_name)}" <${c.from_email}>`};
const notifyGet=()=>({enabled:gs('notify_req_enabled')!=='0',statuses:(gs('notify_req_statuses')??'In Progress,Resolved,Closed').split(',').filter(Boolean)});
const elog=(id,r,s,e)=>db.prepare('insert into email_log(ticket_id,recipient,status,error) values(?,?,?,?)').run(id,r,s,e||null);
const alertAdmins=(msg,tid)=>{try{db.prepare("select id from users where role='admin' and active=1").all().forEach(a=>db.prepare('insert into notifications(user_id,ticket_id,message) values(?,?,?)').run(a.id,tid||null,msg))}catch(e){console.error(e.message)}};
async function emailNewTicket(id,base){
  try{
    const t=db.prepare(`select t.*,c.name cname,c.email cemail,c.notify_email cnotify,d.name dept from tickets t join users c on c.id=t.creator_id left join departments d on d.id=c.department_id where t.id=?`).get(id);
    const to=[...new Map(db.prepare('select email,name from email_recipients where active=1').all().map(x=>[x.email.toLowerCase(),fmt(x.name,x.email.toLowerCase())])).values()];
    if(!to.length)return;
    const ca=addrOf(t.cnotify,t.cemail),tr=transport(),url=`${(gs('app_url')||base).replace(/\/+$/,'')}/#/t/${id}`,when=new Date(t.created_at.replace(' ','T')+'Z').toLocaleString();
    const L=[['Ticket','#'+id],['Employee',t.cname],['Employee email',ca||'-'],['Title',t.title],['Department',t.dept||'-'],['Priority',t.priority],['Created',when]];
    const text=`A new IT support ticket has been created on Internal Service & Task Management Platform.\n\n${L.map(([a,b])=>a+': '+b).join('\n')}\n\nDescription:\n${t.description}\n\nOpen ticket: ${url}\n`;
    const html=`<h2>New IT support ticket #${id}</h2><table cellpadding="4">${L.map(([a,b])=>`<tr><td><b>${a}</b></td><td>${esc(b)}</td></tr>`).join('')}</table><p><b>Description</b></p><div style="white-space:pre-wrap">${esc(t.description)}</div><p><a href="${esc(url)}">Open ticket #${id}</a></p>`;
    let failed=0;
    for(const r of to){try{await tr.sendMail({from:fromAddr(t.cname),replyTo:ca?fmt(t.cname,ca):undefined,to:r,subject:`[Service & Task Management] New ticket #${id} from ${vname(t.cname)}: ${t.title.replace(/[\r\n]+/g,' ')}`,text,html});elog(id,r,'sent')}catch(e){failed++;elog(id,r,'failed',e.message)}}
    if(failed)alertAdmins(`Email notification for ticket #${id} failed for ${failed} recipient(s). See Settings → Email log.`,id);
  }catch(e){elog(id,'(all)','failed',e.message);alertAdmins(`Email notification for ticket #${id} failed: ${e.message}`,id)}
}
exports.emailNewTicket=(id,base)=>{emailNewTicket(id,base).catch(e=>console.error('email',e.message))};

async function emailRequester(t,ns,actor,base){let to='(requester)';
  try{const n=notifyGet();if(!n.enabled||!n.statuses.includes(ns)||(actor&&actor.id===t.creator_id))return;
    const c=db.prepare('select name,email,notify_email from users where id=?').get(t.creator_id),a=c&&addrOf(c.notify_email,c.email);if(!a)return;to=a;
    const url=`${(gs('app_url')||base||'').replace(/\/+$/,'')}/#/t/${t.id}`,
      msg={'In Progress':'We have started working on it.',Resolved:'It has been marked as resolved. If the problem continues, please reply on the ticket.',Closed:'Your ticket has been closed.',Open:'Your ticket has been re-opened.'}[ns]||'';
    await transport().sendMail({from:fromAddr(),to:fmt(c.name,a),subject:`[Service & Task Management] Ticket #${t.id} is now ${ns}: ${t.title.replace(/[\r\n]+/g,' ')}`,
      text:`Hello ${c.name},\n\nYour ticket #${t.id} "${t.title}" changed from ${t.status} to ${ns}.\n${msg}\nUpdated by: ${actor?actor.name:'-'}\n\nOpen ticket: ${url}\n`,
      html:`<p>Hello ${esc(c.name)},</p><p>Your ticket <b>#${t.id} ${esc(t.title)}</b> changed from <b>${esc(t.status)}</b> to <b>${esc(ns)}</b>.</p><p>${esc(msg)}</p><p>Updated by: ${esc(actor?actor.name:'-')}</p><p><a href="${esc(url)}">Open ticket #${t.id}</a></p>`});
    elog(t.id,to,'sent')}catch(e){elog(t.id,to,'failed',e.message)}}

// ---- 6. backups
let running=false;
const prune=dest=>{try{fs.readdirSync(dest).filter(n=>/^(auto|manual)-/.test(n)&&(rj(path.join(dest,n,'manifest.json'))||{}).ok).sort().reverse().slice(30).forEach(n=>fs.rmSync(path.join(dest,n),{recursive:true,force:true}))}catch(e){console.error('prune',e.message)}};
async function makeBackup(label){const c=cfg(),name=label+'-'+stamp(),dir=path.join(c.local,name);
  fs.mkdirSync(dir,{recursive:true});
  try{await db.backup(path.join(dir,'helpdesk.db'));            // consistent snapshot, safe while the app is running
    if(fs.existsSync(ctx.UPLOADS))await fs.promises.cp(ctx.UPLOADS,path.join(dir,'uploads'),{recursive:true});
    if(!integrity(path.join(dir,'helpdesk.db')))throw new Error('Backup database failed verification');
    wj(path.join(dir,'manifest.json'),{label,created:new Date().toISOString(),ok:true,bytes:size(dir)});
  }catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e}
  let remoteErr=null;
  if(c.remote&&label!=='pre-restore'){try{
    await Promise.race([fs.promises.access(c.remote),new Promise((_,j)=>setTimeout(()=>j(new Error('timed out')),15000))]);
    await fs.promises.cp(dir,path.join(c.remote,name),{recursive:true});
    if(!integrity(path.join(c.remote,name,'helpdesk.db')))throw new Error('copy failed verification');
    prune(c.remote);
  }catch(e){remoteErr=`Network destination "${c.remote}" failed: ${e.message}`}}
  prune(c.local);return{name,remoteErr};
}
async function runBackup(label,user){
  if(running)throw bad('A backup is already running',409);running=true;const st=rj(STATUS,{errors:[]}),now=new Date().toISOString();
  try{const r=await makeBackup(label);
    st.last={ok:!r.remoteErr,time:now,name:r.name,label,error:r.remoteErr};if(!r.remoteErr)st.lastSuccess=now;
    if(label==='auto')st.lastAutoDate=new Date().toLocaleDateString('en-CA');
    if(r.remoteErr){st.errors.unshift({time:now,error:r.remoteErr});alertAdmins('Backup warning: '+r.remoteErr)}
    audit(user,'backup.create','backup',r.name,null,null,{label,remote_error:r.remoteErr});return r;
  }catch(e){st.last={ok:false,time:now,label,error:e.message};st.errors.unshift({time:now,error:e.message});alertAdmins('Backup FAILED: '+e.message);audit(user,'backup.failed','backup','',null,null,{label,error:e.message});throw e;
  }finally{st.errors=st.errors.slice(0,50);if(label==='auto')st.lastAutoTry=Date.now();wj(STATUS,st);running=false}
}
function listDir(dest,source){if(!dest||!fs.existsSync(dest))return[];
  return fs.readdirSync(dest,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>{const m=rj(path.join(dest,e.name,'manifest.json'));
    return m?{name:e.name,source,label:m.label,created:m.created,bytes:m.bytes,status:m.ok&&fs.existsSync(path.join(dest,e.name,'helpdesk.db'))?'ok':'invalid'}:null}).filter(Boolean).sort((a,b)=>b.name.localeCompare(a.name))}
async function restore(user,name,source,token){const c=cfg();
  if(!/^[\w-]+$/.test(name))throw bad('Invalid backup name');
  const dir=path.join(source==='remote'?c.remote:c.local,name),m=rj(path.join(dir,'manifest.json'));
  if(!m||!m.ok)throw bad('Backup not found or incomplete');
  if(!integrity(path.join(dir,'helpdesk.db')))throw bad('Backup failed validation - nothing was changed');
  const pre=await makeBackup('pre-restore'),preDir=path.join(c.local,pre.name),tmp=ctx.DBFILE+'.restoring';
  ctx.close();
  try{fs.copyFileSync(path.join(dir,'helpdesk.db'),tmp);
    for(const x of['-wal','-shm','-journal'])fs.rmSync(ctx.DBFILE+x,{force:true});
    fs.renameSync(tmp,ctx.DBFILE);fs.rmSync(ctx.UPLOADS,{recursive:true,force:true});
    if(fs.existsSync(path.join(dir,'uploads')))fs.cpSync(path.join(dir,'uploads'),ctx.UPLOADS,{recursive:true});else fs.mkdirSync(ctx.UPLOADS,{recursive:true});
  }catch(e){try{fs.copyFileSync(path.join(preDir,'helpdesk.db'),ctx.DBFILE);fs.rmSync(ctx.UPLOADS,{recursive:true,force:true});
      if(fs.existsSync(path.join(preDir,'uploads')))fs.cpSync(path.join(preDir,'uploads'),ctx.UPLOADS,{recursive:true})}catch{}
    ctx.reopen();throw bad('Restore failed and was rolled back: '+e.message,500)}
  ctx.reopen();exports.migrate(db);
  if(token&&db.prepare('select 1 from users where id=? and active=1').get(user.id))db.prepare('insert or ignore into sessions values(?,?)').run(token,user.id);
  audit(user,'backup.restore','backup',name,null,null,{source,safety_copy:pre.name});return{pre:pre.name};
}
const writable=d=>{if(!fs.existsSync(d)){if(!fs.existsSync(path.dirname(d)))throw new Error('folder does not exist: '+path.dirname(d));fs.mkdirSync(d)}const f=path.join(d,'.write-test');fs.writeFileSync(f,'x');fs.rmSync(f)};

// live alerts shown on the admin dashboard (all computed from real data)
function buildAlerts(od){const act="t.status in ('Open','In Progress')",n=s=>db.prepare('select count(*) n from tickets t where '+s).get().n,al=[],pl=(x,w)=>x+' '+w+(x>1?'s':'');let x;
  x=n(act+` and julianday('now')-julianday(t.created_at)>${od}`);if(x)al.push({level:'High',title:pl(x,'overdue ticket'),text:`Open for more than ${od} days`,link:'tickets:overdue'});
  x=n(act+' and '+UNA+" and t.priority in ('High','Urgent')");if(x)al.push({level:'High',title:pl(x,'urgent ticket')+' without an owner',text:'High or Urgent priority and not assigned',link:'tickets:unassigned'});
  x=n(act+' and '+UNA+" and julianday('now')-julianday(t.created_at)>1");if(x)al.push({level:'Medium',title:pl(x,'ticket')+' unassigned for over a day',text:'Review them, assign them or start working',link:'tickets:unassigned'});
  x=n(act+" and julianday('now')-julianday(t.updated_at)>3");if(x)al.push({level:'Medium',title:pl(x,'ticket')+' with no activity for 3+ days',text:'They may be waiting for a reply',link:'tickets:active'});
  const st=rj(STATUS,{});
  if(st.last&&!st.last.ok)al.push({level:'High',title:'Backup problem',text:String(st.last.error||'The last backup failed').slice(0,120),link:'#/backups'});
  else if(!st.lastSuccess||Date.now()-Date.parse(st.lastSuccess)>36*36e5)al.push({level:'Medium',title:'No recent backup',text:'No successful backup in the last 36 hours',link:'#/backups'});
  if(!gs('smtp_host'))al.push({level:'Medium',title:'Email is not configured',text:'Set up SMTP so notifications can be sent',link:'#/settings'});
  else if(!db.prepare('select 1 from email_recipients where active=1').get())al.push({level:'Medium',title:'No notification recipients',text:'Nobody is emailed about new tickets',link:'#/settings'});
  x=db.prepare("select count(*) n from email_log where status='failed' and created_at>=datetime('now','-1 day')").get().n;
  if(x)al.push({level:'Medium',title:pl(x,'email')+' failed in the last 24 hours',text:'Check the email log in Settings',link:'#/settings'});
  if(!al.length)al.push({level:'Low',title:'All clear',text:'Nothing needs attention right now',link:''});
  const o=['High','Medium','Low'];return al.sort((a,b)=>o.indexOf(a.level)-o.indexOf(b.level))}

// ---- 7. routes
// helpers shared with the internal-tasks module (mail transport, settings, audit)
exports.helpers=()=>({transport,fromAddr,fmt,addrOf,gs,ss,esc,audit});
exports.mount=(app,c)=>{ctx=c;const{auth,adminOnly:A}=c;
  const aw=f=>(q,r)=>Promise.resolve().then(()=>f(q,r)).catch(e=>{const uq=String(e.code).includes('UNIQUE');if(!e.status&&!uq)console.error(e);r.status(uq?409:e.status||500).json({error:uq?'Already exists':e.status?e.message:'Unexpected server error'})});
  const ok=(s='YYYY-MM-DD')=>/^\d{4}-\d\d-\d\d$/.test(s||'');

  // email recipients
  app.get('/api/email-recipients',auth,A,aw((q,r)=>r.json(db.prepare('select * from email_recipients order by email').all())));
  app.post('/api/email-recipients',auth,A,aw((q,r)=>{const e=vemail(q.body.email),nm=vname(q.body.name)||null,id=db.prepare('insert into email_recipients(email,name) values(?,?)').run(e,nm).lastInsertRowid;audit(q.user,'email_recipient.add','email_recipient',id,null,{email:e,name:nm});r.json({id})}));
  app.patch('/api/email-recipients/:id',auth,A,aw((q,r)=>{const o=db.prepare('select * from email_recipients where id=?').get(q.params.id);if(!o)throw bad('Not found',404);
    const e='email' in q.body?vemail(q.body.email):o.email,a='active' in q.body?+!!q.body.active:o.active,nm='name' in q.body?(vname(q.body.name)||null):o.name;
    db.prepare('update email_recipients set email=?,active=?,name=? where id=?').run(e,a,nm,o.id);audit(q.user,'email_recipient.update','email_recipient',o.id,{email:o.email,active:o.active,name:o.name},{email:e,active:a,name:nm});r.json({ok:1})}));
  app.delete('/api/email-recipients/:id',auth,A,aw((q,r)=>{const o=db.prepare('select * from email_recipients where id=?').get(q.params.id);if(!o)throw bad('Not found',404);
    db.prepare('delete from email_recipients where id=?').run(o.id);audit(q.user,'email_recipient.delete','email_recipient',o.id,{email:o.email,active:o.active});r.json({ok:1})}));
  app.post('/api/email-recipients/:id/test',auth,A,aw(async(q,r)=>{const o=db.prepare('select * from email_recipients where id=?').get(q.params.id);if(!o)throw bad('Not found',404);
    try{await transport().sendMail({from:fromAddr(),to:fmt(o.name,o.email),subject:'[Service & Task Management] Test email',text:'This is a test email from Internal Service & Task Management Platform. Notifications are working for this address.'})}catch(e){throw bad('Test failed: '+e.message,502)}r.json({ok:1})}));
  app.get('/api/email-log',auth,A,aw((q,r)=>r.json(db.prepare('select * from email_log order by id desc limit 50').all())));

  // SMTP (password is write-only)
  app.get('/api/settings/smtp',auth,A,aw((q,r)=>r.json(smtpGet())));
  app.put('/api/settings/smtp',auth,A,aw((q,r)=>{const b=q.body,old=smtpGet(),port=+b.port;
    if(!Number.isInteger(port)||port<1||port>65535)throw bad('Invalid port');
    if(!['none','starttls','ssl'].includes(b.security))throw bad('Invalid security mode');
    const host=String(b.host||'').trim().slice(0,255),fe=b.from_email?vemail(b.from_email):'';
    if(host&&!fe)throw bad('Sender email address is required');
    const url=String(b.app_url||'').trim();if(url&&!/^https?:\/\/[^\s]+$/.test(url))throw bad('Application URL must start with http:// or https://');
    ss('smtp_host',host);ss('smtp_port',port);ss('smtp_security',b.security);ss('smtp_user',String(b.user||'').trim());ss('smtp_from_email',fe);
    ss('smtp_from_name',String(b.from_name||'Service & Task Management').trim().slice(0,100));ss('app_url',url);ss('smtp_self_signed',b.allow_self_signed?'1':'0');
    let pw=false;if(typeof b.password==='string'&&b.password){ss('smtp_pass_enc',enc(b.password));pw=true}else if(b.clear_password){db.prepare("delete from settings where key='smtp_pass_enc'").run();pw=true}
    const nw=smtpGet(),diff={};for(const k in nw)if(k!=='password_set'&&old[k]!==nw[k])diff[k]=[old[k],nw[k]];if(pw)diff.password='changed';
    audit(q.user,'settings.smtp','settings','smtp',null,diff);r.json(nw)}));
  app.post('/api/settings/smtp/test',auth,A,aw(async(q,r)=>{try{const tr=transport();await tr.verify();
    const to=q.body.to?vemail(q.body.to):null;if(to)await tr.sendMail({from:fromAddr(),to,subject:'[Service & Task Management] SMTP test',text:'SMTP configuration works.'});
    r.json({ok:1,message:to?'Connection OK. Test email sent to '+to:'Connection and login OK'})}catch(e){throw bad('SMTP test failed: '+e.message,502)}}));

  app.get('/api/settings/notify',auth,A,aw((q,r)=>r.json(notifyGet())));
  app.put('/api/settings/notify',auth,A,aw((q,r)=>{const o=notifyGet(),st=(Array.isArray(q.body.statuses)?q.body.statuses:[]).filter(x=>STAT.includes(x));
    ss('notify_req_enabled',q.body.enabled?'1':'0');ss('notify_req_statuses',st.join(','));audit(q.user,'settings.notify_requester','settings','notify',o,notifyGet());r.json(notifyGet())}));

  // dashboard
  const FROM=` from tickets t join users c on c.id=t.creator_id left join departments d on d.id=c.department_id left join users a on a.id=t.assignee_id`;
  app.get('/api/dashboard',auth,aw((q,r)=>{const u=q.user,Q=q.query,act="t.status in ('Open','In Progress')",DONE="t.status in ('Resolved','Closed')";
    if(u.role!=='admin'){const me={me:u.id},n=s=>db.prepare('select count(*) n from tickets t where '+s).get(me).n,mine='(t.creator_id=@me or t.assignee_id=@me)';
      const S='select t.id,t.title,t.status,t.priority,t.updated_at,c.name creator_name,a.name assignee_name'+FROM;
      return r.json({role:'employee',created:n('t.creator_id=@me'),createdActive:n('t.creator_id=@me and '+act),assigned:n('t.assignee_id=@me'),assignedActive:n('t.assignee_id=@me and '+act),done:n(mine+' and '+DONE),
        pending:db.prepare(S+' where '+mine+' and '+act+' order by t.updated_at desc limit 10').all(me),
        updates:db.prepare('select c.id,c.ticket_id,c.kind,c.body,c.created_at,uu.name user_name,t.title from comments c join tickets t on t.id=c.ticket_id join users uu on uu.id=c.user_id where (t.creator_id=@me or t.assignee_id=@me) and c.user_id!=@me order by c.id desc limit 8').all(me),
        unread:db.prepare('select count(*) n from notifications where user_id=? and is_read=0').get(u.id).n,
        notifications:db.prepare('select * from notifications where user_id=? order by id desc limit 5').all(u.id)})}
    const w=['1'],p={od:+(gs('overdue_days')||7)};
    if(ok(Q.from)){w.push('date(t.created_at)>=@from');p.from=Q.from}if(ok(Q.to)){w.push('date(t.created_at)<=@to');p.to=Q.to}
    if(+Q.dept){w.push('c.department_id=@dept');p.dept=+Q.dept}
    if(Q.assignee==='none')w.push(UNA);else if(+Q.assignee){w.push('t.assignee_id=@as');p.as=+Q.assignee}
    if(STAT.includes(Q.status)){w.push('t.status=@st');p.st=Q.status}if(PRIS.includes(Q.priority)){w.push('t.priority=@pr');p.pr=Q.priority}
    const W=' where '+w.join(' and '),P=()=>({...p});
    const cards=db.prepare(`select count(*) total,sum(t.status='Open') open,sum(t.status='In Progress') progress,sum(${DONE}) done,sum(${UNA}) unassigned,
      sum(${act} and julianday('now')-julianday(t.created_at)>@od) overdue,avg(case when t.resolved_at is not null then (julianday(t.resolved_at)-julianday(t.created_at))*24 end) avg_hours`+FROM+W).get(p);
    const grp=(e,l=10)=>db.prepare(`select ${e} k,count(*) n${FROM}${W} group by k order by n desc limit ${l}`).all(P());
    const end=ok(Q.to)?new Date(Q.to+'T00:00:00Z'):new Date(),st=ok(Q.from)?new Date(Q.from+'T00:00:00Z'):new Date(end.getTime()-29*864e5),pt=P();
    let tw=W;if(!ok(Q.from)){tw+=' and date(t.created_at)>=@tf';pt.tf=st.toISOString().slice(0,10)}
    const have=Object.fromEntries(db.prepare(`select date(t.created_at) k,count(*) n${FROM}${tw} group by k`).all(pt).map(x=>[x.k,x.n])),trend=[],twR=W+(ok(Q.from)?'':' and date(t.resolved_at)>=@tf')+' and t.resolved_at is not null',
      haveR=Object.fromEntries(db.prepare(`select date(t.resolved_at) k,count(*) n${FROM}${twR} group by k`).all(pt).map(x=>[x.k,x.n]));
    for(let d=st,i=0;d<=end&&i<366;d=new Date(d.getTime()+864e5),i++){const k=d.toISOString().slice(0,10);trend.push({k,n:have[k]||0,r:haveR[k]||0})}
    r.json({role:'admin',cards,overdue_days:p.od,byDept:grp("coalesce(d.name,'(none)')"),byAssignee:grp("coalesce(a.name,'Unassigned')"),byPriority:grp('t.priority'),byCategory:grp("coalesce(t.category,'Other')"),byStatus:grp('t.status'),trend,
      recent:db.prepare(`select t.id,t.title,t.status,t.priority,c.name creator_name,a.name assignee_name,t.created_at,t.updated_at${FROM}${W} order by t.updated_at desc limit 100`).all(P()),alerts:buildAlerts(p.od)})}));

  // audit log (read-only for admins)
  app.get('/api/audit',auth,A,aw((q,r)=>{const Q=q.query,w=["entity!='task'"],p={}; // internal department tasks are not part of IT's activity feed
    if(Q.user){w.push('user_name like @u');p.u='%'+Q.user+'%'}if(Q.action){w.push('action like @a');p.a='%'+Q.action+'%'}if(Q.entity){w.push('entity=@e');p.e=Q.entity}
    if(ok(Q.from)){w.push('substr(created_at,1,10)>=@f');p.f=Q.from}if(ok(Q.to)){w.push('substr(created_at,1,10)<=@t');p.t=Q.to}
    const W=' where '+w.join(' and '),total=db.prepare('select count(*) n from audit_log'+W).get(p).n,page=Math.max(1,+Q.page||1);
    r.json({total,page,pages:Math.max(1,Math.ceil(total/50)),rows:db.prepare('select id,user_name,action,entity,entity_id,old_value,new_value,details,created_at from audit_log'+W+' order by id desc limit 50 offset '+(page-1)*50).all(p)})}));
  app.get('/api/audit/verify',auth,A,aw((q,r)=>{let prev='',n=0;
    for(const x of db.prepare('select * from audit_log order by id').iterate()){const row=[x.user_id,x.user_name,x.action,x.entity,x.entity_id,x.old_value,x.new_value,x.details,x.created_at];
      if(x.prev_hash!==prev||crypto.createHash('sha256').update(prev+JSON.stringify(row)).digest('hex')!==x.hash)return r.json({ok:false,broken_at:x.id,checked:n});prev=x.hash;n++}
    r.json({ok:true,checked:n})}));

  // backups
  app.get('/api/backups',auth,A,aw((q,r)=>{const c=cfg(),st=rj(STATUS,{errors:[]});
    r.json({config:c,status:st,running,remote_reachable:c.remote?fs.existsSync(c.remote):null,local:listDir(c.local,'local'),remote:listDir(c.remote,'remote')})}));
  app.post('/api/backups',auth,A,aw(async(q,r)=>{const x=await runBackup('manual',q.user);r.json(x)}));
  app.put('/api/backups/config',auth,A,aw((q,r)=>{const b=q.body,local=String(b.local||'').trim(),remote=String(b.remote||'').trim(),hour=+b.hour;
    if(!local||!Number.isInteger(hour)||hour<0||hour>23)throw bad('Local folder and an hour between 0 and 23 are required');
    try{writable(local)}catch(e){throw bad('Cannot write to local folder: '+e.message)}
    if(remote)try{writable(remote)}catch(e){throw bad('Cannot write to network destination: '+e.message)}
    const o=cfg();wj(CFG,{local,remote,hour});audit(q.user,'settings.backup','settings','backup',{local:o.local,remote:o.remote,hour:o.hour},{local,remote,hour});r.json({ok:1})}));
  app.post('/api/backups/restore',auth,A,aw(async(q,r)=>{if(q.body.confirm!=='RESTORE')throw bad('Confirmation text missing');
    if(running)throw bad('A backup is running',409);running=true;
    try{const m=/sid=([a-f0-9]+)/.exec(q.headers.cookie||'');r.json({ok:1,...await restore(q.user,String(q.body.name||''),q.body.source==='remote'?'remote':'local',m&&m[1])})}finally{running=false}}));

  // daily automatic backup (also catches up if the server was off at the scheduled hour)
  const tick=()=>{const st=rj(STATUS,{}),today=new Date().toLocaleDateString('en-CA');
    if(st.lastAutoDate!==today&&new Date().getHours()>=cfg().hour&&Date.now()-(st.lastAutoTry||0)>36e5)runBackup('auto',null).catch(e=>console.error('Auto backup failed:',e.message))};
  setTimeout(tick,30000).unref();setInterval(tick,6e5).unref();
};
