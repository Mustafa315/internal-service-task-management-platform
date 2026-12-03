// Helpdesk v2 frontend. Uses globals from index.html: api, send, esc, dt, bd, opts, deptOpts, $, me, depts, ls, unread, render
const IC={home:'M3 10.5 12 3l9 7.5V21H3z|M9 21v-7h6v7',ticket:'M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z|M13 6v12',plus:'M12 5v14|M5 12h14',
 users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8|M22 21v-2a4 4 0 0 0-3-3.9|M16 3.1a4 4 0 0 1 0 7.8',
 settings:'M4 6h9|M17 6h3|M4 12h3|M11 12h9|M4 18h11|M19 18h1|M15 6m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0|M9 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0|M17 18m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 backup:'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z|M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6|M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
 audit:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z|M9 12l2 2 4-4',bell:'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9|M10.3 21a1.9 1.9 0 0 0 3.4 0',
 search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16|M21 21l-4.3-4.3',alert:'M12 9v4|M12 17h.01|M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
 layers:'M12 2 2 7l10 5 10-5z|M2 17l10 5 10-5|M2 12l10 5 10-5',inbox:'M22 12h-6l-2 3h-4l-2-3H2|M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z',
 clock:'M12 6v6l4 2|M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20',check:'M22 11.1V12a10 10 0 1 1-5.9-9.1|M22 4 12 14l-3-3',
 userx:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8|M17 8l5 5|M22 8l-5 5',flame:'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3 0 1.4.9 2.5 1.5 2.5z',
 timer:'M10 2h4|M12 14l3-3|M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16',menu:'M3 6h18|M3 12h18|M3 18h18',chev:'M15 18l-6-6 6-6',key:'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8z|M15.5 7.5l3 3L22 7l-3-3',
 logout:'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4|M16 17l5-5-5-5|M21 12H9',filter:'M3 4h18l-7 8.5V19l-4 2v-8.5z',help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20|M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3|M12 17h.01',
 life:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20|M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8|M4.9 4.9l4.3 4.3|M14.8 14.8l4.3 4.3|M14.8 9.2l4.3-4.3|M4.9 19.1l4.3-4.3'};
const ico=(k,s=18)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${(IC[k]||'').split('|').map(d=>`<path d="${d}"/>`).join('')}</svg>`;
const V2={f:{from:'',to:'',dept:'',assignee:'',status:'',priority:''},ap:{user:'',action:'',entity:'',from:'',to:'',page:1},hide:{n:false,r:false},fopen:false,per:'7',trend:[],rec:[]};
const onDash=()=>['','#/'].includes(location.hash);
document.addEventListener('click',e=>{if(e.target.closest('#bell,#nb,#av,#um'))return;['#um','#nb'].forEach(s=>{const x=$(s);if(x)x.hidden=true})});
const sm=p=>p.map((q,i)=>i?`C${(p[i-1][0]+q[0])/2},${p[i-1][1]} ${(p[i-1][0]+q[0])/2},${q[1]} ${q[0]},${q[1]}`:`M${q[0]},${q[1]}`).join(' ');
const hrs=h=>h==null?'—':h<48?h.toFixed(1)+' h':(h/24).toFixed(1)+' days';
const sev=l=>`<span class="b sv ${l.toLowerCase()}">${l}</span>`;
const bars=rows=>{const mx=Math.max(1,...rows.map(r=>r.n));return rows.length?rows.map(r=>`<div class="bar"><span class="bl" title="${esc(r.k)}">${esc(r.k)}</span><span class="bt"><i style="width:${r.n/mx*100}%"></i></span><b>${r.n}</b></div>`).join(''):'<p class="mu">No data</p>'};
const spark=(rows,k,id)=>{if(rows.length<2)return'';const W=120,H=34,mx=Math.max(1,...rows.map(r=>r[k])),st=W/(rows.length-1),p=rows.map((r,i)=>[i*st,H-3-r[k]/mx*(H-8)]);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6a2b" stop-opacity=".4"/><stop offset="1" stop-color="#ff6a2b" stop-opacity="0"/></linearGradient></defs><path d="${sm(p)} L${W},${H} L0,${H}Z" fill="url(#${id})"/><path d="${sm(p)}" fill="none" stroke="#ff6a2b" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>`};
const K=(view,ic,l,v,sub,extra='')=>`<${view===null?'div':'button'} class="kpi" ${view===null?'':`data-v="${view}"`}><div class="kh"><span class="chip">${ico(ic,18)}</span><span>${l}</span></div><div class="kv">${v}</div><div class="ks">${sub}</div>${extra}</${view===null?'div':'button'}>`;
V2.go=(view,dept)=>{ls.view=view;ls.q='';ls.dept=dept||'';location.hash='#/tickets'};
V2.wire=m=>{m.querySelectorAll('.kpi[data-v]').forEach(b=>b.onclick=e=>{const v=b.dataset.v;if(v==='__bell'){e.stopPropagation();$('#bell').click()}else V2.go(v,V2.f.dept)});
  m.querySelectorAll('.al').forEach(b=>b.onclick=()=>{const l=b.dataset.l;if(!l)return;l.startsWith('tickets:')?V2.go(l.slice(8)):location.hash=l})};

// ---- app shell (sidebar, search, notifications, profile menu)
V2.col=()=>{try{return localStorage.getItem('hdcol')==='1'}catch{return false}};
V2.nav=(h,A)=>{const it=(href,k,l)=>`<a href="${href}" class="ni ${h===href?'on':''}" title="${l}">${ico(k)}<span class="lbl">${l}</span></a>`;
  return `<div class="sec lbl">GENERAL</div>${it('#/','home','Dashboard')}${it('#/tickets','ticket','Tickets')}<a href="#/tasks" class="ni ${/^#\/(tasks|task\/|newtask)/.test(h)?'on':''}" title="Dept. tasks">${ico('tasks')}<span class="lbl">Dept. tasks</span></a>${it('#/new','plus','New ticket')}`+
    (A?`<div class="sec lbl">ADMINISTRATION</div>${it('#/admin','users','Users')}${it('#/settings','settings','Settings')}${it('#/backups','backup','Backups')}${it('#/audit','audit','Audit log')}`:'')};
V2.shell=(h,A)=>{const ini=me.name.split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();
  return `<div class="shell ${V2.col()?'col':''}" id="shell"><div class="scrim" id="scrim"></div><aside class="side"><div class="brand"><span class="logo">${ico('life',20)}</span><b class="lbl">Service &amp; Task Management</b><button class="ib sm" id="sc" title="Collapse menu">${ico('chev',16)}</button></div>
  <nav>${V2.nav(h,A)}</nav><div class="promo lbl"><div class="pi">${ico('help',22)}</div><b>Need help?</b><p>Report an issue or ask for assistance, then follow it here.</p><a class="btn p" href="#/new">${ico('plus',16)} New ticket</a></div></aside>
  <div class="content"><div class="top"><button class="ib mnu" id="mn" title="Menu">${ico('menu')}</button><div class="srch">${ico('search',16)}<input id="gs" placeholder="Search tickets by title, number, person…" autocomplete="off"></div><span class="sp"></span>
  <button class="ib" id="bell" title="Notifications">${ico('bell')}<span class="dot" id="bc">${unread||''}</span></button><button class="av" id="av" title="${esc(me.name)}">${esc(ini)}</button>
  <div class="pop" id="um" hidden><div class="who"><b>${esc(me.name)}</b><span class="mu">${esc(me.email)}</span></div><button id="pw">${ico('key',16)} Change password</button><button id="out">${ico('logout',16)} Sign out</button></div><div id="nb" hidden></div></div><main id="m"></main></div></div>`};
V2.shellInit=()=>{const sh=$('#shell');
  $('#sc').onclick=()=>{const c=sh.classList.toggle('col');try{localStorage.setItem('hdcol',c?'1':'0')}catch{}};
  $('#mn').onclick=()=>sh.classList.add('open');$('#scrim').onclick=()=>sh.classList.remove('open');
  sh.querySelectorAll('.side a').forEach(a=>a.addEventListener('click',()=>sh.classList.remove('open')));
  $('#av').onclick=()=>{$('#nb').hidden=true;$('#um').hidden=!$('#um').hidden};
  $('#gs').addEventListener('keydown',e=>{if(e.key!=='Enter')return;ls.q=e.target.value.trim();ls.view='';ls.dept='';if(location.hash==='#/tickets')render();else location.hash='#/tickets'})};
// ---- in-app notifications (bell): live unread badge, list with read/unread state, mark read, optional alarm sound.
// Completely independent of the e-mail system: it only talks to /api/notifications.
V2.nb={uid:null,items:[],unread:0,latest:null,busy:false};
const sndKey=()=>'hdsound-'+(me?me.id:0);
V2.sound={on:()=>{try{return localStorage.getItem(sndKey())!=='0'}catch{return true}},set:v=>{try{localStorage.setItem(sndKey(),v?'1':'0')}catch{}}};
V2.ac=null; // Browsers only allow audio after a user gesture, so the AudioContext is unlocked on the first click/keypress.
V2.unlock=()=>{try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;V2.ac=V2.ac||new AC();if(V2.ac.state==='suspended')V2.ac.resume().catch(()=>{});return V2.ac}catch{return null}};
['pointerdown','keydown'].forEach(ev=>document.addEventListener(ev,()=>{if(!V2.ac||V2.ac.state!=='running')V2.unlock()},{passive:true}));
V2.beep=()=>{const c=V2.ac;if(!c||c.state!=='running')return false; // never queued: if audio is still locked the sound is simply skipped, so nothing replays later
  try{const t0=c.currentTime+.02;for(let i=0;i<6;i++){const o=c.createOscillator(),g=c.createGain(),t=t0+i*.24;
    o.type='square';o.frequency.setValueAtTime(i%2?740:988,t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.1,t+.02);g.gain.setValueAtTime(.1,t+.15);g.gain.linearRampToValueAtTime(0,t+.2);
    o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+.22)}return true}catch{return false}};
const ago=s=>{const m=Math.round((Date.now()-Date.parse(s.replace(' ','T')+'Z'))/6e4);return m<1?'just now':m<60?m+' min ago':m<1440?Math.floor(m/60)+' h ago':Math.floor(m/1440)+' d ago'};
const nlink=i=>i.task_id?'#/task/'+i.task_id:i.ticket_id?'#/t/'+i.ticket_id:/^Backup/i.test(i.message)?'#/backups':/^Email/i.test(i.message)?'#/settings':'';
V2.notes={
 reset(){V2.nb={uid:null,items:[],unread:0,latest:null,busy:false};unread=0},
 start(){setInterval(()=>V2.notes.refresh(),8000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)V2.notes.refresh()});addEventListener('focus',()=>V2.notes.refresh())},
 paint(){const b=$('#bc'),u=V2.nb.unread;unread=u;if(b)b.textContent=u>99?'99+':(u||'')},
 // The first fetch after load/login only sets the baseline (latest id) -> no sound for old notifications or after a refresh.
 // Afterwards the sound plays once, only when an UNREAD notification with an id above the baseline appears.
 async refresh(){const nb=V2.nb;if(!me||nb.busy||nb.uid!==me.id)return;nb.busy=true;
  try{const d=await api('/notifications');if(!me||V2.nb!==nb)return;
   const fresh=nb.latest!==null&&d.latest>nb.latest&&d.items.some(i=>i.id>nb.latest&&!i.is_read);
   nb.items=d.items;nb.unread=d.unread;nb.latest=Math.max(nb.latest||0,d.latest);V2.notes.paint();V2.notes.list();
   if(fresh){if(V2.sound.on())V2.beep();if(typeof poll==='function')poll()}
  }catch{}finally{nb.busy=false}},
 bind(){if(V2.nb.uid!==me.id){V2.nb={uid:me.id,items:[],unread:0,latest:null,busy:false};V2.notes.refresh()}
  V2.notes.paint();const n=$('#nb');
  $('#bell').onclick=()=>{$('#um').hidden=true;if(!n.hidden){n.hidden=true;return}n.hidden=false;V2.notes.list();V2.notes.refresh()};
  n.onclick=V2.notes.click},
 list(){const n=$('#nb');if(!n||n.hidden)return;const nb=V2.nb,top=n.scrollTop;
  n.innerHTML=`<div class="nh"><b>Notifications</b>${nb.unread?`<span class="cnt">${nb.unread} new</span>`:''}<span class="nsp"></span><button class="s" id="nra" ${nb.unread?'':'disabled'}>Mark all as read</button></div>`+
   (nb.items.map(i=>`<div class="nt ${i.is_read?'rd':'u'}" data-id="${i.id}" data-l="${esc(nlink(i))}"><span class="nd"></span><div class="nx"><div>${esc(i.message)}</div><div class="mu" title="${esc(dt(i.created_at))}">${ago(i.created_at)} · ${dt(i.created_at)}</div></div>${i.is_read?'':`<button class="s nk" data-k="${i.id}" title="Mark as read">✓</button>`}</div>`).join('')||'<p class="mu" style="padding:10px">No notifications yet</p>')+
   `<div class="nf"><label><input type="checkbox" id="nsd" ${V2.sound.on()?'checked':''}> Alert sound</label><button class="s" id="nts" type="button">Test</button></div>`;n.scrollTop=top},
 async mark(ids){const nb=V2.nb;ids.forEach(id=>{const i=nb.items.find(x=>x.id===id);if(i&&!i.is_read){i.is_read=1;nb.unread=Math.max(0,nb.unread-1)}});V2.notes.paint();V2.notes.list();
  await send('POST','/notifications/read',{ids});V2.notes.refresh()},
 async click(e){e.stopPropagation(); // keeps the dropdown open while its own content is re-rendered
  const t=e.target,nb=V2.nb;
  try{if(t.closest('#nts')){const c=V2.unlock();if(c)c.resume().then(()=>V2.beep()).catch(()=>{});return}
   if(t.id==='nsd'){V2.sound.set(t.checked);if(t.checked)V2.unlock();return}
   if(t.closest('#nra')){await send('POST','/notifications/read');nb.items.forEach(i=>i.is_read=1);nb.unread=0;V2.notes.paint();V2.notes.list();return}
   const k=t.closest('[data-k]');if(k){await V2.notes.mark([+k.dataset.k]);return}
   const it=t.closest('.nt');if(it){const id=+it.dataset.id,x=nb.items.find(i=>i.id===id);if(x&&!x.is_read)V2.notes.mark([id]).catch(()=>{});$('#nb').hidden=true;if(it.dataset.l)location.hash=it.dataset.l}
  }catch(err){alert(err.message)}}};
V2.route=(h,A)=>{if(Tasks.route(h))return;if(A&&h==='#/settings')return V2.settings();if(A&&h==='#/backups')return V2.backups();if(A&&h==='#/audit')return V2.audit();V2.dash()};

// ---- dashboard pieces
V2.chart=()=>{const el=$('#chart');if(!el)return;const t=V2.trend,W=720,H=250,pl=34,pr=8,pt=14,pb=26,h=V2.hide;
  const mx=Math.max(1,...t.map(r=>Math.max(h.n?0:r.n,h.r?0:r.r))),top=Math.ceil(mx/4)*4||4,step=(W-pl-pr)/Math.max(1,t.length-1),X=i=>pl+i*step,Y=v=>pt+(H-pt-pb)*(1-v/top);
  const lines=[['n','#ff6a2b','gn'],['r','#ff7ab8','gr']].filter(s=>!h[s[0]]).map(([k,c,id])=>{const d=sm(t.map((r,i)=>[X(i),Y(r[k])]));
    return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".32"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${X(t.length-1)},${Y(0)} L${X(0)},${Y(0)}Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`}).join('');
  const grid=[0,1,2,3,4].map(i=>{const v=top*i/4;return `<line x1="${pl}" x2="${W-pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.08)" stroke-dasharray="3 5"/><text x="${pl-8}" y="${Y(v)+4}" text-anchor="end">${Math.round(v*10)/10}</text>`}).join('');
  const xl=[0,Math.floor((t.length-1)/2),t.length-1].filter((v,i,a)=>t.length&&a.indexOf(v)===i).map(i=>`<text x="${X(i)}" y="${H-6}" text-anchor="${i===0?'start':i===t.length-1?'end':'middle'}">${t[i].k.slice(5)}</text>`).join('');
  const hit=t.map((r,i)=>`<rect x="${X(i)-step/2}" y="0" width="${Math.max(step,4)}" height="${H}" fill="transparent"><title>${r.k}&#10;Created: ${r.n}&#10;Resolved: ${r.r}</title></rect>`).join('');
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" class="chart">${grid}${xl}${lines}${hit}</svg>`};
V2.recent=()=>{const el=$('#rec');if(!el)return;const days=V2.per==='all'?1e9:+V2.per,now=Date.now(),
  rows=V2.rec.filter(r=>now-Date.parse(r.updated_at.replace(' ','T')+'Z')<=days*864e5).slice(0,8);
  el.innerHTML=rows.length?`<table><tr><th>Updated</th><th>Ticket</th><th>Requester</th><th>Status</th><th>Assigned</th></tr>${rows.map(r=>`<tr class="k" onclick="location.hash='#/t/${r.id}'"><td class="mu">${dt(r.updated_at)}</td><td>#${r.id} ${esc(r.title)}</td><td>${esc(r.creator_name)}</td><td>${bd(r.status)}</td><td>${r.assignee_name?esc(r.assignee_name):'<span class="b un">Unassigned</span>'}</td></tr>`).join('')}</table>`:'<p class="mu">No activity in this period.</p>'};
const seg=()=>`<div class="seg" id="seg">${[['7','Last 7 days'],['30','Last 30 days'],['all','All']].map(([k,l])=>`<button data-p="${k}" class="${V2.per===k?'on':''}">${l}</button>`).join('')}</div>`;
const legend=()=>`<div class="legend">${[['n','Created'],['r','Resolved']].map(([k,l])=>`<button class="lg ${V2.hide[k]?'off':''}" data-s="${k}"><i class="dotc ${k}"></i>${l}</button>`).join('')}</div>`;
V2.wire2=m=>{m.querySelectorAll('.lg').forEach(b=>b.onclick=()=>{V2.hide[b.dataset.s]=!V2.hide[b.dataset.s];b.classList.toggle('off');V2.chart()});
  m.querySelectorAll('#seg button').forEach(b=>b.onclick=()=>{V2.per=b.dataset.p;m.querySelectorAll('#seg button').forEach(x=>x.classList.toggle('on',x===b));V2.recent()});V2.chart();V2.recent()};

V2.dash=async()=>{if(me.role!=='admin')return V2.empDash();
  const f=V2.f,qs=new URLSearchParams(Object.entries(f).filter(([,v])=>v)).toString(),[d,us]=await Promise.all([api('/dashboard?'+qs),api('/assignees')]);if(!onDash())return;
  const c=d.cards,n=x=>x||0,tot=n(c.total),pc=x=>tot?Math.round(n(x)/tot*100):0,nf=Object.values(f).filter(Boolean).length,bar=x=>`<div class="mb"><i style="width:${pc(x)}%"></i></div>`,of=x=>`<b class="up">${pc(x)}%</b> of total`;
  V2.trend=d.trend;V2.rec=d.recent;const m=$('#m');
  m.innerHTML=`<div class="ph"><div><h2>Dashboard</h2><p class="mu">Live overview of every ticket in the organization${nf?' · filtered':''}</p></div><div class="pa">
   <button id="ftg" class="pill ${nf?'act':''}">${ico('filter',15)} Filters${nf?` <span class="cnt">${nf}</span>`:''}</button>${nf?'<button id="fr" class="pill">Reset</button>':''}<a class="btn p" href="#/new">${ico('plus',16)} New ticket</a></div></div>
  <div class="card fpanel" id="fpan" ${V2.fopen?'':'hidden'}><div class="fl"><div><label>From</label><input type="date" id="ff" value="${f.from}"></div><div><label>To</label><input type="date" id="ft" value="${f.to}"></div>
   <div><label>Department</label><select id="fd">${deptOpts(f.dept,'All')}</select></div>
   <div><label>Assignee</label><select id="fa"><option value="">All</option><option value="none" ${f.assignee==='none'?'selected':''}>Unassigned</option>${us.map(u=>`<option value="${u.id}" ${u.id==f.assignee?'selected':''}>${esc(u.name)}</option>`).join('')}</select></div>
   <div><label>Status</label><select id="fs"><option value="">All</option>${opts(['Open','In Progress','Resolved','Closed'],f.status)}</select></div>
   <div><label>Priority</label><select id="fp"><option value="">All</option>${opts(['Low','Normal','High','Urgent'],f.priority)}</select></div></div></div>
  <div class="kpis kx">${K('','layers','Total tickets',tot,'In the selected range',spark(d.trend,'n','sg1'))}${K('open','inbox','Open',n(c.open),of(c.open),bar(c.open))}${K('working','clock','In progress',n(c.progress),of(c.progress),bar(c.progress))}
   ${K('done','check','Resolved / Closed',n(c.done),of(c.done),spark(d.trend,'r','sg2'))}${K('unassigned','userx','Unassigned',n(c.unassigned),n(c.unassigned)?'<b class="dn">Needs an owner</b>':'<b class="up">All assigned</b>')}
   ${K('overdue','flame','Overdue',n(c.overdue),n(c.overdue)?`<b class="dn">Open over ${d.overdue_days} days</b>`:'<b class="up">All on time</b>')}${K(null,'timer','Avg. resolution',hrs(c.avg_hours),'Created → resolved')}</div>
  <div class="g2"><div class="card"><div class="ch"><div><h3>Tickets overview</h3><p class="mu">Created vs resolved per day</p></div>${legend()}</div><div id="chart"></div></div>
   <div class="card"><div class="ch"><div><h3>Alerts &amp; attention</h3><p class="mu">Live checks on tickets, backups and email</p></div></div><div class="alist">${d.alerts.map(a=>`<button class="al" data-l="${esc(a.link||'')}"><div class="ah"><b>${esc(a.title)}</b>${sev(a.level)}</div><div class="am">${ico('alert',14)} ${esc(a.text)}</div></button>`).join('')}</div></div></div>
  <div class="card"><div class="ch"><h3>Recent activity</h3>${seg()}</div><div id="rec"></div><p style="margin:10px 0 0"><a href="#/tickets">View all tickets →</a></p></div>
  <div class="two"><div class="card"><h3>By department</h3>${bars(d.byDept)}</div><div class="card"><h3>By assignee</h3>${bars(d.byAssignee)}</div><div class="card"><h3>Open vs closed</h3>${bars(d.byStatus)}</div>
   <div class="card"><h3>By priority</h3>${bars(d.byPriority)}</div><div class="card"><h3>Top categories</h3>${bars(d.byCategory)}</div></div>`;
  const map={ff:'from',ft:'to',fd:'dept',fa:'assignee',fs:'status',fp:'priority'};for(const id in map)$('#'+id).onchange=e=>{f[map[id]]=e.target.value;V2.dash()};
  $('#ftg').onclick=()=>{V2.fopen=!V2.fopen;$('#fpan').hidden=!V2.fopen};if($('#fr'))$('#fr').onclick=()=>{for(const k in f)f[k]='';V2.dash()};V2.wire(m);V2.wire2(m)};

V2.empDash=async()=>{const d=await api('/dashboard');if(!onDash())return;const m=$('#m');
  m.innerHTML=`<div class="ph"><div><h2>Hello, ${esc(me.name.split(' ')[0])}</h2><p class="mu">Your tickets and updates</p></div><div class="pa"><a class="btn p" href="#/new">${ico('plus',16)} New ticket</a></div></div>
  <div class="kpis">${K('active','inbox','My open tickets',d.createdActive,'Waiting for a solution')}${K('mine','userx','Assigned to me',d.assignedActive,'Active tickets I handle')}${K('created','layers','Submitted',d.created,'In total')}
   ${K('done','check','Completed',d.done,'Resolved or closed')}${K('__bell','bell','Notifications',d.unread,d.unread?'<b class="dn">Unread</b>':'<b class="up">All read</b>')}</div>
  <div class="g2"><div class="card"><div class="ch"><h3>Pending tickets</h3></div>${d.pending.length?`<table>${d.pending.map(t=>`<tr class="k" onclick="location.hash='#/t/${t.id}'"><td>#${t.id}</td><td>${esc(t.title)}</td><td>${bd(t.status)}</td><td class="mu">${dt(t.updated_at)}</td></tr>`).join('')}</table>`:'<p class="mu">Nothing pending 🎉</p>'}</div>
   <div class="card"><div class="ch"><h3>Recent updates</h3></div>${d.updates.map(u=>`<div class="cm" style="cursor:pointer" onclick="location.hash='#/t/${u.ticket_id}'"><b>#${u.ticket_id} ${esc(u.title)}</b><div class="mu">${esc(u.user_name)} · ${dt(u.created_at)}</div><div>${esc(u.body.slice(0,120))}</div></div>`).join('')||'<p class="mu">No updates yet.</p>'}</div></div>`;V2.wire(m)};

V2.settings=async()=>{const [s,rc,lg,nt,tk]=await Promise.all([api('/settings/smtp'),api('/email-recipients'),api('/email-log'),api('/settings/notify'),api('/settings/tasknotify')]),ck=(id,v)=>`<input type="checkbox" id="${id}" ${v?'checked':''}>`;
  $('#m').innerHTML=`<h2>Settings</h2><div class="card"><h3>Notification sound</h3><p class="mu">Plays a short alarm in this browser when a new in-app notification arrives. It never plays for old notifications or when the page is refreshed. Every user can also switch it from the bell menu.</p><p><label style="display:inline"><input type="checkbox" id="snd" ${V2.sound.on()?'checked':''}> Play alert sound</label> &nbsp; <button class="s" id="snt" type="button">Test sound</button></p></div><div class="card"><h3>SMTP configuration</h3><div class="grid"><div><label>Host</label><input id="sh" class="full" value="${esc(s.host)}"></div>
   <div><label>Port</label><input id="sp" class="full" type="number" value="${s.port}"></div><div><label>Connection security</label><select id="ss" class="full">${[['starttls','STARTTLS (587)'],['ssl','SSL/TLS (465)'],['none','None (25)']].map(([v,l])=>`<option value="${v}" ${v==s.security?'selected':''}>${l}</option>`).join('')}</select></div>
   <div><label>Username</label><input id="su" class="full" value="${esc(s.user)}" autocomplete="off"></div>
   <div><label>Password ${s.password_set?'(saved - leave blank to keep)':''}</label><input id="spw" class="full" type="password" autocomplete="new-password"></div>
   <div><label>Sender email</label><input id="sf" class="full" value="${esc(s.from_email)}"></div><div><label>Sender name</label><input id="sn" class="full" value="${esc(s.from_name)}"></div>
   <div><label>Application URL (used in email links)</label><input id="sa" class="full" placeholder="http://192.168.1.25:3000" value="${esc(s.app_url)}"></div></div>
   <p>${ck('sc',s.allow_self_signed)} Allow self-signed certificate &nbsp; ${s.password_set?ck('sx',0)+' Remove saved password':''}</p>
   <p><button class="p" id="ssv">Save SMTP settings</button> <input id="st" placeholder="Send test to…" style="width:220px"> <button id="stt">Test SMTP</button></p></div>
  <div class="card"><h3>Notification recipients</h3><p class="mu">Every enabled address receives an email when a new ticket is created. Changes apply immediately.</p>
   <table><tr><th>Name</th><th>Email</th><th>Status</th><th></th></tr>${rc.map(x=>`<tr><td>${esc(x.name||'—')}</td><td>${esc(x.email)}</td><td>${x.active?'<span class="ok">Active</span>':'<span class="mu">Disabled</span>'}</td><td style="text-align:right">
   <button class="s" data-t="${x.id}">Test</button> <button class="s" data-e="${x.id}">Edit</button> <button class="s" data-a="${x.id}" data-v="${x.active}">${x.active?'Disable':'Enable'}</button> <button class="s" data-d="${x.id}">Delete</button></td></tr>`).join('')||'<tr><td colspan="4" class="mu">No recipients yet.</td></tr>'}</table>
   <p><input id="nn" placeholder="Person name" style="width:180px"> <input id="ne" placeholder="name@company.com" style="width:240px"> <button class="p" id="na">Add recipient</button></p></div>
  <div class="card"><h3>Email the requester</h3><p class="mu">When an admin or assignee changes a ticket's status, the employee who created it gets an email. It goes to the employee's <b>Notification email</b> (Admin → Users), or to their login email if that is a valid address.</p><p><label style="display:inline"><input type="checkbox" id="ne2" ${nt.enabled?'checked':''}> Enabled</label></p><p>${['Open','In Progress','Resolved','Closed'].map(x=>`<label style="display:inline;margin-right:14px"><input type="checkbox" data-ns="${x}" ${nt.statuses.includes(x)?'checked':''}> ${x}</label>`).join('')}</p><p><button class="p" id="nsv">Save</button></p></div>
  <div class="card"><h3>Department task emails</h3><p class="mu">Internal department tasks e-mail only the person assigned (new task) and the people involved in the task (updates). They never use the IT recipient list or the IT email log.</p><p><label style="display:inline"><input type="checkbox" id="tke" ${tk.enabled?'checked':''}> Enabled</label></p><p>Email on these status changes: ${['Open','In Progress','Completed','Cancelled'].map(x=>`<label style="display:inline;margin-right:10px"><input type="checkbox" data-tks="${x}" ${tk.statuses.includes(x)?'checked':''}> ${x}</label>`).join('')}</p><p><button class="p" id="tksv">Save</button></p></div>
  <div class="card"><h3>Recent email log</h3><table><tr><th>Time</th><th>Ticket</th><th>To</th><th>Result</th></tr>${lg.map(l=>`<tr><td class="mu">${dt(l.created_at)}</td><td>#${l.ticket_id}</td><td>${esc(l.recipient)}</td><td class="${l.status==='sent'?'ok':'er'}">${esc(l.status)} ${esc(l.error||'')}</td></tr>`).join('')||'<tr><td colspan="4" class="mu">Nothing sent yet.</td></tr>'}</table></div>`;
  const m=$('#m'),on=(s,f)=>m.querySelectorAll(s).forEach(f),go=async f=>{await f();V2.settings()};
  $('#snd').onchange=e=>{V2.sound.set(e.target.checked);if(e.target.checked)V2.unlock()};$('#snt').onclick=()=>{const c=V2.unlock();if(c)c.resume().then(()=>V2.beep()).catch(()=>{})};
  $('#ssv').onclick=()=>go(()=>send('PUT','/settings/smtp',{host:$('#sh').value,port:$('#sp').value,security:$('#ss').value,user:$('#su').value,password:$('#spw').value,from_email:$('#sf').value,from_name:$('#sn').value,app_url:$('#sa').value,allow_self_signed:$('#sc').checked,clear_password:!!($('#sx')&&$('#sx').checked)}));
  $('#stt').onclick=async()=>{const r=await send('POST','/settings/smtp/test',{to:$('#st').value});alert(r.message)};
  $('#na').onclick=()=>go(()=>send('POST','/email-recipients',{name:$('#nn').value,email:$('#ne').value}));
  $('#tksv').onclick=()=>go(()=>send('PUT','/settings/tasknotify',{enabled:$('#tke').checked,statuses:[...m.querySelectorAll('[data-tks]:checked')].map(x=>x.dataset.tks)}));
  $('#nsv').onclick=()=>go(()=>send('PUT','/settings/notify',{enabled:$('#ne2').checked,statuses:[...m.querySelectorAll('[data-ns]:checked')].map(x=>x.dataset.ns)}));
  on('[data-t]',b=>b.onclick=async()=>{await send('POST',`/email-recipients/${b.dataset.t}/test`);alert('Test email sent')});
  on('[data-e]',b=>b.onclick=()=>{const x=rc.find(r=>r.id==b.dataset.e),nm=prompt('Person name',x.name||''),v=nm===null?null:prompt('Email address',x.email);if(v)go(()=>send('PATCH','/email-recipients/'+x.id,{name:nm,email:v}))});
  on('[data-a]',b=>b.onclick=()=>go(()=>send('PATCH','/email-recipients/'+b.dataset.a,{active:b.dataset.v!=='1'})));
  on('[data-d]',b=>b.onclick=()=>{if(confirm('Delete this recipient?'))go(()=>send('DELETE','/email-recipients/'+b.dataset.d))})};

V2.backups=async()=>{const d=await api('/backups'),c=d.config,st=d.status,sz=b=>b>1e6?(b/1e6).toFixed(1)+' MB':Math.ceil(b/1e3)+' KB',L=[...d.local,...d.remote];
  $('#m').innerHTML=`<h2>Backups</h2><div class="card"><p>Last backup: ${st.last?`<b class="${st.last.ok?'ok':'er'}">${st.last.ok?'OK':'PROBLEM'}</b> · ${dt(st.last.time.replace('T',' ').slice(0,19))} · ${esc(st.last.name||'')} ${esc(st.last.error||'')}`:'none yet'}</p>
   ${st.errors&&st.errors.length?`<details><summary class="er">Recent errors (${st.errors.length})</summary>${st.errors.slice(0,10).map(e=>`<div class="mu">${esc(e.time)} - ${esc(e.error)}</div>`).join('')}</details>`:''}
   <p><button class="p" id="bn">Create backup now</button> <span class="mu">Automatic backup daily after ${c.hour}:00. The latest 30 are kept.</span></p></div>
  <div class="card"><h3>Destinations</h3><div class="grid"><div><label>Local folder</label><input id="bl" class="full" value="${esc(c.local)}"></div>
   <div><label>Network destination ${d.remote_reachable===false?'<span class="er">(unreachable)</span>':''}</label><input id="br" class="full" placeholder="\\\\server\\share\\helpdesk  or  /mnt/nas/helpdesk" value="${esc(c.remote)}"></div>
   <div><label>Daily backup hour (0-23)</label><input id="bh" class="full" type="number" min="0" max="23" value="${c.hour}"></div></div><p><button id="bs">Save destinations</button></p></div>
  <div class="card"><h3>Available backups</h3><table><tr><th>Name</th><th>Where</th><th>Date</th><th>Size</th><th>Status</th><th></th></tr>${L.map(b=>`<tr><td>${esc(b.name)}</td><td>${b.source}</td><td class="mu">${dt(b.created.replace('T',' ').slice(0,19))}</td><td>${sz(b.bytes)}</td>
   <td class="${b.status==='ok'?'ok':'er'}">${b.status}</td><td>${b.status==='ok'?`<button class="s" data-r="${esc(b.name)}" data-s="${b.source}">Restore</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6" class="mu">No backups yet.</td></tr>'}</table></div>`;
  $('#bn').onclick=async()=>{$('#bn').disabled=true;try{const r=await send('POST','/backups');if(r.remoteErr)alert('Local backup OK, but: '+r.remoteErr)}finally{V2.backups()}};
  $('#bs').onclick=async()=>{await send('PUT','/backups/config',{local:$('#bl').value,remote:$('#br').value,hour:$('#bh').value});V2.backups()};
  $('#m').querySelectorAll('[data-r]').forEach(b=>b.onclick=async()=>{
    if(prompt(`Restoring "${b.dataset.r}" REPLACES the current database and all uploaded files.\nA safety backup of the current state is made first.\n\nType RESTORE to continue.`)!=='RESTORE')return;
    const r=await send('POST','/backups/restore',{name:b.dataset.r,source:b.dataset.s,confirm:'RESTORE'});alert('Restore complete. Safety copy: '+r.pre);depts=await api('/departments');V2.backups()})};

V2.audit=async()=>{const p=V2.ap,qs=new URLSearchParams(Object.entries(p).filter(([,v])=>v)).toString(),d=await api('/audit?'+qs),j=s=>s?esc(s.length>160?s.slice(0,160)+'…':s):'';
  $('#m').innerHTML=`<h2>Audit log</h2><div class="card"><div class="fl"><div><label>User</label><input id="au" value="${esc(p.user)}"></div><div><label>Action</label><input id="aa" placeholder="e.g. ticket." value="${esc(p.action)}"></div>
   <div><label>Entity</label><select id="ae"><option value="">All</option>${['ticket','user','department','email_recipient','settings','backup'].map(x=>`<option ${x==p.entity?'selected':''}>${x}</option>`).join('')}</select></div>
   <div><label>From</label><input type="date" id="af" value="${p.from}"></div><div><label>To</label><input type="date" id="at" value="${p.to}"></div><button class="p" id="ag">Filter</button><button id="av">Verify integrity</button></div></div>
  <div class="card"><table><tr><th>Time</th><th>User</th><th>Action</th><th>Record</th><th>Old</th><th>New</th><th>Details</th></tr>${d.rows.map(r=>`<tr><td class="mu">${new Date(r.created_at).toLocaleString()}</td><td>${esc(r.user_name)}</td><td>${esc(r.action)}</td><td>${esc(r.entity)} ${esc(r.entity_id)}</td>
   <td class="js">${j(r.old_value)}</td><td class="js">${j(r.new_value)}</td><td class="js">${j(r.details)}</td></tr>`).join('')||'<tr><td colspan="7" class="mu">No entries.</td></tr>'}</table>
   <div class="pg"><button class="s" id="ap" ${d.page<=1?'disabled':''}>‹ Prev</button> Page ${d.page} / ${d.pages} (${d.total} entries) <button class="s" id="an" ${d.page>=d.pages?'disabled':''}>Next ›</button></div></div>`;
  $('#ag').onclick=()=>{Object.assign(p,{user:$('#au').value,action:$('#aa').value,entity:$('#ae').value,from:$('#af').value,to:$('#at').value,page:1});V2.audit()};
  $('#ap').onclick=()=>{p.page--;V2.audit()};$('#an').onclick=()=>{p.page++;V2.audit()};
  $('#av').onclick=async()=>{const r=await api('/audit/verify');alert(r.ok?`Audit log intact (${r.checked} entries verified).`:`TAMPERING DETECTED at entry #${r.broken_at}`)}};
