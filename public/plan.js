/* TachoGuard shift planner.
   Plans live in st.plan (one-off shifts), st.pat (weekly repeating patterns), st.plx (pattern days removed),
   st.pls (status of an occurrence: 'done' or 'skip'). Past days use what was actually logged. */
const PL={m:null,cache:null};
const pdt=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).getTime()};
const tmin=s=>{const[h,m]=String(s||'0:0').split(':').map(Number);return(h||0)*60+(m||0)};
const plId=()=>'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const dlong=t=>new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
const ordW=v=>(v||1)===1?'every week':v===2?'every other week':'every '+(['','','','third','fourth','fifth','sixth'][v]||v+'th')+' week';
/* a clock time on a day (day = its local midnight), right on the days the clocks change */
const plAt=(day,t)=>{const x=new Date(day),m=tmin(t);x.setHours(Math.floor(m/60),m%60,0,0);return x.getTime()};
const hmx=(t,base)=>hm(t)+(sod(t)>sod(base)?' (+1)':'');

function plOcc(from,to){const out=[],X=new Set(st.plx||[]),S=st.pls||{};
 (st.plan||[]).forEach(p=>{const s=plAt(pdt(p.d),p.s);let e=plAt(pdt(p.d),p.e);if(e<=s)e=plAt(nxd(pdt(p.d)),p.e);if(e>from&&s<to)out.push(Object.assign({},p,{S:s,E:e,oid:p.id,st:S[p.id]}))});
 (st.pat||[]).forEach(r=>{let d=Math.max(pdt(r.from),sod(from-864e5));const end=Math.min(to,r.to?nxd(pdt(r.to)):to);
  for(;d<end;d=nxd(d)){const wd=(new Date(d).getDay()+6)%7;if(!r.days.includes(wd))continue;if((r.ev||1)>1&&Math.round((wkS(d)-wkS(pdt(r.from)))/(7*864e5))%r.ev!==0)continue;const ds=ymd(d),oid=r.id+'|'+ds;if(X.has(oid))continue;
   const s=plAt(d,r.s);let e=plAt(d,r.e);if(e<=s)e=plAt(nxd(d),r.e);if(e>from&&s<to)out.push({id:oid,pat:r.id,d:ds,j:r.j,s:r.s,e:r.e,br:r.br,bp:r.bp,dr:r.dr,rv:r.rv,pd:r.pd,pr:r.pr,pv:r.pv,S:s,E:e,oid,st:S[oid]})}});
 /* rotas: several different weeks that roll round. from is the Monday of week 1 */
 (st.rota||[]).forEach(r=>{const W=(r.weeks||[]).length;if(!W)return;const f=pdt(r.from);let d=Math.max(f,r.on?pdt(r.on):Math.max(f,pdt(PL_ROTA0)),sod(from-864e5));const end=Math.min(to,r.to?nxd(pdt(r.to)):to);
  for(;d<end;d=nxd(d)){const wi=((Math.round((wkS(d)-wkS(f))/(7*864e5))%W)+W)%W,wd=(new Date(d).getDay()+6)%7;if(!r.weeks[wi].includes(wd))continue;const ds=ymd(d),oid=r.id+'|'+ds;if(X.has(oid))continue;
   const s=plAt(d,r.s);let e=plAt(d,r.e);if(e<=s)e=plAt(nxd(d),r.e);if(e>from&&s<to)out.push({id:oid,pat:r.id,rot:1,wk:wi+1,d:ds,j:r.j,s:r.s,e:r.e,br:r.br,bp:r.bp,dr:r.dr,rv:r.rv,S:s,E:e,oid,st:S[oid]})}});
 return out.sort((a,b)=>a.S-b.S)}

/* Spans: logged activity (not rest) plus planned shifts that have not happened yet. */
function plSpans(extra,skipId){const n=Date.now(),sp=[];
 /* the checks only look back to the start of the working time period and the fortnight before this week, so older logs are left out (much faster with a year of records) */
 const cut=Math.min(refMinS(n),wkS(n)-21*864e5);
 all().forEach(x=>{if(x.t==='r'||x.e<cut)return;sp.push({s:x.s,e:Math.min(x.e,n),w:x.t==='p'?0:x.e-x.s,dv:x.t==='d'?Math.min(x.e,n)-x.s:0,tc:x.t==='d'||onCard(x),log:1,mm:x.mm?1:0})});
 const lastLog=sp.length?Math.max(...sp.map(x=>x.e)):0;
 const logs=sp.slice();
 const working=!!st.active&&st.act!=='r';
 plOcc(n-14*864e5,n+400*864e5).forEach(o=>{if(o.oid===skipId||o.st==='skip')return;
  /* the shift you are working now: it is marked done once it starts, but the rest of it is still to come, so keep its planned end */
  if(o.st==='done'){if(working&&o.S<n&&o.E>n){const j=jobC(o.j),tc=j.tc!==false,w=Math.max(0,o.E-n-(o.br||0)*M);sp.push({s:n,e:o.E,w,dv:tc?Math.min(w,(o.dr||0)*H):0,tc,br:o.br||0,id:o.oid,o,mm:typeof mmOn==='function'&&mmOn()?1:0})}return}
  /* a planned shift that has finished with nothing logged and no answer yet counts as worked until you say what happened (back
     14 days, as far as the reminders go), so a day is never half counted: Today lists them all */
  if(o.E<=n){if(logs.some(x=>x.e>o.S-H&&x.s<o.E+H))return;const j=jobC(o.j),tc=j.tc!==false,w=Math.max(0,o.E-o.S-(o.br||0)*M);sp.push({s:o.S,e:o.E,w,dv:tc?Math.min(w,(o.dr||0)*H):0,tc,br:o.br||0,id:o.oid,o,past:1});return}
  /* a planned shift that has started with nothing logged for it (you log at the end of the day) counts from its planned start,
     so the rests and limits around it are not made to look longer than they are */
  const unlogged=o.S<n&&!st.active&&lastLog<o.S-H,s=unlogged?o.S:Math.max(o.S,o.S<n?Math.max(n,lastLog):o.S);if(o.E<=s)return;const j=jobC(o.j),tc=j.tc!==false,w=Math.max(0,o.E-s-(o.br||0)*M);
  sp.push({s,e:o.E,w,dv:tc?Math.min(w,(o.dr||0)*H):0,tc,br:o.br||0,id:o.oid,o})});
 if(extra)sp.push(extra);
 return sp.sort((a,b)=>a.s-b.s)}

/* The weekly rest that matters for day d: the last one to end before the day (from your log, then the plan's time off, picked
   the way plComp does) and when the next one must start, or the weekly rest the day falls in. */
function plWkAt(d,sp,OFF){const I=typeof wrInfo==='function'?wrInfo():null;if(!I||I.anc===null||!I.lastEnd)return null;let le=I.lastEnd;
 const lastE=sp.length?Math.max(...sp.map(x=>x.e)):0,B=OFF.filter(b=>b.s>=le-6e4).map(b=>b.open?Object.assign({},b,{e:Infinity,len:Infinity}):b);
 if(!B.some(b=>b.open)&&lastE>le)B.push({s:lastE,e:Infinity,len:Infinity,full:true,open:1});
 for(let i=0;i<B.length;i++){const b=B[i];if(b.s>=d)break;const by=le+144*H;
  if(!b.full&&!b.open&&B.slice(i+1).some(h=>h.s<=by))continue;
  if(b.open&&d<by)return{le,due:by,since:b.s};
  if(b.e<=d){le=b.e;continue}return{in:b,le}}
 return{le,due:le+144*H}}
const plWkTxt=W=>{const t=x=>dlong(x)+' '+hm(x);if(!W)return '';
 if(W.in){const b=W.in;return b.e===Infinity?`<div class="note" style="margin-top:6px">🛏 You are on your weekly rest from ${t(b.s)}, with nothing planned after. If you work this day, it ends when you start, and the next one must start within 6 days.</div>`
  :`<div class="note" style="margin-top:6px">🛏 Your weekly rest runs from ${t(b.s)} to ${t(b.e)} (${fmt(b.e-b.s).replace(/ 00m$/,'')}). The next one must start by <b>${t(b.e+144*H)}</b>.</div>`}
 return W.due<Date.now()?'':`<div class="note" style="margin-top:6px">🛏 Weekly rest must start by <b>${t(W.due)}</b>, 6 days after your last one ended (${t(W.le)}).</div>`};
/* Rule check over the whole timeline. Returns {issues: Map spanKey -> [{lv,t}]} for planned spans. */
function plCheck(sp){const I=new Map(),RI=new Map(),add=(x,lv,t)=>{if(x.log)return;const k=x.id||'x';if(!I.has(k))I.set(k,[]);const L=I.get(k);if(!L.some(y=>y.t===t))L.push({lv,t})};
 if(!sp.length)return I;
 /* group into shifts: a gap of 9h or more ends a shift */
 const SH=[];sp.forEach((x,i)=>{if(!i||x.s-sp[i-1].e>=9*H)SH.push({s:x.s,e:x.e,w:0,dv:0,sp:[],gap:i?x.s-sp[i-1].e:Infinity});const c=SH[SH.length-1];c.e=Math.max(c.e,x.e);c.w+=x.w;c.dv+=x.dv;c.sp.push(x)});
 /* weekly rest anchor */
 const WI=typeof wrInfo==='function'?wrInfo():null;let lastWE=WI&&WI.anc!==null&&WI.lastEnd?WI.lastEnd:null,prevRed=WI&&WI.anc!==null?!!WI.full45:false,redD=0;
 if(lastWE===null)lastWE=SH[0].s;
 SH.forEach((c,ci)=>{const pl=c.sp.filter(x=>!x.log),first=c.sp[0],ri={red0:redD,wk:false};
  /* rest before this shift */
  /* a 24 to 45 hour rest only has to be the weekly rest when no other rest of 24 hours or more starts in time after it: the later one can be counted instead (and a full one always wins) */
  const regAhead=dl=>{for(let k=ci+1;k<SH.length;k++){const gs2=SH[k].s-SH[k].gap;if(gs2>dl)return false;if(SH[k].gap>=24*H)return true}return SH[SH.length-1].e<=dl};
  if(ci&&c.gap>=24*H&&!(c.gap<45*H&&regAhead(lastWE+144*H))){const len=c.gap,gs=c.s-len;
   if(gs>lastWE+144*H)c.sp.forEach(x=>add(x,'r','Your weekly rest had to start by '+dlong(lastWE+144*H)+' '+hm(lastWE+144*H)+' (6 days after the last one), but it starts later.'));
   if(len<45*H){if(prevRed)add(first,'r','The rest before this shift is only '+fmt(len)+'. After a reduced weekly rest, the next one must be a full 45 hours.');
    else add(first,'a','The rest before this shift ('+fmt(len)+') is a reduced weekly rest. You must pay back '+fmt(45*H-len)+' by the end of '+dlong(add7(wkS(gs),4)-6e4)+'.');
    prevRed=true}else prevRed=false;
   lastWE=c.s;redD=0;ri.wk=true;ri.red0=0}
  else if(ci&&c.gap<11*H&&!(c.gap>=9*H&&SH[ci-1].sp.some((x,k,a)=>k&&x.s-a[k-1].e>=3*H))){redD++;add(first,redD>3?'r':'a',redD>3?'This is your '+redD+'th reduced daily rest ('+fmt(c.gap)+') since your weekly rest. Only 3 are allowed.':'Only '+fmt(c.gap)+' rest before this shift: a reduced daily rest ('+redD+' of 3 since your weekly rest).')}
  /* how many reduced daily rests are used before and after this shift, for the Rest before line in the Plan */
  if(ci&&first.id&&!first.log)RI.set(first.id,Object.assign(ri,{red:redD}));
  /* 6 day rule: work running past the weekly rest deadline */
  if(c.e>lastWE+144*H)c.sp.forEach(x=>{if(x.e>lastWE+144*H)add(x,'r','Your weekly rest must start by '+dlong(lastWE+144*H)+' '+hm(lastWE+144*H)+' (6 days after your last one). This shift runs past it.')});
  /* daily rest inside 24h of shift start */
  const len=c.e-c.s,mm=c.sp.some(x=>x.mm);if(mm){if(len>21*H)pl.forEach(x=>add(x,'r','This shift spreads over '+fmt(len)+' from '+hm(c.s)+'. With two drivers you need a 9 hour rest within 30 hours, so a shift can spread over 21 hours at most.'));else if(len>19*H)pl.forEach(x=>add(x,'a','This shift spreads over '+fmt(len)+'. With two drivers that only leaves room for a 9 hour daily rest, which counts as a reduced one.'))}
  else if(len>15*H)pl.forEach(x=>add(x,'r','This shift spreads over '+fmt(len)+' from '+hm(c.s)+'. You need at least a 9 hour rest within 24 hours, so a shift can spread over 15 hours at most.'));
  else if(len>13*H)pl.forEach(x=>add(x,'a','This shift spreads over '+fmt(len)+'. That only leaves room for a reduced 9 hour daily rest.'));
  /* night work: any work between 00:00 and 04:00 limits work to 10h */
  const night=c.sp.some(x=>{for(let d=sod(x.s);d<x.e;d=nxd(d)){if(x.s<plAt(d,'04:00')&&x.e>d)return true}return false});
  /* the 10 hours count in each 24 hours from the start of this shift, so a second shift inside those 24 hours adds to it */
  const w24=night?sp.reduce((q,x)=>q+x.w*Math.max(0,Math.min(x.e,c.s+24*H)-Math.max(x.s,c.s))/((x.e-x.s)||1),0):0;
  if(night&&w24>10*H)pl.forEach(x=>add(x,'r','Part of this shift is between 00:00 and 04:00, so working time is limited to 10 hours in 24 hours (this has '+fmt(w24)+'). Only a workforce or collective agreement can extend it.'));
  else if(night)pl.forEach(x=>add(x,'i','Night work (00:00 to 04:00): working time is limited to 10 hours in 24 hours.'));
  /* working time breaks */
  pl.forEach(x=>{if(x.tc&&x.dv>9*H&&x.br<90)add(x,'a','Over 9 hours of driving needs two driving breaks: 45 minutes after each 4h 30m, so at least 90 minutes in all. You have '+(x.br||0)+' min planned.');else if(x.tc&&x.dv>=270*M&&x.br<45)add(x,'a','4h 30m or more of driving needs at least 45 minutes of breaks (one 45, or 15 then 30). You have '+(x.br||0)+' min planned.');else if(x.w>9*H&&x.br<45)add(x,'a','Over 9 hours of work needs at least 45 minutes of breaks in total (you have '+(x.br||0)+' min planned).');else if(x.w>6*H&&x.br<30)add(x,'a','Over 6 hours of work needs at least a 30 minute break (you have '+(x.br||0)+' min planned).')});
  /* driving per shift */
  if(c.dv>10*H)pl.forEach(x=>add(x,'r','Driving of '+fmt(c.dv)+' is over the 10 hour daily maximum.'));
  else if(c.dv>9*H)pl.forEach(x=>add(x,'a','Driving over 9 hours uses one of your two 10 hour days this week.'));
  /* the driving break advice is shown with each planned shift (plBrk) */
  c.ext=c.dv>9*H});
 /* weekly totals: working time 60h, driving 56h, fortnight 90h, 10h days */
 const W={};const wk=(t)=>wkS(t);sp.forEach(x=>{let a=x.s;while(a<x.e){const w0=wk(a),w1=nwk(w0),b=Math.min(x.e,w1),f=(b-a)/(x.e-x.s||1);const o=W[w0]=W[w0]||{w:0,d:0,sp:[],ext:0};o.w+=x.w*f;o.d+=x.dv*f;o.sp.push(x);a=b}});
 SH.forEach(c=>{if(c.ext){const o=W[wk(c.s)];if(o)o.ext++}});
 Object.keys(W).map(Number).sort((a,b)=>a-b).forEach(k=>{const o=W[k],pr=W[k-7*864e5]||W[wkS(k-3*864e5)];
  if(o.w>60*H)o.sp.forEach(x=>add(x,'r','Working time in the week of '+dlong(k)+' would be '+fmt(o.w)+', over the 60 hour weekly maximum.'));
  if(o.d>56*H)o.sp.forEach(x=>add(x,'r','Driving in the week of '+dlong(k)+' would be '+fmt(o.d)+', over 56 hours.'));
  if(pr&&o.d+pr.d>90*H)o.sp.forEach(x=>add(x,'r','Driving over this week and last would be '+fmt(o.d+pr.d)+', over the 90 hour fortnight limit.'));
  if(o.ext>2)o.sp.forEach(x=>{if(x.dv>9*H)add(x,'r','More than two 10 hour driving days in the week of '+dlong(k)+'.')})});
 /* 48h average over each company's reference period, with planned hours. All your hours count in every period. */
 const RG=refGroups();RG.forEach(g=>{const per={},who=RG.length>1&&g.names.length?' ('+g.names.map(esc).join(', ')+')':'';sp.forEach(x=>{if(x.log)return;const P=refP(x.s,g.rp),k=P.s;(per[k]=per[k]||{P,sp:[]}).sp.push(x)});
 Object.values(per).forEach(({P,sp:ps})=>{let tot=0;sp.forEach(x=>{tot+=x.w*Math.max(0,Math.min(x.e,P.e)-Math.max(x.s,P.s))/((x.e-x.s)||1)});
  const b=st.rpb&&st.rpb.p===P.s?st.rpb:null;if(b){const span=Math.max(0,(b.to-P.s)/(7*864e5)),lw=Math.min(span,(b.lv||0)/5);tot+=(b.avg||0)*H*Math.max(0,span-lw)+lvH(b.lv||0)}tot+=lvIn(b?Math.max(P.s,b.to):P.s,P.e);
  const C=Math.max(1,Math.round((P.e-P.s)/(7*864e5)));if(tot>48*H*C)ps.forEach(x=>add(x,'a','With your planned shifts, the average for the period '+dlong(P.s)+' to '+dlong(P.e-864e5)+who+' would be '+fmt(tot/C)+' a week, over 48 hours.'))})});
 I.rest=RI;return I}

const LVO={r:3,a:2,i:1},worst=L=>(L||[]).reduce((m,x)=>Math.max(m,LVO[x.lv]||0),0);

/* What could you work on a free day? */
function plFree(d,base,baseI){const n=Date.now(),D0=Math.max(d,n),D1=nxd(d);if(D1<=n)return null;
 const prev=base.filter(x=>x.s<D1).reduce((m,x)=>Math.max(m,x.e),0),nxt=base.filter(x=>x.s>=Math.max(D0,prev)).reduce((m,x)=>Math.min(m,x.s),Infinity);
 if(base.some(x=>x.s<D1&&x.e>D0))return null;
 const ea=Math.max(D0,prev?prev+11*H:D0),laR=nxt===Infinity?Infinity:nxt-11*H,la=Math.min(laR,ea+15*H);
 /* starting earlier with a reduced 9 hour daily rest (3 allowed between weekly rests): when, and how many are left by then */
 let red=null;if(prev&&prev+11*H>D0&&prev+9*H<D1){const e9=Math.max(D0,prev+9*H);if(e9<prev+11*H){const hyp={s:e9,e:e9+8*H,w:8*H,dv:0,tc:true,br:30,id:'hyp9'},I9=plCheck(base.concat([hyp]).sort((x,y)=>x.s-y.s)),ri=I9.rest&&I9.rest.get('hyp9');red={e9,left:Math.max(0,3-(ri?ri.red0:0))}}}
 if(ea>=D1)return{lv:3,ea,la,red,txt:'No start time today leaves an 11 hour rest after your last shift.'+(red&&red.left?` </div><div class="rrl">With a reduced 9 hour rest you could start at <b>${plHm(red.e9)}</b> · ${red.left} of 3 left since your weekly rest`:''),R:[]};
 const win=Math.min(la,D1+15*H)-ea;if(win<4*H)return{lv:3,ea,la,txt:win>0?'Only '+fmt(win)+' between the rests you need around your other shifts.':'No room between the rests you need around your other shifts.',R:[]};
 const s0=ea<plAt(d,'04:00')&&la-(plAt(d,'04:00'))>=8*H?plAt(d,'04:00'):ea,tj=jobs().find(j=>j.tc!==false)||jobs()[0];
 const test=(a,e)=>{const tc=tj.tc!==false,bm=e-a>9*H||tc&&e-a>5*H?45:30,w=e-a-bm*M,hyp={s:a,e,w,dv:tc?Math.min(w,9*H):0,tc,br:bm,id:'hyp'};
  const I=plCheck(base.concat([hyp]).sort((x,y)=>x.s-y.s)),R=[];
  I.forEach((L,k)=>{L.forEach(x=>{if(x.lv==='i')return;if(k==='hyp')R.push(x);else if(!(baseI.get(k)||[]).some(y=>y.t===x.t)){const o=base.find(z=>z.id===k);R.push({lv:x.lv,t:'It would affect your '+(o&&o.o?esc(jobC(o.o.j).n)+' shift on '+dlong(o.s):'next shift')+': '+x.t})}})});
  return{s0:a,e0:e,R,lv:Math.max(1,worst(R))}};
 /* A day is only marked unavailable if no sensible shift fits. Try the longest (up to 12h) first, then shorter ones and one that finishes by midnight, so a long test shift running into the night does not make the whole day look closed. */
 const full=test(s0,Math.min(s0+12*H,la));if(full.lv===1)return{lv:1,ea,red,la:laR,s0,e0:full.e0,R:full.R,txt:''};
 const C=[];[10,8,6,4].forEach(h=>{const e=Math.min(s0+h*H,la);if(e-s0>=4*H)C.push([s0,e])});if(D1-s0>=4*H&&D1<full.e0)C.push([s0,Math.min(D1,la)]);
 let best=full;for(const [a,e] of C){const r=test(a,e);if(r.lv<best.lv||(r.lv===best.lv&&r.e0-r.s0>best.e0-best.s0&&best!==full))best=r;if(best.lv===1)break}
 if(best===full){if(full.lv===3&&C.length){const sh=C.reduce((m,c)=>c[1]-c[0]<m[1]-m[0]?c:m),r=test(sh[0],sh[1]);if(r.lv===3)return{lv:3,ea,red,la:laR,s0:r.s0,e0:r.e0,R:r.R,txt:'Working this day breaks a rule, even a short '+fmt(r.e0-r.s0).replace(/ 00m$/,'')+' shift ('+plHm(r.s0)+' to '+hmx(r.e0,d)+'):',cut:1}}
  return{lv:best.lv,ea,red,la:laR,s0:best.s0,e0:best.e0,R:best.R,txt:''}}
 /* Work out the real latest finish for a shift starting at s0 (to 5 minutes), and say why it stops there in plain words */
 let lo=best.e0,hi=full.e0,bad=full;while(hi-lo>5*M){const mid=lo+Math.round((hi-lo)/10/M)*5*M,r=test(s0,mid);if(r.lv<=best.lv)lo=mid;else{hi=mid;bad=r}}
 const okR=lo===best.e0?best:test(s0,lo),why=bad.R.filter(x=>(LVO[x.lv]||0)>(best.lv>1?best.lv:1)).map(x=>x.t),br=lo-s0>9*H||tj.tc!==false&&lo-s0>5*H?45:30;
 const night=why.some(t=>/00:00 and 04:00/.test(t)),lim=`Starting at ${plHm(s0)}, you can work until <b>${hmx(lo,d)}</b> at the latest (${fmt(lo-s0-br*M).replace(/ 00m$/,'')} of work plus a ${br} minute break).`;
 const txt=lim+' '+(night?'Working after midnight counts as night work, and on a shift with night work your working time is limited to 10 hours.':'Working any longer would break this rule: '+why[0]);
 return{lv:okR.lv,ea,red,la:laR,s0,e0:lo,R:okR.R,txt,cut:1}}

/* Where your NEXT weekly rest can start, from what you have logged plus your plan: the first gap that is long enough for a full 45h rest, and
   the first gap long enough for a reduced 24h rest. Only gaps between one activity and the next count (the time before your first shift since
   your last rest is that rest, not a new one). Nothing after that is shown, because it changes as shifts are added. */
const plHm=t=>hm(t).slice(0,5);
/* Time off of 24 hours or more between your shifts, logged and planned. These are drawn on the calendar as your weekly rests:
   full (45 hours or more) in green, reduced (24 to 45 hours) in amber. Resting now with nothing planned: drawn up to now. */
function plOffs(sp){const n=Date.now(),L=sp.slice().sort((a,b)=>a.s-b.s),O=[];let cur=null;
 L.forEach(x=>{if(cur!==null&&x.s-cur>=24*H&&!(st.active&&Math.abs(cur-n)<=6e4))O.push({s:cur,e:x.s,len:x.s-cur,full:x.s-cur>=45*H});cur=cur===null?x.e:Math.max(cur,x.e)});
 if(cur!==null&&!st.active&&n-cur>=24*H)O.push({s:cur,e:n,len:n-cur,full:n-cur>=45*H,open:1});
 return O}
const plHrs=t=>t>=7*864e5?Math.round(t/864e5)+' days':Math.round(t/H)+' hours';
/* Reduced weekly rests and where your plan makes them up. Each reduced weekly rest (24 to 45 hours) owes the hours up to 45,
   taken in one block attached to another rest of 9 hours or more, by the end of the third week after the week it was in.
   The owed ones you have logged (wrInfo) and the reduced ones in your plan are matched, oldest first, to the first gap in the
   plan long enough to carry them: a weekly rest that is that much longer than it needs to be, or a daily rest of 9 hours plus. */
function plComp(sp,OFF){const n=Date.now(),I=typeof wrInfo==='function'?wrInfo():null,L=sp.slice().sort((a,b)=>a.s-b.s),G=[];let cur=null;
 L.forEach(x=>{if(cur!==null&&x.s>cur)G.push({s:cur,e:x.s,len:x.s-cur});cur=cur===null?x.e:Math.max(cur,x.e)});
 if(cur!==null)G.push({s:cur,e:Infinity,len:Infinity,open:1});
 const O=[];((I&&I.C)||[]).forEach(c=>O.push({s:c.r.s,e:c.r.e,len:c.r.len,owed:c.owed,dl:c.dl,log:1}));
 /* which time off in the plan has to be a weekly rest: one has to start within 6 days of the last one ending, and a rest of
    24 to 45 hours is only a reduced weekly rest if no full one starts in time after it (otherwise it is just a long daily rest) */
 let le=I&&I.anc!==null?I.lastEnd:null;const lastE=L.length?Math.max(...L.map(x=>x.e)):0,B=OFF.filter(b=>le===null||b.s>=le-6e4).concat(lastE>n&&!OFF.some(b=>b.open)?[{s:lastE,e:Infinity,len:Infinity,full:true,open:1}]:[]),WR=[];/* after your last planned shift you are taken to be off, as the rule check does */
 B.forEach((b,i)=>{if(le!==null&&b.s<le-6e4)return;const by=(le===null?b.s:le)+144*H;
  if(!b.full&&!b.open&&B.slice(i+1).some(h=>h.s<=by))return;le=b.e;WR.push(b);
  /* a rest that ended with a logged shift is the log's to judge (wrInfo, already in O); one that ended with a planned shift is the plan's */
  const endLog=b.e<=n&&L.some(x=>x.log&&Math.abs(x.s-b.e)<6e4);
  if(b.full||b.open||endLog||O.some(o=>Math.abs(o.e-b.e)<H))return;O.push({s:b.s,e:b.e,len:b.len,owed:45*H-b.len,dl:add7(wkS(b.s),4)})});
 O.sort((a,b)=>a.e-b.e);
 /* a rest of 24 hours or more counts as a weekly rest, so it has to be a full 45 hours plus what is owed; a shorter one is a
    daily rest of 9 hours plus what is owed. One long rest can carry more than one lot (g.x is what it already carries). */
 const base=g=>g.len>=24*H||g.len===Infinity?45*H:9*H,room=g=>g.len===Infinity?Infinity:g.len-base(g)-(g.x||0);
 O.forEach(o=>{const ok=g=>g.s>=o.e-6e4&&g.e>n&&g.s<o.dl,g=G.find(g=>ok(g)&&room(g)>=o.owed&&g.s+base(g)+(g.x||0)+o.owed<=o.dl+6e4);
  if(g){o.pay=g;o.at=g.s+base(g)+(g.x||0);g.x=(g.x||0)+o.owed}
  else{/* the rest that would need the fewest extra hours */const c=G.filter(g=>ok(g)&&g.len>=9*H).map(g=>({g,more:o.owed-room(g)})).sort((a,b)=>a.more-b.more)[0];o.near=c||null}});
 O.wr=WR;O.from=I&&I.anc!==null?I.lastEnd:null;return O}
const plCompTxt=(o,short)=>{const f=fmt(o.owed).replace(/ 00m$/,''),by=new Date(o.dl-6e4).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
 if(o.pay)return short?`↺ ${f} owed: made up from ${dmy(o.pay.s)}`:`You owe ${f}. Your rest from ${dmy(o.pay.s)} makes it up, in time for the ${by} deadline.`;
 return short?`↺ ${f} owed: not made up by ${by}`:`You owe ${f}, to make up by the end of ${by}. No rest in your plan is long enough for it yet`+(o.near?`: the rest from ${dmy(o.near.g.s)} would need ${fmt(o.near.more).replace(/ 00m$/,'')} more.`:'.')};

/* Your next weekly rest, from the calendar's time off: the 6 days count from the end of the rest you are on now (or your last
   weekly rest), and after a reduced one the next has to be a full 45 hours. f is the first time off in your plan that is long enough. */
function plNext(sp,OFF){const n=Date.now(),I=typeof wrInfo==='function'?wrInfo():null;if(!I||I.anc===null)return null;
 /* while you are working you are not on a rest, even if nothing after now is planned yet */
 let now=st.active&&st.act!=='r'?null:OFF.find(b=>b.s<=n&&(b.e>n||b.open))||null;if(now&&now.open)return{now};
 const lastE=sp.reduce((m,x)=>Math.max(m,x.e),0),working=!!st.active&&st.act!=='r',
  /* the time off after the last shift (logged or planned) has no end yet: it counts from that shift's end, even if that is already
     past and the rest is not 24 hours old yet (while you are working, only once a planned shift is still to come) */
  tail=lastE>n||(!working&&lastE)?[{s:lastE,e:Infinity,len:Infinity,full:true,open:1}]:[];
 /* time off now of 24 to 45 hours only has to be your weekly rest if no full one in your plan starts in time after it; otherwise
    it is a long daily rest, nothing is owed, and the 6 days still count from your last weekly rest (as the rule check does) */
 let longRest=false;if(now&&!now.full&&I.lastEnd+144*H>n&&OFF.concat(tail).some(b=>b.s>=now.e&&b.s<=I.lastEnd+144*H)){longRest=true}
 let ls=now&&!longRest?now.e:I.lastEnd,full45=now&&!longRest?!now.full:!!I.full45,due,need,f,short,C;
 /* a weekly rest in the plan that has already ended (before a planned shift not logged yet) is your last one, so look past it */
 for(let k=0;k<8;k++){due=ls+144*H;need=(full45?45:24)*H;C=OFF.filter(b=>!b.open&&b.s>=ls&&b!==now).concat(lastE>=ls?tail:[]).sort((a,b)=>a.s-b.s);
  /* a full weekly rest in time is used first; if there is none, the last rest long enough that starts in time, so a shorter one before it is just a long daily rest */
  const ok=C.filter(b=>b.s<=due&&b.len>=need);f=C.find(b=>b.s<=due&&b.full)||ok[ok.length-1]||null;short=f?null:C.filter(b=>b.s<=due&&b.len>=24*H).pop()||null;
  if(f&&!f.open&&f.e<=n){ls=f.e;full45=!f.full;continue}break}
 return{now,longRest,ls,due,full45,f,short,miss:!f}}
/* The summary above the calendar, in plain sentences */
function plSummary(NX){if(!NX)return '';const n=Date.now(),now=NX.now,L=[];
 if(now)L.push(`<div>🛏 <b>You are resting</b>, since ${dmy(now.s)}. `+(now.open?`Nothing is planned yet. So far that is ${plHrs(now.len)}${now.full?', long enough for a full weekly rest.':'.'}`:`You are back at work ${dmy(now.e)}, so that is ${plHrs(now.len)} off: `+(now.full?'a full weekly rest.':NX.longRest?'a long daily rest. A later rest in your plan can be your weekly rest, so nothing is owed.':`a reduced weekly rest, as a full one is 45 hours. You owe ${fmt(45*H-now.len).replace(/ 00m$/,'')}, to make up within 3 weeks.`))+`</div>`);
 if(NX.ls){const f=NX.f,sh=NX.short,top=now?'margin-top:6px':'';
  if(f)L.push(`<div style="${top}">✓ <b>Next weekly rest:</b> your plan has you off from ${dmy(f.s)}${f.open?', with nothing planned after that':` until ${dmy(f.e)} (${plHrs(f.len)})`}. `+(f.full?'That is a full weekly rest.':`That is under 45 hours, so it is a reduced weekly rest and you would owe ${plHrs(45*H-f.len)}.`)+`</div>`);
  else if(sh)L.push(`<div class="bad" style="${top}">⚠ <b>Next weekly rest:</b> after a reduced one it has to be a full 45 hours, but your plan only has ${plHrs(sh.len)} off from ${dmy(sh.s)}. Move or remove a shift so you get 45 hours off by ${dmy(NX.due)}.</div>`);
  else if(NX.due>n)L.push(`<div class="bad" style="${top}">⚠ <b>Weekly rest needed:</b> it must start by ${dmy(NX.due)}, 6 days after ${now&&!NX.longRest?'you go back to work':'your last weekly rest ended'}, but your plan does not leave ${NX.full45?'45':'24'} hours off before then. Move or remove a shift.</div>`);
  else L.push(`<div class="bad" style="${top}">⚠ <b>Weekly rest overdue:</b> it had to start by ${dmy(NX.due)}. Take your weekly rest now.</div>`)}
 return L.length?`<div class="bx note" style="margin:0 0 10px;color:var(--tx)">${L.join('')}</div>`:''}
/* What a day's time off means, in the day pop-up */
function plOffNote(d,OFF,NX,CP){let t='';CP=CP||[];OFF.filter(b=>b.s<nxd(d)&&b.e>d).forEach(b=>{const cp=CP.find(c=>Math.abs(c.e-b.e)<H),daily=!b.full&&!b.open&&CP.wr&&b.e>Date.now()&&!CP.wr.includes(b)&&!cp;
  if(daily){t+=`<div class="bx" style="margin-top:8px;border-left:4px solid var(--ok)"><div class="lbl">Long Rest</div><div class="note">Off from ${dmy(b.s)} until ${dmy(b.e)}: ${plHrs(b.len)}. It does not have to count as a weekly rest, because a later rest in your plan starts in time and can count as your weekly rest instead, so nothing is owed for this one.</div></div>`;return}
  t+=`<div class="bx" style="margin-top:8px;border-left:4px solid var(--${b.full?'ok':'warn'})"><div class="lbl">${b.full?'Weekly Rest':'Reduced Weekly Rest'}</div><div class="note">`+(b.open?`Off since ${dmy(b.s)}, with nothing planned yet: ${plHrs(b.len)} so far.`:`Off from ${dmy(b.s)} until ${dmy(b.e)}: ${plHrs(b.len)}.`)+' '+(b.full?'That is long enough for a full weekly rest (45 hours or more).':`A full weekly rest is 45 hours, so this is a reduced one (allowed, as it is at least 24 hours).`+(cp?' '+plCompTxt(cp):` You owe the ${fmt(45*H-b.len).replace(/ 00m$/,'')} it is short by, made up in one go within 3 weeks.`)+(()=>{/* why this rest has to be the weekly one: measured from the weekly rest before it, not from this one */const I=typeof wrInfo==='function'?wrInfo():null,le=I&&I.anc!==null&&I.lastEnd&&I.lastEnd<b.s?I.lastEnd:null,due=le?le+144*H:0;return le&&b.s<=due&&b.e>Date.now()?`<br><b>Why this one:</b> your weekly rest must start by ${dmy(due)} (6 days after your last one ended), and this is the only break of 24 hours or more in your plan before then. To owe nothing, make it 45 hours.`:''})())+`</div></div>`});
 CP.filter(c=>c.pay&&c.pay.s<nxd(d)&&c.pay.s>=d).forEach(c=>{t+=`<div class="bx" style="margin-top:8px;border-left:4px solid var(--ok)"><div class="lbl">Making Up Owed Rest</div><div class="note">Your rest from ${dmy(c.pay.s)} carries the ${fmt(c.owed).replace(/ 00m$/,'')} you owe from the reduced weekly rest of ${dmy(c.s)}. Keep ${plHrs((c.at-c.pay.s)+c.owed)} clear from the end of your shift, in one block.</div></div>`});
 if(NX&&NX.miss&&NX.due>Date.now()&&sod(NX.due)===d)t+=`<div class="bx" style="margin-top:8px;border-left:4px solid var(--bad)"><div class="lbl">Weekly Rest Needed By ${plHm(NX.due)}</div><div class="note">That is six 24 hour periods after ${NX.now&&!NX.longRest?'you go back to work':'your last weekly rest ended'}. Your plan does not leave ${NX.full45?'45':'24'} hours off before then, so move or remove a shift.</div></div>`;
 return t}
function plMonth(){if(!PL.m){const t=new Date(sod(Date.now()));t.setDate(1);PL.m=t.getTime()}return PL.m}
/* What a day means for you, in one word and a reason: Working (a planned shift), Available (you could work, and when) or Rest
   (the rules mean you cannot work). Free days are checked with a test shift by plFree. */
function plRestWhy(fr){const t=(fr.txt||'')+' '+(fr.R||[]).filter(x=>x.lv==='r').map(x=>x.t).join(' ');
 return /weekly rest/i.test(t)?'needed for your weekly rest':/60 hour/.test(t)?'your 60 hour week is used up':/56 hour|90 hour|fortnight/i.test(t)?'your driving hours are used up':/48 hour/.test(t)?'your 48 hour average is used up':/night/i.test(t)?'night work limit':/rest|11 hour/i.test(t)?'you need your daily rest':'the rest rules'}
/* What working a free day would cost you, from the warnings on the test shift (and knock-ons for your other shifts) */
function plWarnWhy(fr){const t=(fr.R||[]).filter(x=>x.lv==='a').map(x=>x.t).join(' ');
 return /reduced weekly rest/i.test(t)?'it cuts your weekly rest to under 45 hours':/reduced (9 hour )?daily rest|reduced daily rest/i.test(t)?'you would only get a reduced daily rest':/48 hours/.test(t)?'your 48 hour average would go over':/10 hour/.test(t)?'it uses one of your two 10 hour driving days':'tap to see why'}
function plStat(d,C){const n=C.n,D1=nxd(d),past=D1<=n,td=d===sod(n),os=C.occ.filter(o=>sod(o.S)===d&&o.st!=='skip'&&!(o.st==='done'||o.E<=n)),o2=C.T[d],logged=o2?o2.d+o2.w:0,S={d,D1,past,td,os,logged,sub:[]};
 if(os.length){/* the rest before the day's first planned shift */const rb=plRestBefore(os[0],C);if(rb)S.sub.push([rb.lv==='ok'?'mut':rb.lv,rb.t]);
  S.k='work';S.txt=os.map(o=>{const j=jobC(o.j),w=worst(C.I.get(o.oid));return `Working ${o.s.slice(0,5)}–${o.e.slice(0,5)}${multi()?' · '+esc(j.n):''}${w>=3?' <b class="bad">⚠ breaks a rule</b>':w===2?' <b class="warn">⚠ see details</b>':''}`}).join('<br>')}
 else if((td||past&&d>=sod(n)-14*864e5)&&!logged&&(()=>{const f=C.occ.filter(o=>sod(o.S)===d&&!o.st&&o.E<=n);if(f.length)S.os=f;return f.length})()){/* today's planned shift is over but not logged yet: show it, not the rest after it */
  S.k='work';S.txt=S.os.map(o=>`Planned ${o.s.slice(0,5)}–${o.e.slice(0,5)}${multi()?' · '+esc(jobC(o.j).n):''} · not logged yet`).join('<br>')}
 else if(past)S.k=logged?'did':'off',S.txt=logged?'Worked '+fmt(logged).replace(' 00m',''):'Not working';
 else if(td&&st.active){S.k='work';S.txt='Working now'}
 else if(td&&logged){/* today's shift is done: show it like a past day (greyed, today still outlined), and when you can start again */
  const L=all().filter(x=>x.t!=='r'&&x.e>d&&x.s<D1),a0=Math.min(...L.map(x=>x.s)),e0=Math.max(...L.map(x=>x.e)),fr=plFree(d,C.sp,C.I),dw=t=>(sod(t)===d?'':new Date(t).toLocaleDateString('en-GB',{weekday:'short'})+' ')+plHm(t);S.fr=fr;
  S.k='did';S.past=true;S.txt=L.length?`Worked ${plHm(Math.max(a0,d))}–${plHm(Math.min(e0,D1))} · ${fmt(logged).replace(' 00m','')}`:'Worked '+fmt(logged).replace(' 00m','');
  if(fr&&fr.lv<3)S.sub.push(['mut','Free again from '+(fr.ea<=n+6e4?'now':plHm(fr.ea))]);else if(L.length)S.sub.push(['mut',`Daily rest: next start ${dw(e0+11*H)}, or ${dw(e0+9*H)} with a reduced rest`])}
 else{const fr=plFree(d,C.sp,C.I);S.fr=fr;
  if(!fr){S.k=logged?'did':'off';S.txt=logged?'Worked '+fmt(logged).replace(' 00m','')+' today':'Not working'}
  else if(fr.lv===3){S.k='rest';S.txt='Rest: '+plRestWhy(fr)}
  else{const from=td&&fr.ea<=n+6e4?'now':fr.ea>d+15*M?plHm(fr.ea):'',ut=fr.cut?fr.e0:fr.la!==Infinity&&fr.la<=D1?fr.la:0,until=ut?hmx(ut,d):'';
   S.k=fr.lv===2?'warn':'ok';S.txt='Available '+(from==='now'?(until?'now until '+until:'now'):from&&until?from+' to '+until:from?'from '+from:until?'until '+until:'all day')+(fr.lv===2?', but '+plWarnWhy(fr):'');
   /* the whole stretch you are free in, not just this day: from 11 hours after your last shift (or now) to 11 hours before the next */
   const D0=Math.max(d,n),pe=C.sp.filter(x=>x.e<=D0).reduce((m,x)=>Math.max(m,x.e),0),nx=C.sp.filter(x=>x.s>=D0).reduce((m,x)=>Math.min(m,x.s),Infinity),ws=Math.max(n,pe?pe+11*H:n),we=nx===Infinity?Infinity:nx-11*H;
   const fw=t=>t<=n+6e4?'now':sod(t)===d?plHm(t):new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})+' '+plHm(t);
   if(ws<d||we>D1)S.sub.push(['mut','Free from '+fw(ws)+(we===Infinity?', with nothing planned after':' until '+fw(we))])}}
 if(C.NX&&C.NX.miss&&C.NX.due>n&&sod(C.NX.due)===d)S.sub.push(['bad',`⚠ Your weekly rest must start by ${plHm(C.NX.due)}`]);
 else if(!past){try{const W=plWkAt(d,C.sp,C.OFF);const dd=W&&W.due?sod(W.due):0;/* on the day before when it is due in the morning, else on the day itself */if(W&&W.due&&W.due>n&&(W.due-dd<12*H?nxd(d)===dd:d===dd))S.sub.push(['mut',`🛏 Weekly rest must start by ${dlong(W.due)} ${hm(W.due)}`])}catch(e){}}
 (C.CP||[]).forEach(c=>{if(!c.log&&sod(c.s)===d)S.sub.push([c.pay?'warn':'bad','⚠ Reduced weekly rest. '+plCompTxt(c,1).slice(2)]);if(c.pay&&sod(c.pay.s)===d)S.sub.push(['ok',`↺ Making up ${fmt(c.owed).replace(/ 00m$/,'')} from your reduced rest of ${new Date(c.s).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})}: keep ${plHrs(c.at-c.pay.s+c.owed)} clear from ${plHm(c.pay.s)}`])});
 S.band=C.OFF.find(b=>b.s<=d&&b.e>=D1);/* a long rest that does not have to be a weekly rest is not marked as one */if(S.band&&!S.band.full&&!S.band.open&&S.band.e>n&&C.CP&&C.CP.wr&&!C.CP.wr.includes(S.band)&&!C.CP.some(c=>Math.abs(c.e-S.band.e)<H))S.band=null;return S}
const plIco={work:'⚒',ok:'✓',warn:'⚠',rest:'✕',did:'✔',off:'–'};
/* The rest before a planned shift, from the end of whatever comes before it (logged or planned): how long, the earliest start
   after a full 11 hour rest, and after a reduced 9 hour one while any of the 3 are left. lv: ok, warn (a reduced rest) or bad. */
function plRestBefore(o,C){const pe=C.sp.filter(x=>x.id!==o.oid&&x.e<=o.S+6e4&&x.s<o.S).reduce((m,x)=>Math.max(m,x.e),0);if(!pe)return null;
 const g=o.S-pe,ri=C.I.rest&&C.I.rest.get(o.oid),red0=ri?ri.red0:0,left=Math.max(0,3-red0),at=t=>(sod(t)===sod(o.S)?'':new Date(t).toLocaleDateString('en-GB',{weekday:'short'})+' ')+plHm(t),since=`since ${new Date(pe).toLocaleDateString('en-GB',o.S-pe>=24*H?{weekday:'short',day:'numeric',month:'short'}:{weekday:'short'})} ${plHm(pe)}`;
 if(g>=24*H)return{lv:'ok',t:`↤ ${plHrs(g)} off before it (${since})${ri&&ri.wk?', your weekly rest':''}`};
 const e11=pe+11*H,e9=pe+9*H,opt=left?`, or <span class="rrd">${at(e9)} with a reduced rest (${left} of 3 left)</span>`:' (no reduced rests left this week)';
 if(g>=11*H)return{lv:'ok',t:`↤ ${fmt(g).replace(/ 00m$/,'')} rest before it (${since}). You could start from ${at(e11)}${opt}`};
 if(g>=9*H)return{lv:left?'warn':'bad',t:`⚠ Only ${fmt(g).replace(/ 00m$/,'')} rest (${since}), so this is a reduced daily rest${left?` (${3-left+1} of the 3 allowed)`:', and you have none of those left'}. Start at ${at(e11)} or later for a full one`};
 return{lv:'bad',t:`⚠ Only ${fmt(g).replace(/ 00m$/,'')} off (${since}): not enough rest. Start at ${at(e11)} or later${left?`, or <span class="rrd">${at(e9)} with a reduced rest</span>`:''}`}}
/* Rotas made before they had a start date (25 October 2026, the day rotas came in) start on that day, not on the Monday
   of their week 1, which could be in the past. */
const PL_ROTA0='2026-10-25';
/* what kind of planned shift this is, in words */
const plKind=o=>o.rot?'Rota, week '+o.wk:o.pat?'Repeating shift':'Single shift';
/* The + Add button: everything you can add, and the ways to change several shifts at once */
function plAddMenu(){const nR=(st.pat||[]).length+(st.rota||[]).length;
 mo(`<h3>Add to Your Plan</h3>
 <button class="tg big fpri pam" data-k="one"><b>A single shift</b><small>One day, one job</small></button>
 <button class="tg big pam" data-k="rep"><b>A repeating shift</b><small>The same days every week, or every 2 or 3 weeks</small></button>
 <button class="tg big pam" data-k="rota"><b>A rota</b><small>Weeks that differ, for example week 1 Mon to Thu, then week 2 Wed to Sat</small></button>
 <div class="flb" style="margin:16px 0 0">Change your plan</div>
 <button class="tg big" data-k="list">Your repeats and rotas${nR?' ('+nR+')':''}</button>
 <button class="tg big" data-k="sel">Remove several shifts</button>
 <button class="tg big" data-k="no">Close</button>`);
 mcb={no:moX,one:()=>plForm({d:ymd(Date.now())}),rep:()=>plPatForm(null),rota:()=>plRotaForm(null),list:()=>plPatList(),sel:()=>{moX();PL.v='list';PL.sel=new Set();plRender();const e=$('plc');if(e)e.scrollIntoView({block:'start'})}}}
/* A repeat or rota whose every date for the next year has been removed one by one was meant to be removed: end it, so its
   dates do not come back after the year (removing them by ticking used to hide only the dates the list showed). */
function plTidy(){const n=sod(Date.now()),to=n+366*864e5;let sv=st.plx||[],ch=0;
 [...(st.pat||[]),...(st.rota||[])].forEach(r=>{if(r.to&&pdt(r.to)<n)return;st.plx=[];const allO=plOcc(n,to).filter(o=>o.pat===r.id);st.plx=sv;if(!allO.length)return;
  if(plOcc(n,to).some(o=>o.pat===r.id))return;plCutFrom(r.id,ymd(n));st.plx=(st.plx||[]).filter(k=>!(k.startsWith(r.id+'|')&&k.split('|')[1]>=ymd(n)));sv=st.plx;ch=1});
 st.plx=sv;if(ch&&typeof save==='function')save();return ch}
function plRender(){const el=$('plc');if(!el)return;try{plTidy()}catch(e){}const n=Date.now(),v=PL.v||(PL.v=(()=>{try{return localStorage.getItem('tg.plv')||'list'}catch(e){return 'list'}})());
 /* the Days list starts today, or earlier when a planned shift in the last 7 days has not been logged yet, so it still shows (and can be filled in) */
 const ls=(()=>{const A=all().filter(x=>x.t!=='r');for(let d=sod(n)-7*864e5;d<sod(n);d=nxd(d)){if(plOcc(d,nxd(d)).some(o=>sod(o.S)===d&&!o.st&&o.E<=n&&!A.some(x=>x.s<o.E&&x.e>o.S)))return d}return sod(n)})();
 const m0=plMonth(),md=new Date(m0),gs=v==='list'?ls:wkS(m0),me=new Date(md.getFullYear(),md.getMonth()+1,1).getTime(),ge=v==='list'?sod(n)+(PL.ln||14)*864e5:nwk(wkS(me-864e5));
 const sp=plSpans(),I=plCheck(sp),occ=plOcc(gs,Math.max(ge,gs+50*864e5)),OFF=plOffs(sp),NX=plNext(sp,OFF),T=typeof dayTot==='function'?dayTot():{},C={n,sp,I,occ,OFF,NX,T,CP:plComp(sp,OFF)};
 let h=`<div class="pls ptabs" role="tablist" aria-label="Plan view"><button class="pl${v==='list'?' on':''}" role="tab" data-pv="list" aria-selected="${v==='list'}">Days</button><button class="pl${v==='month'?' on':''}" role="tab" data-pv="month" aria-selected="${v==='month'}">Month</button><button class="pl${v==='week'?' on':''}" role="tab" data-pv="week" aria-selected="${v==='week'}">Weeks</button></div>`+(typeof oweBanner==='function'?oweBanner(wrInfo()):'')+plSummary(NX)+C.CP.filter(c=>c.log).map(c=>`<div class="note bplan" style="margin:0 0 10px">↺ <b>Owed rest:</b> ${plCompTxt(c)}</div>`).join('')+(PL.sel?'':'<button class="pfab" data-pa="1" aria-label="Add shifts, repeats or rotas"><span aria-hidden="true">+</span> Add</button>');
 /* the past shifts list, in every view */if(!PL.sel)h+=`<div class="qtools" role="group" aria-label="Fix past days"><button type="button" class="qtool" data-pbk="ql:"><i aria-hidden="true">📋</i><span><b>Past shifts</b><small>Add or fix days quickly</small></span></button><button type="button" class="qtool" data-pbk="tt:"><i aria-hidden="true">🧾</i><span><b>Match my tacho</b><small>Correct weekly totals</small></span></button></div>`;
 if(v==='week'){set(el,h.replace(/<button class="pfab"[^]*?<\/button>/,'')+plWeekList());return}
 if(v==='list'){h+=(!PL.sel&&(ls<sod(n)||st.active&&n-st.active>=20*H)?`<button class="tg big fpri cub" data-pbk="cu:" style="margin:0 0 10px">⚡ Quick catch-up of missed days</button>`:'')+(PL.sel?'<p class="note" style="margin:0 0 8px"><b>Tick the shifts you want to remove</b>, then tap Remove. Each shift says if it is a single shift, a repeat or a rota day.</p>':'')+'<div class="pdl">';
  for(let d=gs;d<ge;d=nxd(d)){const S=plStat(d,C),dt=new Date(d),k=S.k;
   const dd=`<span class="pdd"><b>${S.td?'Today':dt.toLocaleDateString('en-GB',{weekday:'short'})}</b><span>${dt.getDate()} ${dt.toLocaleDateString('en-GB',{month:'short'})}</span></span>`;
   if(PL.sel){h+=`<div class="pdr psr${S.os.length?'':' pdx0'}">${dd}<span class="pdb">${S.os.length?S.os.map(o=>{const on=PL.sel.has(o.oid);return `<button type="button" class="psh${on?' on':''}" data-psd="${o.oid}" aria-pressed="${on}" style="--jc:${jobCol(jobC(o.j).id)}"><span class="pdc${on?' on':''}" aria-hidden="true">${on?'✓':''}</span><span><b>${esc(jobC(o.j).n)} ${o.s.slice(0,5)}–${o.e.slice(0,5)}</b><small>${plKind(o)}</small></span></button>`}).join(''):`<span class="pds ${k}">${plIco[k]} ${S.txt}</span>`}</span></div>`;continue}
   h+=`<button class="pdr${S.td?' pdt':''}${S.band?' pdo'+(S.band.full?'':' pdo2'):''}" data-pd="${d}"${S.os[0]?` style="border-left-color:${jobCol(jobC(S.os[0].j).id)}"`:''}>${dd}<span class="pdb"><span class="pds ${k}">${plIco[k]} ${S.txt}</span>${S.sub.map(x=>`<span class="pdx ${x[0]}">${x[1]}</span>`).join('')}</span><span class="pda" aria-hidden="true">›</span></button>`}
  h+=`</div>${PL.sel?`<div class="pselbar"><span><b>${PL.sel.size}</b> ticked</span><button class="tg" data-psall="1">Tick all</button><button class="tg fdel" data-psdel="1"${PL.sel.size?'':' disabled'}>Remove</button><button class="tg" data-psel="1">Cancel</button></div>`:''}<button class="tg big" data-pl="1" style="margin-top:8px">Show 14 more days</button><p class="note" style="margin-top:6px">Green days are part of a weekly rest in your plan (amber if it is a reduced one). Tap a day for its details, to add a shift or to see what you could work. Earlier days are in Month.</p>`}
 else{h+=`<div class="tr" style="margin:0 0 8px;gap:6px"><button class="tg" data-pm="-1" aria-label="Previous month">‹</button><b style="flex:1;text-align:center;font-size:17px">${md.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</b><button class="tg" data-pm="1" aria-label="Next month">›</button></div>`;
  h+='<div class="plg">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<div class="plh">${x}</div>`).join('');
  /* the time you started on each past day, from your log */const FS={};all().forEach(x=>{if(x.t==='r')return;const k=sod(x.s);if(!(k in FS)||x.s<FS[k])FS[k]=x.s});
  for(let d=gs;d<ge;d=nxd(d)){if(d<m0){h+='<div class="pld plb" aria-hidden="true"></div>';continue}
   const S=plStat(d,C),inM=new Date(d).getMonth()===md.getMonth(),k=S.k;
   const chips=k==='work'&&S.os.length?S.os.map(o=>{const w=worst(I.get(o.oid));return `<div class="plk" style="border-left-color:${jobCol(jobC(o.j).id)}"><b>${o.s.slice(0,5)}</b><small>–${o.e.slice(0,5)}${w>=2?`<i class="${w>=3?'bad':'warn'}">⚠</i>`:''}</small></div>`}).join(''):k==='did'?`<div class="plk pll">${FS[d]?`<b>${hm(FS[d])}</b>`:''}<small>${fmt(S.logged).replace(' 00m','')}</small></div>`:k==='ok'||k==='warn'?`<div class="pkw"><b class="pki">${k==='ok'?'✓':'⚠'}</b><span class="pkl">Available</span>${k==='warn'?'<span class="pkr">reduced rest</span>':''}<span class="pkf">${S.fr&&S.fr.ea>d+15*M?(S.td&&S.fr.ea<=n+6e4?'now':`<span class="pkl">from </span>${plHm(S.fr.ea)}`):''}</span></div>`:k==='rest'?'<div class="pkw"><b class="pki">✕</b><span class="pkl">Rest</span><span class="pkf"></span></div>':k==='work'?'<div class="pkw"><b class="pki">⚒</b><span class="pkl">Working</span><span class="pkf"></span></div>':'';
   const due=(S.sub.find(x=>x[0]==='bad'&&/must start/.test(x[1]))?`<div class="plr bad">Rest due <span>${plHm(NX.due)}</span></div>`:'')+C.CP.map(c=>!c.log&&sod(c.s)===d?`<div class="plr ${c.pay?'warn':'bad'}">↺ −${Math.round(c.owed/H)}h</div>`:c.pay&&sod(c.pay.s)===d?`<div class="plr ok">↺ +${Math.round(c.owed/H)}h</div>`:'').join(''),rs='',re='';
   h+=`<button class="pld pk-${k}${inM?'':' plo'}${S.td?' plt':''}${S.past?' plp':''}" data-pd="${d}"${k==='work'&&S.os[0]?` style="border-left:4px solid ${jobCol(jobC(S.os[0].j).id)}"`:''} aria-label="${new Date(d).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}: ${S.txt.replace(/<[^>]+>/g,'')}"><span class="pln">${new Date(d).getDate()}</span>${re}${k==="work"?chips+rs+due:due+rs+chips}</button>`}
  h+='</div>'+'<div class="bx plkey" style="margin-top:10px"><div class="lbl" style="margin-bottom:4px">Key</div>'+
   '<div><span class="ki"><span class="pkey pk-work" style="border-left:4px solid '+jobCol(jobs()[0].id)+'">09:00</span></span>Working: when your planned shift starts and finishes. The line down the side is the job\'s own colour (pick it in Settings, Jobs). ⚠ on a shift means a warning: red breaks a rule, amber means a reduced rest. Tap the day for why</div>'+
   '<div><span class="ki"><span class="pkey pk-ok">✓</span></span>Available: nothing planned and you could work. A time under it (04:00) is the earliest you can start, after the rest you need from your last shift</div>'+
   '<div><span class="ki"><span class="pkey pk-warn">⚠ reduced</span></span>Available, but working would mean a reduced daily or weekly rest</div>'+
   '<div><span class="ki"><span class="pkey pk-rest">✕</span></span>Rest: the rules mean you cannot work this day</div>'+
   '<div><span class="ki"><span class="pkey pk-did">07:00</span></span>A past day: the time you started and the hours you worked</div>'+
   '<div><span class="ki"><span class="plr warn" style="margin:0">↺ −9h</span></span>A reduced weekly rest starts: the hours you owe for it</div>'+
   '<div><span class="ki"><span class="plr ok" style="margin:0">↺ +9h</span></span>The rest in your plan that makes those hours up. Tap the day to see how long to keep clear</div>'+
   '<div><span class="ki"><span class="plr bad" style="margin:0">Rest due</span></span>Your weekly rest has to start by this time, and your plan does not leave room for it</div><div class="note" style="margin-top:4px">Tap a day for details.</div></div>'}
 set(el,h)}

/* Weeks: each day of one week (Monday to Sunday) with what was planned and what you worked (the job, the times and what the
   shift was made of), how they differ, and the week's totals. Tap a worked shift to edit it, or a day to open it. */
function plWeekList(){const n=Date.now(),cw=wkS(n),w0=PL.wk&&PL.wk<=nwk(cw)?PL.wk:(PL.wk=cw),w1=nwk(w0),A=all().filter(x=>x.t!=='r'),C=[];let cur=[];
 A.forEach(x=>{if(cur.length&&x.s-cur[cur.length-1].e>=9*H){C.push(cur);cur=[]}cur.push(x)});if(cur.length)C.push(cur);
 const sh=C.filter(c=>c[0].s>=w0&&c[0].s<w1).map(c=>{const t={d:0,w:0,p:0,b:0};c.forEach((x,i)=>{const l=x.e-x.s;if(x.t==='d')t.d+=l;else if(x.t==='p')t.p+=l;else t.w+=l;if(i){const g=x.s-c[i-1].e;if(g>0)t.b+=g}});
  return{s:c[0].s,e:c[c.length-1].e,live:c.some(x=>x.live),t,jb:[...new Set(c.map(x=>x.j).filter(Boolean))]}});
 const T=sh.reduce((q,x)=>({d:q.d+x.t.d,w:q.w+x.t.w,p:q.p+x.t.p}),{d:0,w:0,p:0}),f=x=>fmt(x).replace(/ 00m$/,''),
  wk=w0===cw?'This week':w0===wkS(cw-3*864e5)?'Last week':w0===nwk(cw)?'Next week':'Week of '+new Date(w0).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'}),
  rng=new Date(w0).toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' to '+new Date(w1-864e5).toLocaleDateString('en-GB',{day:'numeric',month:'short'}),
  occ=plOcc(w0,w1),pl=occ.filter(o=>o.st!=='skip'),plW=pl.reduce((q,o)=>q+Math.max(0,o.E-o.S-(o.br||0)*M),0);
 const jn=j=>j?esc(jobC(j).n):'',mn=m=>m<60?m+' min':f(m*M),late=m=>m===0?'on time':m>0?mn(m)+' late':mn(-m)+' early',diff=(o,x)=>{const a0=Math.round((x.s-o.S)/M);if(x.live)return `started ${late(a0)}`;
  const a=Math.round((x.s-o.S)/M),b=Math.round((x.e-o.E)/M);return `started ${late(a)} · finished ${late(b)}`};
 let h=`<div class="tr" style="margin:0 0 8px;gap:6px"><button class="tg" data-pw="-1" aria-label="Previous week">‹</button><span style="flex:1;text-align:center"><b style="font-size:17px">${wk}</b><br><span class="note">${rng}</span></span><button class="tg" data-pw="1" aria-label="Next week"${w0>=nwk(cw)?' disabled':''}>›</button></div>`;
 h+=`<div class="pwt"><div><b>${f(T.d)}</b><span>driving of 56h</span></div><div><b>${f(T.d+T.w)}</b><span>working time of 60h</span></div><div><b>${f(T.p)}</b><span>POA</span></div><div><b>${f(plW)}</b><span>planned work</span></div></div><div class="pwl">`;
 for(let d=w0;d<w1;d=nxd(d)){const dt=new Date(d),td=d===sod(n),O=occ.filter(o=>sod(o.S)===d).sort((a,b)=>a.S-b.S),W=sh.filter(x=>sod(x.s)===d),past=nxd(d)<=n||td;
  const head=`<span class="pwd"><b>${td?'Today':dt.toLocaleDateString('en-GB',{weekday:'short'})}</b><span>${dt.getDate()} ${dt.toLocaleDateString('en-GB',{month:'short'})}</span></span>`;
  if(!O.length&&!W.length){h+=`<button class="pwr pwoff${td?' pwtd':''}" data-pd="${d}">${head}<span class="pwb"><span class="note">${past?'Off':'Nothing planned'}</span></span></button>`;continue}
  const planL=O.length?O.map(o=>`<span class="pwp"><span class="pwk1">Planned</span> <b>${o.s.slice(0,5)}–${o.e.slice(0,5)}</b> ${jn(o.j)}${o.st==='skip'?' <span class="warn">· marked not worked</span>':''}</span>`).join(''):`<span class="pwp"><span class="pwk1">Planned</span> <span class="note">nothing</span></span>`;
  const workL=W.length?W.map(x=>{const o=O.find(y=>y.st!=='skip'&&y.S<x.e+3*H&&y.E>x.s-3*H);return `<span class="pwp pwwk" role="button" tabindex="0" data-pws="${x.s+1}"><span class="pwk1">Worked</span> <b>${plHm(x.s)}–${x.live?'now':plHm(x.e)+(sod(x.e)!==sod(x.s)?' (+1)':'')}</b> <span class="note">${f(x.e-x.s)}</span> ${x.jb.map(jn).join(', ')} <span class="pwe">✎</span></span><span class="pwc"><span><i class="k-d"></i>${f(x.t.d)}</span><span><i class="k-w"></i>${f(x.t.w)}</span><span><i class="k-p"></i>${f(x.t.p)}</span><span><i class="k-r"></i>${f(x.t.b)}</span></span>${o?`<span class="pwdf">${diff(o,x)}</span>`:O.length?'':'<span class="pwdf">not planned</span>'}`}).join(''):
   O.some(o=>o.st!=='skip'&&o.E<=n)?`<span class="pwp"><span class="pwk1">Worked</span> <span class="warn">nothing logged</span></span>`:O.some(o=>o.st!=='skip'&&o.S<=n)?`<span class="pwp"><span class="pwk1">Worked</span> <span class="note">not started yet</span></span>`:'';
  h+=`<div class="pwr pwday${td?' pwtd':''}" data-pd="${d}">${head}<span class="pwb">${planL}${workL}</span><button class="pwgo" data-pd="${d}" aria-label="Open ${dt.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}">›</button></div>`}
 return h+'</div><p class="note pwk" style="margin-top:8px"><span><i class="k-d"></i>Driving</span><span><i class="k-w"></i>Other work</span><span><i class="k-p"></i>POA</span><span><i class="k-r"></i>Breaks</span></p><p class="note" style="margin-top:2px">Tap a day to open it, or the worked shift (✎) to change its times.</p>'}

function plDay(d,msg){const n=Date.now(),sp=plSpans(),I=plCheck(sp),OFF=plOffs(sp),NX=plNext(sp,OFF),occ=plOcc(d,nxd(d)).filter(o=>sod(o.S)===d),T=typeof dayTot==='function'?dayTot():{},o2=T[d],past=nxd(d)<=n;
 const fr=!past&&!occ.filter(o=>o.st!=='skip').length&&!(o2&&o2.d+o2.w)?plFree(d,sp,I):null;
 const isz=L=>(L||[]).map(x=>`<div class="note ${x.lv==='r'?'bad rwb':x.lv==='a'?'warn rwb':''}" style="margin-top:4px">${x.lv==='r'?'✕ ':x.lv==='a'?'⚠ ':'ℹ '}${x.t}</div>`).join('');
 let h=`<h3>${new Date(d).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</h3>${msg?`<div class="plok" role="status">✓ ${msg}</div>`:''}`;
 if(o2&&o2.d+o2.w)h+=`<div class="item"><div class="lbl">Logged</div><div class="lbl">${fmt(o2.d)} driving, ${fmt(o2.w)} work</div></div>`;
 occ.forEach(o=>{const j=jobC(o.j),stx=o.st==='skip'?' · not worked':o.st==='done'||o.E<=n?' · past':'';
  h+=`<div class="bx" style="margin-top:8px;border-left:4px solid ${jobCol(j.id)}"><div class="row"><span class="lbl">${esc(j.n)}${j.tc===false?' (no tacho)':''}${o.rot?' · rota week '+o.wk:o.pat?' · repeats '+ordW(((st.pat||[]).find(r=>r.id===o.pat)||{}).ev):''}${stx}</span><span class="lbl">${o.s.slice(0,5)}–${o.e.slice(0,5)}</span></div><div class="note">${[o.br?o.br+' min break'+(o.bp?' (paid)':''):'',j.tc!==false&&o.dr?fmt(o.dr*H).replace(/ 00m$/,'')+' driving':'',fmt(o.E-o.S-(o.br||0)*M).replace(/ 00m$/,'')+' working time'].filter(Boolean).join(' · ')}</div>${(()=>{const rb=o.E>n&&o.st!=='skip'?plRestBefore(o,{sp,I}):null;return rb?`<div class="note ${rb.lv==='ok'?'':rb.lv+' rwb'}" style="margin-top:4px">${rb.t}</div>`:''})()}${o.E>n&&o.st!=='skip'&&o.st!=='done'?((c=>c?c+'<details class="bkw"><summary>Why these times</summary><div class="note">'+plShiftWhy(o.S,o.E,o.br||0,o.dr||0,j.tc!==false)+'</div></details>':'<div class="note" style="margin-top:4px">☕ '+plBrk(o.S,o.E,o.br||0,o.dr||0,j.tc!==false)+'</div>')(plShiftCard(o.S,o.E,o.br||0,o.dr||0,j.tc!==false,1))):''}${o.st==='skip'||o.st==='done'||o.E<=n?'':isz(I.get(o.oid))}<div class="tr" style="margin:8px 0 0;gap:6px;flex-wrap:wrap"><button class="tg" data-k="e:${o.oid}">Edit${o.pat?' this day':''}</button>${o.pat?`<button class="tg" data-k="es:${o.pat}">${o.rot?'Edit rota':'Edit repeat'}</button>`:''}${o.S<n&&typeof tkFill==='function'&&o.st==='skip'?`<button class="tg" data-k="fi:${o.oid}">🧭 Fill in what I did, drop by drop</button>`:''}<button class="tg" data-k="x:${o.oid}">Remove${o.pat?' this day':''}</button>${o.pat?`<button class="tg" data-k="xf:${o.oid}">Remove this and later</button>`:''}</div></div>`});
 if(fr){h+=`<div class="bx" style="margin-top:8px"><div class="lbl"><span class="pldot ${['','ok','warn','bad'][fr.lv]}"></span> ${fr.lv===3?'Rest: '+plRestWhy(fr):fr.lv===2?'Available, with a short daily rest':'Available'}</div>${fr.lv<3?`<div class="note">${fr.ea<=d+6e4?'You can start at any time':`Earliest start <b>${hm(fr.ea)}</b>${fr.red?' (after an 11 hour rest)':''}`}</div>${fr.red?(fr.red.left?`<div class="rrl">Or <b>${plHm(fr.red.e9)}</b> with a reduced 9 hour rest (${fr.red.left} of 3 left)</div>`:`<div class="note">No reduced 9 hour rests left since your weekly rest.</div>`):''}<div class="note">${fr.la===Infinity?'Nothing planned after, so no latest finish':`Latest finish <b>${hmx(fr.la,d)}</b>, to leave 11 hours before your next shift`}${fr.ea<plAt(d,'04:00')?'. Work between 00:00 and 04:00 is night work: then no more than 10 hours of work that day':''}.</div>`:''}${(()=>{/* a rest day because of the weekly rest: one plain sentence instead of the rule check's knock-on wording */const I=fr.lv===3&&/weekly rest/.test(plRestWhy(fr))&&typeof wrInfo==='function'?wrInfo():null;if(I&&I.anc!==null){fr._wk=1;return `<div class="note">This is your weekly rest. If you worked this day, there would be no break of 24 hours or more before ${dmy(I.lastEnd+144*H)}, when your weekly rest must start.</div>`}return fr.txt?`<div class="note">${fr.txt}</div>`:''})()}${fr.lv<3&&!fr.cut?(fr.lv===1&&!fr.R.length?'<div class="note ok" style="margin-top:4px">✓ '+(/^(8|11|18)h/.test(fmt(fr.e0-fr.s0))?'An ':'A ')+fmt(fr.e0-fr.s0).replace(/ 00m$/,'')+' shift from '+hm(fr.s0)+' to '+hmx(fr.e0,d)+' breaks no rules.</div>':'<div class="note" style="margin-top:4px">'+(/^(8|11|18)h/.test(fmt(fr.e0-fr.s0))?'An ':'A ')+fmt(fr.e0-fr.s0).replace(/ 00m$/,'')+' shift from '+hm(fr.s0)+' to '+hmx(fr.e0,d)+':</div>'):''}${fr._wk?'':isz(fr.R)}</div>`}
 if(!past){try{if(!(fr&&fr._wk))h+=plWkTxt(plWkAt(d,sp,OFF))}catch(e){}}
 occ.filter(o=>o.E>n&&o.st!=='skip'&&o.st!=='done').forEach(o=>{h+=plPbBox(o)});
 /* a day that has been worked: what happened, part by part, with the rules on it (as logged, or as Fill in my day made it) */
 if(d<=n&&typeof tkDayRules==='function'&&typeof tkLogView==='function'){try{tkDayRules(d).forEach(({z,R})=>{const E=st.sessions.filter(x=>x.s>=z.s&&x.e<=z.e);
   h+=`<div class="cs" style="margin-top:12px">What happened · ${hm(z.s)}–${hm(z.e)}</div>`+tkLogView(E,z.s,z.e).replace('<b>How it goes in your log</b>','<b>Your log</b>').replace(/<div class="tkn">[\s\S]*?<\/div><\/div>$/,'</div>')+(R.probs?`<button type="button" class="tg rfx" data-rfx="${d}:${(R.N.find(q=>q&&q.at)||{}).at||0}">Fix the ${R.probs>1?R.probs+' rule problems':'rule problem'}</button>`:'')})}catch(e){}}
 /* the wizard, straight under what happened: the way to put the day right (a planned shift opens with its times) */
 if(d<=n&&typeof tkFill==='function'){const os=occ.find(o=>o.S<n&&o.st!=='skip'),lg=o2&&o2.d+o2.w;
  h+=os?`<button class="tg big" data-k="fi:${os.oid}" style="margin-top:12px">🧭 ${lg?'Edit this day, drop by drop':'Fill in what I did, drop by drop'}</button>`:!occ.some(o=>o.S<n)?`<button class="tg big" data-k="fd" style="margin-top:12px">🧭 ${lg?'Edit this day, drop by drop':'Fill in this day, drop by drop'}</button>`:'';
  if(lg)h+=`<p class="note" style="margin-top:4px">Change the drops, breaks, swaps and reloads, and it checks the rules as you go.</p>`}
 h+=plOffNote(d,OFF,NX,plComp(sp,OFF));
 /* after saving a shift this is a summary: Done comes first, and adding more says it is another shift */
 const has=occ.some(o=>o.st!=='skip');
 h+=has?`<button class="tg big fpri" data-k="no" style="margin-top:12px">Done</button><div class="cs" style="margin-top:14px">More for this day</div><button class="tg big" data-k="add">+ Add another shift this day</button>`:`<button class="tg big" data-k="add" style="margin-top:12px">+ Add a shift this day</button>`;
 h+=`<button class="tg big" data-k="rp">Repeating shift starting this day</button><button class="tg big" data-k="cw">Copy this week to next week</button>${has?'':'<button class="tg big" data-k="no">Close</button>'}`;
 mo(h);mcb={no:moX,fd:()=>tkFill(null,d,()=>plDay(d)),add:()=>plForm({d:ymd(d)}),cw:()=>plCopyWeek(d),rp:()=>plPatForm(null,ymd(d))};
 /* planned breaks: add, remove, suggested, clear; the day redraws where you were */
 const pbRe=()=>{const mb=$('mo').querySelector('.mb'),y=mb?mb.scrollTop:0;plDay(d);const b2=$('mo').querySelector('.mb');if(b2)b2.scrollTop=y};
 occ.forEach(o=>{const L=()=>(st.pbo=st.pbo||{},st.pbo[o.oid]=st.pbo[o.oid]||[]);
  [15,30,45].forEach(m=>mcb['pba:'+o.oid+':'+m]=()=>{const v=$('pbt-'+o.oid).value;if(!v)return;L().push({t:v,len:m});L().sort((a,b)=>{const f=x=>{const t=plAt(sod(o.S),x.t);return t<o.S?t+864e5:t};return f(a)-f(b)});save();pbRe()});
  ((st.pbo||{})[o.oid]||[]).forEach((b,i)=>mcb['pbx:'+o.oid+':'+i]=()=>{L().splice(i,1);save();pbRe()});
  mcb['pbs:'+o.oid]=()=>{st.pbo=st.pbo||{};st.pbo[o.oid]=plBrkList(o.S,o.E,o.br||0,o.dr||0,jobC(o.j).tc!==false).map(b=>({t:hm(b.at),len:Math.round(b.len/M)}));save();pbRe()};
  mcb['pbc:'+o.oid]=()=>{if(st.pbo)delete st.pbo[o.oid];save();pbRe()}});
 occ.forEach(o=>{mcb['fi:'+o.oid]=()=>tkFill(o,d,()=>plDay(d));mcb['e:'+o.oid]=()=>plForm(o.pat?{d:o.d,j:o.j,s:o.s,e:o.e,br:o.br,bp:o.bp,dr:o.dr,rv:o.rv,fromPat:o.oid}:(st.plan||[]).find(p=>p.id===o.oid));
  if(o.pat)mcb['es:'+o.pat]=()=>o.rot?plRotaForm((st.rota||[]).find(r=>r.id===o.pat)):plPatForm((st.pat||[]).find(r=>r.id===o.pat));
  if(o.pat)mcb['xf:'+o.oid]=()=>{mo(`<h3>Remove This and Later?</h3><p>This removes ${esc(jobC(o.j).n)} on ${dlong(o.S)} and every later shift of this ${o.rot?'rota':'repeat'}. Shifts before it stay.</p><button class="tg big fdel" data-k="ok">Remove this and later</button><button class="tg big" data-k="no">Cancel</button>`);mcb={no:()=>plDay(d),ok:()=>{const sn=plSnap();plCutFrom(o.pat,o.d);save();plRender();moX();plUndo(sn,'Removed this and every later shift of the '+(o.rot?'rota':'repeat')+'.')}}};
  mcb['x:'+o.oid]=()=>{const sn=plSnap();plHide(o);save();plRender();plDay(d);plUndo(sn,'Removed '+esc(jobC(o.j).n)+' on '+dlong(o.S)+'.')}})}

/* When the breaks in a planned shift have to be taken: never more than 6 hours of work in a row (RTWTR), and for tacho driving a 45 minute break by 4h 30m of driving (561/2006 art 7). */
/* When to take a break so that one break covers the rest of the shift, and taking it too early does not leave a second one
   due. From a point in a shift: w0 work and d0 driving since the last full break, R work and Dr driving still to do (driving
   taken as spread evenly through the work). t is the work done before the break: no more than 6 hours of work either side of it
   (Working Time Regulations) and no more than 4h 30m of driving either side (561/2006 art 7). lw and hw say which rule sets
   the earliest (lo) and latest (hi) time. null means no break is needed. */
function plWin(w0,d0,R,Dr){const dv=Dr>0&&d0+Dr>=270*M,r=R>0?Dr/R:0;
 if(w0+R<=6*H&&!dv)return null;
 let lo=0,hi=R,lw='',hw='';
 if(R-6*H>lo){lo=R-6*H;lw='w'}if(6*H-w0<hi){hi=6*H-w0;hw='w'}
 if(dv&&r>0){const x=R-270*M/r,y=(270*M-d0)/r;if(x>lo){lo=x;lw='d'}if(y<hi){hi=y;hw='d'}}
 lo=Math.max(0,lo);return{lo,hi,lw,hw,ok:lo<=hi+6e4}}
const plR5=(t,up)=>(up?Math.ceil:Math.floor)(t/(5*M))*5*M;
const plWhy=k=>k==='dn'?'4h 30m of driving if you keep driving':k==='d'?'4h 30m of driving':'6 hours of work';
/* The working time breaks a day needs, in minutes in all: the smallest amount that still covers the work left once it is
   taken (30 for over 6 hours of work, 45 for over 9), so taking only 30 cannot push the work over 9 hours unnoticed.
   tot: work so far, left: time to the finish, tkm: break minutes already had. */
function plMinBrk(tot,left,tkm){for(const x of [0,30,45]){const w=tot+left-Math.max(0,x-tkm)*M;if(x>=(w>9*H?45:w>6*H?30:0))return x}return 45}
/* the break a planned shift needs (need), and the work in it once that is taken (w): the same sums as the live advice.
   The times are worked out from what the law needs, so they hold even if only that much is taken. */
function plNeed(S,E,br,dv){const need=Math.max(plMinBrk(0,E-S,0),dv>=270*M?45:0);return{need,len:need,w:E-S-need*M}}
function plBrk(S,E,br,dr,tc){br=br||0;const dv=tc?(dr||0)*H:0,{need,w}=plNeed(S,E,br,dv),X=plWin(0,0,w,dv);
 /* the same advice as the live card at the start of the shift (plLive), so the Plan and Today never disagree */
 if(X){const bx=plLiveBox(plShiftQ(S,E,br,dr,tc)),P=PLL,t0=bx&&P&&P.k!=='ok'?bx.det.replace(/<\/p>.*$/s,'').replace(/^<p>/,''):'';
  if(t0)return (br<need?`This shift needs at least ${need} minutes of breaks, so add more. `:'')+t0.replace(/^☕ /,'').replace(/For your planned finish at <b>[^<]*<\/b>: t/,'T')+(P.sp?` <b>Or split it:</b> 15 by ${plHm(P.sp.l1)} (best about ${plHm(P.sp.t1)}), then ${P.sp.l2} between ${plHm(P.sp.a2)} and ${plHm(P.sp.b2)}.`:'')}
 if(!X)return br?'No break is needed by law for this shift, so take yours when it suits you.':'No break is needed by law for up to 6 hours of work and under 4h 30m of driving.';
 const len=Math.max(br,need),pre=br<need?`This shift needs at least ${need} minutes of breaks, so add more. `:'';
 if(X.ok){let a=S+plR5(X.lo,1),b=S+plR5(X.hi);if(b<a){a=S+Math.ceil(X.lo/M)*M;b=Math.max(a,S+Math.floor(X.hi/M)*M)}const any=X.lo<5*M,mid=S+Math.round((X.lo+X.hi)/2/(15*M))*15*M;
  let t=pre+(any?`Take your ${len} minute break by <b>${plHm(b)}</b>`:`Take your ${len} minute break between <b>${plHm(a)}</b> and <b>${plHm(b)}</b>`)+(b-a>=60*M?`, ideally around <b>${plHm(mid)}</b>`:'')+'.';
  /* why: the rule at each end, in one short line */
  const why=[X.hw?`by ${plHm(b)} you reach ${plWhy(X.hw)}${X.hw==='w'?' in a row':''}`:'',!any?`before ${plHm(a)} you would have more than ${plWhy(X.lw)} after it`:''].filter(Boolean);
  if(why.length)t+=` Why: ${why.join('; ')}.`;
  {const sp=len>=30?plSplit({n:S,E,w0:0,d0:0,Dr:dv},len):null;if(sp)t+=` <b>Or 15 then ${sp.l2}:</b> 15 at about ${plHm(sp.t1)} (any time ${dv?'after you start driving and ':''}before ${plHm(sp.l1)}), then ${sp.l2} between ${plHm(sp.a2)} and ${plHm(sp.b2)}. Either way covers the whole shift.`}
  return t}
 /* one break cannot cover it: two breaks, the second set by the driving rule if there is one */
 const r=dv>=270*M&&w>0?dv/w:0,lo2=Math.max(w-6*H,r?w-270*M/r:0),hi2=Math.min(w,r?270*M/r:w),t2=Math.min(hi2,Math.max(lo2,w*2/3)),t1=Math.min(6*H,Math.max(t2-6*H,t2/2));
 if(lo2>hi2||t2-t1>6*H+6e4||len<30){/* two breaks are not enough either: as many as it takes, each as late as the rules allow */
  const G=plGreedy(w,dv);if(!G)return pre+'This shift has more driving than the daily limit allows. Shorten it.';
  const tot=G.reduce((q,x)=>q+x.len,0),need3=Math.max(need,tot),out=[];G.forEach(x=>{const at=S+x.t+out.reduce((q,y)=>q+y.len*M,0);out.push({at,len:x.len,d:x.d})});
  return (br<need3?`This shift needs at least ${need3} minutes of breaks, so add more. `:'')+`This shift needs ${G.length} breaks: ${out.map((x,i)=>`<b>${x.len} minutes by ${plHm(x.at)}</b>${x.d?' (driving break)':''}`).join(', then ')}. Each one goes as late as the rules allow, so taking one earlier can mean an extra break later.${dv?' This takes your driving as spread evenly through the shift, so check your tacho for the 4h 30m.':''}`}
 const b1=dv>=270*M?15:Math.max(15,Math.floor(len/2/5)*5),b2=len-b1;
 return pre+`One ${len} minute break cannot cover this shift: with ${fmt(w).replace(/ 00m$/,'')} of work${dv?' and '+fmt(dv).replace(/ 00m$/,'')+' of driving':''}, whenever you took it there would be too long a stretch before or after. Split it: about <b>${b1} minutes around ${plHm(S+plR5(t1))}</b>, then <b>${b2} minutes around ${plHm(S+plR5(t2)+b1*M)}</b>.${dv>=270*M?' The second part must be 30 minutes or more.':''}`}
/* Breaks placed one at a time, each as late as allowed: no more than 6 hours of work and 4h 30m of driving (driving spread
   evenly) since the last break. A driving break is 45 minutes and starts the 4h 30m again; a working time break is 15. Work
   time in t, rounded down to the minute. null when the planned driving is over the 10 hour daily limit. */
function plGreedy(w,dv){const r=w>0?dv/w:0,G=[];let t=0,d=0;if(dv>10*H)return null;
 for(let k=0;k<6;k++){const wl=t+6*H,dl=r>0?t+(270*M-d)/r:Infinity;if(w<=wl&&(r===0||d+r*(w-t)<=270*M+6e4))break;
  let bt=Math.min(wl,dl);const b1=Math.floor(bt/M)*M;if(b1>t)bt=b1;if(dl<=wl+6e4){G.push({t:bt,len:45,d:1});d=0}else{G.push({t:bt,len:15});d+=r*(bt-t)}t=bt}
 const need=w>9*H?45:w>6*H?30:0;let tot=G.reduce((q,x)=>q+x.len,0);if(tot<need&&G.length)G[G.length-1].len+=need-tot;return G}
/* The same advice live, during a shift you planned: worked out again on every tick from the real start, the work and driving
   since your last break, the breaks already taken and the driving still planned, so it follows the day as it goes.
   q: n now, E finish, mv (times vary: the finish moved with your real start), br planned break minutes, tk break time taken
   so far (each part 15 minutes or more), tot work so far, w0 and d0 work and driving since the last break, Dr driving still to
   do, half (the 15 minute part of a split driving break is done). */
let PLL=null;/* plLive's answer in short: kind, the break length and the times, for the summary on the Today card */
function plLive(q){const{n,E,mv,br,tk,tot,w0,d0,Dr,half,drv}=q,tkm=Math.round(tk/M);PLL=null;
 const f=mv?`a finish at about <b>${plHm(E)}</b> (your planned length from when you started)`:`your planned finish at <b>${plHm(E)}</b>`;
 /* the working time total: 30 minutes for over 6 hours of work, 45 for over 9, counting every break of 15 minutes or more */
 const needW=plMinBrk(tot,E-n,tkm),R0=E-n-Math.max(0,needW-tkm)*M,dv=Dr>0&&d0+Dr>=270*M,needD=dv?(half?30:45):0,
  rem=Math.max(0,needW-tkm,needD),R=E-n-rem*M;if(R<15*M&&!rem)return '';
 const had=tkm?`You have had ${tkm} min of breaks. ${dv&&!half&&d0<=0&&tkm>=15?'They count towards your working time breaks, but a break taken before any driving does not count towards the driving break, so that still needs 45 minutes. ':''}`:'',
  more=rem?`You need <b>${rem} more minutes</b>${half&&dv?' in one go (the 30 minute part of your driving break)':''} before ${f}. `:'';
 const X=plWin(w0,d0,Math.max(0,R),Dr);
 /* driving right now: if you keep going, 4h 30m comes sooner than the plan's spread-out driving says */
 if(X&&drv&&dv&&270*M-d0<X.hi){X.hi=Math.max(0,270*M-d0);X.hw='dn';X.ok=X.lo<=X.hi+6e4}
 if(!X){PLL=rem?{k:'by',len:rem,b:E-rem*M,n,E,R0,tot,tkm,dv}:{k:'ok',n,E,R0,tot,tkm,dv};}
 if(!X)return rem?`☕ ${had}${more}Take ${rem>=15?'it in one go of at least 15 minutes':'it'} by <b>${plHm(E-rem*M)}</b>.`:(tkm||w0>30*M||d0>0)?`<span class="h-ok">✓ You have had enough breaks for this shift${tkm?' ('+tkm+' min)':''}.</span> Your breaks cover the working time and driving rules up to ${f}. If you work later than that, check again.`:'';
 if(!X.ok){/* the driving limit is exact (it matches Stop Driving By); other limits are rounded down to 5 minutes */const t1=n+(X.hw==='dn'?Math.round(Math.max(0,X.hi)/M)*M:plR5(Math.max(0,X.hi))),l1=rem||15,X2=plWin(0,0,Math.max(0,R-X.hi),Math.max(0,Dr-(270*M-d0)));
  PLL={k:'by',len:l1,b:t1,n,E,R0,tot,tkm,dv,dn:X.hw==='dn'};
  let t=`☕ ${had}${X.hw==='dn'?`If you keep driving you reach 4h 30m at <b>${plHm(t1)}</b>, so take your ${l1} minute break by then.`:`Take a ${l1} minute break by <b>${plHm(t1)}</b>.`}`;
  if(X2&&X2.ok){const a2=t1+l1*M+plR5(X2.lo,1),b2=Math.max(a2,t1+l1*M+plR5(X2.hi));t+=` After it you will still have more than 6 hours of work before ${f}, so take one more break of at least 15 minutes between <b>${plHm(a2)}</b> and <b>${plHm(b2)}</b>.`;PLL.then={len:15,a:a2,b:b2}}
  else t+=` You will need more breaks after that before ${f}.`;return t}
 let a=n+plR5(X.lo,1),b=n+plR5(X.hi);if(b<a){a=n+Math.ceil(X.lo/M)*M;b=Math.max(a,n+Math.floor(X.hi/M)*M)}const len=rem||(tkm?15:br||30);PLL={k:X.lo<5*M?'by':'win',len,a,b,n,E,R0,tot,tkm,dv,half};const lead=more?more+'T':tkm&&!rem?`Your breaks add up to enough, but you cannot work more than 6 hours in a row, so you need one more break of at least 15 minutes before ${f}. T`:`For ${f}: t`;
 if(X.lo<5*M)return `☕ ${had}${lead}ake your ${len} minute break by <b>${plHm(b)}</b>${X.hw?`, when you reach ${plWhy(X.hw)}${X.hw==='w'?' in a row':X.hw==='d'?' since your last break':''}`:''}. One break then lasts you to the end.`;
 return `☕ ${had}${lead}ake your ${len} minute break between <b>${plHm(a)}</b> and <b>${plHm(b)}</b>. <b>Not before ${plHm(a)}</b>, or you would still have more than ${plWhy(X.lw)} left and need another one.${X.hw?` Not after ${plHm(b)}, when you reach ${plWhy(X.hw)}${X.hw==='w'?' in a row':X.hw==='d'?' since your last break':''}.`:''}`}
/* The other way to take len minutes of breaks: 15 first, then the rest (len-15) later. From now (n), with w0 work in a row
   so far, d0 driving since the last full break, Dr driving still planned, and the planned finish E. Spread so the stretches
   of work either side are about even, then held to the rules: no more than 6 hours of work before the 15, between the two,
   or after the second part; and the driving (taken as spread through the work) under 4h 30m until the second part.
   Returns the best times and the windows, or null when a split cannot cover the day. */
function plSplit(q,len){if(len<30)return null;const n=q.n,R=Math.max(0,q.E-n-len*M),S=q.w0+R,l2=len-15,r=R>0?(q.Dr||0)/R:0,dv=(q.Dr||0)>0&&q.d0+(q.Dr||0)>=270*M;
 if(S<=6*H&&!dv)return null;const s3=S/3;
 const x1=Math.max(0,Math.min(s3-q.w0,6*H-q.w0));let lo2=Math.max(x1,R-6*H),hi2=Math.min(R,x1+6*H);if(dv&&r>0){hi2=Math.min(hi2,(270*M-q.d0)/r-5*M);/* 5 minutes in hand on the driving */lo2=Math.max(lo2,R-270*M/r+5*M)/* and no more than 4h 30m of driving after it */}
 if(lo2>hi2+6e4)return null;const x2=Math.max(lo2,Math.min(hi2,x1+s3));
 const t1=n+plR5(x1),l1=n+plR5(Math.min(6*H-q.w0,hi2)),a2=n+plR5(lo2,1)+15*M,b2=Math.max(a2,n+plR5(hi2)+15*M),t2=Math.min(b2,Math.max(a2,n+plR5(x2)+15*M));
 return{l2,t1,l1:Math.max(t1,l1),a2,b2,t2,now:x1<15*M}}
/* The Today card's break advice in two parts: a short summary with a timeline you can take in at a glance, and the full
   explanation (plLive's words, what changes if the shift ends sooner or runs longer) for when you tap More. */
function plLiveBox(q){let t=plLive(Object.assign({},q,{drv:false}));const H5=x=>plHm(x);
 /* driving now: the 4h 30m limit comes first, even when you have driven more than the plan expected (then the plan's own
    numbers have no driving left in them) */
 if(q.d0>=270*M-6e4){const dl=q.n,R0=q.E-q.n,dlen=q.half?30:45;if(dl<q.E&&(!PLL||PLL.k==='ok'||dl<PLL.b-6e4)){const P0=PLL;PLL=Object.assign({},P0||{n:q.n,E:q.E,R0,tot:q.tot,tkm:Math.round(q.tk/M),dv:1},{k:'by',len:dlen,b:dl,a:undefined,half:q.half,dv:1});
   /* after that break: more than 6 hours of work left to the finish, or under 45 minutes of breaks for a long day, needs one more */
   {const end=Math.max(q.n,dl)+dlen*M,wa=q.E-end,TWk=q.tot+Math.max(0,q.E-q.n-dlen*M),tk=Math.round(q.tk/M)+dlen,more=Math.max(wa>6*H+6e4?15:0,TWk>9*H&&tk<45?45-tk:0);
    if(more>=15){const a2=Math.max(end,q.E-6*H-more*M),b2=Math.max(a2,end+6*H);PLL.then={len:more,a:plR5(a2-q.n,1)+q.n,b:plR5(b2-q.n)+q.n}}else if(P0&&P0.then&&!(wa<=6*H))PLL.then=P0.then;else PLL.then=undefined}
   if(!/4h 30m at/.test(t||''))t=(dl<=q.n+6e4?`⚠ You have driven 4h 30m since your last full break. <b>Stop for your ${dlen} minute break now.</b>`:`☕ If you keep driving you reach 4h 30m at <b>${H5(dl)}</b>, so your ${dlen} minute driving break${q.half?' (it finishes the 15 you had)':''} has to start by then.`)+(t?' '+t.replace(/^☕ /,''):'')}}
 if(!t)return null;const P=PLL;if(!P)return{sum:t,det:''};
 let sum='',bar='';const span=Math.max(P.E-P.n,30*M),pos=x=>Math.max(0,Math.min(100,(x-P.n)/span*100)),due=P.k!=='ok'&&P.b<=P.n+6e4;
 const W=(k,a,b)=>b<=P.n+6e4?'<b class="bkx">now</b>':k==='win'?(b-a<5*M?'at '+H5(a):`${H5(a)}–${H5(b)}`):`by ${H5(b)}`,
  seg=(a,b,c)=>`<i class="h-tlw${c?' '+c:''}" style="left:${pos(a).toFixed(1)}%;width:${Math.max(2,pos(b)-pos(a)).toFixed(1)}%"></i>`,
  item=x=>`<div class="bki">${x.pre?`<span class="bkp">${x.pre}</span>`:''}<span class="bkn${x.c?' '+x.c:''}">${x.len}<small>min</small></span><span class="bkt">${x.t}</span>${x.best?`<span class="bkb">best ${x.best}</span>`:''}</div>`,
  row=(lab,items,segs)=>`<div class="bkr">${lab?`<div class="bkl">${lab}</div>`:''}${items.map(item).join('')}<div class="h-tl" aria-hidden="true">${segs}</div></div>`;
 if(P.k==='ok')sum=`<div class="bkh"><span>☕ Your breaks</span><span class="bkc ok">✓ Covered</span></div><div class="bkok">Enough breaks for this shift${P.tkm?' ('+P.tkm+' min)':''}. Nothing more needed by law if you finish on time.</div>`;
 else{let SP=P.tkm===0&&!P.half&&P.len>=30&&!due?plSplit({n:q.n,E:q.E,w0:q.w0,d0:q.d0,Dr:q.Dr},P.len):null;
  P.sp=SP;
  const one=[{len:P.len,t:W(P.k,P.a,P.b),c:due?'bkx':''}];if(P.then)one.push({pre:'then',len:P.then.len||15,t:W('win',P.then.a,P.then.b),c:'b2'});
  const s1=seg(P.k==='win'?P.a:P.n,Math.max(P.b,P.n+2*M),P.k==='win'?'':'by')+(P.then?seg(P.then.a,P.then.b,'b2'):'');
  const nx=SP?Math.min(P.b,SP.l1):P.b;
  const tot1=P.len+(P.then?(P.then.len||15):0);
  sum=`<div class="bkh"><span>☕ ${q.plan?'Breaks':'Your breaks'}</span><span class="bkc${due&&!q.plan?' due':''}">${q.plan?(SP?P.len:tot1)+' min needed':due?'Due now':'Next by '+H5(nx)}</span></div>`;
  /* planning a shift: the 15 then 30 first (how most days go), the 45 in one go under it; on the day, the one in one go first */
  const rSp=SP?row(q.plan?'Split':'Or split',[{len:15,t:'by '+H5(SP.l1),best:SP.now?'now':H5(SP.t1),c:'b2'},{pre:'then',len:SP.l2,t:`${H5(SP.a2)}–${H5(SP.b2)}`,best:H5(SP.t2)}],seg(P.n,SP.l1,'b2 by')+seg(SP.a2,SP.b2)):'';
  sum+=q.plan&&SP?rSp+row('Or in one go',one,s1):row(SP?'In one go':'',one,s1)+rSp;
  if(SP){}else if(!due&&P.len>=45&&!P.half)sum+=`<div class="bkn2">Or split it: 15 ${P.k==='win'?'any time before '+H5(P.b):'now or soon'}, then the other ${P.len-15} ${P.k==='win'?'between '+H5(P.a)+' and '+H5(P.b):'by '+H5(P.b)}.</div>`;
  else if(P.half&&P.len>=30)sum+=`<div class="bkn2">In one go: it finishes the 15 you had.</div>`;
  bar=`<div class="h-tll"><span>${q.plan?'Start':'Now'} ${H5(P.n)}</span><span>Finish ${H5(P.E)}</span></div>`}
 if(!q.plan&&q.d0>0&&!due){const dl=Math.max(0,270*M-q.d0),fm2=x=>x<H?Math.round(x/M)+' min':fmt(x);if(P.k!=='ok'||dl<2*H)sum+=`<div class="bkd">🚛 <b>Driving:</b> ${fm2(dl)} left before you need a ${q.half?'30 minute break (it finishes the 15 you had)':'45 minute break (or the 30 of a split)'}${q.drv?` · <b>${H5(q.n+dl)}</b> if you keep driving`:''}.</div>`}
 /* what changes if the day is shorter or longer than planned: total work at the planned finish against 6 and 9 hours */
 const TW=P.tot+Math.max(0,P.R0),L=[],nd=P.dv?45:0,nw=x=>x>9*H?45:x>6*H?30:0,now=Math.max(nw(TW),nd);
 if(P.then)L.push(`<b>Finish sooner:</b> the extra 15 minutes is only because you would work more than 6 hours after your ${P.len} minute break. If you are done by about ${H5(P.b+P.len*M+6*H)}, you do not need it.`);
 if(P.k!=='ok'&&!P.then&&P.tkm>=now)L.push(`<b>Finish sooner:</b> your breaks already add up to enough. This one is only because of the 6 hours of work in a row, so if you are done by about ${H5(P.b)}, you do not need it.`);
 if(P.tkm<now){if(TW>9*H&&Math.max(30,nd)<now)L.push(`<b>Finish sooner:</b> if you are done by about ${H5(P.E-(TW-9*H))} (9 hours of work), 30 minutes of breaks in total is enough.`);
  else if(TW>6*H&&TW<=9*H&&nd<now)L.push(`<b>Finish sooner:</b> if you are done by about ${H5(P.E-(TW-6*H))} (6 hours of work), you need no break by law.`)}
 if(TW<=6*H)L.push(`<b>Run longer:</b> if you go past about ${H5(P.E+(6*H-TW))} (over 6 hours of work), you need 30 minutes of breaks in total.`);
 else if(TW<=9*H)L.push(`<b>Run longer:</b> if you go past about ${H5(P.E+(9*H-TW))} (over 9 hours of work), you need 45 minutes in total, so 15 more.`);
 if(P.sp){const sp=P.sp;L.unshift(`<b>Which to choose:</b> whichever happens. Both cover the driving and working time rules up to your finish.${P.k==='win'?` A ${P.len} in one go before ${H5(P.a)} is allowed, but then you would need another 15 later.`:''}`,`<b>15, then ${sp.l2}:</b> the 15 restarts your 6 hours of work in a row${P.dv?(q.d0>0?' and counts as the first part of your driving break':' and, once you have started driving, counts as the first part of your driving break')+'. It must be 15 first, then '+sp.l2+': the other way round does not count for driving':''}. Take the ${sp.l2} no more than 6 hours of work after the 15. An early 15 is allowed, but the earlier it is, the tighter the window for the ${sp.l2}; Today works that window out again once you log the 15.${q.drv&&q.d0>0?` If you drive non-stop, both parts have to be done by ${H5(q.n+Math.max(0,270*M-q.d0))}, when you reach 4h 30m of driving.`:''}`)}
 L.push(`<b>Slower or quicker than planned?</b> The times start from your planned shift and move as you log driving, work and breaks. Whatever happens: never more than 6 hours of work in a row, and a 45 minute break (or 15 then 30) by 4h 30m of driving.`);
 return{sum:sum+bar,det:`<p>${t}</p>${L.map(x=>`<p>${x}</p>`).join('')}`}}
/* Today, when you are off: is the time off you are on now your weekly rest in the plan? (No other break of 24 hours or more
   starts before the weekly rest is due.) Then the daily rest being done does not mean you are free to work: a weekly rest is at
   least 24 hours (reduced) or 45 (full, and needed after a reduced one). Returns what the Today card should say, or null. */
function plWkNow(){if(st.active&&st.act!=='r')return null;const n=Date.now(),sp=plSpans(),OFF=plOffs(sp),NX=plNext(sp,OFF),I=typeof wrInfo==='function'?wrInfo():null;
 if(!NX||!NX.now||NX.longRest||!I||I.anc===null)return null;const b=NX.now,due=I.lastEnd+144*H,full=!!I.full45,min=b.s+(full?45:24)*H,f=x=>fmt(x).replace(/ 00m$/,'');
 if(b.s>due||n>=b.s+45*H)return null;const back=b.open?'':` Your next planned shift is ${dmy(b.e)}.`;
 if(n<min)return{big:'Resting',cap:'weekly rest',ns:dmy(min),sub:`Your plan makes this your weekly rest. It has to start by ${dmy(due)}, and your plan has no other break of 24 hours or more before then. A weekly rest lasts at least ${full?'45 hours (your last one was reduced, so this one must be full)':'24 hours, or 45 for a full one'}, so do not start work before ${dmy(min)}.${back}`};
 return{big:'Ready',cap:'with a reduced weekly rest',ns:'Now',sub:`Your weekly rest has reached 24 hours. If you start now it is a reduced weekly rest, and you owe ${f(b.s+45*H-n)} back within 3 weeks. Rest until ${dmy(b.s+45*H)} for a full one.${back}`}}
/* One line for the Today card before a planned shift starts: the shift and when its break goes. */
function plHeroPlan(o){const j=jobC(o.j),tc=j.tc!==false,n=Date.now();let t=`<b>${o.s.slice(0,5)}–${o.e.slice(0,5)}</b> ${esc(j.n)}`;
 /* its start has passed and it has not been started: the times as if you start now, keeping the planned length */
 let S=o.S,E=o.E;if(n>o.S+10*M){S=Math.round(n/(5*M))*5*M;E=S+(o.E-o.S);t+=` <span class="h-late">· not started yet. If you start now: about ${plHm(S)}–${plHm(E)}</span>`}
 /* the same card and words as the live advice at the start of the shift */
 /* night work: any of the shift between 00:00 and 04:00 caps working time at 10 hours */
 const ngt=(()=>{for(let d=sod(S);d<E;d=nxd(d)){if(S<plAt(d,'04:00')&&E>d)return true}return false})(),wk=E-S-(o.br||0)*M;
 if(ngt){const st4=plAt(sod(S),'04:00'),lf=S+10*H+(o.br||0)*M;t+=wk>10*H?`<span class="h-need pre" style="display:block;margin-top:6px">🌙 <b>Night work: 10 hour limit.</b> ${S<st4?`This shift starts at ${plHm(S)}, before 04:00`:'Part of this shift is between 00:00 and 04:00'}, so your working time is limited to <b>10 hours</b>. It is planned as ${fmt(wk)} of work. POA (riding as co-driver or waiting) does not count, so if enough of it is POA you can stay within 10 hours. Otherwise finish by <b>${plHm(lf)}</b>${S<st4&&S>=sod(S)?', start at 04:00 or later,':''} or check with your transport office that a workforce or collective agreement allows more. ${ib('night')}</span>`
  :`<span class="h-nt" style="display:block;margin-top:6px">🌙 Night work (before 04:00): working time is limited to 10 hours. This shift is ${fmt(wk)} of work, so it is within it. ${ib('night')}</span>`}
 const cd=plShiftCard(S,E,o.br||0,o.dr||0,tc);if(!cd)return t+'. No break needed by law.';
 return t+cd+`<span class="h-why">${plShiftWhy(S,E,o.br||0,o.dr||0,tc)}<p>These times are for a ${plHm(S)} start: once you start, the advice follows your real times and breaks.</p></span>`}
/* The break card for a planned shift (before it starts): the same look as the live one on Today. Breaks in one go (or as
   many as the shift needs), and the 15 then the rest way, with a timeline from the start to the finish. light: for the
   Plan's pop-ups, which use the page colours. null when no break is needed. */
function plShiftQ(S,E,br,dr,tc){return{n:S,E,mv:false,br:br||0,tk:0,tot:0,w0:0,d0:0,Dr:tc?(dr||0)*H:0,half:false,drv:false,plan:1}}
function plShiftCard(S,E,br,dr,tc,light){const bx=plLiveBox(plShiftQ(S,E,br,dr,tc));if(!bx||!PLL||PLL.k==='ok')return null;return `<div class="bkk${light?' bkL':''}">${bx.sum}</div>`}
/* the explanation for a planned shift: the same words the live advice would use at its start */
function plShiftWhy(S,E,br,dr,tc){const bx=plLiveBox(plShiftQ(S,E,br,dr,tc));return bx&&PLL&&PLL.k!=='ok'?bx.det:''}
/* Where the break goes when a planned shift is logged afterwards: in the middle of the advised window, so the log keeps the rules. */
function plBrkAt(S,E,br,dr,tc){const w=E-S-br*M,X=plWin(0,0,w,tc?(dr||0)*H:0);if(X&&X.ok)return S+Math.min(X.hi,Math.max(X.lo,plR5((X.lo+X.hi)/2)));return S+Math.max(0,w/2)}
/* The breaks to log for a planned shift: one in the advised window, or as many as the shift needs, each as late as allowed */
function plBrkList(S,E,br,dr,tc){br=br||0;const w=E-S-br*M,dv=tc?(dr||0)*H:0,X=plWin(0,0,w,dv);if(!br)return [];
 if(!X||X.ok)return [{at:plBrkAt(S,E,br,dr,tc),len:br*M}];
 const G=plGreedy(w,dv);if(!G||!G.length)return [{at:plBrkAt(S,E,br,dr,tc),len:br*M}];const tot=G.reduce((q,x)=>q+x.len,0);
 /* never log more break than you planned: if the shift needed more, share out what was planned (driving breaks first, none under
    15 minutes) and the rule check shows what is missing */
 if(br>tot)G[G.length-1].len+=br-tot;else if(br<tot){let left=br;const ord=G.map((x,i)=>i).sort((a,b)=>(G[b].d||0)-(G[a].d||0)||a-b);ord.forEach(i=>{const g=Math.min(G[i].len,left);G[i].len=g>=15?g:0;left-=G[i].len});
  for(let i=0;i<G.length&&left>0;i++)if(G[i].len){G[i].len+=left;left=0}for(let i=G.length-1;i>=0;i--)if(!G[i].len)G.splice(i,1)}
 let used=0;return G.map(x=>{const at=S+x.t+used;used+=x.len*M;return{at,len:x.len*M}})}
/* The shift form: chips you tap instead of dropdowns. The values live in the same inputs as before (hidden where a chip row
   sets them), so plRead and both forms keep working. plFsync marks the chosen chips and writes the length line. */
function plPresets(){const C={};(st.plan||[]).concat(st.pat||[],st.rota||[]).forEach(x=>{if(x.s&&x.e){const k=x.s.slice(0,5)+'-'+x.e.slice(0,5);C[k]=(C[k]||0)+1}});
 const L=Object.keys(C).sort((a,b)=>C[b]-C[a]).slice(0,4);return L.length?L:['09:00-17:00','07:00-15:00']}
function plFields(p){const J=jobs(),jj=p.j||st.cj||J[0].id,br=p.br===undefined?30:p.br,pr=plPresets(),
  /* a new shift starts at the time you used last (or your most usual shift), so often there is nothing to type */
  had=(st.plan||[]).concat(st.pat||[],st.rota||[]).some(x=>x.s&&x.e);let s0=p.s||st.plS||'',e0=p.e||(st.plS?plAddM(st.plS,st.plLen||720):'');if(!s0&&had)[s0,e0]=pr[0].split('-');
 const dr=p.dr===undefined?(jobC(jj).tc!==false?4.5:''):p.dr;
 return `${J.length>1?`<div class="fsec"><div class="flb">Job</div><div class="fchips">${J.map(x=>`<button type="button" class="fchip fjob" data-fk="j:${x.id}" style="--jc:${jobCol(x.id)}"><i></i>${esc(x.n)}${x.tc===false?'<small>no tacho</small>':''}</button>`).join('')}</div></div>`:''}<input type="hidden" id="pfj" value="${jj}">
 <div class="fsec"><div class="flb">Time</div><div class="ftimes"><label class="ftime"><span>Start</span><input type="time" id="pfs" value="${s0}"></label><span class="farr" aria-hidden="true">→</span><label class="ftime"><span>Finish</span><input type="time" id="pfe" value="${e0}"></label></div>
 <div class="fgrid" style="--n:6" role="group" aria-label="Shift length">${[8,9,10,11,12,13].map(h=>`<button type="button" class="fchip" data-fk="L:${h}" aria-label="${h} hour shift">${h}h</button>`).join('')}</div>
 ${pr.length?`<div class="fusual"><span>Usual</span>${pr.slice(0,3).map(t=>`<button type="button" class="fchip" data-fk="t:${t}">${t.replace('-','–')}</button>`).join('')}</div>`:''}<div class="fsum" id="pfsum"></div>
 <input type="checkbox" id="pfrv" checked hidden></div>
 <div class="fsec frow" id="pfdw"><span class="frl">🚛 Driving<small>Roughly, in hours</small></span><span class="fst"><button type="button" data-fk="d:-0.5" aria-label="Less driving">−</button><input type="number" id="pfd" min="0" max="15" step="0.5" inputmode="decimal" value="${dr}" placeholder="0" aria-label="Driving expected, in hours"><button type="button" data-fk="d:0.5" aria-label="More driving">+</button></span></div>
 <div class="fsec"><div class="flb">Breaks in all <small class="flbs">Minutes. 45 can be one break, or 15 then 30.</small></div><div class="fgrid" style="--n:6" role="group" aria-label="Breaks in all">${[0,15,30,45,60,90].map(v=>`<button type="button" class="fchip" data-fk="b:${v}" aria-label="${v?v+' minutes of breaks':'No break'}">${v||'None'}</button>`).join('')}</div><input type="hidden" id="pfb" value="${br}"><div class="note warn" id="pfbn" hidden>At least 45, for 4h 30m or more of driving.</div>
 <label class="fsw frow"><span>Paid break<small>Paid or not, it never counts as work.</small></span><span class="swt"><input type="checkbox" id="pfbp"${p.bp?' checked':''}><i></i></span></label></div>
 <div class="fsec"><div class="flb">Planned work <small class="flbs">Optional. Tick them off on Today as you go.</small></div><div class="pfpw">${[['pd','📦 Drops','drops',p.pd||0],['pr','📥 Reloads','reloads',p.pr||0],['pv','🔄 Swaps','vehicle swaps',p.pv||0]].map(([k,t,w,v])=>`<span class="pfc"><small>${t}</small><span class="pfcs"><button type="button" data-fk="${k}:-1" aria-label="One fewer ${w.replace(/s$/,'')}">−</button><b id="pf${k}v" aria-label="${w}">${v}</b><button type="button" data-fk="${k}:1" aria-label="One more ${w.replace(/s$/,'')}">+</button></span><input type="hidden" id="pf${k}" value="${v}"></span>`).join('')}</div></div>`}
/* What a shift needs, from what is picked: breaks (how long, why, when) and the rest before and after it. ok, warn or bad each. */
function plReq(s0,e0,q,tc,sp,raw){const L=[],work=e0-s0-q.br*M,dv=tc?q.dr*H:0,W=work>9*H?45:work>6*H?30:0,Dn=dv>=270*M?45:0,need=Math.max(W,Dn),why=[];
 if(W)why.push(fmt(work).replace(/ 00m$/,'')+' of work'+(W===45?' (over 9 hours)':' (over 6 hours)'));if(Dn)why.push(fmt(q.dr*H).replace(/ 00m$/,'')+' of driving (4h 30m or more)');
 L.push(need?[q.br>=need?'ok':'bad',`<b>Breaks:</b> at least ${need} minutes, for ${why.join(' and ')}. You have ${q.br||0} min${q.br>=need?'.':', so add more.'}`]:['ok','<b>Breaks:</b> none needed by law (up to 6 hours of work and under 4h 30m of driving).']);
 if(need||q.br)L.push(['mut','<b>When:</b> '+plBrk(s0,e0,q.br,q.dr,tc)]);
 const pe=sp.filter(x=>x.id!=='new'&&x.e<=s0).reduce((m,x)=>Math.max(m,x.e),0),ns=sp.filter(x=>x.id!=='new'&&x.s>=e0).reduce((m,x)=>Math.min(m,x.s),Infinity);
 if(pe){const g=s0-pe;L.push([g>=11*H?'ok':g>=9*H?'warn':'bad',`<b>Rest before:</b> ${fmt(g)} since your last shift ended ${dmy(pe)}. You need 11 hours${g>=11*H?'.':g>=9*H?' (9 is allowed up to 3 times between weekly rests).':', or at least 9 as a reduced rest.'}`])}
 if(ns!==Infinity){const g=ns-e0;L.push([g>=11*H?'ok':g>=9*H?'warn':'bad',`<b>Rest after:</b> ${fmt(g)} before your next shift ${dmy(ns)}. You need 11 hours${g>=11*H?'.':g>=9*H?' (9 is allowed up to 3 times between weekly rests).':', or at least 9 as a reduced rest.'}`])}
 if(raw)return L;return L.map(plReqH).join('')}
const plReqH=x=>`<div class="freq ${x[0]}"><b class="fi">${x[0]==='ok'?'✓':x[0]==='warn'?'⚠':x[0]==='bad'?'✕':x[0]==='inf'?'ℹ':'☕'}</b><span>${x[1]}</span></div>`;
/* After a shift or repeat is saved: if it lands on top of another planned shift (a rolling rota can do this), ask which one
   to work on those days, so two shifts never clash. snap holds the plan before the change, for go back. */
function plClash(id,snap,done,back){const n=Date.now(),O=plOcc(sod(n),n+400*864e5),me=o=>o.pat===id||o.oid===id,mine=O.filter(me),C=[];
 mine.forEach(a=>O.forEach(b=>{if(me(b))return;if(a.S<b.E&&b.S<a.E)C.push([a,b])}));
 if(!C.length)return done();
 const nm=o=>`${dlong(o.S)}: ${esc(jobC(o.j).n)} ${o.s.slice(0,5)}–${o.e.slice(0,5)} <small>(${plKind(o).toLowerCase()})</small>`,uniq=L=>[...new Map(L.map(o=>[o.oid,o])).values()].sort((a,b)=>a.S-b.S),
  lst=L=>'<div class="note" style="margin:4px 0 0">'+L.slice(0,6).map(nm).join('<br>')+(L.length>6?'<br>and '+(L.length-6)+' more':'')+'</div>',
  old=uniq(C.map(c=>c[1])),nw=uniq(C.map(c=>c[0])),one=old.filter(o=>!o.pat).length;
 mo(`<h3>Shifts Clash</h3><p>This lands on top of ${old.length} shift${old.length>1?'s':''} already in your plan. Only one can stay on those days.</p>
 <div class="bx" style="margin-top:8px"><div class="lbl">Already planned</div>${lst(old)}</div>
 ${one?`<p class="note warn" style="margin-top:8px">⚠ ${one} of these ${one>1?'are single shifts you added':'is a single shift you added'}. Keeping the new one removes ${one>1?'them':'it'}.</p>`:''}
 <button class="tg big fpri" data-k="od">Keep the ones already planned<small style="display:block;font-weight:400;opacity:.85">The new one is left off those ${nw.length} day${nw.length>1?'s':''}</small></button><button class="tg big" data-k="nw">Keep the new one<small style="display:block;font-weight:400;opacity:.85">Removes the ${old.length} shift${old.length>1?'s':''} listed above</small></button><button class="tg big" data-k="bk">Go back and change it</button>`);
 mcb={nw:()=>{old.forEach(o=>plHide(o,id));done();plUndo(snap,`Removed ${old.length} clashing shift${old.length>1?'s':''}.`)},od:()=>{nw.forEach(o=>{const w=C.find(c=>c[0].oid===o.oid)[1];plHide(o,w.pat||w.oid)});done()},bk:()=>{plRest(snap);back()}}}
const plSnap=()=>JSON.stringify({pat:st.pat||[],plan:st.plan||[],plx:st.plx||[],rota:st.rota||[],plxc:st.plxc||{}});
function plRest(j){const s=JSON.parse(j);['pat','plan','plx','rota','plxc'].forEach(k=>{if(s[k]!==undefined)st[k]=s[k]})}
/* Take one planned shift off the plan. A repeat or rota day is hidden; if it was hidden because something else won a clash,
   that is remembered (plxc), so the day comes back if the winner is removed later. */
function plHide(o,win){if(o.pat){if(!(st.plx||[]).includes(o.oid))st.plx=(st.plx||[]).concat(o.oid);if(win){st.plxc=Object.assign({},st.plxc);st.plxc[o.oid]=win}else if(st.plxc&&st.plxc[o.oid]){st.plxc=Object.assign({},st.plxc);delete st.plxc[o.oid]}}
 else{st.plan=(st.plan||[]).filter(x=>x.id!==o.oid);plUnhide(o.oid)}}
/* Bring back days that were only hidden because the shift or repeat wid won a clash (from a date onwards) */
function plUnhide(wid,from){const C=st.plxc||{},back=Object.keys(C).filter(k=>C[k]===wid&&(!from||k.split('|')[1]>=from));if(!back.length)return;
 const B=new Set(back);st.plx=(st.plx||[]).filter(k=>!B.has(k));st.plxc=Object.assign({},C);back.forEach(k=>delete st.plxc[k])}
/* After anything is removed: a bar with Undo for 15 seconds */
let plUT=0;function plUndo(snap,msg,restore){let el=$('plu');if(!el){el=document.createElement('div');el.id='plu';el.setAttribute('role','status');document.body.appendChild(el)}
 el.innerHTML=`<span>${msg}</span><button class="tg" type="button">Undo</button>`;el.hidden=false;clearTimeout(plUT);plUT=setTimeout(()=>{el.hidden=true},15000);
 el.querySelector('button').onclick=()=>{if(restore)restore(JSON.parse(snap));else{plRest(snap);save();plRender()}el.hidden=true;if(!$('mo').hidden)moX()}}
function plFsync(){const w=$('mo');if(!w||!$('pfs'))return;const on=(k,v)=>w.querySelectorAll(`[data-fk^="${k}:"]`).forEach(b=>b.classList.toggle('on',b.dataset.fk===k+':'+v));
 {const tc=jobC($('pfj').value).tc!==false,dv=tc?parseFloat(($('pfd')||{}).value)||0:0,need=dv>=4.5?45:0;if(need&&+$('pfb').value<need)$('pfb').value=need;
  w.querySelectorAll('[data-fk^="b:"]').forEach(b=>{const v=+b.dataset.fk.slice(2);b.disabled=v<need;b.classList.toggle('foff',v<need)});if($('pfbn'))$('pfbn').hidden=!need}
 on('j',$('pfj').value);on('b',$('pfb').value);if($('pft')){const t=$('pft');on('u',t.dataset.u||(t.value?'d':'0'))}on('t',$('pfs').value+'-'+$('pfe').value);if($('pfr'))on('r',$('pfr').value);if($('pfdt')){const v=$('pfdt').value;on('dt',v);const dp=w.querySelector('.fdpick');if(dp){const inD=!!w.querySelector('[data-fk="dt:'+v+'"]'),dt=v?new Date(pdt(v)):null;dp.classList.toggle('on',!!v&&!inD);$('pfdtw').textContent=v&&!inD?dt.toLocaleDateString('en-GB',{weekday:'short'}):'Other';$('pfdtl').textContent=v&&!inD?dt.getDate()+' '+dt.toLocaleDateString('en-GB',{month:'short'}):'📅 date'}}
 const s=tmin($('pfs').value),e=tmin($('pfe').value),sm=$('pfsum');if(!isNaN(s)&&!isNaN(e)){let L0=e-s;if(L0<=0)L0+=1440;on('L',L0%60?'x':String(L0/60))}if(sm){if(isNaN(s)||isNaN(e)||s===e){sm.textContent='';return}let L=e-s;if(L<=0)L+=1440;const wk=Math.max(0,L-(+$('pfb').value||0));
  sm.innerHTML=`<b>${fmt(L*M).replace(/ 00m$/,'')}</b> shift · <b>${fmt(wk*M).replace(/ 00m$/,'')}</b> of work${e<=s?' · <span class="warn">finishes the next day</span>':''}`}}
document.addEventListener('click',e=>{const b=e.target.closest('#mo [data-fk]');if(!b)return;const[k,v]=b.dataset.fk.split(/:(.*)/s);
 if(k==='j'){$('pfj').value=v;plDrv();/* a tacho job starts with the usual 4h 30m of driving */if(jobC(v).tc!==false&&!(parseFloat($('pfd').value)>0))$('pfd').value=4.5}else if(k==='t'){const[a,c]=v.split('-');$('pfs').value=a;$('pfe').value=c;$('pfe').dataset.len=((tmin(c)-tmin(a))%1440+1440)%1440||720}else if(k==='b')$('pfb').value=v;else if(k==='r')$('pfr').value=v;else if(k==='dt')$('pfdt').value=v;
 else if(k==='L'){const s=tmin($('pfs').value);$('pfe').dataset.len=+v*60;if(!isNaN(s))$('pfe').value=plAddM($('pfs').value,+v*60)}
 else if(k==='pd'||k==='pr'||k==='pv'){const x=$('pf'+k),nv=Math.max(0,Math.min(k==='pd'?30:5,(+x.value||0)+ +v));x.value=nv;$('pf'+k+'v').textContent=nv}
 else if(k==='u'){const t=$('pft'),w=$('pftw');if(v==='0'){t.value='';w.hidden=true}else if(v==='d'){w.hidden=false;t.focus&&t.focus()}else{const f=$('pff').value?pdt($('pff').value):sod(Date.now());t.value=ymd(f+(+v-1)*864e5);w.hidden=false}t.dataset.u=v}
 else if(k==='d'){const x=$('pfd');x.value=Math.max(0,Math.min(15,(parseFloat(x.value)||0)+ +v))}
 plFsync();b.dispatchEvent(new Event('input',{bubbles:true}))});
document.addEventListener('input',e=>{if(e.target.closest&&e.target.closest('#mo')&&$('pfs')){
 /* the finish follows the start: your usual shift length (12 hours unless you use another), or the length you picked here
    (a length button, or a finish you set). Editing a shift works the same, so moving the start moves the finish with it. */
 const f=$('pfe');if(e.target.id==='pfe'){const a=tmin($('pfs').value),b=tmin(f.value);if(!isNaN(a)&&!isNaN(b))f.dataset.len=((b-a)%1440+1440)%1440||720}
 else if(e.target.id==='pfs'&&e.target.value)f.value=plAddM(e.target.value,+f.dataset.len||st.plLen||720);plFsync()}});
const plAddM=(v,m)=>{const[h,mi]=v.split(':').map(Number);const t=((h*60+mi+m)%1440+1440)%1440;return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
/* a job without a tachograph has no driving to plan, so hide that box */
function plDrv(){const w=$('pfdw'),j=$('pfj');if(w&&j)w.hidden=jobC(j.value).tc===false}
function plRead(){return{pd:+(($('pfpd')||{}).value||0),pr:+(($('pfpr')||{}).value||0),pv:+(($('pfpv')||{}).value||0),j:$('pfj').value,s:$('pfs').value,e:$('pfe').value,br:+$('pfb').value,bp:$('pfbp')&&$('pfbp').checked?1:0,rv:$('pfrv')&&$('pfrv').checked?1:0,dr:jobC($('pfj').value).tc===false?0:parseFloat($('pfd').value)||0}}
function plForm(p){p=p||{};const isNew=!p.id&&!p.fromPat;const t0=sod(Date.now()),d0=p.d||ymd(t0),days=[];for(let k=0;k<7;k++)days.push(ymd(t0+k*864e5));
 const dchip=x=>{const t=pdt(x),dt=new Date(t);return `<button type="button" class="fchip fday" data-fk="dt:${x}"><b>${t===t0?'Today':dt.toLocaleDateString('en-GB',{weekday:'short'})}</b><span>${dt.getDate()} ${dt.toLocaleDateString('en-GB',{month:'short'})}</span></button>`};
 /* the next 7 days, and a last box that opens the calendar for any other date */
 mo(`<h3>${isNew?'Add Shift':'Edit Shift'}</h3><div class="fform"><div class="fsec"><div class="flb">Day</div><div class="fdays">${days.map(dchip).join('')}<label class="fchip fday fdpick"><b id="pfdtw">Other</b><span id="pfdtl">📅 date</span><input type="date" id="pfdt" value="${d0}" aria-label="Another date"></label></div></div>${plFields(p)}
 <label class="frow fsec"><span class="frl">Repeat</span><select id="pfr" class="fsel">${[['0','Just this day'],['1','Every week'],['2','Every 2 weeks'],['3','Every 3 weeks'],['4','Every 4 weeks']].map(x=>`<option value="${x[0]}">${x[1]}</option>`).join('')}</select></label>
 <div class="fsec fchk" aria-live="polite"><div id="pfiss"><div class="note">Checking…</div></div></div><div class="note bad" id="pferr" role="alert"></div></div>
 ${isNew?'<button class="flink" data-k="rpl">Repeating shifts and rotas</button>':`${p.direct&&p.d?'<button class="flink" data-k="dayv">More for this day: breaks, add another shift</button>':''}<button class="tg big fdel" data-k="del">${p.fromPat?'Remove this day':'Remove shift'}</button>`}<button class="tg big fpri" data-k="ok">${isNew?'Add shift':'Save changes'}</button><button class="tg big" data-k="no">Cancel</button>`);plDrv();plFsync();
 const build=()=>{const v=plRead(),d=$('pfdt').value;if(!d||!v.s||!v.e){$('pferr').textContent='Enter the date, start and finish.';return null}if(v.s===v.e){$('pferr').textContent='Start and finish cannot be the same.';return null}$('pferr').textContent='';return Object.assign({id:p.id||plId(),d},v)};
 const show=q=>{const s0=plAt(pdt(q.d),q.s);let e0=plAt(pdt(q.d),q.e);if(e0<=s0)e0=plAt(nxd(pdt(q.d)),q.e);const j=jobC(q.j),tc=j.tc!==false,w=Math.max(0,e0-s0-q.br*M);
  const sk=p.id||p.fromPat,sp=plSpans({s:s0,e:e0,w,dv:tc?Math.min(w,q.dr*H):0,tc,br:q.br,id:'new'},sk),I=plCheck(sp),I0=plCheck(plSpans(null,sk)),L=(I.get('new')||[]).slice();
  I.forEach((A,k)=>{if(k==='new')return;const o=sp.find(x=>x.id===k);A.forEach(x=>{if(x.lv!=='i'&&!(I0.get(k)||[]).some(y=>y.t===x.t))L.push({lv:x.lv,t:'It would affect your '+(o&&o.o?esc(jobC(o.o.j).n)+' shift on '+dlong(o.s):'other shift')+': '+x.t})})});
  /* what needs a look first; the checks that passed fold away */const Rq=plReq(s0,e0,q,tc,sp,true),pb=L.map(x=>[x.lv==='r'?'bad':x.lv==='a'?'warn':'inf',x.t]),top=Rq.filter(x=>x[0]==='bad'||x[0]==='warn').concat(pb),okL=Rq.filter(x=>x[0]==='ok'),when=Rq.filter(x=>x[0]==='mut');
  $('pfiss').innerHTML=(top.length?top.map(plReqH).join(''):'<div class="freq ok"><b class="fi">✓</b><span><b>No rules broken</b> by this shift.</span></div>')+(okL.length||when.length?`<details class="fdet"><summary>${when.length?'When to take breaks, and the checks':'The checks'}</summary>${when.concat(okL).map(plReqH).join('')}</details>`:'');return L};
 let lt=0;const live=()=>{clearTimeout(lt);lt=setTimeout(()=>{if(!$('pfiss'))return;const v=plRead(),d=$('pfdt').value;if(d&&v.s&&v.e&&v.s!==v.e)show(Object.assign({id:p.id||plId(),d},v));else $('pfiss').innerHTML='<div class="note">Enter a start and finish to check.</div>'},250)};
 $('mo').querySelector('.fform').addEventListener('input',live);$('mo').querySelector('.fform').addEventListener('change',live);live();
 mcb={no:()=>{moX();if(p.d&&!p.direct)plDay(pdt(p.d))},rpl:()=>plPatList(),dayv:()=>{moX();plDay(pdt(p.d))},del:()=>{const sn=plSnap();plHide(p.fromPat?{pat:p.fromPat.split('|')[0],oid:p.fromPat}:{oid:p.id});save();plRender();moX();if(p.d&&!p.direct)plDay(pdt(p.d));plUndo(sn,'Shift removed.')},ok:()=>{const q=build();if(!q)return;const snap=plSnap();let cid=q.id;{const a=tmin(q.s),b=tmin(q.e);st.plS=q.s;st.plLen=((b-a)%1440+1440)%1440||720}
  if(+$('pfr').value){const wd=(new Date(pdt(q.d)).getDay()+6)%7;cid=plId();st.pat=(st.pat||[]).concat({id:cid,j:q.j,days:[wd],s:q.s,e:q.e,br:q.br,bp:q.bp,dr:q.dr,rv:q.rv,pd:q.pd,pr:q.pr,pv:q.pv,from:q.d,ev:+$('pfr').value});if(!isNew)st.plan=(st.plan||[]).filter(x=>x.id!==p.id);if(p.fromPat){st.plx=(st.plx||[]).concat(p.fromPat);/* the new repeat replaces the old one from this day on, so the two do not both appear */const pid=p.fromPat.split('|')[0];st.pat=(st.pat||[]).map(r=>r.id===pid&&!(r.to&&pdt(r.to)<pdt(q.d))?Object.assign({},r,{to:ymd(pdt(q.d)-864e5)}):r)}}
  else{if(p.fromPat)st.plx=(st.plx||[]).concat(p.fromPat);st.plan=(st.plan||[]).filter(x=>x.id!==q.id).concat(q)}
  plClash(cid,snap,()=>{save();plRender();moX();plUndo(snap,`${isNew?'Shift added':'Shift saved'}: ${new Date(pdt(q.d)).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})}, ${q.s.slice(0,5)}–${q.e.slice(0,5)}.`)},()=>plForm(p))}}}
/* Repeating shifts as a calendar: the days your repeats fall on are filled in each job's colour. Tap a day to edit its repeat
   (or start a new one from that day), or tap a repeat underneath. */
function plPatList(m){const R=st.pat||[],D=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],t0=sod(Date.now());if(m==null){const t=new Date(t0);t.setDate(1);m=t.getTime()}
 const md=new Date(m),gs=wkS(m),me=new Date(md.getFullYear(),md.getMonth()+1,1).getTime(),ge=nwk(wkS(me-864e5)),occ=plOcc(gs,ge).filter(o=>o.pat),byD={};
 occ.forEach(o=>{const k=sod(o.S);(byD[k]=byD[k]||[]).push(o)});let g='';
 for(let d=gs;d<ge;d=nxd(d)){const L=byD[d]||[],c=L[0]?jobCol(jobC(L[0].j).id):'',inM=new Date(d).getMonth()===md.getMonth();
  g+=`<button type="button" class="prc${inM?'':' plo'}${d===t0?' plt':''}${L.length?' on':''}" data-k="pd:${d}"${c?` style="--jc:${c}"`:''}><span class="pln">${new Date(d).getDate()}</span>${L.map(o=>`<span class="prt">${o.s.slice(0,5)}<small>–${o.e.slice(0,5)}</small></span>`).join('')}</button>`}
 mo(`<h3>Repeats and Rotas</h3><p class="note" style="margin-top:-4px">Coloured days are your repeating shifts and rotas. Tap one to change it, or tap an empty day to start a new repeat from there.</p>
 <div class="tr" style="margin:6px 0 8px;gap:6px"><button class="tg" data-k="pm:-1" aria-label="Previous month">‹</button><b style="flex:1;text-align:center;font-size:16px">${md.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</b><button class="tg" data-k="pm:1" aria-label="Next month">›</button></div>
 <div class="plg">${D.map(x=>`<div class="plh">${x}</div>`).join('')}${g}</div>
 ${(st.rota||[]).length?`<div class="flb" style="margin:14px 0 6px">Your rotas</div><div class="fchips">${st.rota.map(r=>{const j=jobC(r.j),old=r.to&&pdt(r.to)<t0;return `<button type="button" class="fchip fjob frep${old?' foff':''}" data-k="ro:${r.id}" style="--jc:${jobCol(j.id)}"><i></i><span><b>${esc(j.n)} · ${r.weeks.length} week rota</b><small>${r.weeks.map((w,i)=>'Week '+(i+1)+': '+(w.length?w.slice().sort().map(x=>D[x]).join(', '):'off')).join(' · ')} · ${r.s}–${r.e}${r.on&&pdt(r.on)>t0?' · starts '+new Date(pdt(r.on)).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):''}${r.to?(pdt(r.to)<t0?' · ended ':' · until ')+new Date(pdt(r.to)).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):''}</small></span></button>`}).join('')}</div>`:''}${R.length?`<div class="flb" style="margin:14px 0 6px">Your repeats</div><div class="fchips">${R.map(r=>{const j=jobC(r.j),old=r.to&&pdt(r.to)<t0;return `<button type="button" class="fchip fjob frep${old?' foff':''}" data-k="ed:${r.id}" style="--jc:${jobCol(j.id)}"><i></i><span><b>${esc(j.n)}</b><small>${r.days.map(i=>D[i]).join(', ')} · ${r.s}–${r.e} · ${ordW(r.ev)}${r.to?' · until '+new Date(pdt(r.to)).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):''}</small></span></button>`}).join('')}</div>`:'<p class="note" style="margin-top:10px">No repeating shifts yet.</p>'}
 <button class="tg big fpri" data-k="rota" style="margin-top:14px">Add a rota (weeks that differ)</button><button class="tg big" data-k="new">Add a repeating shift (same every week)</button><button class="tg big" data-k="no">Close</button>`);
 mcb={no:moX,new:()=>plPatForm(null),'pm:-1':()=>{const x=new Date(m);x.setMonth(x.getMonth()-1);plPatList(x.getTime())},'pm:1':()=>{const x=new Date(m);x.setMonth(x.getMonth()+1);plPatList(x.getTime())}};
 R.forEach(r=>mcb['ed:'+r.id]=()=>plPatForm(r));(st.rota||[]).forEach(r=>mcb['ro:'+r.id]=()=>plRotaForm(r));mcb.rota=()=>plRotaForm(null);
 for(let d=gs;d<ge;d=nxd(d)){const L=byD[d]||[];mcb['pd:'+d]=()=>{const ids=[...new Set(L.map(o=>o.pat))],RO=st.rota||[],ed=id=>{const ro=RO.find(r=>r.id===id);return ro?plRotaForm(ro):plPatForm(R.find(r=>r.id===id))};if(!ids.length)return plPatForm(null,ymd(d));if(ids.length===1)return ed(ids[0]);
  mo(`<h3>Which Repeat?</h3>${ids.map(id=>{const r=R.find(x=>x.id===id)||RO.find(x=>x.id===id),j=jobC(r.j);return `<button class="tg big" data-k="w:${id}">${esc(j.n)} ${r.s}–${r.e}${r.weeks?' (rota)':''}</button>`}).join('')}<button class="tg big" data-k="no">Back</button>`);mcb={no:()=>plPatList(m)};ids.forEach(id=>mcb['w:'+id]=()=>ed(id))}}}
/* A rota: 2 to 6 weeks that each have their own days, rolling round. You say which week this week is; the times, break and
   driving are the same for every rota day, and any single day can still be changed from the calendar. */
function plRotaForm(r0){const isNew=!r0,D=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],t0=sod(Date.now()),wk=7*864e5,
  on0=r0?(r0.on||r0.from):ymd(t0),rel=(on,f,W)=>((Math.round((wkS(pdt(on))-wkS(pdt(f)))/wk)%W)+W)%W+1;
 let weeks=r0?r0.weeks.map(w=>w.slice()):[[],[],[]],on=on0,cur=r0?rel(on0,r0.from,r0.weeks.length):1,v=r0||{};
 const nm1=nwk(wkS(t0)),dshort=d=>new Date(d).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
 const draw=()=>{const keep=$('pfs')&&$('rofm')?Object.assign(plRead(),{to:$('pft').value}):null;if(keep&&$('pff').value)on=$('pff').value;v=keep?Object.assign({},v,keep):v;const W=weeks.length;if(cur>W)cur=1;
  const sw=wkS(pdt(on)),pv=[0,1,2,3].map(k=>{const ws=sw+k*wk,wi=(cur-1+k)%W;return `<div>${ws===wkS(t0)?'This week':'w/c '+new Date(ws).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}: <b>Week ${wi+1}</b> · ${weeks[wi].length?weeks[wi].slice().sort().filter(x=>k||ws+x*864e5>=pdt(on)).map(x=>D[x]).join(', ')||'no shifts left that week':'no shifts'}</div>`}).join('');
  mo(`<h3>${isNew?'Add a Rota':'Edit Rota'}</h3><p class="note" style="margin-top:-4px">For weeks that change, for example week 1 Mon to Thu, week 2 Wed to Sat, week 3 Mon, Tue, Thu and Fri. It rolls round from week 1 again after the last week.</p><div class="fform" id="rofm">
  <div class="fsec"><div class="flb">Weeks in the rota</div><div class="fgrid" style="--n:5">${[2,3,4,5,6].map(n=>`<button type="button" class="fchip${n===W?' on':''}" data-k="w:${n}" aria-label="${n} weeks">${n}</button>`).join('')}</div></div>
  <div class="fsec"><div class="flb">Days you work</div><div class="rgrid"><span></span>${D.map(x=>`<span class="rgh">${x[0]}${x[1]}</span>`).join('')}${weeks.map((w,i)=>`<span class="rgl">Week ${i+1}</span>${D.map((x,di)=>`<button type="button" class="rgc${w.includes(di)?' on':''}" data-k="t:${i}:${di}" aria-pressed="${w.includes(di)}" aria-label="Week ${i+1} ${x}">${w.includes(di)?'✓':''}</button>`).join('')}`).join('')}</div></div>
  <div class="fsec"><div class="flb">Starts on</div><div class="fchips fsm">${[[ymd(t0),'Today'],[ymd(nm1),dshort(nm1)],[ymd(nwk(nm1)),dshort(nwk(nm1))]].map(x=>`<button type="button" class="fchip${x[0]===on?' on':''}" data-k="o:${x[0]}">${x[1]}</button>`).join('')}</div><label class="fother">Or pick a date<input type="date" id="pff" value="${on}"></label><div class="note" style="margin-top:4px">Nothing from this rota is added before this date.</div></div>
  <div class="fsec"><div class="flb">${sw===wkS(t0)?'This week':'The week starting '+dshort(sw)} is</div><div class="fchips">${weeks.map((w,i)=>`<button type="button" class="fchip${i+1===cur?' on':''}" data-k="c:${i+1}">Week ${i+1}</button>`).join('')}</div><div class="fsum">${pv}</div></div>
  ${plFields(v)}
  <div class="fsec"><div class="flb">How long</div><div class="fchips">${[['0','Forever'],['28','4 weeks'],['91','3 months'],['182','6 months'],['365','1 year'],['d','Until a date']].map(x=>`<button type="button" class="fchip" data-fk="u:${x[0]}">${x[1]}</button>`).join('')}</div><label class="fother" id="pftw"${v.to?'':' hidden'}>Last day<input type="date" id="pft" value="${v.to||''}"></label></div>
  ${isNew?'':plHidSec(r0.id)}<div class="note bad" id="pferr" role="alert"></div></div>${isNew?'':'<button class="tg big fdel" data-k="del">Remove this rota</button>'}<button class="tg big fpri" data-k="ok">${isNew?'Add rota':'Save rota'}</button><button class="tg big" data-k="no">Cancel</button>`);plDrv();plFsync();
  $('pff').onchange=()=>{if($('pff').value)draw()};
  mcb={no:plPatList,del:()=>plRotaDel(r0),ok:()=>{const q=plRead(),st0=$('pff').value,t=$('pft').value;if(!weeks.some(w=>w.length)){$('pferr').textContent='Tick at least one day.';return}if(!q.s||!q.e||q.s===q.e){$('pferr').textContent='Enter a start and finish.';return}
    if(!st0){$('pferr').textContent='Pick the date the rota starts.';return}if(t&&pdt(t)<pdt(st0)){$('pferr').textContent='The last day is before the rota starts.';return}
    const o={id:r0?r0.id:plId(),j:q.j,s:q.s,e:q.e,br:q.br,bp:q.bp,dr:q.dr,rv:q.rv,weeks:weeks.map(w=>w.slice().sort()),from:ymd(wkS(pdt(st0))-(cur-1)*wk),on:st0,made:r0&&r0.made||Date.now()};if(t)o.to=t;
    const snap=plSnap();st.rota=(st.rota||[]).filter(x=>x.id!==o.id).concat(o);plClash(o.id,snap,()=>{save();plRender();plPatList()},()=>plRotaForm(r0))}};
  if(!isNew)plHidCb(r0.id,draw);
  [ymd(t0),ymd(nm1),ymd(nwk(nm1))].forEach(x=>mcb['o:'+x]=()=>{on=x;$('pff').value=x;draw()});
  [2,3,4,5,6].forEach(n=>mcb['w:'+n]=()=>{while(weeks.length<n)weeks.push([]);weeks=weeks.slice(0,n);draw()});
  weeks.forEach((w,i)=>{D.forEach((x,di)=>mcb['t:'+i+':'+di]=()=>{weeks[i]=weeks[i].includes(di)?weeks[i].filter(y=>y!==di):weeks[i].concat(di);draw()});mcb['c:'+(i+1)]=()=>{cur=i+1;draw()}})};draw()}
/* Days taken out of a repeat or rota (removed one by one, or left off in a clash), with a way to bring them back */
function plHidSec(id){const t0=ymd(Date.now()),L=(st.plx||[]).filter(k=>k.startsWith(id+'|')&&k.split('|')[1]>=t0).sort();if(!L.length)return '';
 return `<div class="fsec"><div class="flb">Days taken out (${L.length})</div><div class="note" style="margin-bottom:6px">These days were removed from this one, or left off because another shift won a clash. Tap a day to bring it back.</div><div class="fchips fsm">${L.slice(0,24).map(k=>`<button type="button" class="fchip" data-k="hb:${k}">${new Date(pdt(k.split('|')[1])).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})} ↺</button>`).join('')}</div>${L.length>1?'<button type="button" class="tg" data-k="hball" style="margin-top:8px">Bring them all back</button>':''}</div>`}
function plHidCb(id,redraw){const t0=ymd(Date.now()),L=(st.plx||[]).filter(k=>k.startsWith(id+'|')&&k.split('|')[1]>=t0),un=K=>{const B=new Set(K);st.plx=(st.plx||[]).filter(k=>!B.has(k));if(st.plxc){st.plxc=Object.assign({},st.plxc);K.forEach(k=>delete st.plxc[k])}save();plRender();redraw()};
 L.forEach(k=>mcb['hb:'+k]=()=>un([k]));mcb.hball=()=>un(L)}
/* Remove a repeat's or rota's shifts from a day onwards (the ones before it stay) */
function plCutFrom(pid,day){const to=ymd(pdt(day)-864e5),f=x=>x.id===pid?Object.assign({},x,{to:x.to&&pdt(x.to)<pdt(to)?x.to:to}):x,gone=x=>!(x.id===pid&&pdt(x.to||'9999-01-01')<pdt(x.on||x.from));
 st.pat=(st.pat||[]).map(f).filter(gone);st.rota=(st.rota||[]).map(f).filter(gone);plUnhide(pid,day)}
/* Remove a list of planned shifts: one-offs are deleted, repeat and rota days are hidden for that day only */
function plDrop(L){L.forEach(o=>plHide(o))}
function plSelDel(){const n=Date.now(),O=plOcc(sod(n)-864e5,n+400*864e5).filter(o=>PL.sel.has(o.oid)),reps=[...new Set(O.filter(o=>o.pat).map(o=>o.pat))];if(!O.length)return;
 const one=O.filter(o=>!o.pat).length,ro=O.filter(o=>o.rot).length,rp=O.length-one-ro,parts=[one&&pl(one,'single shift'),rp&&pl(rp,'repeating shift day'),ro&&pl(ro,'rota day')].filter(Boolean);
 mo(`<h3>Remove ${O.length} Shift${O.length>1?'s':''}?</h3><p>${parts.join(', ')}.</p><p class="note">${O.slice(0,8).map(o=>dlong(o.S)+': '+esc(jobC(o.j).n)+' '+o.s.slice(0,5)+'–'+o.e.slice(0,5)+' <small>('+plKind(o).toLowerCase()+')</small>').join('<br>')}${O.length>8?'<br>and '+(O.length-8)+' more':''}</p><button class="tg big fdel" data-k="ok">Remove ${O.length>1?'these '+O.length+' shifts':'this shift'}</button>${reps.length?`<button class="tg big" data-k="fw">Remove these and every later shift of ${reps.length>1?'their repeats and rotas':'its '+(O.find(o=>o.pat).rot?'rota':'repeat')}<small style="display:block;font-weight:400;opacity:.85">Single shifts you added are only removed if you ticked them</small></button>`:''}<button class="tg big" data-k="no">Cancel</button>`);
 const fin=m=>{PL.sel=null;save();moX();plRender();plUndo(sn,m)},sn=plSnap();
 mcb={no:moX,ok:()=>{/* a repeat or rota with every date ticked from the first ticked one on: end it there, so it does not carry on past what the list shows */
  const W=plOcc(sod(n)-864e5,n+400*864e5),ended=[];reps.forEach(id=>{const T=O.filter(o=>o.pat===id).sort((a,b)=>a.S-b.S),f=T[0];if(f&&W.filter(o=>o.pat===id&&o.S>=f.S).every(o=>PL.sel.has(o.oid))){plCutFrom(id,f.d);ended.push(id)}});
  plDrop(O.filter(o=>!(o.pat&&ended.includes(o.pat))));fin('Removed '+pl(O.length,'shift')+'.'+(ended.length?' '+(ended.length>1?'Those repeats are':'That repeat is')+' ended, so nothing more comes from '+(ended.length>1?'them':'it')+'.':''))},fw:()=>{reps.forEach(id=>{const first=O.filter(o=>o.pat===id).sort((a,b)=>a.S-b.S)[0];plCutFrom(id,first.d)});plDrop(O.filter(o=>!o.pat));fin('Removed the ticked shifts and every later one.')}}}
const pl=(n,w)=>n+' '+w+(n===1?'':'s');
function plRotaDel(r){if(!r)return plPatList();const t0=sod(Date.now()),sn=plSnap();
 mo(`<h3>Remove Rota?</h3><p class="note" style="margin-top:-4px">Past planned shifts are only a record of what was planned. Your logged hours are never changed.</p><button class="tg big" data-k="f">Stop it from today<small style="display:block;font-weight:400;opacity:.8">Keeps the past ones</small></button><button class="tg big fdel" data-k="all">Remove all of it</button><button class="tg big" data-k="no">Cancel</button>`);
 mcb={no:()=>plRotaForm(r),f:()=>{const to=ymd(t0-864e5);st.rota=(st.rota||[]).map(x=>x.id===r.id?Object.assign({},x,{to}):x);if(pdt(to)<pdt(r.on||r.from))st.rota=st.rota.filter(x=>x.id!==r.id);plUnhide(r.id,ymd(t0));save();plRender();plPatList();plUndo(sn,'Rota stopped from today.')},
  all:()=>{st.rota=(st.rota||[]).filter(x=>x.id!==r.id);st.plx=(st.plx||[]).filter(x=>!x.startsWith(r.id+'|'));plUnhide(r.id);save();plRender();plPatList();plUndo(sn,'Rota removed.')}}}
/* removing a repeat keeps the shifts that have already passed, unless you say how far back to remove them */
function plPatDel(r){const t0=sod(Date.now()),sn=plSnap();
 const drop=()=>{st.pat=(st.pat||[]).filter(x=>x.id!==r.id);st.plx=(st.plx||[]).filter(x=>!x.startsWith(r.id+'|'));plUnhide(r.id);save();plRender();plPatList();plUndo(sn,'Repeat removed.')};
 const cut=days=>{const to=ymd(t0-days*864e5-864e5);if(pdt(to)<pdt(r.from)){drop();return}st.pat=(st.pat||[]).map(x=>x.id===r.id?Object.assign({},x,{to:r.to&&pdt(r.to)<pdt(to)?r.to:to}):x);plUnhide(r.id,ymd(pdt(to)+864e5));save();plRender();plPatList();plUndo(sn,'Repeat stopped.')};
 mo(`<h3>Remove Repeat?</h3><p class="note" style="margin-top:-4px">Past planned shifts are only a record of what was planned. Your logged hours are never changed.</p>
 <button class="tg big" data-k="f">Stop it from today<small style="display:block;font-weight:400;opacity:.8">Keeps the past ones, removes today and later</small></button>
 <div class="bx" style="margin:8px 0"><label style="margin:0">Stop it from a date<input type="date" id="pdx" value="${ymd(t0+7*864e5)}"></label><button class="tg big" data-k="dt" style="margin-top:8px">Stop from this date</button></div>
 <button class="tg big" data-k="past">Remove only the past ones<small style="display:block;font-weight:400;opacity:.8">Keeps today and every shift after</small></button>
 <button class="tg big fdel" data-k="all">Remove all of it, past and future</button><button class="tg big" data-k="no">Cancel</button>`);
 mcb={no:()=>plPatForm(r),f:()=>cut(0),dt:()=>{const v=$('pdx').value;if(!v)return;const k=Math.round((t0-pdt(v))/864e5);cut(k)},
  past:()=>{if(r.to&&pdt(r.to)<t0){drop();return}/* hide each past day rather than moving the start, so every other week stays on the same weeks */
   const ids=plOcc(pdt(r.from),t0).filter(o=>o.pat===r.id).map(o=>o.oid),X=new Set(st.plx||[]);st.plx=(st.plx||[]).concat(ids.filter(x=>!X.has(x)));save();plRender();plPatList();plUndo(sn,'Past shifts of the repeat removed.')},
  all:()=>{mo('<h3>Remove All?</h3><p>This removes every shift in this repeat, including the ones in the past.</p><button class="tg big fdel" data-k="ok">Yes, remove them all</button><button class="tg big" data-k="no">Go back</button>');mcb={no:()=>plPatDel(r),ok:drop}}}}
function plPatForm(r,hint){const isNew=!r;r=r||{days:hint?[(new Date(pdt(hint)).getDay()+6)%7]:[],from:hint||''};const D=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];let days=r.days.slice();
 const draw=()=>{const keep=$('pfs')?Object.assign(plRead(),{from:$('pff').value,to:$('pft').value,ev:$('pfev')?+$('pfev').value:r.ev}):null,v=keep||r,v0=v;
  mo(`<h3>${isNew?'Add Repeating Shift':'Edit Repeating Shift'}</h3><div class="fform"><label class="frow fsec"><span class="frl">Repeat</span><select id="pfev" class="fsel">${[1,2,3,4,5,6].map(v=>`<option value="${v}"${v===(+(v0.ev||r.ev||1))?' selected':''}>${ordW(v).replace(/^e/,'E')}</option>`).join('')}</select></label><div class="fsec"><div class="flb">On these days</div><div class="fgrid" style="--n:7" role="group" aria-label="Days of the week">${D.map((x,i)=>`<button type="button" class="fchip${days.includes(i)?' on':''}" data-k="d${i}" aria-pressed="${days.includes(i)}">${x}</button>`).join('')}</div></div>${plFields(v)}<div class="fsec"><label class="frow"><span class="frl">First shift on</span><input type="date" id="pff" class="fsel" value="${v.from||''}"></label><div class="flb" style="margin-top:6px">How long</div><div class="fchips">${[['0','Forever'],['28','4 weeks'],['91','3 months'],['182','6 months'],['365','1 year'],['d','Until a date']].map(x=>`<button type="button" class="fchip" data-fk="u:${x[0]}">${x[1]}</button>`).join('')}</div><label class="fother" id="pftw"${v.to?'':' hidden'}>Last day<input type="date" id="pft" value="${v.to||''}"></label></div><div class="note" style="margin:-2px 0 6px">Nothing is added before the first shift date. For every other week (or more), that date's week is week 1.</div>${isNew?'':plHidSec(r.id)}<div class="note bad" id="pferr" role="alert"></div></div>${isNew?'':'<button class="tg big fdel" data-k="del">Delete this repeating shift</button>'}<button class="tg big fpri" data-k="ok">Save</button><button class="tg big" data-k="no">Cancel</button>`);plDrv();plFsync();
  mcb={no:plPatList,ok:()=>{const q=plRead(),f=$('pff').value,t=$('pft').value;if(!days.length){$('pferr').textContent='Pick at least one day.';return}if(!q.s||!q.e||!f){$('pferr').textContent='Enter the start, finish and the date of the first shift.';return}{const fw=(new Date(pdt(f)).getDay()+6)%7;if(!days.includes(fw)){$('pferr').textContent='The first shift date is a '+new Date(pdt(f)).toLocaleDateString('en-GB',{weekday:'long'})+', but that day is not ticked. Tick it or pick a different date.';return}}
    const o={id:r.id||plId(),j:q.j,days:days.slice().sort(),s:q.s,e:q.e,br:q.br,bp:q.bp,dr:q.dr,rv:q.rv,from:f,ev:+$('pfev').value||1,made:r.made||Date.now()};if(t)o.to=t;const snap=plSnap();st.pat=(st.pat||[]).filter(x=>x.id!==o.id).concat(o);plClash(o.id,snap,()=>{save();plRender();plPatList()},()=>plPatForm(r))},
   del:()=>plPatDel(r)};if(!isNew)plHidCb(r.id,draw);
  D.forEach((x,i)=>mcb['d'+i]=()=>{days=days.includes(i)?days.filter(y=>y!==i):days.concat(i);draw()});
  $('pff').onchange=e=>{if(e.target.value){const fw=(new Date(pdt(e.target.value)).getDay()+6)%7;if(!days.includes(fw)){days=days.concat(fw);draw()}}}};draw()}
function plCopyWeek(d){const w0=wkS(d),w1=nwk(w0),add=[];(st.plan||[]).forEach(p=>{const t=pdt(p.d);if(t>=w0&&t<w1){const q=Object.assign({},p,{id:plId(),d:ymd(add7(t,1))});if(!(st.plan||[]).some(x=>x.d===q.d&&x.s===q.s&&x.j===q.j))add.push(q)}});
 st.plan=(st.plan||[]).concat(add);save();plRender();
 mo(`<h3>Week Copied</h3><p>${add.length?add.length+' shift'+(add.length>1?'s':'')+' copied to the week of '+dlong(w1)+'.':'There were no one-off shifts to copy in this week.'} Repeating shifts already carry on by themselves.</p><button class="tg big" data-k="go">Show next week</button><button class="tg big" data-k="no">Close</button>`);
 mcb={no:moX,go:()=>{moX();const t=new Date(w1);t.setDate(1);PL.m=t.getTime();plRender()}}}

/* Plan versus what happened */
function plPending(){const n=Date.now(),out=[],L=all(),src=o=>o.pat?(st.rota||[]).concat(st.pat||[]).find(r=>r.id===o.pat):null;plOcc(n-14*864e5,n+864e5).forEach(o=>{if(o.st)return;
  /* never ask about a day from before the repeat or rota was added */const r=src(o);if(r&&r.made&&o.E<r.made)return;
  const lg=L.some(x=>x.e>o.S-H&&x.s<o.E+H);
  if(lg){if(o.S<n){st.pls=Object.assign({},st.pls,{[o.oid]:'done'});out.dirty=1}return}
  if(o.E<=n)out.push({o,k:'end'});else if(!o.rv&&o.S+(typeof tkRsl==='function'&&tkRsl()?tkRsl():60)*M<=n&&!st.active)out.push({o,k:'late'})});
 if(out.dirty){delete out.dirty;save()}return out}
/* The day a planned shift was on, in words: Today, Yesterday or Tomorrow, then the date, so it is never unclear */
const plDayW=t=>{const d=sod(t),td=sod(Date.now()),lab=d===td?'Today':d===sod(td-1)?'Yesterday':d===nxd(td)?'Tomorrow':'';return(lab?lab+', ':'')+new Date(t).toLocaleDateString('en-GB',{weekday:lab?'short':'long',day:'numeric',month:'short'})};
function plBanner(){const el=$('plb');if(!el)return;const P=plPending(),cu=P.filter(x=>x.k==='end').length>=2||(st.active&&Date.now()-st.active>=20*H);
 set(el,(cu?`<button class="tg big fpri cub" data-pbk="cu:">⚡ Missed a few days? Quick catch-up</button>`:'')+P.slice(0,2).map(({o,k})=>{const j=jobC(o.j);return `<div class="wkb wn" style="cursor:default"><b>${k==='end'?'Planned shift: what happened?':'Planned shift not started'}</b><b class="pbw">${plDayW(o.S)} · ${o.rv?'about ':''}${o.s.slice(0,5)} to ${o.e.slice(0,5)}${sod(o.E)!==sod(o.S)?' (next day)':''}</b><span>${esc(j.n)}. ${k==='end'?'Nothing is logged for this shift yet.':'It was due to start at '+o.s.slice(0,5)+' and nothing is logged yet.'}</span><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${k==='end'?`<button class="tg" data-pbk="as:${o.oid}" style="flex:1 1 0;white-space:normal">Worked as planned</button><button class="tg" data-pbk="df:${o.oid}" style="flex:1 1 0;white-space:normal">Different times</button>`:`<button class="tg" data-pbk="go:${o.oid}" style="flex:1 1 0;white-space:normal">Start this shift</button>`}<button class="tg" data-pbk="sk:${o.oid}" style="flex:1 1 0;white-space:normal">Didn't work</button></div></div>`}).join('')+(P.length>2?`<p class="note" style="margin:-4px 0 10px">${P.length-2} more planned shift${P.length>3?'s':''} to answer after these.</p>`:''))}
/* Log a planned shift afterwards with its breaks cut out. bk is the breaks you took ({at, len}), else the planned break goes
   in the advised window (or as many breaks as the shift needs). drv is the driving for a tacho job (planned driving unless
   given): it is put at the start of each stretch between breaks, shared out evenly, so your driving totals are counted. */
function plLog(o,s,e,bk,drv){const j=jobC(o.j),tc=j.tc!==false,mk=(a,b,t)=>{if(b>a){const x={s:a,e:b,t};if(jobsOn()){x.j=j.id;x.c=t==='d'?1:tc?1:0}clear(a,b,1);st.sessions.push(x)}};
 if(!bk)bk=(o.br||0)*M<e-s?plBrkList(s,e,o.br||0,o.dr,tc):[];
 const seg=[];let c=s;bk.filter(x=>x.len>0&&x.at>=s&&x.at+x.len<=e).sort((x,y)=>x.at-y.at).forEach(x=>{if(x.at>=c){seg.push([c,x.at]);c=x.at+x.len}});seg.push([c,e]);
 const W=seg.reduce((q,x)=>q+Math.max(0,x[1]-x[0]),0),D=tc?Math.min(W,drv===undefined?(o.dr||0)*H:drv):0,r=W>0?D/W:0;
 seg.forEach(([a,b])=>{const dd=Math.round((b-a)*r/M)*M;mk(a,a+dd,'d');mk(a+dd,b,'w')});
 st.pls=Object.assign({},st.pls,{[o.oid]:'done'});return D}
function plAct(k,oid){if(k==='cu'){catchUp();return}if(k==='ql'){pastList();return}if(k==='tt'){tachoTotals();return}const o=plOcc(Date.now()-15*864e5,Date.now()+2*864e5).find(x=>x.oid===oid);if(!o)return;
 if(k==='sk'){st.pls=Object.assign({},st.pls,{[oid]:'skip'});save();render();return}
 if(k==='as'){const D=plLog(o,o.S,o.E);save();render();flash='Logged '+esc(jobC(o.j).n)+' '+o.s.slice(0,5)+'–'+o.e.slice(0,5)+(D?' with '+fmt(D).replace(/ 00m$/,'')+' of driving (at the start of each stretch between breaks) and the rest as Other work':' as Other work')+'. Edit it in the log if it was different.';setTimeout(()=>{flash='';live()},9000);return}
 if(k==='go'){if(jobsOn()){st.cj=o.j;st.tm=jobC(o.j).tc!==false;st.tmt=Date.now()}save();setAct('w');return}
 if(k==='df'){const d0=sod(o.S),ba=plBrkAt(o.S,o.E,o.br||0,o.dr,jobC(o.j).tc!==false);
  mo(`<h3>Work Done</h3><p><b>${plDayW(o.S)}</b>, ${esc(jobC(o.j).n)}, planned ${o.s.slice(0,5)} to ${o.e.slice(0,5)}.</p><div class="tr"><label>Started<input type="time" id="pas" value="${o.s.slice(0,5)}"></label><label>Finished<input type="time" id="pae" value="${o.e.slice(0,5)}"></label></div>
  <div class="lbl" style="margin-top:6px">Breaks you took</div><div class="note" style="margin-bottom:4px">When each one started and how long it was. Leave the second one empty if you took one break.</div>
  ${[0,1].map(i=>`<div class="tr"><label>Break ${i+1} started<input type="time" id="pba${i}" value="${i?'':hm(ba)}"></label><label>Minutes<input type="number" id="pbm${i}" min="0" max="180" value="${i?'':o.br||0}"></label></div>`).join('')}
  ${jobC(o.j).tc!==false?`<label>Driving (hours)<input type="number" id="pdr" min="0" max="15" step="0.25" value="${o.dr||0}"></label><div class="note" style="margin-top:-4px">Counted towards your driving limits. It goes at the start of each stretch between breaks: edit the log if you want it exact.</div>`:''}<div class="note bad" id="paerr"></div><button class="tg big" data-k="ok">Log it</button><button class="tg big" data-k="no">Cancel</button>`);
  mcb={no:moX,ok:()=>{const a=$('pas').value,b=$('pae').value;if(!a||!b){$('paerr').textContent='Enter both times.';return}const s=plAt(d0,a);let e=plAt(d0,b);if(e<=s)e=plAt(nxd(d0),b);if(e>Date.now()){$('paerr').textContent='The finish is in the future.';return}
   const bk=[];for(const i of [0,1]){const t=$('pba'+i).value,m=+$('pbm'+i).value||0;if(!t||!m)continue;let at=plAt(d0,t);if(at<s)at=plAt(nxd(d0),t);if(at<s||at+m*M>e){$('paerr').textContent='Break '+(i+1)+' is not inside the shift.';return}bk.push({at,len:m*M})}
   const dv=$('pdr')?(parseFloat($('pdr').value)||0)*H:0;if(dv>e-s){$('paerr').textContent='There is more driving than the shift is long.';return}plLog(o,s,e,bk,dv);save();moX();render()}}}}

/* A planned shift whose start time has passed, that has not ended, with nothing logged for it yet. */
function plDue(){const n=Date.now(),L=all();
 return plOcc(n-20*H,n+1).filter(o=>!o.st&&o.S<=n-5*M&&o.E>n&&!L.some(x=>x.e>o.S-H&&x.s<o.E)).sort((a,b)=>b.S-a.S)[0]||null}
/* a planned shift starting within the next half hour (or already started), used to pick the job when a shift is started early */
function plNear(){const n=Date.now(),L=all();return plOcc(n-20*H,n+31*M).filter(o=>!o.st&&o.S<=n+30*M&&o.E>n&&!L.some(x=>x.e>o.S-H&&x.s<o.E)).sort((a,b)=>Math.abs(a.S-n)-Math.abs(b.S-n))[0]||null}
/* Starting a shift late against the plan: ask whether it really started at the planned time. */
function plStartAsk(o,t){const n=Date.now(),j=jobC(o.j),A=all(),pe=A.length?A[A.length-1].e:0,ps=o.s.slice(0,5);
 mo(`<h3>Start Time</h3><p>You had <b>${esc(j.n)}</b> planned from <b>${ps}</b> to ${o.e.slice(0,5)} today. If you started at ${ps}, start the shift from then so your hours and breaks count from the right time.</p><button class="tg big" data-k="pl" style="font-weight:700">I started at ${ps}, as planned</button><button class="tg big" data-k="now">I am starting now (${hm(n)})</button><div class="tr" style="margin-top:12px"><label>Or I started at<input type="time" id="pst"></label><button class="tg" data-k="at">Use time</button></div><div class="note bad" id="psterr"></div><button class="tg big" data-k="no">Cancel</button>`);
 const go=x=>plCatch(x,t,()=>plStartAsk(o,t)),err=m=>{$('psterr').textContent=m};
 mcb={no:undo,now:()=>begin(t,1),pl:()=>go(Math.max(o.S,pe)),at:()=>{const v=$('pst').value;if(!v){err('Enter the time you started.');return}
  let x=prevT(v,n);
  if(x<=pe){err('That is before your last activity ended ('+hm(pe)+'). Pick a later time.');return}if(n-x>16*H){err('That is more than 16 hours ago. Check the time.');return}go(x)}}}

document.addEventListener('change',e=>{if(e.target.id==='pfj')plDrv()});
/* After picking a start time in the past: add the driving, POA and breaks you have already had since then, then start the shift.
   Tacho jobs can add driving, POA and breaks. No-tacho jobs only have breaks to add. */
function plCatch(x,t,back){const n=Date.now(),tc=isTc(),types=tc?[['d','Driving'],['p','POA'],['r','Break']]:[['r','Break']],E=[],ic={d:'🚛',p:'◪',r:'🛏'},nm={d:'Driving',p:'POA',r:'Break'};
 const mk=(a,b,ty)=>{const o={s:a,e:b,t:ty};if(jobsOn()&&ty!=='r'){if(st.cj)o.j=st.cj;o.c=ty==='d'?1:ty==='x'?0:isTc()?1:0}return o};
 const list=()=>{const cur=E.reduce((m,y)=>Math.max(m,y.e),x);
  mo(`<h3>Since ${hm(x)}</h3><p>You are starting from <b>${hm(x)}</b>. ${tc?'Add any driving, POA or breaks you have already had since then':'Add any breaks you have already had since then'}, so your hours and breaks are right. You can skip this if there is nothing to add.</p>${E.length?E.map((y,i)=>`<div class="item"><div><div class="lbl">${ic[y.t]} ${nm[y.t]}</div><div class="note">${hm(y.s)} to ${hm(y.e)} (${fmt(y.e-y.s)})</div></div><button class="del" data-k="rm${i}">Remove</button></div>`).join(''):''}<div class="tr" style="gap:6px;flex-wrap:wrap;margin:10px 0">${types.map(([k,l])=>`<button class="tg" data-k="a${k}" style="flex:1 1 0">+ ${l}</button>`).join('')}</div><button class="tg big" data-k="go" style="font-weight:700">${E.length?'Done, start my shift':'Nothing to add, start my shift'}</button><button class="tg big" data-k="bk">← Back</button>`);
  mcb={bk:back,go:()=>{
    bd=x;begin(t,1);if(!E.length)return;
    /* the running activity was started at x: split it around what was added */
    E.sort((p,q)=>p.s-q.s);let c=x;
    E.forEach(y=>{if(y.s>c)st.sessions.push(mk(c,y.s,t));clear(y.s,y.e,1);st.sessions.push(mk(y.s,y.e,y.t));c=y.e});
    st.active=c;st.ad=0;st.as=null;st.act=t;save();render()}};
  E.forEach((y,i)=>mcb['rm'+i]=()=>{E.splice(i,1);list()});
  types.forEach(([k])=>mcb['a'+k]=()=>form(k,cur))};
 const form=(k,cur)=>{const e0=Math.min(n,cur+(k==='r'?30:60)*M);
  mo(`<h3>Add ${nm[k]}</h3><p class="note">Between ${hm(x)} and now.</p><div class="tr"><label>Started<input type="time" id="cs1" value="${hm(cur)}"></label><label>Finished<input type="time" id="cs2" value="${hm(e0)}"></label></div><div class="note bad" id="cserr"></div><button class="tg big" data-k="ok">Add it</button><button class="tg big" data-k="no">Cancel</button>`);
  mcb={no:list,ok:()=>{const a=$('cs1').value,b=$('cs2').value,E2=$('cserr');if(!a||!b){E2.textContent='Enter both times.';return}
   const s0=atT(a,x-60000),e1=atT(b,s0+1);
   if(s0<x){E2.textContent='That is before you started ('+hm(x)+').';return}if(e1>n){E2.textContent='That finishes after now.';return}if(!(e1>s0)){E2.textContent='The finish must be after the start.';return}
   if(E.some(y=>s0<y.e&&e1>y.s)){E2.textContent='That overlaps something you already added.';return}
   E.push({s:s0,e:e1,t:k});list()}}};
 list()}

/* Wire up */
document.addEventListener('click',e=>{const b=e.target.closest('[data-pbk]');if(b){const[k,oid]=b.dataset.pbk.split(/:(.*)/s);plAct(k,oid)}});
$('plc').addEventListener('click',e=>{const t=e.target.closest('[data-pm],[data-pa],[data-pp],[data-pd],[data-pv],[data-pl],[data-psel],[data-psd],[data-psall],[data-psdel],[data-pw],[data-pws]');if(!t)return;const d=t.dataset;
 if(d.pw){const w=PL.wk||wkS(Date.now());PL.wk=+d.pw<0?wkS(w-3*864e5):nwk(w);plRender();return}if(d.pws){const x=+d.pws;if(typeof seOpen==='function')seOpen(x,'edit',null,x);return}
 if(d.psel){PL.sel=PL.sel?null:new Set();plRender();return}
 if(d.psd){const ids=d.psd.split(','),all=ids.every(x=>PL.sel.has(x));ids.forEach(x=>all?PL.sel.delete(x):PL.sel.add(x));plRender();return}
 if(d.psall){plOcc(sod(Date.now()),sod(Date.now())+(PL.ln||14)*864e5).filter(o=>o.st!=='skip'&&o.st!=='done'&&o.E>Date.now()).forEach(o=>PL.sel.add(o.oid));plRender();return}
 if(d.psdel){plSelDel();return}
 if(d.pv){PL.v=d.pv;PL.sel=null;try{localStorage.setItem('tg.plv',d.pv)}catch(x){}plRender();return}if(d.pl){PL.ln=(PL.ln||14)+14;plRender();return}
 if(d.pm!==undefined){if(d.pm==='0')PL.m=null;else{const m=new Date(plMonth());m.setMonth(m.getMonth()+ +d.pm);PL.m=m.getTime()}plRender()}
 else if(d.pa)plAddMenu();else if(d.pp)plPatList();else if(d.pd){const dd=+d.pd,O=plOcc(dd,nxd(dd)).filter(o=>sod(o.S)===dd&&o.st!=='skip');/* one planned shift still to come, nothing logged that day: straight to its edit form */
  if(O.length===1&&O[0].S>Date.now()&&!all().some(x=>x.t!=='r'&&x.e>dd&&x.s<nxd(dd))&&!(st.active&&st.active<nxd(dd)&&dd>=sod(st.active))){const o=O[0];plForm(Object.assign(o.pat?{d:o.d,j:o.j,s:o.s,e:o.e,br:o.br,bp:o.bp,dr:o.dr,rv:o.rv,fromPat:o.oid}:Object.assign({},(st.plan||[]).find(x=>x.id===o.oid)),{direct:1}));return}plDay(dd)}});
$('plc').addEventListener('click',e=>{if(e.target.closest('[data-owe]'))wrDetail()});
if(typeof KEEP!=='undefined')['plan','pat','plx','pls','rota','plxc'].forEach(k=>{if(!KEEP.includes(k))KEEP.push(k)});

setTimeout(()=>{try{if(plTidy()&&typeof render==='function')render()}catch(e){}},2500);

/* Planned shifts start by themselves: when a planned shift's start has passed, nothing is running and nothing is logged in it,
   it is started on Other work at the planned time (with its job and tacho setting). The next time the app is in front of you
   it asks if that is right: yes, a different start time, fill in what you have done so far, or not working it. Each planned
   shift is only started this way once (st.pao), and it can be turned off in Settings (st.pauto false). */
function plAuto(){if(st.pauto===false||st.active||st.act||typeof plOcc!=='function')return;const n=Date.now(),L=all().filter(x=>x.t!=='r'),P=st.pao||{};
 const o=plOcc(n-20*H,n+1).filter(o=>!o.st&&o.S<=n&&o.E>n&&!P[o.oid]&&!L.some(x=>x.e>o.S-H&&x.s<o.E)&&!(st.se&&st.se>o.S)).sort((a,b)=>b.S-a.S)[0];if(!o)return;
 const keep={};Object.keys(P).forEach(k=>{if(P[k]>n-35*864e5)keep[k]=P[k]});keep[o.oid]=o.S;st.pao=keep;
 st.cj=o.j;st.tm=jobC(o.j).tc!==false;st.tmt=n;st.act='w';st.active=o.S;st.pcd=0;st.ad=0;st.as=st.ae=null;
 st.paq={oid:o.oid,S:o.S,j:o.j,s:o.s.slice(0,5),e:o.e.slice(0,5)};save();render()}
function plAutoAsk(){const q=st.paq;if(!q||document.hidden||!$('mo').hidden)return;if(q.lt&&Date.now()-q.lt<20*M)return;/* asked to ask later */if(typeof tkMark==='function')tkMark();
 /* still the shift it started (not ended, changed or replaced since) */
 if(!st.active){delete st.paq;save();return}
 const n=Date.now(),since=n-q.S,A=all().filter(x=>x.t!=='r'&&x.e<=q.S),pe=A.length?A[A.length-1].e:0;
 const done=(msg)=>{delete st.paq;save();moX();render();if(msg){flash=msg;setTimeout(()=>{if(flash===msg){flash='';live()}},10000);live()}};
 const old=()=>{mo(`<h3>Shift Started for You</h3><p>Your planned shift <b>${esc(jobC(q.j).n)} ${q.s}–${q.e}</b> was due to start at <b>${q.s}</b>, so TachoGuard started it on <b>Other work</b> at ${hm(q.S)}${jobC(q.j).tc===false?' (no tacho)':''}.</p><p>Is that right?</p>
 ${since>=10*M?`<button class="tg big fpri" data-k="fill">Yes, and tell it what I have done so far</button><button class="tg big" data-k="ok">Yes, I started at ${hm(q.S)}, nothing else yet</button>`:`<button class="tg big fpri" data-k="ok">Yes, I started at ${hm(q.S)}</button>`}
 <div class="tr" style="margin-top:10px"><label>I started at a different time<input type="time" id="pat" value="${hm(q.S)}"></label><button class="tg" data-k="at">Use time</button></div><div class="note bad" id="paerr"></div>
 <button class="tg big" data-k="nw">I am not working this shift</button>
 <p class="note" style="margin-top:8px">Doing something else now, like driving? Tap it on the Today screen after this. You can turn this off in Settings (Start Planned Shifts for Me).</p>`);
 mcb={ok:()=>done('Shift running from '+hm(q.S)+'. Tap Driving, POA or Break when you change.'),
  fill:()=>{done();if(typeof tkDrops==='function')tkDrops(null,{quick:1})},
  at:()=>{const v=$('pat').value,er=t=>{$('paerr').textContent=t};if(!v){er('Enter the time you started.');return}const x=prevT(v,n);
   if(x<pe){er('That is before your last activity ended ('+hm(pe)+').');return}if(n-x>16*H){er('That is more than 16 hours ago. Check the time.');return}
   /* the start of the shift moves: still on that first Other work, or already on to something else */if(st.active===q.S)st.active=x;else{const f=st.sessions.find(y=>y.s===q.S);if(f&&x<f.e)f.s=x}done('Shift start changed to '+hm(x)+'.')},
  nw:()=>{const oid=q.oid;st.sessions=st.sessions.filter(y=>y.s<q.S);if(st.act==='d'&&typeof gpsOff==='function')gpsOff();st.active=null;st.act=null;st.pls=Object.assign({},st.pls,{[oid]:'skip'});done('OK, not working it. The planned shift is marked as not worked.')}}};
 /* a while ago: straight to the same quick question as coming back to the app (did you drive, roughly how much of each) */
 if(since>=10*M&&typeof tkSince==='function'){tkSince(q.S,'w',null,`Your planned shift <b>${esc(jobC(q.j).n)} ${q.s}–${q.e}</b> was due at <b>${q.s}</b>, so TachoGuard started it on <b>Other work</b> at ${hm(q.S)}${jobC(q.j).tc===false?' (no tacho)':''}. Did you drive, and roughly how much of each have you done?`,
  {title:'Shift Started for You',allBtn:'Other work the whole time',allDone:()=>done('Shift running from '+hm(q.S)+'. Tap Driving, POA or Break when you change.'),cancelTxt:'Ask me later',cancel:()=>{q.lt=Date.now();save();moX()},onDone:()=>{delete st.paq},
   extra:[['pst','I started at a different time',old],['nw','I am not working this shift',()=>{old();mcb.nw()}]]});return}
 old()}

/* run it when the app opens, when you come back to it, and every 20 seconds while it is open */
setTimeout(()=>{try{plAuto();plAutoAsk()}catch(e){}},1200);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')setTimeout(()=>{try{plAuto();plAutoAsk()}catch(e){}},250)});
setInterval(()=>{if(!document.hidden){try{plAuto();plAutoAsk()}catch(e){}}},20000);

/* Your own planned breaks for a shift, checked: does each stretch stay within 6 hours of work and 4h 30m of driving (driving taken
   as spread evenly through the work), do they add up to enough break in all, and is there room after the last one to your finish
   (if not, running late means another break). B: [{at, len}] in ms. Returns notes {lv: bad or warn, t}. */
function plPbCheck(S,E,dr,tc,B){const L=[],bs=B.map(b=>({s:b.at,e:b.at+b.len})).filter(b=>b.e>S&&b.s<E).sort((a,b)=>a.s-b.s);
 const tw=E-S-bs.reduce((q,b)=>q+(b.e-b.s),0),rate=tc&&tw>0?Math.min(1,(dr||0)*H/tw):0;let c=S,d=0,half=false,tot=0,brk=0;const sg=[];
 bs.forEach(b=>{sg.push({s:c,e:b.s,b});c=b.e});sg.push({s:c,e:E,last:1});
 sg.forEach(g=>{const w=Math.max(0,g.e-g.s);tot+=w;
  if(w>6*H)L.push({lv:'bad',t:`${hm(g.s)} to ${hm(g.e)} is ${fmt(w)} of work with no break, over 6 hours. ${g.last?'There is not enough room after your last break: add another':'Add a break'} by ${hm(g.s+6*H)}.`});
  else if(g.last&&w>5.5*H)L.push({lv:'warn',t:`After your last break you have ${fmt(w)} of work to your ${hm(E)} finish. ${6*H-w<5*M?'There is no room left: any late finish means another break.':`Run more than ${fmt(6*H-w).replace(/^0h /,'')} late and you will need another break.`} Taking the last break a little later gives you more room.`});
  if(rate){const d0=d;d+=w*rate;if(d>270*M&&d0<=270*M)L.push({lv:'bad',t:`Your driving passes 4h 30m at about ${hm(g.s+(270*M-d0)/rate)} before a full break. Move a break earlier, or make it 45 (or 15 then 30).`});
   else if(g.last&&d>240*M)L.push({lv:'warn',t:`By your finish your driving is about ${fmt(d)} since your last full break. Run late and you could need another break.`})}
  if(g.b){const len=g.b.e-g.b.s;if(len<15*M)L.push({lv:'warn',t:`The ${Math.round(len/M)} minute break at ${hm(g.b.s)} is under 15 minutes, so it does not count.`});else{brk+=len;if(len>=45*M||(half&&len>=30*M)){d=0;half=false}else if(d>0)half=true}}});
 const need=tot>9*H?45:tot>6*H?30:0;if(need&&brk<need*M)L.push({lv:'bad',t:`${fmt(tot)} of work needs ${need} minutes of breaks in all. These give ${Math.round(brk/M)}.`});
 return L}
/* the planned breaks box on a day in the Plan: your breaks as times, the suggested ones in one tap, and the check */
function plPbBox(o){const n=Date.now(),tc=jobC(o.j).tc!==false,P=(st.pbo||{})[o.oid]||[],B=P.map(b=>({at:plAt(sod(o.S),b.t)+(plAt(sod(o.S),b.t)<o.S?864e5:0),len:b.len*M}));
 const L=B.length?plPbCheck(o.S,o.E,o.dr,tc,B):[],sug=B.length?'':hm(plBrkAt(o.S,o.E,o.br||0,o.dr||0,tc)||o.S+4*H);
 return `<details class="bkw pbx"${B.length?' open':''}><summary>🛏 Plan my breaks${B.length?' ('+B.length+')':''}</summary>
  <div class="dwbl">${B.length?B.map((b,i)=>`<span class="dwbp">${Math.round(b.len/M)}m at ${hm(b.at)}<button type="button" data-k="pbx:${o.oid}:${i}" aria-label="Remove this break">✕</button></span>`).join(''):'<span class="note">Put in the breaks you mean to take and it checks they cover your driving and work.</span>'}</div>
  <div class="tr" style="align-items:flex-end;gap:6px"><label style="flex:0 0 auto">At<input type="time" id="pbt-${o.oid}" value="${sug||hm(B[B.length-1].at+B[B.length-1].len+3*H)}"></label><span class="fchips fsm">${[15,30,45].map(m=>`<button type="button" class="fchip" data-k="pba:${o.oid}:${m}">+ ${m} min</button>`).join('')}</span></div>
  ${(o.br||0)>0?`<button type="button" class="flink" data-k="pbs:${o.oid}">Use the suggested times</button>`:''}${B.length?` <button type="button" class="flink" data-k="pbc:${o.oid}">Clear</button>`:''}
  ${B.length?(L.length?L.map(x=>`<div class="note ${x.lv==='bad'?'bad':'warn'} rwb" style="margin-top:4px">${x.lv==='bad'?'✕':'⚠'} ${x.t}</div>`).join(''):`<div class="freq ok" style="margin-top:6px"><b class="fi">✓</b><span>These breaks cover your driving and work, with room at the end.</span></div>`)+'<div class="note" style="margin-top:4px">Driving is taken as spread evenly through the shift.</div>':''}</details>`}

/* Planned work ticked off as the day goes: the drops, reloads and vehicle swaps planned for the shift that is running now, each a
   button on Today. A tap ticks the next one off at the time it was tapped (st.pck); tapping a ticked one takes the last tick back.
   Fill in my day uses what was planned and ticked. */
function plChkOcc(){if(!st.active||!st.act)return null;const n=Date.now(),ss=typeof shiftStart==='function'?shiftStart(all().filter(x=>x.t!=='r')):st.active;
 return plOcc(ss-4*H,n+H).filter(o=>o.st!=='skip'&&(o.pd||o.pr||o.pv)&&o.E>ss&&o.S<n+H&&Math.abs(o.S-ss)<5*H).sort((a,b)=>Math.abs(a.S-ss)-Math.abs(b.S-ss))[0]||null}
function plChk(){const o=plChkOcc();if(!o)return '';const T=(st.pck||{})[o.oid]||{},row=(k,ic,t,nn)=>{if(!nn)return '';const d=(T[k]||[]).length;
  return Array.from({length:nn},(_,i)=>`<button type="button" class="fchip${i<d?' on':''}" data-pck="${o.oid}|${k}|${i<d?'u':'t'}" aria-pressed="${i<d}">${i<d?'✓ ':''}${ic} ${t}${nn>1?' '+(i+1):''}${i<d?' '+hm(T[k][i]):''}</button>`).join('')};
 return `<div class="h-pck"><span class="h-plk">Planned work · tap as you do it</span><div class="fchips">${row('x','📦','Drop',o.pd||0)}${row('l','📥','Reload',o.pr||0)}${row('v','🔄','Swap',o.pv||0)}</div></div>`}
function plTick(v){const[oid,k,a]=v.split('|');st.pck=st.pck||{};const T=st.pck[oid]=st.pck[oid]||{};T[k]=T[k]||[];if(a==='t')T[k].push(Date.now());else T[k].pop();
 /* keep only the last 40 days of ticks */const cut=Date.now()-40*864e5;Object.keys(st.pck).forEach(id=>{const q=st.pck[id];if(!['x','l','v'].some(z=>(q[z]||[]).some(t=>t>cut)))delete st.pck[id]});save();live()}

/* Quick catch-up: missed a few days? Tap through them: day off, or worked (start, finish, roughly how much driving).
   Each worked day is filled in as it should have been: driving shared out with a 45 minute break by every 4h 30m and
   no more than 6 hours of work in a row, so the log, the limits and the planner all carry on properly from there. */
/* a legal day: k breaks of 45 minutes splitting it into equal stretches, the fewest that keep each stretch to 6 hours and 4h 30m of driving */
function cuBuild(s,e,D,tc){const len=e-s,B=45*M;let k=0;for(let q=0;q<=6;q++){const W=len-B*q;if(W<=0)break;k=q;if(W/(q+1)<=6*H&&(!tc||D/(q+1)<=270*M))break}
 const W=Math.max(0,len-B*k);D=tc?Math.min(D,W):0;const out=[],brk=[],r5=t=>Math.round(t/(5*M))*5*M;let c=s;
 for(let i=0;i<=k;i++){const se=i===k?e:r5(s+(W/(k+1))*(i+1)+B*i),dd=i===k?D-out.filter(x=>x[2]==='d').reduce((q,x)=>q+x[1]-x[0],0):r5(D/(k+1)),seg=se-c,x=Math.max(0,seg-dd),w0=i===0?Math.min(15*M,x):0;
  if(w0)out.push([c,c+w0,'w']);if(dd>0)out.push([c+w0,c+w0+dd,'d']);if(c+w0+dd<se)out.push([c+w0+dd,se,'w']);if(i<k){brk.push([se,se+B]);c=se+B}}
 return{out:out.filter(x=>x[1]>x[0]),brk,D,W}}
function cuDays(){const n=Date.now(),A=all().filter(x=>x.t!=='r'),td=sod(n),lastE=A.length?Math.max(...A.map(x=>x.e)):0,stale=st.active&&n-st.active>=7*H?st.active:0;
 let d0=Math.max(td-14*864e5,stale?nxd(sod(stale)):lastE?nxd(sod(lastE)):td-7*864e5);const out=[];
 for(let d=d0;d<=td;d=nxd(d)){if(A.some(x=>x.s<nxd(d)&&x.e>d))continue;const O=plOcc(d,nxd(d)).filter(o=>sod(o.S)===d&&o.st!=='skip');
  if(d===td&&(st.active&&!stale||!O.some(o=>o.E<=n)))continue;out.push({d,o:O[0]||null})}
 return{days:out,stale}}
function catchUp(){const n=Date.now(),{days,stale}=cuDays();if(!days.length&&!stale){flash='Nothing to catch up: every day since your last shift is logged.';setTimeout(()=>{flash='';live()},6000);live();return}
 const J=jobs(),last=(()=>{/* your last full shift (6 hours or more): a short one is not a normal day */const L=st.sessions.filter(x=>(x.t||'d')!=='r'&&x.e>x.s).sort((x,y)=>x.s-y.s),Z=[];L.forEach(x=>{const l=Z[Z.length-1];if(l&&x.s-l.e<9*H)l.e=Math.max(l.e,x.e);else Z.push({s:x.s,e:x.e})});const z=Z.filter(z=>z.e-z.s>=6*H).pop();return z?{s:hm(z.s),e:hm(z.e)}:null})();
 const R=days.map(({d,o})=>{const j=o?o.j:st.cj||J[0].id,tc=jobC(j).tc!==false;return{d,o,on:!!o,j,s:o?o.s.slice(0,5):last?last.s:st.plS||'06:00',e:o?o.e.slice(0,5):plAddM(last?last.s:st.plS||'06:00',st.plLen||720),D:tc?Math.round(((o?o.dr:null)??4.5)*4)/4*H:0}});
 const sO=stale?plOcc(sod(stale)-864e5,stale+864e5).find(o=>o.S<=stale&&o.E>stale+15*M):null;let sk=stale?'st':null;
 const tm=(d,v)=>{let t=plAt(d,v);return t};const span=r=>{const s=tm(r.d,r.s);let e=tm(r.d,r.e);if(e<=s)e=tm(nxd(r.d),r.e);return[s,e]};
 const dw=d=>new Date(d).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
 const draw=()=>{let bad=0;const rows=R.map((r,i)=>{const[s,e]=span(r),tc=jobC(r.j).tc!==false,b=cuBuild(s,e,r.D,tc),fut=e>n;if(r.on&&fut)bad=1;
   const info=r.on?(fut?'<span class="bad">That finish is still to come.</span>':`${b.brk.length?b.brk.length+' break'+(b.brk.length>1?'s':'')+' of 45 min ('+b.brk.map(x=>hm(x[0])).join(', ')+')':'No break needed'} · ${fmt(b.W)} of work${tc?', '+fmt(b.D)+' driving':''}${tc&&r.D>10*H?' · <span class="bad">over the 10 hour daily limit</span>':''}${b.W>13*H?' · <span class="bad">a long day: check your rest</span>':''}`):'';
   return `<div class="cur${r.on?' on':''}"><div class="cuh"><b>${dw(r.d)}</b>${r.o?`<small>planned ${r.o.s.slice(0,5)}–${r.o.e.slice(0,5)}</small>`:''}<span class="cut"><button type="button" class="fchip${r.on?'':' on'}" data-k="off:${i}">Day off</button><button type="button" class="fchip${r.on?' on':''}" data-k="wk:${i}">Worked</button></span></div>
   ${r.on?`<div class="ftimes cutm"><label class="ftime"><span>Started</span><input type="time" data-cu="s:${i}" value="${r.s}"></label><span class="farr" aria-hidden="true">→</span><label class="ftime"><span>Finished</span><input type="time" data-cu="e:${i}" value="${r.e}"></label></div>${J.length>1?`<label class="frow cutm"><span class="frl">Job</span><select class="fsel" data-cu="j:${i}">${J.map(x=>`<option value="${x.id}"${x.id===r.j?' selected':''}>${esc(x.n)}</option>`).join('')}</select></label>`:''}
   ${tc?`<div class="cud"><span class="dwsl">Driving</span><div class="fchips fsm">${[0,3,4.5,6,8,9].map(h=>`<button type="button" class="fchip${r.D===h*H?' on':''}" data-k="dh:${i}:${h}">${h?fmt(h*H).replace(' 00m',''):'None'}</button>`).join('')}</div><div class="fstep"><button type="button" data-k="ds:${i}:-15" aria-label="15 minutes less driving">−</button><span><b>${fmt(r.D)}</b></span><button type="button" data-k="ds:${i}:15" aria-label="15 minutes more driving">+</button></div></div>`:''}
   <div class="note cui">${info}</div>`:''}</div>`}).join('');
  const sr=stale?`<div class="cur on"><div class="cuh"><b>${dw(stale)}</b><small>${TKN[st.act]} still running from ${hm(stale)}</small></div><div class="fchips fsm"><button type="button" class="fchip${sk==='st'?' on':''}" data-k="sk:st">Shift ended at ${hm(stale)}</button>${sO?`<button type="button" class="fchip${sk==='pe'?' on':''}" data-k="sk:pe">${st.act==='r'?'Break, then worked to':'Carried on to'} the planned finish, ${hm(sO.E)}</button>`:''}</div></div>`:'';
  const nw=R.filter(r=>r.on).length;
  mo(`<h3>Catch Up Missed Days</h3><p>Tap each day: a day off, or worked. For a worked day, set the times and roughly how much you drove. Your breaks go in where the rules need them.</p>${sr}${rows}
  <div class="note" style="margin:8px 0">Driving is shared out with a 45 minute break by every 4h 30m, and never more than 6 hours of work in a row. Days off are left as rest. Change any day afterwards from the Plan.</div>
  <button class="tg big fpri" data-k="ok"${bad?' disabled':''}>Save ${R.length?(nw?pl2(nw,'worked day')+(R.length-nw?' and '+pl2(R.length-nw,'day off'):''):pl2(R.length,'day off')):'it'}</button><button class="tg big" data-k="no">Cancel</button>`);
  MO.querySelectorAll('[data-cu]').forEach(el=>el.onchange=()=>{const[f,i]=el.dataset.cu.split(':'),r=R[+i];if(f==='j'){r.j=el.value;if(jobC(r.j).tc===false)r.D=0}else if(el.value)r[f]=el.value;draw()});
  mcb={no:moX,ok:save1};R.forEach((r,i)=>{mcb['off:'+i]=()=>{r.on=false;draw()};mcb['wk:'+i]=()=>{r.on=true;draw()};[0,3,4.5,6,8,9].forEach(h=>mcb['dh:'+i+':'+h]=()=>{r.D=h*H;draw()});[-15,15].forEach(m=>mcb['ds:'+i+':'+m]=()=>{r.D=Math.max(0,Math.min(15*H,r.D+m*M));draw()})});
  mcb['sk:st']=()=>{sk='st';draw()};mcb['sk:pe']=()=>{sk='pe';draw()}};
 const pl2=(c,w)=>c+' '+w+(c===1?'':'s');
 const save1=()=>{const sv=JSON.stringify(st),mk=(a,b,t,j)=>{if(b<=a)return;const x={s:a,e:b,t};if(t!=='r'&&jobsOn()){x.j=j;x.c=t==='d'?1:jobC(j).tc!==false?1:0}clear(a,b,1);st.sessions.push(x)};let se=st.se||0;
  if(stale){const a=stale,t=st.act,j=st.cj||J[0].id;if(t==='d'&&typeof gpsOff==='function')gpsOff();
   if(sk==='pe'&&sO){if(t==='r'){const be=Math.min(a+45*M,sO.E);mk(a,be,'r');mk(be,sO.E,'w',j)}else mk(a,sO.E,t,j);se=Math.max(se,sO.E);st.pls=Object.assign({},st.pls,{[sO.oid]:'done'})}else se=Math.max(se,a);
   st.active=null;st.act=null;st.ad=0;st.as=st.ae=null;delete st.bpl;delete st.bcf;delete st.paq}
  R.forEach(r=>{const O=plOcc(r.d,nxd(r.d)).filter(o=>sod(o.S)===r.d&&!o.st);
   if(!r.on){O.forEach(o=>st.pls=Object.assign({},st.pls,{[o.oid]:'skip'}));return}
   const[s,e]=span(r),b=cuBuild(s,e,r.D,jobC(r.j).tc!==false);b.out.forEach(x=>mk(x[0],x[1],x[2],r.j));se=Math.max(se,e);O.forEach(o=>st.pls=Object.assign({},st.pls,{[o.oid]:'done'}))});
  st.sessions.sort((a,b)=>a.s-b.s);if(typeof fixOv==='function')fixOv();if(se)st.se=se;/* days you have just filled in need no last day check */if(se&&(st.aud||0)<se)st.aud=se;save();moX();render();usnap=sv;snap=sv;
  const m=`Caught up: ${R.filter(r=>r.on).length} worked, ${R.filter(r=>!r.on).length} off. <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`;flash=m;setTimeout(()=>{if(flash===m){flash='';live()}},12000);live()};
 draw()}
/* Past shifts list: one line per day for the last few weeks, to add or correct shifts roughly (start, finish, driving and other work).
   Breaks go where the rules need them, or share out the time left when other work is set; each day shows what the rules make of it.
   Only the days changed are saved; anything finer is in Fill in my day (the ⋯ on a day). */
function qlBuild(s,e,D,W,tc){if(W==null)return cuBuild(s,e,D,tc);const len=e-s;D=tc?Math.min(D,len):0;const T=D+W,B=len-T;if(B<0||T<=0)return{err:B<0?'over':'none',out:[],brk:[],D,W};
 let k=0;for(let q=0;q<=6;q++){k=q;if(T/(q+1)<=6*H&&(!tc||D/(q+1)<=270*M))break}
 /* the break time there is: at least 15 minutes each, so fewer, longer breaks when it is short */k=B<=0?0:Math.max(1,Math.min(k,Math.floor(B/(15*M))));
 const r5=t=>Math.round(t/(5*M))*5*M,out=[],brk=[];let c=s,dd0=0,tt0=0,bb0=0;
 for(let i=0;i<=k;i++){const last=i===k,seg=last?T-tt0:r5(T/(k+1)),dd=last?D-dd0:Math.min(seg,r5(D/(k+1))),x=seg-dd,w0=i===0?Math.min(15*M,x):0;
  if(w0)out.push([c,c+w0,'w']);if(dd>0)out.push([c+w0,c+w0+dd,'d']);if(seg-w0-dd>0)out.push([c+w0+dd,c+seg,'w']);c+=seg;tt0+=seg;dd0+=dd;
  if(!last){const b=i===k-1?B-bb0:r5(B/k);brk.push([c,c+b]);c+=b;bb0+=b}}
 return{out:out.filter(x=>x[1]>x[0]),brk,D,W}}
function pastList(){const n=Date.now(),td=sod(n),J=jobs(),dw=d=>new Date(d).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
 const hmv=t=>hm(t).slice(0,5),r15=t=>Math.round(t/(15*M))*15*M;
 /* the shifts as saved: entries less than 9 hours apart are one shift (as everywhere else) */
 const Z=(()=>{const A=st.sessions.filter(x=>x.e>x.s).slice().sort((a,b)=>a.s-b.s),W=A.filter(x=>(x.t||'d')!=='r'),Z=[];W.forEach(x=>{const l=Z[Z.length-1];if(l&&x.s-l.e<9*H)l.e=Math.max(l.e,x.e);else Z.push({s:x.s,e:x.e})});
  Z.forEach(z=>{const P=W.filter(x=>x.s>=z.s&&x.e<=z.e),sm=f=>P.filter(f).reduce((q,x)=>q+x.e-x.s,0);z.D=sm(x=>(x.t||'d')==='d'||x.t==='x');z.W=sm(x=>x.t==='w');z.P=sm(x=>x.t==='p');z.j=(P.find(x=>x.j)||{}).j||null});return Z})();
 const dDef=(()=>{const L=Z.filter(z=>z.D>=H).slice(-8),av=L.length?r15(L.reduce((q,z)=>q+z.D,0)/L.length):0;return Math.max(270*M,av)})();
 /* a worked day starts when your last full shift (6 hours or more) started, and lasts your usual shift length (12 hours unless set): a short shift is not a normal day */
 const lastZ=Z.filter(z=>(!st.active||z.e<st.active)&&z.e-z.s>=6*H).slice(-1)[0]||null,s0=lastZ?hmv(lastZ.s):st.plS||'06:00';
 let days=14;const R=[];
 const mkRows=()=>{for(let i=R.length;i<days;i++){const d=sod(td-i*864e5+12*H),zz=Z.filter(z=>z.s>=d&&z.s<nxd(d)),O=plOcc(d,nxd(d)).filter(o=>sod(o.S)===d&&o.st!=='skip')[0]||null;
   /* today only once nothing is running and it is over */const now=d===td&&!!st.active;
   const r={d,o:O,z:zz.length===1?zz[0]:null,lock:zz.length>1?'two':now?'now':'',ch:false,j:(zz[0]&&zz[0].j)||(O&&O.j)||st.cj||J[0].id};
   if(r.z){r.s=hmv(r.z.s);r.e=hmv(r.z.e);r.D=r.z.D;r.W=r.z.W}else{r.s='';r.e='';r.D=0;r.W=null}R.push(r)}};
 mkRows();
 const tc=r=>jobC(r.j).tc!==false;
 const span=r=>{if(!r.s||!r.e)return null;const s=plAt(r.d,r.s);let e=plAt(r.d,r.e);if(e<=s)e=plAt(nxd(r.d),r.e);return[s,e]};
 const others=r=>{/* the other shifts, as they will be once saved */const L=[];R.forEach(q=>{if(q===r)return;const sp=q.ch?span(q):q.z?[q.z.s,q.z.e]:null;if(sp)L.push(sp)});
  Z.forEach(z=>{if(!R.some(q=>q.z===z))L.push([z.s,z.e])});if(st.active)L.push([st.active,n]);return L};
 const look=r=>{/* what this day will be: the entries, the breaks, and what the rules make of it */const sp=span(r);if(!sp)return null;const[s,e]=sp,T=tc(r),err=[],warn=[];
  /* a day as saved shows as saved (its own breaks), until it is changed */const b=!r.ch&&r.z?(()=>{const P=st.sessions.filter(x=>x.s>=r.z.s&&x.e<=r.z.e&&(x.t||'d')!=='r').sort((x,y)=>x.s-y.s),brk=[];let c=null;P.forEach(x=>{if(c!==null&&x.s>c)brk.push([c,x.s]);c=c===null?x.e:Math.max(c,x.e)});return{out:P.map(x=>[x.s,x.e,x.t||'d',x]),brk,D:r.z.D,W:r.z.W}})():qlBuild(s,e,T?r.D:0,r.W,T);
  if(e>n)err.push('That finish is still to come.');if(e-s>21*H)err.push('Over 21 hours from start to finish: check the times.');
  if(b.err==='over')err.push(`Driving and other work add up to ${fmt((T?r.D:0)+r.W)}, more than the ${fmt(e-s)} from start to finish.`);else if(b.err==='none')err.push('No driving or other work: set one, or clear the day.');else if(T&&r.W==null&&b.D<r.D)err.push(`${fmt(r.D)} of driving does not fit between ${hm(s)} and ${hm(e)} with the breaks it needs.`);
  const O=others(r);O.forEach(([a,c])=>{if(a<e&&c>s)err.push(`It overlaps the shift from ${dw(a)} ${hm(a)} to ${hm(c)}.`)});
  if(!err.length){const pv=O.filter(([a,c])=>c<=s).sort((x,y)=>y[1]-x[1])[0],nx=O.filter(([a])=>a>=e).sort((x,y)=>x[0]-y[0])[0];
   if(pv&&s-pv[1]<9*H)warn.push(`Only ${fmt(s-pv[1])} of rest before it. A daily rest is 9 hours at least, so this counts as part of the shift before.`);if(nx&&nx[0]-e<9*H)warn.push(`Only ${fmt(nx[0]-e)} of rest before the next shift. A daily rest is 9 hours at least, so they count as one shift.`)}
  const RR=!err.length&&b.out.length?tkRules(b.out.map(x=>x[3]||{s:x[0],e:x[1],t:x[2]})):null,bad=RR?RR.N.filter(q=>q&&q.k==='bad').map(q=>q.at?`a ${q.need} minute break was needed by ${hm(q.at)}`:q.t.replace(/^⚠ /,'')).concat(RR.sum.filter(q=>q.k==='bad').map(q=>q.t.replace(/^⚠ /,'').replace(/^Breaks: only (\d+) minutes in all\. (\S+ \S+) of work needs (\d+).*$/,'only $1 minutes of breaks in all, and $2 of work needs $3').replace(/\.$/,''))):[];
  return{s,e,b,err,warn,bad,Wv:b.W!=null?b.W:0}};
 const opts=(v,max,auto)=>{let h=auto!=null?`<option value="a"${v==null?' selected':''}>Auto</option>`:'';const hh=t=>Math.floor(t/H)+':'+String(Math.round(t%H/M)).padStart(2,'0');for(let t=0;t<=max;t+=15*M)h+=`<option value="${t/M}"${v===t?' selected':''} aria-label="${t?fmt(t):'None'}">${t?hh(t):'None'}</option>`;
  if(v!=null&&v%(15*M))h+=`<option value="${v/M}" selected aria-label="${fmt(v)}">${hh(v)}</option>`;return h};
 const info=(r,L)=>{if(r.lock==='two')return '<span class="mut">Two shifts started this day: change them in Fill in my day (⋯).</span>';if(r.lock==='now')return '<span class="mut">Your shift is running now.</span>';
  if(!L)return r.ch?'<span class="mut">Cleared: this day will be left as rest.</span>':'';
  if(L.err.length)return `<span class="bad">⚠ ${L.err.join(' ')}</span>`;
  const bk=L.b.brk,T=tc(r),wk=L.b.out.filter(x=>x[2]!=='p').reduce((q,x)=>q+x[1]-x[0],0),bm=t=>t<H?Math.round(t/M)+' min':fmt(t);
  return `${bk.length?`Breaks ${bk.map(x=>bm(x[1]-x[0])+' at '+hm(x[0])).join(', ')}`:'No breaks'} · ${fmt(wk)} worked${T?', '+fmt(L.b.D)+' driving':''}${r.z&&r.z.P&&r.ch?` · <span class="warn">the ${fmt(r.z.P)} of POA becomes break time</span>`:''}
   ${L.bad.length?`<div class="bad">⚠ ${L.bad.map((t,k)=>k?t:t[0].toUpperCase()+t.slice(1)).join('; ')}.</div>`:L.warn.length?'':`<div class="ok">✓ No rules broken</div>`}${L.warn.length?`<div class="bad">⚠ ${L.warn.join(' ')}</div>`:''}`};
 /* each day is one line (times, driving, other work and a tick or warning); tap it to open the boxes. One day open at a time. */
 const sh=t=>Math.floor(t/H)+':'+String(Math.round(t%H/M)).padStart(2,'0'),dd=d=>{const x=new Date(d);return `<b><small>${x.toLocaleDateString('en-GB',{weekday:'short'})}</small>${x.toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</b>`};
 const row=(r,i)=>{const L=look(r),T=tc(r),lk=!!r.lock,st0=r.ch?(r.z?(r.s?'Changed':'Cleared'):r.s?'New':''):'',bad=L&&(L.err.length||L.bad.length||L.warn.length),op=r.op&&!lk;
  const wk=L?L.b.out.filter(x=>x[2]==='w').reduce((q,x)=>q+x[1]-x[0],0):0;
  const sum=lk?`<span class="qle">${r.lock==='two'?'two shifts · open in detail':'shift running now'}</span>`
   :L?`<span class="qlv">${r.s}–${r.e}</span><span class="qln">${T?`<i aria-label="Driving">🚛</i>${sh(L.b.D)}`:''}<i title="Other work">⚒</i>${sh(wk)}</span><span class="qlk ${bad?'bad':'ok'}" aria-label="${bad?'Needs checking':'No rules broken'}">${bad?'⚠':'✓'}</span>`
   :`<span class="qle">${r.ch?'cleared: left as rest':r.o?`planned ${r.o.s.slice(0,5)}–${r.o.e.slice(0,5)}`:'not logged'}</span>`;
  const canOpen=!lk&&(r.s||r.ch);
  return `<div class="qlr${r.ch?' ch':''}${bad&&L&&L.err.length?' bd':''}${op?' op':''}" id="qlr${i}"><div class="qlh">${canOpen||lk?`<button type="button" class="qlt" data-k="${lk?'qf':'qo'}:${i}" aria-expanded="${op?'true':'false'}">`:'<div class="qlt">'}${dd(r.d)}${sum}${st0?`<span class="qlq">${st0}</span>`:''}${canOpen||lk?`<span class="qlc" aria-hidden="true">${lk?'›':op?'▴':'▾'}</span></button>`:'</div>'}${!lk&&!r.s&&!r.ch?`<button type="button" class="fchip" data-k="qw:${i}">+ Worked</button>`:''}</div>
   ${op&&r.s?`<div class="qlg"><label><span>Start</span><input type="time" data-ql="s:${i}" value="${r.s}"></label><label><span>Finish</span><input type="time" data-ql="e:${i}" value="${r.e}"></label>
   ${T?`<label><span>Driving</span><select data-ql="D:${i}">${opts(r.D,15*H)}</select></label>`:''}<label><span>Other work</span><select data-ql="W:${i}">${opts(r.W,18*H,1)}</select></label></div>
   ${J.length>1?`<label class="qlj"><span>Job</span><select data-ql="j:${i}">${J.map(x=>`<option value="${x.id}"${x.id===r.j?' selected':''}>${esc(x.n)}</option>`).join('')}</select></label>`:''}`:''}
   ${op?`<div class="qli">${info(r,r.s?L:null)}</div><div class="qlb">${r.s?`<button type="button" class="qlx" data-k="qc:${i}">Clear day</button>`:''}${r.ch&&r.z?`<button type="button" class="qlx" data-k="qu:${i}">Undo changes</button>`:''}${!r.ch&&r.z?`<button type="button" class="qlx" data-k="qf:${i}">In detail ›</button>`:''}</div>`:L&&L.err.length?`<div class="qli"><span class="bad">⚠ ${L.err[0]}</span></div>`:''}</div>`};
 const foot=()=>{const C=R.filter(r=>r.ch),bad=C.some(r=>{const L=look(r);return L&&L.err.length}),b=MO.querySelector('[data-k="ok"]');if(!b)return;b.disabled=!C.length||bad;
  b.textContent=C.length?`Save ${C.length} day${C.length>1?'s':''}`:'Save';const m=$('qlm');if(m)m.textContent=bad?'Fix the days marked in red to save.':C.length?'':'Change a day to save it.'};
 const bind=()=>{MO.querySelectorAll('[data-ql]').forEach(el=>{if(el.dataset.qb)return;el.dataset.qb=1;el.onchange=()=>{const[f,i]=el.dataset.ql.split(':'),r=R[+i];
   if(f==='s'||f==='e'){if(!el.value)return;/* other work set by hand keeps the breaks as they were: it takes the time the day grew or shrank by */const a=span(r);r[f]=el.value;const b=span(r);if(r.W!=null&&a&&b){if(r.wh)r.W=Math.max(0,r.W+(b[1]-b[0])-(a[1]-a[0]));else r.W=null}}else if(f==='j'){r.j=el.value}else{const v=el.value==='a'?null:(+el.value)*M;r[f]=f==='D'?(v||0):v;/* other work taken from the log (not set here) goes back to Auto when the driving changes, so the two never clash */if(f==='W')r.wh=1;else if(f==='D'&&!r.wh)r.W=null}
   r.ch=true;upd(+i,false)}})};
 /* a row redrawn: the boxes kept (so a box keeps its focus) unless what shows changes */
 const upd=(i,full)=>{const el=$('qlr'+i);if(!el)return;const r=R[i];if(full){el.outerHTML=row(r,i)}else{const t=document.createElement('div');t.innerHTML=row(r,i);const nw=t.firstElementChild;
   el.className=nw.className;el.querySelector('.qlh').innerHTML=nw.querySelector('.qlh').innerHTML;['.qli','.qlb'].forEach(c=>{const a=el.querySelector(c),b=nw.querySelector(c);if(a&&b)a.innerHTML=b.innerHTML});
   const ws=el.querySelector('[data-ql^="W:"]'),wn=nw.querySelector('[data-ql^="W:"]');if(ws&&wn)ws.innerHTML=wn.innerHTML}
  bind();foot()};
 const fill=r=>{/* a worked day starts as planned, else a normal day (above), with your usual driving */const o=r.o;r.s=o?o.s.slice(0,5):s0;r.e=o?o.e.slice(0,5):plAddM(r.s,st.plLen||720);
  r.D=tc(r)?(o&&o.dr!=null?r15(o.dr*H):dDef):0;r.W=null;r.ch=true};
 const only=i=>{R.forEach((q,k)=>{if(k!==i&&q.op){q.op=false;upd(k,true)}})};
 const reg=()=>{R.forEach((r,i)=>{mcb['qo:'+i]=()=>{r.op=!r.op;if(r.op)only(i);upd(i,true);const b=$('qlr'+i);if(b&&r.op)b.scrollIntoView({block:'nearest'})};
   mcb['qw:'+i]=()=>{fill(r);r.op=true;only(i);upd(i,true);const b=$('qlr'+i);if(b){const x=b.querySelector('input');if(x)x.focus()}};
   mcb['qc:'+i]=()=>{r.s='';r.e='';r.D=0;r.W=null;r.ch=!!r.z;if(!r.ch)r.op=false;upd(i,true)};
   mcb['qu:'+i]=()=>{r.s=hmv(r.z.s);r.e=hmv(r.z.e);r.D=r.z.D;r.W=r.z.W;r.ch=false;r.wh=0;upd(i,true)};
   mcb['qf:'+i]=()=>{if(R.some(q=>q.ch)){const m=$('qlm');if(m)m.textContent='Save or cancel the days you changed first, then open a day in detail.';return}moX();tkDrops(r.d)}})};
 const draw=()=>{mo(`<h3>Past Shifts</h3><p class="note" style="margin:0 0 4px">Tap a day to change it, or <b>+ Worked</b> to add one. 🚛 driving · ⚒ other work. Breaks go where the rules need them.</p>
  <div class="qll">${R.map(row).join('')}</div>${R.length<56?`<button type="button" class="tg" data-k="more" style="width:100%;margin:6px 0">Show 14 earlier days</button>`:''}
  <p class="note" id="qlm" style="margin:6px 0"></p><button class="tg big fpri" data-k="ok" disabled>Save</button><button class="tg big" data-k="no">Cancel</button>`);
  mcb={no:moX,ok:save1,more:()=>{const y=MO.scrollTop;days=Math.min(56,days+14);mkRows();reg();const L=MO.querySelector('.qll');L.insertAdjacentHTML('beforeend',R.slice(L.children.length).map((r,k)=>row(r,L.children.length+k)).join(''));
   if(days>=56){const b=MO.querySelector('[data-k="more"]');if(b)b.remove()}bind();foot();MO.scrollTop=y}};reg();bind();foot()};
 const save1=()=>{const C=R.filter(r=>r.ch);if(!C.length||C.some(r=>{const L=look(r);return L&&L.err.length}))return;const sv=JSON.stringify(st);let se=st.se||0;
  const mk=(a,b,t,j)=>{if(b<=a)return;const x={s:a,e:b,t};if(jobsOn()){x.j=j;x.c=t==='d'?1:jobC(j).tc!==false?1:0}st.sessions.push(x)};
  /* first take the old days out, then put the new ones in, so moving a day onto another changed day works */
  C.forEach(r=>{if(r.z)clear(r.z.s,r.z.e,1)});
  C.forEach(r=>{const L=look(r),O=plOcc(r.d,nxd(r.d)).filter(o=>sod(o.S)===r.d&&o.st!=='skip');
   if(!L){if(O.length&&!r.z)return;O.forEach(o=>st.pls=Object.assign({},st.pls,{[o.oid]:'skip'}));return}
   clear(L.s,L.e,1);L.b.out.forEach(x=>mk(x[0],x[1],x[2],r.j));se=Math.max(se,L.e);O.forEach(o=>st.pls=Object.assign({},st.pls,{[o.oid]:'done'}))});
  st.sessions.sort((a,b)=>a.s-b.s);if(typeof fixOv==='function')fixOv();if(se&&!st.active)st.se=Math.max(st.se||0,se);if(se&&(st.aud||0)<se)st.aud=se;save();moX();render();usnap=sv;snap=sv;
  try{if(typeof plRender==='function')plRender()}catch(e){}
  const m=`Saved ${C.length} day${C.length>1?'s':''}. <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`;flash=m;setTimeout(()=>{if(flash===m){flash='';live()}},12000);live()};
 draw()}
/* Match your tacho's totals: most tachos show the driving this week and over the two weeks in their menu.
   Put them in and the log is corrected to match, shared out over that week's logged shifts, so every total and limit (weekly, two weekly, 48 hour average)
   reads the corrected shifts. More driving: other work becomes driving (never the first 15 minutes of a shift, kept for the walkaround).
   Less driving: driving becomes other work. Other work, when given: trimmed from the end of the latest work, or added at the end of shifts while
   11 hours of rest still follows. What cannot be placed is said, as a day is probably missing. */
function tachoTotals(){const n=Date.now(),w0=wkS(n),wp=w0-7*864e5,hmF=t=>fmt(Math.max(0,t)),fm=t=>t<H?Math.round(t/M)+' min':fmt(t);
 const tot=(A,a,b,k)=>A.filter(x=>(x.t||'d')===k).reduce((q,x)=>q+Math.max(0,Math.min(x.e,b,n)-Math.max(x.s,a)),0);
 const LOG=()=>{const A=all();return{d0:tot(A,w0,nwk(w0),'d'),w0:tot(A,w0,nwk(w0),'w'),dp:tot(A,wp,w0,'d'),wp:tot(A,wp,w0,'w')}};const L0=LOG();
 const V={d0:null,f:null,w0:null,wp:null};let more=false;
 const pt=v=>{v=String(v||'').trim();if(!v)return null;let m=v.match(/^(\d{1,3})\s*[:.h ]\s*(\d{1,2})\s*m?$/i);if(m)return(+m[1]*60+ +m[2])*M;m=v.match(/^(\d{1,3})\s*h?$/i);return m?+m[1]*H:NaN};
 const dw=d=>new Date(d).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
 /* the plan of changes, worked out on a copy of the log */
 const work=()=>{const S=st.sessions.map(x=>Object.assign({},x)),note=[],bad=[];
  /* entries crossing the week edges are cut there, so each part belongs to one week */
  [wp,w0,nwk(w0)].forEach(c=>{for(let i=S.length-1;i>=0;i--){const x=S[i];if(x.s<c&&x.e>c){S.push(Object.assign({},x,{s:c}));x.e=c}}});S.sort((a,b)=>a.s-b.s);
  const shifts=(a,b)=>{S.sort((x,y)=>x.s-y.s);const W=S.filter(x=>(x.t||'d')!=='r'&&x.e>x.s),Z=[];W.forEach(x=>{const l=Z[Z.length-1];if(l&&x.s-l.e<9*H){l.e=Math.max(l.e,x.e);l.L.push(x)}else Z.push({s:x.s,e:x.e,L:[x]})});return Z.filter(z=>z.L.some(x=>x.s>=a&&x.e<=b))};
  const setT=(x,t)=>{x.t=t;if(jobsOn()&&x.j)x.c=t==='d'?1:jobC(x.j).tc!==false?1:0};
  /* turn amt of one kind into another in a week, shared by how much of it each shift has, the latest first within a shift */
  const conv=(a,b,from,to,amt)=>{const Z=shifts(a,b).map(z=>{const p0=from==='w'?z.s+15*M:-Infinity,P=z.L.filter(x=>(x.t||'d')===from&&x.s>=a&&x.e<=b);return{z,P,p0,av:P.reduce((q,x)=>q+Math.max(0,x.e-Math.max(x.s,p0)),0)}}),T=Z.reduce((q,z)=>q+z.av,0);
   if(T<=0)return amt;let left=Math.min(amt,T);const done=left;
   Z.forEach((z,k)=>{let g=k===Z.length-1?left:Math.min(left,Math.round(done*z.av/T/M)*M);left-=g;
    for(let i=z.P.length-1;i>=0&&g>0;i--){const x=z.P[i],cap=x.e-Math.max(x.s,z.p0);if(cap<=0)continue;const t=Math.min(g,cap);g-=t;
     if(t>=x.e-x.s)setT(x,to);else{const y=Object.assign({},x,{s:x.e-t});setT(y,to);x.e-=t;S.push(y)}}left+=g});
   return amt-done+Math.max(0,left)};
  const wk=(a,b,dT,wT,nm)=>{const A=S,dL=tot(A,a,b,'d')+(a===w0&&st.active&&st.act==='d'?n-Math.max(st.active,a):0),wL=tot(A,a,b,'w')+(a===w0&&st.active&&st.act==='w'?n-Math.max(st.active,a):0);
   if(dT!=null){const dd=dT-dL;if(dd>=M){const r=conv(a,b,'w','d',dd);if(r>=M)bad.push(`${nm}: ${hmF(r)} more driving than there is other work to turn into driving. A shift is probably missing: add it in the past shifts list, then check again.`)}
    else if(dd<=-M){const r=conv(a,b,'d','w',-dd);if(r>=M)bad.push(`${nm}: ${hmF(r)} less driving could not be taken off.`)}}
   if(wT!=null){const wL2=tot(S,a,b,'w')+(a===w0&&st.active&&st.act==='w'?n-Math.max(st.active,a):0),dw2=wT-wL2;
    if(dw2<=-M){/* less work: taken off the end of the latest work in each shift */let g=-dw2;const Z=shifts(a,b),T=Z.reduce((q,z)=>q+z.L.filter(x=>x.t==='w'&&x.s>=a&&x.e<=b).reduce((p,x)=>p+Math.max(0,x.e-Math.max(x.s,z.s+15*M)),0),0);let left=Math.min(g,T);const done=left;
     Z.forEach((z,k)=>{const P=z.L.filter(x=>x.t==='w'&&x.s>=a&&x.e<=b),av=P.reduce((p,x)=>p+Math.max(0,x.e-Math.max(x.s,z.s+15*M)),0);let h=k===Z.length-1?left:Math.min(left,Math.round(done*av/(T||1)/M)*M);left-=h;
      for(let i=P.length-1;i>=0&&h>0;i--){const x=P[i],cap=x.e-Math.max(x.s,z.s+15*M);if(cap<=0)continue;const t=Math.min(h,cap);h-=t;x.e-=t}left+=h});
     if(g-done+left>=M)bad.push(`${nm}: ${hmF(g-done+left)} less other work could not be taken off.`)}
    else if(dw2>=M){/* more work: added at the end of shifts, keeping 11 hours of rest after each */const Z=shifts(a,b),all2=S.filter(x=>(x.t||'d')!=='r');let left=dw2;
     const room=Z.map(z=>{const nx=all2.filter(x=>x.s>=z.e+M).reduce((q,x)=>Math.min(q,x.s),Infinity),lim=Math.min(nx-11*H,b,n,st.active&&st.active>z.e?st.active-11*H:Infinity);return Math.max(0,lim-z.e)})
     /* shared evenly, each shift only as far as its room */const add=Z.map(()=>0);for(let it=0;it<20&&left>=M;it++){const open=Z.map((z,k)=>k).filter(k=>room[k]-add[k]>=M);if(!open.length)break;const each=Math.max(M,Math.floor(left/open.length/M)*M);open.forEach(k=>{const g=Math.min(each,room[k]-add[k],left);add[k]+=g;left-=g})}
     Z.forEach((z,k)=>{const g=add[k];if(g<M)return;const lx=z.L[z.L.length-1],y={s:z.e,e:z.e+g,t:'w'};if(lx.j){y.j=lx.j;if(jobsOn())y.c=jobC(lx.j).tc!==false?1:0}S.push(y)});
     if(left>=M)bad.push(`${nm}: ${hmF(left)} more other work than there is room for at the end of your shifts (with 11 hours of rest after each). A shift is probably missing: add it in the past shifts list, then check again.`)}}};
  const fT=V.f!=null&&V.d0!=null?V.f-V.d0:null;if(V.f!=null&&V.d0==null)bad.push('Put in your driving this week too, so last week can be worked out from the two week figure.');
  if(fT!=null&&fT<0)bad.push('The two week figure is less than this week: check both.');
  if(V.d0!=null||V.w0!=null)wk(w0,nwk(w0),V.d0,V.w0,'This week');if((fT!=null&&fT>=0)||V.wp!=null)wk(wp,w0,fT!=null&&fT>=0?fT:null,V.wp,'Last week');
  /* what changes, day by day */const S2=S.filter(x=>x.e-x.s>=1000).sort((a,b)=>a.s-b.s),day=L=>{const D={};L.forEach(x=>{const k=x.t||'d';if(k!=='d'&&k!=='w')return;for(let d=sod(x.s);d<x.e;d=nxd(d)){const t=Math.min(x.e,nxd(d))-Math.max(x.s,d);if(t>0){const o=D[d]=D[d]||{d:0,w:0};o[k]+=t}}});return D};
  const B=day(st.sessions),Af=day(S2);Object.keys(Object.assign({},B,Af)).map(Number).sort((a,b)=>a-b).forEach(d=>{const b=B[d]||{d:0,w:0},a=Af[d]||{d:0,w:0},dd=a.d-b.d,ww=a.w-b.w;
   if(Math.abs(dd)>=M||Math.abs(ww)>=M)note.push(`<li><b>${dw(d)}</b>: ${[Math.abs(dd)>=M?`${dd>0?'+':'−'}${fm(Math.abs(dd))} driving`:'',Math.abs(ww)>=M?`${ww>0?'+':'−'}${fm(Math.abs(ww))} other work`:''].filter(Boolean).join(', ')}</li>`)});
  return{S:S2,note,bad}};
 const row=(id,lab,sub,logged,val)=>`<div class="ttr"><label for="${id}"><b>${lab}</b><small>${sub} · logged ${fmt(logged)}</small></label><input id="${id}" class="tti" inputmode="text" placeholder="h:mm" autocomplete="off" value="${val!=null?Math.floor(val/H)+':'+String(Math.round(val%H/M)).padStart(2,'0'):''}" aria-label="${lab}, hours and minutes"></div>`;
 const prev=()=>{const R=work(),any=V.d0!=null||V.f!=null||V.w0!=null||V.wp!=null,ok=any&&!R.bad.some(t=>/two week|too/.test(t))&&R.note.length;
  const P=$('ttp');if(P)P.innerHTML=`${R.bad.length?`<div class="note bad" role="alert">${R.bad.map(t=>'⚠ '+t).join('<br>')}</div>`:''}${R.note.length?`<div class="note"><b>What changes</b><ul class="ttl">${R.note.join('')}</ul>Other work becomes driving (or the other way round), shared over the shifts in that week. Your first 15 minutes of each shift stays as work.</div>`:any&&!R.bad.length?'<div class="note ok">✓ Your log already matches.</div>':''}${R.bad.some(t=>/missing/.test(t))?`<button type="button" class="tg" data-k="ql" style="width:100%;margin:6px 0">📋 Open the past shifts list</button>`:''}`;
  const b=MO.querySelector('[data-k="ok"]');if(b)b.disabled=!ok};
 const draw=()=>{
  mo(`<h3>Match Your Tacho</h3><p class="note">Put in the totals your tacho shows (in its menu, usually under driver 1, times or printouts) as hours and minutes, for example 32:15. TachoGuard corrects the shifts in that week to match, so your weekly and two weekly totals are right.</p>
  ${row('tt0','Driving this week',dw(w0)+' to now',L0.d0,V.d0)}${row('ttf','Driving over the two weeks',dw(wp)+' to now',L0.d0+L0.dp,V.f)}
  ${more?row('ttw0','Other work this week',dw(w0)+' to now',L0.w0,V.w0)+row('ttwp','Other work last week',dw(wp)+' to '+dw(w0-864e5),L0.wp,V.wp):`<button type="button" class="flink" data-k="mw">+ Other work totals too</button>`}
  <div id="ttp" aria-live="polite"></div>
  <button class="tg big fpri" data-k="ok" disabled>Correct my log</button><button class="tg big" data-k="no">Cancel</button>`);
  [['tt0','d0'],['ttf','f'],['ttw0','w0'],['ttwp','wp']].forEach(([id,k])=>{const el=$(id);if(!el)return;el.onchange=()=>{const v=pt(el.value);if(Number.isNaN(v)){el.setAttribute('aria-invalid','true');const P=$('ttp');if(P)P.innerHTML='<div class="note bad" role="alert">Type it as hours and minutes, for example 32:15.</div>';return}el.removeAttribute('aria-invalid');V[k]=v;prev()}});prev();
  mcb={no:moX,mw:()=>{more=true;draw();const e=$('ttw0');if(e)e.focus()},ql:()=>{moX();pastList()},ok:()=>{const R2=work();if(!R2.note.length)return;const sv=JSON.stringify(st);st.sessions=R2.S;if(typeof fixOv==='function')fixOv();save();moX();render();usnap=sv;snap=sv;
   try{if(typeof plRender==='function')plRender()}catch(e){}const m=`Log corrected to match your tacho. <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`;flash=m;setTimeout(()=>{if(flash===m){flash='';live()}},12000);live()}}};
 draw()}
