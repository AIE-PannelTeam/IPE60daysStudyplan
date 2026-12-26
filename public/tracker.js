// The daily tracker. Plan content comes from /plans/<group><year>.json.
import { $, esc, api, first, greeting, PLANS } from './common.js';
import { planStore, clean } from './sync.js';
import { analyse, doneQs, taskQs, paperCard, advice, many, nearest, streak, inDays, between, checkOpen, checkQs, checks, ZONES } from './stats.js';
import { makeCard, link } from './card.js';

const id = [location.pathname.slice(1), new URLSearchParams(location.search).get('g')].find(p => PLANS.includes(p));
if (!id) location.replace('/');
let D;
try { const r = await fetch(`/plans/${id}.json`); if (!r.ok) throw 0; D = await r.json(); }
catch { $('m').innerHTML = '<p class="nt">The plan did not load. Check your internet and reload the page.</p>'; throw new Error('plan not loaded'); }
document.title = `60-Day Study Tracker, ${D.title}`;
$('gt').textContent = D.title;
const all = [...D.days, ...D.exam], N = D.names, TOTAL = D.total;
// A background save must not redraw while the student is typing.
const X = planStore(id, () => { if (document.activeElement?.id === 'rc') status(); else redraw(); });

// known: '' while the login is being checked, 'yes' after an answer, 'no' when there was no answer.
let known='',hi=null;
const TQ={};for(const x of D.days)for(const t of x.t)for(const q of taskQs(t))TQ[q]=t; // question -> its day task
let view='today',cur=0,only=false,star=false,open={},msg='',draft='';
const iso=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=(s,o)=>new Date(s+'T12:00').toLocaleDateString('en-IN',o||{weekday:'long',day:'numeric',month:'long'});
const nowI=()=>{const t=iso();if(t<all[0].d)return 0;const i=all.findIndex(x=>x.d===t);return i<0?all.length-1:i};
const cnt=t=>t.q?Object.values(t.q).reduce((a,v)=>a+v.length,0):0,done=x=>x.t.filter(t=>X.S.t[t.id]).length;
const doneQ=()=>doneQs(D,X.S);
// Ticking a task ticks its questions, and ticking its last question ticks the task.
const tickTask=t=>{X.S.t[t.id]?delete X.S.t[t.id]:X.S.t[t.id]=1;for(const q of taskQs(t))delete X.S.q[q]};
const tickQ=q=>{const t=TQ[q],l=taskQs(t);if(X.S.t[t.id]){delete X.S.t[t.id];for(const o of l)if(o!==q)X.S.q[o]=1}else if(X.S.q[q])delete X.S.q[q];else{X.S.q[q]=1;if(l.every(o=>X.S.q[o])){X.S.t[t.id]=1;for(const o of l)delete X.S.q[o]}}};
const byId=Object.fromEntries(all.flatMap(x=>x.t.map(t=>[t.id,t])));
const chips=(t,z)=>`<div class="q tq">${Object.entries(t.q).map(([s,v])=>`<span class="m">${N[s]}</span>${v.map(i=>{const q=t.k+t.c+s+i;return `<button data-q="${q}" aria-pressed="${z.has(q)}" aria-label="${N[s]} question ${i} done" class="${z.has(q)?'d':''}">${i}</button>`}).join('')}`).join('')}</div>`;
const when=d=>d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
const saveBar=()=>known!=='yes'&&!X.me?'':`<div class="sb"><span id="sv"></span>${X.me?'<button class="a" data-save>Save</button>':`<a class="a" href="/account?next=${D.id}#signup">Save to an account</a>`}</div>`;
// One short push for today: the chapter closest to done, and the paper closest to its next zone.
const nudge=()=>{const a=analyse(D,X.S);if(!a.done)return'';
const{c,p}=nearest(a);
return `<div class="my nu">${c?`<p><b>${many(c.total-c.done,'question')} left</b> to finish ${c.t} (${c.s}).</p>`:''}${p?`<p>${p.name}: ${advice(p)}</p>`:'<p>You are in the Scoring zone in every paper. Keep revising the ★ questions.</p>'}<button class="a o" data-v="progress">See my progress</button></div>`};
// Streak and countdown. The language exams come first, so they show too once they are near.
const facts=()=>{const t=iso(),n=streak(X.S,t),e=analyse(D,X.S).papers.filter(p=>p.exam>=t).sort((a,b)=>a.exam<b.exam?-1:1)[0],l=D.exam.find(x=>x.d>=t&&/^EXAM: (Second|English)/.test(x.note)),L=[];
if(n)L.push(X.S.d[t]?n>1?`${n} days in a row`:'Streak started today':`${many(n,'day')} in a row. Tick one today to keep it`);
if(l&&between(t,l.d)<=14)L.push(inDays(between(t,l.d),l.note.slice(6).replace(/ Paper I+$/,'')));if(e)L.push(inDays(between(t,e.exam),e.name));
return L.length?`<div class="tgs">${L.map(x=>`<span class="tg">${x}</span>`).join('')}</div>`:''};
// Sunday check: five ticked questions, written again from memory. ck = {week, qs, res, end}.
let ck=null;const CK='aie-ck-'+id,ses={get(){try{return JSON.parse(sessionStorage.getItem(CK))}catch{return null}},set(v){try{v?sessionStorage.setItem(CK,JSON.stringify(v)):sessionStorage.removeItem(CK)}catch{}}};
const startCheck=()=>{const week=checkOpen(D,X.S,iso());if(!week)return;const z=doneQ(),o=ses.get();ck=o&&o.week===week&&o.who===(X.me?.id||'')&&o.qs.every(q=>z.has(q))?o:{week,who:X.me?.id||'',qs:checkQs(D,X.S,week,X.me?.id||''),res:[]};go('check')};
const answer=ok=>{ck.res.push(ok);if(ck.res.length<ck.qs.length){ses.set(ck);return}
ck.qs.forEach((q,i)=>{if(!ck.res[i]){if(doneQ().has(q))tickQ(q);X.S.s[q]=1}});X.S.c[ck.week]=ck.qs.length*10+ck.res.filter(Boolean).length;X.S.d[iso()]=1;ck.end=true;ses.set(null);X.save()};
const qName=q=>{const t=TQ[q],r=q.slice((t.k+t.c).length);return{s:D.subj[t.k].name,c:t.c,t:D.subj[t.k].ch[t.c].t,q:`${N[r[0]]} question ${r.slice(1)}`}};
const checkCard=()=>checkOpen(D,X.S,iso())?`<div class="my nu"><p><b>Your Sunday check is open.</b> Can you still write 5 of the questions you ticked?</p><button class="a" data-check>Start the check</button></div>`:'';
// The picture for WhatsApp status and Instagram, shown in the same box as the zone message.
let pic;const share=async name=>{const p=analyse(D,X.S).papers.find(p=>p.name===name);if(!p||!p.zone)return;const g=$('pop');g.innerHTML='<p>Making your picture…</p>';if(!g.open)g.showModal();
try{pic=await makeCard(p,ZONES[p.zone],D.title)}catch{g.innerHTML='<p>The picture could not be made. Check your internet and try again.</p><div class="rw"><button class="a" data-close>Close</button></div>';return}
const can=navigator.canShare?.({files:[pic.file]});
g.innerHTML=`<img class="cd" src="${pic.src}" alt="I reached the ${ZONES[p.zone]} in ${esc(p.name)}"><p class="m">Your name and number are not on it. ${can?'':'Press and hold the picture to save it, then post it.'}</p><div class="rw">${can?'<button class="a" data-send>Share</button>':''}<a class="a ${can?'o':''}" href="${pic.src}" download="my-zone.png">Save picture</a><button class="a o" data-close>Close</button></div>`};
// After a tick: a short note when a chapter is done, a bigger one when a paper moves up a zone or is finished.
let tt;const cheer=(a,b)=>{
const up=b.papers.find((p,i)=>p.zone>a.papers[i].zone||(p.done===p.total&&a.papers[i].done<p.total));
if(up){const end=up.done===up.total;$('pop').innerHTML=`<h2>${end?`Every ${up.name} question is done!`:`${ZONES[up.zone]} in ${up.name}!`}</h2><p>${X.me?esc(first(X.me))+', you have ':'You have '}practised about <b>${up.marks} of ${up.max} marks</b>.</p><p>${advice(up)}</p><div class="rw"><button class="a" data-close>Keep going</button>${up.zone?`<button class="a o" data-share="${esc(up.name)}">Share this</button>`:''}<button class="a o" data-close data-v="progress">See my progress</button></div>`;$('toast').className='';$('toast').textContent='';$('pop').showModal();return}
for(const s of Object.values(b.subjects)){const c=s.ch.find((c,i)=>c.done===c.total&&a.subjects[s.k].ch[i].done<c.total);if(c){const l=s.ch.filter(c=>c.done<c.total).length;$('toast').textContent=`Chapter done: ${c.t}. ${l?many(l,'chapter')+' left in '+s.name:s.name+' is complete'}.`;$('toast').className='on';clearTimeout(tt);tt=setTimeout(()=>{$('toast').className='';$('toast').textContent=''},5000);return}}};
const name=t=>t.h||t.t,task=t=>`<button class="t" role="checkbox" aria-checked="${!!X.S.t[t.id]}" data-t="${t.id}"><i>${X.S.t[t.id]?'✓':''}</i><span>${t.h?`<b>${t.h}</b>${t.s}`:t.t}</span><em>${t.m?t.m+' min':''}</em></button>`;
const late=()=>{const t=iso();return D.days.filter(x=>x.d<t).flatMap(x=>x.t.filter(k=>k.q&&!X.S.t[k.id]))};
const V={
today(){const z=doneQ(),x=all[cur],n=nowI(),before=iso()<all[0].d,l=cur===n?late():[],m=x.t.reduce((a,t)=>a+t.m,0);
return `${X.me?hi?greeting.html(hi,X.me,'<div class="rw" style="margin-bottom:0"><button class="a" data-hi>Start studying</button></div>'):`<p class="hl">Hello, <b>${esc(first(X.me))}</b></p>`:''}${cur===n?facts()+checkCard()+nudge():''}<div class="dh"><button data-g="-1" aria-label="Previous day" ${cur?'':'disabled'}>‹</button><div><h2>${x.n?'Day '+x.n:x.note}</h2><div class="m">${fmt(x.d)}${m?` · ${Math.floor(m/60)}h ${m%60}m`:''}</div></div><button data-g="1" aria-label="Next day" ${cur<all.length-1?'':'disabled'}>›</button></div>
${before&&cur===0?'<p class="nt">The plan starts on Saturday 26 December. Print your summary sheet and keep the four guides ready.</p>':x.n&&x.note?`<p class="nt">${x.note}</p>`:''}${x.t.map(t=>t.q?`<div class="tk">${task(t)}${chips(t,z)}</div>`:task(t)).join('')}
${done(x)===x.t.length?'<p class="nt">All done for this day. Well done!</p>':''}${cur!==n?'<div class="rw"><button class="a o" data-now>Go to today</button></div>':''}
${l.length?`<h3>Still to finish from earlier days (${l.length})</h3><p class="m">Do not add all of this to one day. Take one or two, and use Sunday for the rest.</p>${l.slice(0,6).map(task).join('')}`:''}${saveBar()}`},
plan(){const n=nowI(),P=D.phases;
return '<h2>The full plan</h2><p class="m">Gold means the whole day is done. Tap a day to open it.</p>'+[1,2,3,4].map(p=>`<h3>${P[p][0]}</h3><p class="m">${P[p][1]}</p><div class="g ${p===4?'x':''}">${all.map((x,i)=>x.p!==p?'':`<button data-d="${i}" class="${done(x)===x.t.length?'f':done(x)?'h':''} ${i===n?'n':''}">${x.n||x.note.replace('EXAM: ','Exam: ')}<small>${fmt(x.d,{day:'numeric',month:'short'})}</small></button>`).join('')}</div>`).join('')},
chapters(){const z=doneQ(),A=analyse(D,X.S);return `<h2>My chapters</h2><p class="m">Tap a question number when you have done it. New, Started, Half done and Done change by themselves.</p><div class="sg two" role="group" aria-label="What a tap does"><button data-star="0" aria-pressed="${!star}">✓ Mark done</button><button data-star="1" aria-pressed="${star}">★ Mark to revise</button></div><div class="rw"><button class="a ${only?'':'o'}" data-only aria-pressed="${only}">★ questions only (${Object.keys(X.S.s).length})</button></div>`+Object.entries(D.subj).map(([k,s])=>{const b=Object.entries(s.ch).map(([c,h])=>{const id=k+c,qs=Object.entries(h.q),x=A.subjects[k].ch.find(x=>x.c===c),dn=x.done,tot=x.total;let st=0;for(const[t,n]of qs)for(let i=1;i<=n;i++)if(X.S.s[id+t+i])st++;
if(only&&!st)return'';return `<details id="c${id}" data-c="${id}" ${open[id]||only?'open':''}><summary><span>${c}. ${h.t}</span><span class="m">${st?'★'+st+' · ':''}${dn}/${tot} <b class="cs ${dn?dn===tot?'f':'h':''}">${x.status}</b></span></summary>${qs.map(([t,n])=>{const l=Array.from({length:n},(_,i)=>i+1).filter(i=>!only||X.S.s[id+t+i]);return l.length?`<div class="m">${N[t]}</div><div class="q">${l.map(i=>{const q=id+t+i;return `<button data-${star?'s':'q'}="${q}" aria-pressed="${star?!!X.S.s[q]:z.has(q)}" aria-label="${N[t]} question ${i}${z.has(q)?', done':''}${X.S.s[q]?', starred':''}" class="${z.has(q)?'d':''} ${X.S.s[q]?'s':''}">${X.S.s[q]?'★':''}${i}</button>`}).join('')}</div>`:''}).join('')}</details>`}).join('');return b?`<h3>${s.name}</h3>${b}`:''}).join('')+saveBar()},
progress(){const a=analyse(D,X.S);return `<h2>${X.me?esc(first(X.me))+', your progress':'My progress'}</h2><p><b>${a.done}</b> of ${a.total} questions done, <b>${a.total-a.done}</b> to go.</p>${a.papers.map(p=>paperCard(p,{open,today:iso()})).join('')}<section class="pc"><h3>Sunday check</h3><p>Every Sunday, write 5 of your ticked questions again without looking. It shows what you really remember.</p>${checkOpen(D,X.S,iso())?'<div class="rw"><button class="a" data-check>Start the check</button></div>':`<p class="m">${X.S.c[checks(X.S).at(-1)?.week]&&new Date().getDay()===0?'This week’s check is done.':'It opens on Sunday, once you have ticked 5 questions.'}</p>`}${checks(X.S).map(k=>`<div class="cr"><span>${fmt(k.week,{day:'numeric',month:'long'})}</span><span class="m">${k.got} of ${k.of} remembered</span></div>`).join('')}</section><p class="m">Marks are an estimate from the questions you ticked and the usual paper pattern, not a promised score. Tick a question only when you can write its answer without looking.${X.me?' The institute can see this page too, so that we can help you.':''}</p>`},
check(){if(!ck)return '';if(ck.end){const g=ck.res.filter(Boolean).length,n=ck.qs.length;return `<h2>You remembered ${g} of ${n}</h2><p>${g===n?'Excellent. Your ticks are real, and you are ready to move ahead.':`Good that you checked. ${n-g===1?'1 question is':`${n-g} questions are`} unticked and marked ★, so you can learn ${n-g===1?'it':'them'} again.`}</p>${ck.qs.map((q,i)=>{const x=qName(q);return `<div class="cr"><span>${x.s}, ${x.t}<br><span class="m">${x.q}</span></span><span class="m">${ck.res[i]?'✓ Remembered':'★ Learn again'}</span></div>`}).join('')}<div class="rw"><button class="a" data-v="today">Back to today</button></div>`}
const i=ck.res.length,x=qName(ck.qs[i]);return `<h2>Sunday check</h2><p class="m">Question ${i+1} of ${ck.qs.length}</p><div class="my"><h3 style="margin:0">${x.q}</h3><p>${x.s}, chapter ${x.c}: ${x.t}</p><p><a href="/guides/year-${D.id.slice(-1)}-${x.s.toLowerCase().replace(' ','-')}.pdf" target="_blank" rel="noopener">Open the ${x.s} guide</a></p></div>
<ol class="st3"><li>Read only this question in the guide, then close it.</li><li>Write the full answer on paper, without looking.</li><li>Compare it with your notes, then answer honestly.</li></ol><div class="rw"><button class="a" data-ck="1">I wrote it myself</button><button class="a o" data-ck="0">I could not</button></div><p class="m">A question you could not write is unticked and marked ★. Nobody loses marks here: it only shows what to revise.</p>`},
save(){const l=X.me;return `<h2>Save and share</h2>${l?`<p>Your ticks are saved in your account, ${esc(l.name)}. Log in with ${esc(l.phone)} on any phone to see them.</p>${X.status==='offline'?'<p class="nt">No connection now. Your ticks are safe on this phone and will be sent later.</p>':''}`
:known!=='yes'?`<p>${known?'We could not check your login, because there is no connection. Your ticks are safe on this phone. If you are logged in, they will be sent later.':'Checking your login…'}</p>`
:`<p>${X.ok?'Your ticks are saved only on this phone. If you change your phone or clear the browser, they are lost.':'This browser is not saving your ticks.'} A free account keeps them safe.</p><div class="rw"><a class="a" href="/account?next=${D.id}#signup">Create free account</a><a class="a o" href="/account?next=${D.id}">Log in</a></div>`}
<h3>Send progress to your teacher</h3><div class="rw"><a class="a" href="https://wa.me/?text=${encodeURIComponent(txt())}" target="_blank" rel="noopener">Send on WhatsApp</a></div>
<h3>Print the plan</h3><p><a href="/guides/${D.id}-60-day-plan.pdf">Open the 60-day plan PDF</a></p>
<h3>Used our earlier tracker link?</h3><p>Open the old link, go to Save and copy the backup code. Paste it here to bring your ticks. It replaces the ticks on this page.</p><label for="rc">Backup code</label><textarea id="rc"></textarea><div class="rw"><button class="a o" data-restore>Bring my ticks</button></div><p id="msg" role="status"><b>${msg}</b></p>`}};
const txt=()=>{const A=analyse(D,X.S),q=A.done,i=nowI(),x=all[i];return `60-Day Plan, ${D.title}\n${x.n?'Day '+x.n:x.note} (${fmt(iso(),{day:'numeric',month:'short'})})\nQuestions done: ${q} of ${TOTAL}\nFull days done: ${D.days.filter(x=>done(x)===x.t.length).length} of 60\n★ to revise: ${Object.keys(X.S.s).length}\n\n${A.papers.map(p=>`${p.name}: about ${p.marks}/${p.max}, ${ZONES[p.zone]}`).join('\n')}`};
const status=()=>{$('ss').textContent=X.me?first(X.me)+' · '+({saved:'✓ Saved to your account',saving:'Saving…',offline:'Offline. Will save later'}[X.status]||''):{yes:'Ticks are on this phone only',no:'No connection. Ticks are safe on this phone'}[known]||'';const guest=known==='yes'&&!X.me;$('sl').textContent=guest?'Log in':'My account';$('sl').href=!guest?'/account':'/account?next='+D.id;const v=$('sv');if(v)v.textContent=!X.me?'Saved on this phone only':X.status==='saved'?`✓ All saved, ${when(X.savedAt)}`:X.status==='saving'?'Saving…':'No connection. Tap Save to try again'};
function draw(){const t=iso(),q=doneQ().size,due=D.days.filter(x=>x.d<t).flatMap(x=>x.t).reduce((a,k)=>a+cnt(k),0);
$('qn').innerHTML=`${q}<small> / ${TOTAL}</small>`;$('bf').style.width=q/TOTAL*100+'%';$('bm').style.left=`calc(${due/TOTAL*100}% - ${due?3:0}px)`;
$('pace').textContent=t<all[0].d?'questions done. The plan starts on 26 December':q>=TOTAL?'every question done':q>=due?'questions done. You are on time':`questions done. ${due-q} to catch up`;
document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===view));$('m').innerHTML=(known==='yes'&&!X.me&&view==='today'&&Object.keys(X.S.t).length?`<p class="nt" style="margin:0 0 16px">Do not lose your progress. <a href="/account?next=${D.id}#signup">Create a free account</a></p>`:'')+V[view]();status();if(view==='save')$('rc').value=draft}
const go=v=>{view=v;msg='';draw();scrollTo(0,0)};
document.addEventListener('toggle',e=>{const c=e.target.dataset?.c;if(c&&!only)open[c]=e.target.open},true);
document.addEventListener('input',e=>{if(e.target.id==='rc')draft=e.target.value});
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;let f='';
if('close'in d){$('pop').close();if(!d.v)return}
if('check'in d)return startCheck();
if(d.ck){answer(d.ck==='1');draw();scrollTo(0,0);return}
if(d.share)return share(d.share);
if('send'in d){navigator.share({files:[pic.file],text:`My 60-day study plan: ${link(D.id)}`}).catch(()=>{});return}
if('save'in d){b.disabled=true;await X.flush();b.disabled=false;return}
if(d.ch){open[d.ch]=true;only=false;go('chapters');$('c'+d.ch).scrollIntoView();scrollBy(0,-70);return}
if(d.v){if(d.v==='today')cur=nowI();return go(d.v)}
const was=d.t||d.q?analyse(D,X.S):null;
if(d.t){tickTask(byId[d.t]);if(X.S.t[d.t])X.S.d[iso()]=1;f=`[data-t="${d.t}"]`}
else if(d.q){tickQ(d.q);if(doneQ().has(d.q))X.S.d[iso()]=1;f=`[data-q="${d.q}"]`}
else if(d.star){star=d.star==='1';f=`[data-star="${d.star}"]`}
else if(d.s){X.S.s[d.s]?delete X.S.s[d.s]:X.S.s[d.s]=1;f=`[data-s="${d.s}"]`}
else if(d.g){cur+=+d.g;f=`[data-g="${d.g}"]`}else if('now'in d)cur=nowI();else if('hi'in d)hi=null;else if(d.d){cur=+d.d;return go('today')}else if('only'in d){only=!only;f='[data-only]'}
else if('restore'in d){try{const o=JSON.parse(atob(draft.trim()));if(o.v!==1)throw 0;X.S=clean(o);draft='';msg='Progress restored.'}catch(_){msg='That code is not complete. Copy the whole code and try again.'}}
if(d.t||d.s||d.q||'restore'in d)X.save();draw();if(f)document.querySelector(f)?.focus({preventScroll:true});if(was)cheer(was,analyse(D,X.S))});
let seen=iso();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&iso()!==seen){seen=iso();cur=nowI();draw()}});
cur=nowI();draw();
function redraw() { const y = scrollY, a = document.activeElement, k = a && ['t', 's', 'q', 'star', 'g', 'd', 'v'].find(k => a.dataset?.[k]);
  const f = k && `[data-${k}="${a.dataset[k]}"]`; draw(); scrollTo(0, y); if (f) document.querySelector(f)?.focus({ preventScroll: true }); }
async function check() {
  const r = await api('me');
  known = r.error && r.error !== 'setup' ? 'no' : 'yes';
  if (r.me) { hi = greeting.take(); X.login(r.me); } else redraw();
}
addEventListener('online', () => { if (known === 'no') check(); });
check();
