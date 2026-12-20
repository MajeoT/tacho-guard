/* TachoGuard: accounting for your time, the easy way.
   One screen, acctAsk, turns rough answers ("about 2 hours of driving, a 15 and a 30 minute break") into log entries in a sensible
   order, with the breaks where the rules want them, and says what the rules make of it. It is used when:
   - you start a shift later than you really started (tkStartAsk: when did you start?),
   - you come back to the app after a while in the middle of a shift (tkAway: what did you do since?),
   - you log a whole shift afterwards (tkQuick).
   Settings: st.rsl = minutes after a planned start to ask if you started (0 off, 30 by default),
             st.awy = minutes away from the app, during a shift, before it asks what you did (0 off, 60 by default). */
const TKSEEN='tachoguard.seen';
const tkSeen=()=>{try{return +localStorage.getItem(TKSEEN)||0}catch(e){return 0}};
const tkMark=()=>{try{localStorage.setItem(TKSEEN,String(Date.now()))}catch(e){}};
const tkRsl=()=>st.rsl===undefined?30:+st.rsl||0,tkAwy=()=>st.awy===undefined?60:+st.awy||0;
const tkF=m=>{m=Math.round(m);const h=Math.floor(m/60),r=m%60;return h?h+'h'+(r?' '+r+'m':''):r+'m'};
const tkLow=k=>k==='p'?'POA':TKN[k].toLowerCase(),TKN={d:'Driving',x:'Driving (no tacho)',w:'Other work',p:'POA',r:'Break'},TKI={d:'🚛',x:'🚐',w:'⚒',p:'◪',r:'🛏'};

/* Location (st.gloc on): a rough snapshot of where you are each time the app is opened, kept on this phone only (tachoguard.loc,
   the last 3 days), and saved places (st.places: [{id, n, lat, lon}]), so the questions can say how far you have moved and
   suggest a driving time. Nothing here tracks you in the background: it only looks while the app is open. */
const TKLOC='tachoguard.loc';
/* the job a stretch is logged against, when it is not the current one (filling in a planned shift) */
let tkJ=null;
const tkLocs=()=>{try{return JSON.parse(localStorage.getItem(TKLOC)||'[]')}catch(e){return[]}};
const tkLocOn=()=>!!st.gloc&&!!navigator.geolocation;
function tkLocAdd(c){const L=tkLocs().filter(x=>x.t>Date.now()-3*864e5),l=L[L.length-1];if(l&&c.t-l.t<5*M&&hav(l,c)<300)L[L.length-1]=c;else L.push(c);try{localStorage.setItem(TKLOC,JSON.stringify(L.slice(-80)))}catch(e){}}
/* where you are now (null if location is off, blocked or too slow); also saved as a snapshot */
function tkPos(maxAge,force){return new Promise(res=>{if(!(force?navigator.geolocation:tkLocOn()))return res(null);let done=false;const fin=v=>{if(!done){done=true;clearTimeout(tm);res(v)}},tm=setTimeout(()=>fin(null),9000);
 try{navigator.geolocation.getCurrentPosition(p=>{if(p.coords.accuracy>2000)return fin(null);const c={t:Date.now(),lat:p.coords.latitude,lon:p.coords.longitude,a:Math.round(p.coords.accuracy)};tkLocAdd(c);fin(c)},e=>{tkLocErr=e&&e.code===1?'blocked':'nofix';fin(null)},{enableHighAccuracy:false,maximumAge:maxAge===undefined?60000:maxAge,timeout:8500})}catch(e){fin(null)}})}
let tkLocErr='';
/* the snapshot taken nearest before time t (up to 45 minutes before, or 5 after) */
const tkLocAt=t=>{const L=tkLocs().filter(x=>x.t<=t+5*M&&x.t>=t-45*M);return L.length?L[L.length-1]:null};
const tkMi=(a,b)=>hav(a,b)/1609.34,tkMiTxt=m=>m<10?m.toFixed(1).replace(/\.0$/,''):String(Math.round(m));
const tkNear=c=>{if(!c)return null;let b=null;(st.places||[]).forEach(p=>{const d=hav(p,c);if(d<1000&&(!b||d<b.d))b={p,d}});return b?b.p:null};
/* a rough driving time for a straight-line distance: roads are about a quarter longer, at about 40 mph on average */
const tkDrv=mi=>Math.max(15,Math.round(mi*1.25/40*60/15)*15);
/* what to say about the distance, and the driving to suggest: a = where you were (a place or snapshot), b = here */
function tkGeo(a,b,name,fill){if(!a||!b)return null;const m=tkMi(a,b),nm=name||'where you were at '+hm(a.t);
 if(m<1.5)return{txt:`📍 You are still near ${esc(nm)}.`,d:0,mi:m};
 const d=tkDrv(m);return{txt:`📍 You are about <b>${tkMiTxt(m)} miles</b> from ${esc(nm)} (in a straight line). That is roughly <b>${tkF(d)}</b> of driving${fill?', so it is filled in below. Change it if it is wrong':''}.`,d:fill?d:0,mi:m}}
/* Save a place: name it, and it is stored where you are now */
function tkPlaceAdd(back){const go=back||moX;
 mo(`<h3>Save This Place</h3><p>Saves where you are now, so when you start a shift you can tap it to say where you started. TachoGuard then works out how far you have come.</p><div class="fchips">${['Home','Depot','Yard','Base'].map(x=>`<button type="button" class="fchip" data-k="q${x}">${x}</button>`).join('')}</div><label class="fother">Name<input id="tkpn" maxlength="30" placeholder="For example Depot"></label><div class="note bad" id="tkpe"></div><button class="tg big fpri" data-k="ok">Save where I am now</button><button class="tg big" data-k="no">Cancel</button>`);
 mcb={no:go,ok:async()=>{const n=$('tkpn').value.trim();if(!n){$('tkpe').textContent='Give it a name.';return}$('tkpe').textContent='Finding where you are…';const c=await tkPos(0,true);
  if(!c){$('tkpe').textContent=tkLocErr==='blocked'?'Location is blocked. Allow location for this site in Chrome, then try again.':'Could not get a location fix. Try again outside or by a window.';return}
  st.places=(st.places||[]).filter(x=>x.n.toLowerCase()!==n.toLowerCase()).concat([{id:Date.now().toString(36),n,lat:+c.lat.toFixed(5),lon:+c.lon.toFixed(5)}]).slice(-12);if(!st.gloc)st.gloc=true;save();live();go()}};
 ['Home','Depot','Yard','Base'].forEach(x=>mcb['q'+x]=()=>{$('tkpn').value=x})}
/* a short wait while it finds where you are */
function tkWait(msg,p,then){let done=false;mo(`<h3>One Moment</h3><p>📍 ${msg}</p><button class="tg big" data-k="no">Skip this</button>`);mcb={no:()=>{done=true;then(null)}};p.then(v=>{if(!done){done=true;then(v)}})}

/* Lay rough amounts over a stretch of time. Breaks first (one break in the advised window, several spread evenly), then the work
   in this order: a little other work to start (checks), driving, POA, then the rest as the main activity (def). */
function tkBuild(from,to,def,amt,brk,tc,pre){const T=to-from,B=brk.reduce((q,x)=>q+x,0)*M,W=T-B;if(W<0)return null;pre=pre||{d0:0,w0:0};
 const job=o=>{if(jobsOn()&&o.t!=='r'){const jj=tkJ||st.cj;if(jj)o.j=jj;o.c=o.t==='d'?1:(tkJ?jobC(tkJ).tc!==false:isTc())?1:0}return o};
 /* the work, in order */
 const others=(pre&&pre.pf?['p','d','w']:['d','w','p']).filter(k=>k!==def&&amt[k]>0).map(k=>[k,amt[k]*M]),oth=others.reduce((q,x)=>q+x[1],0);if(oth>W+6e4)return null;
 const rest=W-oth;
 /* halves: when one block of driving makes the break impossible to place legally, half of everything goes before the break and half after */
 const mk=half=>{const q=[],lead=def==='w'&&!pre.mid?Math.min(rest,15*M):0,r=rest-lead,part=(f)=>{others.forEach(([k,l])=>q.push([k,Math.round(l*f/M)*M]));q.push([def,Math.round(r*f/M)*M])};
  if(lead>0)q.push(['w',lead]);if(!half){part(1)}else{const before=q.length;part(.5);const used=q.slice(before).reduce((a,x)=>a+x[1],0);others.forEach(([k,l])=>q.push([k,l-q.slice(before).filter(x=>x[0]===k).reduce((a,x)=>a+x[1],0)]));q.push([def,r-q.slice(before).filter(x=>x[0]===def).reduce((a,x)=>a+x[1],0)]);void used}
  return q.filter(x=>x[1]>0)};
 let seq=mk(false);
 /* where the breaks go, worked out from when the driving and work actually fall (and what was done before this stretch):
    a full break (45, or the 30 that finishes a 15) as late as the 4h 30m driving and 6 hour work limits allow, but early enough
    that what comes after is within them too, and on a change of activity when one is in that window; a 15 before a 30 goes
    halfway to it. Times here are work time from the start of the stretch. */
 const dr=t=>{let c=0,acc=0;for(const[k,l]of seq){if(c>=t)break;const u=Math.min(l,t-c);if(k==='d')acc+=u;c+=l}return acc},Dt=dr(W);
 let bnd=[];const mkB=()=>{bnd=[];let w=0;seq.forEach((x,k)=>{w+=x[1];if(k<seq.length-1)bnd.push(w)})};mkB();
 const tAt=d=>{/* work time when driving reaches d */let c=0,acc=0;for(const[k,l]of seq){if(k==='d'){if(acc+l>=d)return c+(d-acc);acc+=l}c+=l}return Infinity};
 /* the latest work time with no more than lim of driving done: other work after reaching it is fine, the next driving is not */
 const latestD=lim=>{let c=0,acc=0;for(const[k,l]of seq){if(k==='d'){if(acc+l>lim)return c+Math.max(0,lim-acc);acc+=l}c+=l}return W};
 /* the window for the full break (nb = how many breaks in all): no more than 6 hours of work in each stretch, and with tacho driving
    of 4h 30m or more, no more than 4h 30m of driving either side of the full break */
 const win=(full,w0,d0,nb)=>{let hi=Math.min(W,6*H*nb-w0),lo=Math.max(0,W-6*H);if(full&&tc&&d0+Dt>=270*M){hi=Math.min(hi,latestD(270*M-d0));lo=Math.max(lo,Dt-270*M>0?tAt(Dt-270*M):0)}return[lo,hi]};
 const pick=(lo,hi)=>{if(lo>hi)return hi;const mid=(lo+hi)/2,c=bnd.filter(x=>x>=lo&&x<=hi);return c.length?c.reduce((m,x)=>Math.abs(x-mid)<Math.abs(m-mid)?x:m):mid};
 {/* the main break: if it cannot fit with the driving in one block, use halves */const L=brk.length?brk[brk.length-1]:0,full=L>=45||(L>=30&&(brk.length>1||pre.half));
  if(brk.length){const[lo,hi]=win(full,pre.w0,pre.d0,brk.length);if(lo>hi+6e4){seq=mk(true);mkB();/* still too much after the break: move some of the main activity from after it to before it */for(let g=0;g<3;g++){const[l2,h2]=win(full,pre.w0,pre.d0,brk.length);if(l2<=h2+6e4)break;const last=seq.length-1,fi=seq.findIndex((x,k)=>k>0&&x[0]===def&&k<last);if(fi<0||seq[last][0]!==def)break;const mv=Math.min(seq[last][1],Math.ceil((l2-h2)/M)*M);seq[fi][1]+=mv;seq[last][1]-=mv;seq=seq.filter(x=>x[1]>0);mkB()}}}}
 let P=[];/* [work time, length] */
 if(brk.length===1){const full=brk[0]>=45||(brk[0]>=30&&pre.half);const[lo,hi]=win(full,pre.w0,pre.d0,1);P=[[pick(lo,hi),brk[0]]]}
 else if(brk.length>1){const L=brk[brk.length-1],[lo,hi]=win(L>=30,pre.w0,pre.d0,2),p2=pick(lo,hi);/* the 15 only counts as the first part of a driving break once some driving has been done */const d1=tc&&Dt>0&&!pre.d0?Math.min(p2,tAt(1)+M):0;const lo1=Math.max(d1,p2-6*H),hi1=Math.min(p2,6*H-pre.w0);let p1=pick(lo1,hi1);if(p1>=p2||p1<lo1)p1=Math.min(hi1,Math.max(lo1,(lo1+hi1)/2));P=[[p1,brk[0]],[p2,L]];
  for(let i=1;i<brk.length-1;i++)P.splice(i,0,[p2*(i+1)/brk.length,brk[i]])}
 P.sort((a,b)=>a[0]-b[0]);let used=0;const br=P.map(([t,l])=>{const o={at:from+Math.round(t/M)*M+used,len:l*M};used+=l*M;return o});
 const out=[];let c=from,bi=0,q=0,left=seq.length?seq[0][1]:0;
 const put=(a,b,t)=>{if(b-a<M/2)return;const l=out[out.length-1];if(l&&l.t===t&&l.e===a)l.e=b;else out.push(job({s:a,e:b,t}))};
 while(c<to-1&&(q<seq.length||bi<br.length)){const nb=bi<br.length?br[bi].at:Infinity;
  if(c>=nb){put(c,c+br[bi].len,'r');c+=br[bi].len;bi++;continue}
  if(q>=seq.length){c=nb;continue}
  const end=Math.min(c+left,nb,to);put(c,end,seq[q][0]);left-=end-c;c=end;if(left<=1){q++;left=q<seq.length?seq[q][1]:0}}
 return out}

/* two drivers: every entry is marked as double manned, and POA as riding as the co-driver */
function tkMark2(E,on){if(E&&on)E.forEach(x=>{if(x.t!=='r'){x.mm=1;if(x.t==='p')x.cd=1}});return E}
/* the short reminder shown wherever POA is put in: what it does to the two sets of rules */
function tkPoaTip(mm){return mm?'As the passenger, your first 45 minutes counts as your <b>driving</b> break, as long as you do no work. For <b>working time</b> it is not a break: it only pauses your 6 hours. Anything you did while riding (paperwork, navigating) is other work.':'POA pauses your working time: it is not work, and it is not a break either. Only a break of 15 minutes or more counts towards your breaks.'}
/* What the rules make of a set of entries, merged into the log: problems in the shift, and when the next break is due and why */
function tkJudge(E,from,to,goingOn){const A0=all(),keep=CDC,cc=CDC.filter(([s,e])=>e<=from||s>=to),E2=[];
 /* co-driver time in these answers counts the same way all() counts it: its first 45 minutes is a driving break, not a working time one */
 E.forEach(x=>{if(x.t==='p'&&x.cd){const s2=x.s+45*M;cc.push([x.s,Math.min(x.e,s2)]);if(x.e>s2)E2.push(Object.assign({},x,{s:s2}))}else E2.push(x)});CDC=cc;
 try{const A=A0.filter(x=>x.t!=='r'&&(x.e<=from||x.s>=to)).map(x=>Object.assign({},x)).concat(E2.filter(x=>x.t!=='r')).sort((a,b)=>a.s-b.s);
 if(!A.length)return{bad:[],next:''};let i=A.length-1;while(i>0&&A[i].s-A[i-1].e<9*H)i--;const S=A.slice(i).filter(x=>x.s<to+1);
 const pen=typeof audRules==='function'?audRules(S):[],bad=pen.map(r=>r[0]);let next='';CDC=cc;
 if(goingOn){const tc=isTc();let d=0,p=false,rn=0,tot=0,brkT=0;S.forEach((x,k)=>{if(k){const g=x.s-S[k-1].e,gw=wg(S[k-1].e,x.s);if(g>=45*M||(p&&g>=30*M)){d=0;p=false}else if(g>=15*M&&d>0)p=true;if(gw>=15*M){brkT+=gw;rn=0}}if(x.t==='d')d+=x.e-x.s;if(x.t!=='p'){rn+=x.e-x.s;tot+=x.e-x.s}});
  const L=[];if(tc&&d>0)L.push([270*M-d,'you reach 4h 30m of driving since your last full break',p?'30 minutes, to finish the 15 you had':'45 minutes, or 15 now and 30 later']);
  L.push([6*H-rn,'you reach 6 hours of work in a row','at least 15 minutes']);L.sort((a,b)=>a[0]-b[0]);const k=L[0];
  next=k[0]<=0?`☕ Take a break now: ${k[1].replace('you reach','you have reached')}. It needs to be ${k[2]}.`:`☕ Next break by <b>${hm(to+k[0])}</b>, because by then ${k[1]}. It needs to be ${k[2]}.`;
  const need=tot>9*H?45:tot>6*H?30:0;if(need&&brkT<need*M)next+=` Over ${need===45?'9':'6'} hours of work you need ${need} minutes of breaks in all; you have had ${Math.round(brkT/M)}.`}
 return{bad,next,pen}}finally{CDC=keep}}

/* The screen: o = {from, to, def (the main activity, other work if not given), title, lead, ok (button text), done(E), back, quick} */
function acctAsk(o){tkJ=o.j||null;const tc=o.j?jobC(o.j).tc!==false:isTc(),T=(o.to-o.from)/M,def=o.def||'w';
 /* driving and work since the last full break, up to the start of this stretch, so the breaks it suggests count them */
 const pre=(()=>{const A=all().filter(x=>x.t!=='r'&&x.s<o.from).map(x=>Object.assign({},x,{e:Math.min(x.e,o.from)}));if(!A.length||o.from-A[A.length-1].e>=9*H)return{d0:0,w0:0,half:false};
  let i=A.length-1;while(i>0&&A[i].s-A[i-1].e<9*H)i--;const S=A.slice(i);let d=0,p=false,rn=0;S.forEach((x,k)=>{if(k){const g=x.s-S[k-1].e;if(g>=45*M||(p&&g>=30*M)){d=0;p=false}else if(g>=15*M&&d>0)p=true;if(wg(S[k-1].e,x.s)>=15*M)rn=0}if(x.t==='d')d+=x.e-x.s;if(x.t!=='p')rn+=x.e-x.s});
  const g=o.from-S[S.length-1].e;if(g>=45*M||(p&&g>=30*M)){d=0;p=false}if(wg(S[S.length-1].e,o.from)>=15*M)rn=0;return{d0:d,w0:rn,half:p}})();pre.mid=!!o.mid;
 const amt={d:0,w:0,p:0},on={d:false,w:false,p:false,r:false};let brk=[],mm2=!!(o.init&&o.init.mm)&&tc,pf=!!(o.init&&o.init.pf);
 if(o.init){['d','w','p'].forEach(k=>{if(o.init[k]>0&&k!==def&&(k!=='d'||tc)){on[k]=true;amt[k]=Math.min(Math.round(o.init[k]/15)*15||15,T)}});if(o.init.brk&&o.init.brk.length){brk=o.init.brk.slice();on.r=true}}
 if(o.geo&&o.geo.d&&tc&&def!=='d'){on.d=true;amt.d=Math.min(o.geo.d,Math.floor(T/15)*15)}
 if(o.quick&&!(o.init&&o.init.brk)){/* a whole shift: suggest the breaks the law needs, so they only have to be changed if wrong */const w=T;if(w>9*60+45)brk=[45];else if(w>6*60+30)brk=[30];if(brk.length)on.r=true}
 const kinds=[...(tc?['d']:[]),'w','p'].filter(k=>k!==def);
 /* bt: when the (first) break started, if you said; nlim: you said you have not had a break yet; nowA: what you are doing now */
 let bt=null,nlim=false,nowA=null;
 const bld=()=>{const A={d:on.d?amt.d:0,w:on.w?amt.w:0,p:on.p?amt.p:0},P0=Object.assign({},pre,{pf:mm2&&pf});
  if(!(on.r&&bt!==null&&brk.length))return tkBuild(o.from,o.to,def,A,on.r?brk:[],tc,P0);
  /* a break at the time you gave: the amounts are shared either side of it by how long each side is */
  const L=brk[0]*M,b1=bt+L;if(bt<o.from||b1>o.to)return null;const la=bt-o.from,lb=o.to-b1,f=la+lb>0?la/(la+lb):0,Aa={},Ab={};let sa=0;
  ['d','w','p'].forEach(k=>{Aa[k]=Math.round(A[k]*f/5)*5;sa+=Aa[k]});if(sa*M>la){const sc=la/(sa*M);['d','w','p'].forEach(k=>Aa[k]=Math.floor(Aa[k]*sc))}
  ['d','w','p'].forEach(k=>Ab[k]=Math.max(0,A[k]-Aa[k]));
  const E1=la>=M?tkBuild(o.from,bt,def,Aa,[],tc,P0):[];if(!E1)return null;const dA=E1.filter(x=>x.t==='d').reduce((q,x)=>q+x.e-x.s,0),full=brk[0]>=45||(brk[0]>=30&&pre.half);
  const E2=lb>=M?tkBuild(b1,o.to,def,Ab,brk.slice(1),tc,{d0:full?0:pre.d0+dA,w0:0,half:!full&&pre.d0+dA>0,mid:true,pf:P0.pf}):[];if(!E2)return null;
  return E1.concat([{s:bt,e:b1,t:'r'}],E2)};
 const chips={d:[15,30,45,60,90,120,180,240],w:[15,30,60,90,120,180],p:[15,30,60,90,120]},bchips=[[15],[30],[45],[15,15],[15,30],[60]];
 const draw=()=>{const B=brk.reduce((q,x)=>q+x,0),oth=kinds.reduce((q,k)=>q+(on[k]?amt[k]:0),0),rest=T-(on.r?B:0)-oth,E=rest>=0?tkMark2(bld(),mm2):null,J=E?tkJudge(E,o.from,o.to,!o.quick):null;
  const pch=mm2?[30,60,90,120,180,240,300]:chips.p;
  /* worked about 6 hours in a row, or driven close to 4h 30m, with no break given: ask when it was */
  const rs0=Math.max(0,rest),W0=T-(on.r?B:0)-(on.p?amt.p:0)-(def==='p'?rs0:0),D0=tc?(def==='d'?rs0:0)+(on.d?amt.d:0):0,wr=pre.w0/M+W0,dr=pre.d0/M+D0,lim=!on.r&&!nlim&&(wr>=360||(tc&&dr>=240));
  const limH=lim?`<div class="wn" style="margin:8px 0">⚠ That is about <b>${wr>=360?tkF(Math.round(wr/5)*5)+'</b> of work in a row':tkF(Math.round(dr/5)*5)+'</b> of driving since your last full break'}. <b>When did you take your break?</b><div class="fchips fsm" style="margin-top:6px"><button type="button" class="fchip" data-ak="lb:y">I had a break</button><button type="button" class="fchip" data-ak="lb:n">Not yet</button></div></div>`:'';
  /* one line a row: what it is, how long (a dropdown, once it is on) and the switch, so turning one on moves nothing */
  const opts=v=>{const L=[];for(let m=5;m<=T;m+=m<60?5:15)L.push(m);if(v&&L.indexOf(v)<0)L.push(v);L.sort((a,b)=>a-b);return L.map(m=>`<option value="${m}"${m===v?' selected':''}>${tkF(m)}</option>`).join('')};
  const sw=k=>`<span class="swt"><input type="checkbox" id="ak_${k}" data-ak="t:${k}"${on[k]?' checked':''} aria-label="${TKN[k]}"><i></i></span>`;
  const row=k=>`<div class="acr acl${on[k]?' on':''}"><label class="acn" for="ak_${k}">${TKI[k]} ${on[k]?(k==='p'&&mm2?'Passenger (POA)':TKN[k]):k==='w'?'Did you do other work?':k==='d'?'Did you drive?':mm2?'Time as the passenger (POA)?':'Did you have POA?'}</label>${on[k]?`<select data-ak="v:${k}" aria-label="${TKN[k]}, roughly how long">${opts(amt[k])}</select>`:''}${sw(k)}</div>`;
  const bo=bchips.filter(b=>b.reduce((q,x)=>q+x,0)<T);if(brk.length&&!bo.some(b=>b.join('+')===brk.join('+')))bo.push(brk);
  mo(`<h3>${o.title}</h3><p>${o.lead||''} <b>${tkF(T)}</b>${(o.lead||'').indexOf(hm(o.from))>=0?' in all':', '+hm(o.from)+' to '+hm(o.to)}. Turn on what you did. ${def==='w'&&!o.mid?'The rest counts as other work.':'The rest stays as '+tkLow(def)+'.'}</p>${o.allBtn?`<button class="tg big" data-k="all" style="margin-bottom:10px">✓ ${o.allBtn}</button>`:''}${o.geo?`<div class="note" style="margin:-4px 0 10px">${o.geo.txt}</div>`:''}<div class="acq">
  ${o.quick&&tc?`<div class="acr${mm2?' on':''}"><label class="fsw" style="margin:0"><span>👥 Two drivers (double manning)?</span><span class="swt"><input type="checkbox" data-ak="t:m"${mm2?' checked':''} aria-label="Two drivers"><i></i></span></label>${mm2?`<div class="note" style="margin-top:4px">Put in your own driving, and your time as the passenger as POA. You then need 9 hours of rest within 30 hours of starting.</div>${on.d&&on.p?`<div class="fsub">Who drove first?</div><div class="fchips fsm"><button type="button" class="fchip${pf?'':' on'}" data-ak="f:0">Me</button><button type="button" class="fchip${pf?' on':''}" data-ak="f:1">The other driver</button></div>`:''}`:''}</div>`:''}
  ${kinds.map(row).join('')}
  ${limH}
  <div class="acr${on.r?' on':''}"><div class="acl"><label class="acn" for="ak_r">${TKI.r} ${on.r?'Break':'Did you have a break?'}</label>${on.r?`<select data-ak="bs" aria-label="Which break">${bo.map(b=>`<option value="${b.join('+')}"${brk.join('+')===b.join('+')?' selected':''}>${b.map(x=>x+' min').join(' + ')}</option>`).join('')}</select>`:''}${sw('r')}</div>${on.r?`<div class="acw"><label for="ak_bt">${brk.length>1?'First one at':'Started at'} about</label><input type="time" id="ak_bt" data-ak="bt" value="${bt!==null?hm(bt):''}">${bt!==null?'<button type="button" class="tg" data-ak="bc">Clear</button>':'<span class="note">optional</span>'}</div>${bt!==null&&!E&&rest>=0?`<div class="note bad">A ${brk[0]} minute break at ${hm(bt)} does not fit between ${hm(o.from)} and ${hm(o.to)} with those amounts.</div>`:''}`:''}</div>
  </div><div class="fsum">${rest<0?`<span class="bad">That adds up to more than ${tkF(T)}. Take some off.</span>`:`${TKI[def]} ${TKN[def]}: <b>${tkF(rest)}</b> (the rest)`}</div>
  ${o.nowAsk?`<div class="fsub" style="margin-top:10px">What are you doing now?</div><div class="fchips fsm">${[...(tc?['d']:[]),'w','p','r'].map(k=>`<button type="button" class="fchip${(nowA||def)===k?' on':''}" data-ak="nw:${k}">${TKI[k]} ${TKN[k]}</button>`).join('')}</div>`:''}
  ${E?tkLogView(E,o.from,o.to,1):''}
  ${J&&J.pen&&J.pen.length?tkPen(J.pen):''}
  ${J&&J.next?`<div class="note" style="margin-top:8px">${J.next}</div>`:''}
  <div class="note bad" id="akerr"></div><button class="tg big fpri" data-k="ok"${rest<0?' disabled':''}>${o.ok||'Save'}${J&&J.pen&&J.pen.length?' as it is':''}</button>${(o.extra||[]).map(([k,l])=>`<button class="tg big" data-k="x_${k}">${l}</button>`).join('')}${o.back?'<button class="tg big" data-k="bk">← Back</button>':''}<button class="tg big" data-k="no">${o.cancelTxt||'Cancel'}</button>`);
  mcb={no:o.cancel||undo,bk:o.back,all:o.allDone,ok:()=>{if(!E){$('akerr').textContent='Those times do not fit. Check the amounts.';return}o.done(E,nowA||def);if(J&&J.pen&&J.pen.length)tkAck(o.from,o.to)}};(o.extra||[]).forEach(([k,,f])=>mcb['x_'+k]=f)};
 const ev=e=>{const b=e.target.closest('[data-ak]');if(!b||!$('mo').contains(b))return;const[k,a,v]=b.dataset.ak.split(':');
  if(k==='t'&&a==='m'){mm2=b.tagName==='INPUT'?b.checked:!mm2;if(mm2&&!on.p){on.p=true;amt.p=Math.min(180,Math.floor(T/15)*15)||15}}
  else if(k==='f')pf=a==='1';
  else if(k==='t'){on[a]=b.tagName==='INPUT'?b.checked:!on[a];if(a!=='r'&&on[a]&&!amt[a])amt[a]=Math.min(a==='d'?60:30,Math.floor(T/15)*15)||15;if(a==='r'&&on.r&&!brk.length)brk=T>9*60?[45]:T>6*60?[30]:[15]}
  else if(k==='lb'){if(a==='y'){on.r=true;if(!brk.length)brk=T>9*60?[45]:T>6*60?[30]:[15]}else nlim=true}
  else if(k==='bt'){const v0=b.value;if(!v0)bt=null;else{let x=prevT(v0,o.to+M);if(x<o.from)x=o.from;bt=x}}else if(k==='bc')bt=null;else if(k==='nw')nowA=a;
  else if(k==='v')amt[a]=Math.max(0,Math.min(T,+b.value||0));else if(k==='bs')brk=b.value.split('+').map(Number);
  else if(k==='a')amt[a]=+v;else if(k==='s')amt[a]=Math.max(0,Math.min(T,amt[a]+ +v));else if(k==='b')brk=a.split('+').map(Number);draw()};
 tkEv=ev;draw()}
/* the toggles and chips of acctAsk (the pop-up's own buttons still go through its usual handler) */
let tkEv=null;
document.addEventListener('click',e=>{const b=e.target.closest('[data-ak]');if(tkEv&&b&&b.tagName!=='INPUT'&&b.tagName!=='SELECT'&&!$('mo').hidden)tkEv(e)});
document.addEventListener('change',e=>{if(tkEv&&e.target.closest&&e.target.closest('[data-ak]')&&!$('mo').hidden)tkEv(e)});

/* The entries as they will go in the log: a bar from start to finish in the activity colours, then one line per entry */
function tkLogView(E,from,to,fold){const L=E.slice().sort((a,b)=>a.s-b.s),seg=[];let c=from;
 L.forEach(x=>{if(x.s>c+M/2)seg.push({s:c,e:x.s,t:'r',gap:1});seg.push(x);c=Math.max(c,x.e)});if(to>c+M/2)seg.push({s:c,e:to,t:'r',gap:1});
 const tot=k=>seg.filter(x=>x.t===k).reduce((q,x)=>q+x.e-x.s,0);
 return `<div class="tkl"><div class="tkh"><b>How it goes in your log</b><span>${['d','x','w','p','r'].filter(k=>tot(k)>0).map(k=>`<span class="tkk"><i class="k-${k}"></i>${TKN[k]} ${tkF(tot(k)/M)}</span>`).join('')}</span></div>
 <div class="tkb" aria-hidden="true">${seg.map(x=>`<i class="k-${x.t}" style="flex:${Math.max(1,Math.round((x.e-x.s)/M))} 0 0"></i>`).join('')}</div><div class="tkt"><span>${hm(from)}</span><span>${hm(to)}</span></div>
 ${(()=>{/* what the rules make of it: a note under each part that matters, and the summary first */const R=tkRules(E),Nm=new Map(R.G.map((x,i)=>[Math.round(x.s/1000),R.N[i]]));
  return R.sum.map(q=>`<div class="rls ${q.k}">${q.t}</div>`).join('')+(fold?`<details class="tkf"><summary>Each entry (${seg.length})</summary>`:'')+seg.map(x=>{const nt=Nm.get(Math.round(x.s/1000));return `<div class="tkr${x.t==='r'?' br':''}"><i class="k-${x.t}"></i><span>${TKI[x.t]} ${x.t==='p'&&x.cd?'Riding as co-driver':TKN[x.t]}</span><span class="tm">${hm(x.s)}–${hm(x.e)}<small>${tkF((x.e-x.s)/M)}</small></span></div>${nt?`<div class="rln ${nt.k}">${nt.t}</div>`:''}`}).join('')+(fold?'</details>':'')})()}
 <div class="tkn">The order is a best guess. Once saved, tap the shift on Today, or the day in the Plan, to drag the blocks into the order you really did them.</div></div>`}

/* Put the entries in: everything logged in that stretch is replaced */
function tkPut(E,from,to){clear(from,to,1);E.forEach(x=>st.sessions.push(x));if(st.rs&&from<st.rs)st.rs=from}

/* Starting a shift: when did you really start? (and, with location on, where) */
function tkStartAsk(t,o){const n=Date.now(),A=all(),pe=A.length?A[A.length-1].e:0,ps=o?o.S:0,PL=tkLocOn()?(st.places||[]):[];
 /* one start time, picked roughly with a chip and then put right to the minute with the arrows or the time box */
 const n1=Math.floor(n/M)*M,q=[[n1,'Now']];if(o&&ps<n-5*M&&ps>=pe)q.push([ps,'As planned, '+hm(ps)]);
 [15,30,60,120].forEach(m=>{const v=n1-m*M;if(v>pe)q.push([v,m<60?m+' min ago':m/60+'h ago'])});
 let sel=PL.length===1?PL[0].id:'',x=n1;
 const plc=()=>PL.length?`<div class="fsub" style="margin-top:10px">Where did you start? <span class="note">(so it can work out how far you have driven)</span></div><div class="fchips fsm" id="tkpl">${PL.map(p=>`<button type="button" class="fchip${sel===p.id?' on':''}" data-k="p_${p.id}">📍 ${esc(p.n)}</button>`).join('')}<button type="button" class="fchip${sel==='h'?' on':''}" data-k="p_h">Right here</button></div>`:'';
 const lab=()=>n-x<5*M?`I am starting now (${hm(n)})`:`Start from ${hm(x)}`;
 const draw=er=>{mo(`<h3>When Did You Start?</h3><p>${o?`You had <b>${esc(jobC(o.j).n)}</b> planned from <b>${o.s.slice(0,5)}</b>. `:''}Started before now? Set the time, and TachoGuard asks what you did since.</p><div class="fchips fsm tsq">${q.map(([v,l],i)=>`<button type="button" class="fchip${v===x?' on':''}" data-k="q${i}">${l}</button>`).join('')}</div><div class="tsa fst" role="group" aria-label="Started at"><button type="button" data-k="m5" aria-label="5 minutes earlier">−5</button><button type="button" data-k="m1" aria-label="1 minute earlier">−1</button><input type="time" id="tkst" value="${hm(x)}" aria-label="I started at"><button type="button" data-k="p1" aria-label="1 minute later">+1</button><button type="button" data-k="p5" aria-label="5 minutes later">+5</button></div>${plc()}<div class="note bad" id="tkerr">${er||''}</div>${tkLocOn()&&!tkNear(tkLocAt(Date.now()))?`<button class="tg" data-k="sp" style="margin-top:8px">⭐ Save where I am as a place</button>`:''}<button class="tg big fpri" data-k="ok" id="tkok">${lab()}</button><button class="tg big" data-k="no">Cancel</button>`);
  $('tkst').onchange=e=>{const v=e.target.value;if(!v)return;x=Math.min(n1,prevT(v,n));draw()};set()};
 const mv=d=>{x=Math.max(Math.min(n1,x+d*M),Math.ceil(pe/M)*M);draw()};
 const ask=(x,geo)=>acctAsk({from:x,to:n,def:'w',geo,title:'Since '+hm(x),lead:`You started at <b>${hm(x)}</b> and are starting ${tkLow(t==='x'?'d':t)} now.`,ok:'Save and start my shift',back:()=>tkStartAsk(t,o),
   done:E=>{begin(t,1);tkPut(E,x,n);st.active=n;st.act=t;save();render();tkMark()}});
 const go=x=>{if(n-x<5*M){begin(t,1);return}
  if(!tkLocOn()||sel==='h'){ask(x,sel==='h'?{txt:'📍 You started right here.',d:0}:null);return}
  const pl=PL.find(p=>p.id===sel),then=c=>{if(!c){ask(x,null);return}const a=pl||tkLocAt(x);ask(x,tkGeo(a,c,pl?pl.n:a?'where you were at '+hm(a.t):'',true))};
  if(!pl&&!tkLocAt(x)){ask(x,null);return}
  tkWait('Checking where you are, to see how far you have come…',tkPos(0),then)};
 const set=()=>{mcb={no:undo,sp:()=>tkPlaceAdd(()=>tkStartAsk(t,o)),m5:()=>mv(-5),m1:()=>mv(-1),p1:()=>mv(1),p5:()=>mv(5),
  ok:()=>{const v=$('tkst').value;if(v){const y=prevT(v,n);if(y<=n)x=Math.min(n1,y)}if(n-x<5*M){begin(t,1);return}
   if(x<pe){draw('That is before your last activity ended ('+hm(pe)+'). Pick a later time.');return}if(n-x>16*H){draw('That is more than 16 hours ago. Check the time.');return}go(x)}};
  q.forEach(([v],i)=>mcb['q'+i]=()=>{x=v;draw()});
  PL.concat([{id:'h'}]).forEach(p=>mcb['p_'+p.id]=()=>{sel=sel===p.id?'':p.id;$('tkpl').querySelectorAll('[data-k]').forEach(b=>b.classList.toggle('on',b.dataset.k==='p_'+sel))})};
 draw()}

/* Back in the app after a while, in the middle of a shift: was it all what the app has been counting? With location on, it
   also says how far you have moved since you last had the app open. */
function tkAway(){if(st.paq||st.bcf)return;/* a shift the app started for you asks its own question first */if(tkLongBrk()||tkLongRun())return;const prev=tkSeen(),n=Date.now(),thr=tkAwy();tkMark();if($('mo').hidden&&tkRunCheck())return;
 if(!thr||!prev||!st.active||!$('mo').hidden||n-prev<thr*M||n-prev>18*H){tkGeoCheck();return}
 const from=Math.max(prev,st.active),act=st.act==='x'?'d':st.act;if(n-from<thr*M)return;
 const a=tkLocOn()?tkLocAt(prev):null;
 if(!a){tkAwayAsk(prev,from,act,null);return}
 tkPos(0).then(c=>{if(!$('mo').hidden||tkSeen()>n+60000)return;tkAwayAsk(prev,from,act,c?tkGeo(a,c,'where you were at '+hm(a.t),act!=='d'):null)})}
/* A timer still running from before entries that are logged after it started (left on, then the day filled in another way):
   it would count again on top of them. Ask whether it carried on, or stop it where the log ends. Returns 1 if it asked. */
/* A break left running for longer than any break (7 hours or more): you most likely finished and forgot to tap End Shift.
   Ask once: the shift ended when the break started, or you went back to work and finished later, or you really are still on it. */
function tkLongBrk(){if(st.act!=='r'||!st.active||!$('mo').hidden||st.blq===st.active)return 0;const n=Date.now(),s=st.active;if(n-s<7*H)return 0;
 const O=typeof plOcc==='function'?plOcc(s-864e5,s+864e5).filter(o=>o.S<=s&&o.E>s):[],pe=O.length?O[0].E:0,dd=t=>new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})+' '+hm(t);
 const be0=s+30*M,fe0=pe&&pe>be0+15*M&&pe<n?pe:Math.min(n,be0+2*H);
 const at=v=>{if(!v)return 0;let t=pdt(ymd(s))+(+v.slice(0,2))*H+(+v.slice(3,5))*M;if(t<s)t+=864e5;return t};
 mo(`<h3>Still On Your Break?</h3><p>TachoGuard has had you on a <b>break since ${dd(s)}</b>, ${n-s>=48*H?Math.floor((n-s)/(24*H))+' days':fmt(n-s)} ago. That is far longer than a break, so you most likely finished and forgot to tap End Shift.</p>
 <button class="tg big fpri" data-k="end">My shift ended at ${hm(s)}, when the break started</button>
 <div class="fsub" style="margin-top:12px">Or I went back to work after the break</div>
 <div class="tr"><label>Break ended<input type="time" id="lbe" value="${hm(be0)}"></label><label>Shift ended<input type="time" id="lfe" value="${hm(fe0)}"></label></div>
 <button class="tg big" data-k="on">Save: break, other work, then shift ended</button><div class="note bad" id="lberr"></div>
 <p class="note">Drove after the break too? Save this, then open that day in the Plan and use Fill in what I did to share the time out.</p>
 ${n-s>=20*H&&typeof catchUp==='function'?`<button class="tg big" data-k="cu">⚡ I missed a few days: quick catch-up</button>`:''}<button class="tg big" data-k="still">I am really still on a break</button>`);
 const stop=(e,m)=>{const sv=JSON.stringify(st);st.active=null;st.act=null;st.ad=0;st.as=st.ae=null;delete st.bpl;st.se=e;m(st);st.sessions.sort((a,b)=>a.s-b.s);if(typeof fixOv==='function')fixOv();save();moX();render();usnap=sv;snap=sv;
  flash=`Shift ended ${dd(e)}. Your daily rest counts from then. <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`;setTimeout(()=>{flash='';live()},12000);live()};
 mcb={no:moX,cu:()=>{moX();catchUp()},still:()=>{st.blq=s;save();moX()},end:()=>stop(s,()=>{}),
  on:()=>{const be=at($('lbe').value),fe=at($('lfe').value),er=t=>{$('lberr').textContent=t};
   if(!be||!fe){er('Enter both times.');return}if(be<s+M){er('The break must end after it started, at '+hm(s)+'.');return}if(fe<=be){er('The shift must end after the break.');return}if(fe>n){er('The shift end cannot be in the future.');return}if(fe-s>16*H){er('That is more than 16 hours after the break started. Check the times.');return}
   stop(fe,S=>{S.sessions.push({s,e:be,t:'r'},{s:be,e:fe,t:'w',j:S.cj,c:1})})}};return 1}
/* Driving, other work or POA left running past a normal day: most likely you finished and forgot to tap End Shift. Asked once a
   normal day is used up (your planned finish, or your usual shift length, plus an hour), or when one thing has run far longer than
   it can (driving 6 hours, anything else 12, with no change). Fill in my day then shares the time out and ends the shift where you say.
   "Still working" waits 3 hours before asking again. */
function tkLongRun(){const act=st.act;if(!st.active||!act||act==='r'||!$('mo').hidden)return 0;const n=Date.now(),a0=st.active,q=st.lrq;
 if(q&&q.a===a0&&n-q.t<3*H)return 0;
 const A=all().filter(x=>x.t!=='r'),ss=shiftStart(A)||a0,O=typeof plOcc==='function'?plOcc(ss-864e5,ss+864e5).filter(o=>o.S<=ss+2*H&&o.E>ss):[],
  dayEnd=O.length?Math.max(O[0].E,ss+6*H):ss+(st.plLen||720)*M,run=n-a0;
 if(!(n>dayEnd+H||(act==='d'||act==='x')&&run>=6*H||run>=12*H))return 0;
 const dd=t=>(sod(t)===sod(n)?'today':sod(t)===sod(sod(n)-1)?'yesterday':new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'}))+' at '+hm(t),nm=tkLow(act==='x'?'d':act);
 mo(`<h3>Still Working?</h3><p>TachoGuard has had you on <b>${nm} since ${dd(a0)}</b>, ${fmt(run)} ago${ss<a0?`, in a shift that started ${dd(ss)}`:''}. ${n>dayEnd+H?`That is longer than ${O.length?'your planned shift':'a normal day'}, so you may have finished and forgotten to tap End Shift.`:`That is a long time on ${nm} with no change, so you may have forgotten to switch, or finished and forgotten to tap End Shift.`}</p>
 <button class="tg big fpri" data-k="fin">No, I finished: fill in my day</button>
 <p class="note" style="margin:2px 0 10px">Set when you finished and roughly what you did. The breaks go where the rules need them, and your daily rest counts from your finish.</p>
 <button class="tg big" data-k="on">Yes, I am still working</button>`);
 mcb={no:()=>{st.lrq={a:a0,t:n};save();moX()},on:()=>{st.lrq={a:a0,t:n};save();moX()},fin:()=>{st.lrq={a:a0,t:n};save();moX();tkDrops(null,{forgot:1})}};return 1}
function tkRunCheck(){if(!st.active||!st.act||st.act==='r')return 0;const n=Date.now(),L=st.sessions.filter(x=>x.t!=='r'&&x.e>st.active+M&&x.e<=n+M);if(!L.length)return 0;
 const e=Math.min(n,Math.max(...L.map(x=>x.e))),a0=st.active,act=st.act==='x'?'d':st.act,day=t=>(sod(t)===sod(n)?'today ':sod(t)===sod(n)-864e5||sod(t)===sod(sod(n)-1)?'yesterday ':'on '+new Date(t).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'})+' ')+'at '+hm(t);
 if(n-e<5*M){st.active=e;save();render();return 0}
 mo(`<h3>Is ${TKN[act]} Still Going?</h3><p>TachoGuard still has <b>${tkLow(act)}</b> running since ${day(a0)}, but your log already has entries up to <b>${day(e)}</b>.</p><p>Did you finish then?</p><button class="tg big fpri" data-k="fin">Yes, I finished ${day(e)}</button><button class="tg big" data-k="on">No, I am still on ${tkLow(act)} now</button>`);
 mcb={no:moX,fin:()=>{const sv=JSON.stringify(st);if(st.act==='d')gpsOff();st.active=null;st.act=null;st.ad=0;st.as=st.ae=null;st.se=e;save();moX();render();flash=`${TKN[act]} stopped. Your shift ended ${day(e)}. <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`;usnap=sv;snap=sv;setTimeout(()=>{flash='';live()},12000);live()},
  on:()=>{st.active=e;save();moX();render();if(n-e>=30*M)tkSince(e,act,null,`${TKN[act]} carries on from ${hm(e)}, the end of your log. Turn on anything else you did since.`)}};return 1}
/* Every time the app is opened (and every 10 minutes while it is open): where are you? If you have moved a fair way during a
   shift while it has you on something other than driving, ask if you drove. */
let tkGC=0;
function tkGeoCheck(){if(!tkLocOn()||document.hidden||Date.now()-tkGC<20000)return;tkGC=Date.now();const L=tkLocs(),last=L[L.length-1];
 tkPos(0).then(c=>{const n=Date.now();if(!c||!last||!st.active||!$('mo').hidden||document.hidden)return;const act=st.act==='x'?'d':st.act;const ss0=typeof shiftStart==='function'?shiftStart(all()):st.active;if(act==='d'||last.t<Math.min(ss0,st.active)-15*M)return;
  /* far enough to be more than a weak fix wandering: 2 miles, or more when the fixes are rough */
  const m=tkMi(last,c),thr=Math.max(2,((last.a||0)+(c.a||0))/1609.34*1.5),from=Math.max(last.t,st.active);if(m<thr||n-from<5*M)return;
  tkMovedAsk(from,act,tkGeo(last,c,'where you were at '+hm(last.t),true))})}
function tkMovedAsk(from,act,geo){
 mo(`<h3>Did You Drive?</h3><p>${geo.txt.replace(', so it is filled in below. Change it if it is wrong','')}</p><p>Since ${hm(from)} TachoGuard has had you on <b>${tkLow(act)}</b>.${act==='r'?' If you drove, that break was cut short.':''}</p><button class="tg big fpri" data-k="y">Yes, I drove</button><button class="tg big" data-k="dn">I am driving now</button><button class="tg big" data-k="no">No, I did not drive</button><div class="note">For example as a passenger, or on a ferry or train.</div>`);
 mcb={no:moX,dn:()=>{moX();setAct('d')},y:()=>tkSince(from,act,geo,'TachoGuard had you on '+tkLow(act)+' since '+hm(from)+'.')}}
/* fill in from a time up to now, during a shift, keeping the current activity running afterwards */
function tkSince(from,act,geo,lead,x){const n=Date.now();x=x||{};acctAsk(Object.assign({from,to:n,def:act,geo,mid:true,title:'Since '+hm(from),lead,ok:'Save',cancel:moX,nowAsk:true,
  done:(E,now)=>{snap=JSON.stringify(st);const a0=st.active,t0=st.act;if(from>a0){st.act=t0;st.sessions.push(rec(a0,from))}st.active=n;st.act=t0;tkPut(E,from,n);if(x.onDone)x.onDone();
   /* what you are doing now runs from now */let nw=now||act;if(nw==='d'&&!isTc())nw='x';const same=nw===t0||(nw==='d'&&t0==='x')||(nw==='x'&&t0==='d');
   if(!same){if(t0==='d'&&typeof gpsOff==='function')gpsOff();st.act=nw;st.pcd=0;st.ad=0;st.as=st.ae=null;if(nw==='d'&&typeof gpsOn==='function')gpsOn()}
   st.sessions.sort((a,b)=>a.s-b.s);save();moX();render();
   flash=`Saved. ${TKN[st.act]||NM[st.act]} ${same?'carries on':'started'} from now${same?': if you are doing something else now, tap it below':''}. <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`;usnap=snap;setTimeout(()=>{flash='';live()},12000);live();if(st.act==='r')setTimeout(brkPlanAsk,80)}},x))}
function tkAwayAsk(prev,from,act,geo){const n=Date.now(),moved=geo&&geo.mi>=1.5,still=geo&&geo.mi<1.5&&act==='d'&&n-from>=45*M;
 const hint=moved&&act!=='d'?' You have moved since then, so you may have been driving.':still?' You have hardly moved, so you may have been on a break or doing other work.':'';
 tkSince(from,act,geo,`You last had TachoGuard open at <b>${hm(prev)}</b>, ${tkF((n-prev)/M)} ago. Since ${hm(from)} it has been counting <b>${TKN[act]}</b>.${hint} Roughly what have you done?`,
  {title:'Welcome Back',allBtn:`${TKN[act]} the whole time`,allDone:moX,cancelTxt:'Ask me later',cancel:()=>{try{localStorage.setItem(TKSEEN,String(prev))}catch(e){}moX()},
   extra:isTc()?[['tc','🔍 Check against my tacho instead',()=>{moX();tcCheck()}],['dw','🧭 Fill in my day drop by drop',()=>{moX();tkDrops()}]]:[]})}

/* Day buttons (today and the days before it), with a last box that opens the calendar for any other date */
function dayGrid(days,cur,at,id){const t0=sod(Date.now()),inD=days.includes(cur),dt=new Date(cur),dm=x=>x.getDate()+' '+x.toLocaleDateString('en-GB',{month:'short'});
 return `<div class="fdays">${days.map((d,k)=>{const x=new Date(d);return `<button type="button" class="fchip fday${d===cur?' on':''}" ${at(d,k)}><b>${d===t0?'Today':d===t0-864e5?'Yesterday':x.toLocaleDateString('en-GB',{weekday:'short'})}</b><span>${dm(x)}</span></button>`}).join('')}<label class="fchip fday fdpick${inD?'':' on'}"><b>${inD?'Other':dt.toLocaleDateString('en-GB',{weekday:'short'})}</b><span>${inD?'📅 date':dm(dt)}</span><input type="date" id="${id}" value="${ymd(cur)}" aria-label="Another date"></label></div>`}
/* a start and a finish side by side */
function timePair(a,va,b,vb,la,lb){return `<div class="ftimes"><label class="ftime"><span>${la||'Started'}</span><input type="time" id="${a}" value="${va||''}"></label><span class="farr" aria-hidden="true">→</span><label class="ftime"><span>${lb||'Finished'}</span><input type="time" id="${b}" value="${vb||''}"></label></div>`}
function time1(a,va,la){return `<div class="ftimes"><label class="ftime"><span>${la}</span><input type="time" id="${a}" value="${va||''}"></label></div>`}
/* the calendar box opens its picker straight away where the phone allows it */
document.addEventListener('click',e=>{const l=e.target.closest&&e.target.closest('.fdpick');if(l){const i=l.querySelector('input');try{i.showPicker()}catch(x){}}});
/* A whole shift in a few taps. pre (from a day in the Plan) = {day, s, e ('HH:MM'), j, dr (hours), br (minutes), oid, name}:
   the times start as planned, and what you did starts from what is already logged, else from the plan. */
function tkQuick(pre){const n=Date.now(),td=sod(n);let day=pre&&pre.day?pre.day:td;
 const draw=()=>{mo(`<h3>${pre&&pre.oid?'What Did You Do?':'Log a Shift Quickly'}</h3><p>${pre&&pre.oid?`<b>${esc(pre.name||'')}</b>, planned ${pre.ps||pre.s} to ${pre.pe||pre.e}. Change the times to when you really started and finished, then say what you did. It replaces anything logged in that time.`:'For a shift you did not log as you went. Say when it started and finished.'}</p>${pre&&pre.oid?`<p><b>${new Date(day).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</b></p>`:`${dayGrid([0,1,2].map(k=>sod(td-k*864e5)),day,(d,k)=>`data-k="d${k}"`,'tqd')}`}<div style="margin-top:10px">${timePair('tqs','','tqe','')}</div><div class="note bad" id="tqerr" role="alert"></div><button class="tg big fpri" data-k="ok">Next</button>${pre&&pre.back?'<button class="tg big" data-k="bk">← Back</button>':''}<button class="tg big" data-k="no">Cancel</button>`);mcb={};
  [0,1,2].forEach(k=>mcb['d'+k]=()=>{day=sod(td-k*864e5);keep()});if($('tqd'))$('tqd').onchange=e=>{if(e.target.value){day=pdt(e.target.value);keep()}};$('tqs').value=sv;$('tqe').value=ev;mcb.ok=ok;mcb.no=moX;if(pre&&pre.back)mcb.bk=pre.back};
 let sv=pre&&pre.s||'',ev=pre&&pre.e||'';const keep=()=>{sv=$('tqs').value;ev=$('tqe').value;draw()};
 const ok=()=>{const a=$('tqs').value,b=$('tqe').value,er=m=>{$('tqerr').textContent=m};if(!a||!b){er('Enter when it started and finished.');return}sv=a;ev=b;
  const s=plAt(day,a);let e=plAt(day,b);if(e<=s)e=plAt(nxd(day),b);if(e>n){er('That finishes after now. If you are still working, start your shift on the Today screen instead.');return}if(e-s>21*H){er('That is over 21 hours. Check the times.');return}
  const ov=all().filter(x=>x.e>s&&x.s<e),ow=ov.filter(x=>x.t!=='r');
  /* start from what is logged in that time (so a fix only needs the changes), else from the plan */
  let init=null;if(ow.length){const sum=t=>ov.filter(x=>x.t===t).reduce((q,x)=>q+Math.min(x.e,e)-Math.max(x.s,s),0)/M,br=[];
   const W=ov.slice().sort((x,y)=>x.s-y.s);W.forEach((x,k)=>{if(x.t==='r'&&x.e-x.s>=15*M)br.push(Math.round((Math.min(x.e,e)-Math.max(x.s,s))/M/15)*15);if(k&&x.s-W[k-1].e>=15*M&&x.t!=='r'&&W[k-1].t!=='r')br.push(Math.round((x.s-W[k-1].e)/M/15)*15)});
   const fd=W.find(x=>x.t==='d'),fp=W.find(x=>x.t==='p');init={d:sum('d'),p:sum('p'),brk:br.filter(x=>x>=15),mm:ov.some(x=>x.mm||x.cd),pf:!!(fd&&fp&&fp.s<fd.s)}}
  else if(pre&&pre.oid){init={d:(pre.dr||0)*60,brk:pre.br?(pre.br>=45&&e-s>9*H+45*M&&pre.dr>=4.5?[45]:[pre.br]):[]}}
  acctAsk({from:s,to:e,def:'w',quick:true,j:pre&&pre.j,init,title:pre&&pre.oid?'What You Did':'Your Shift',lead:`${new Date(s).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'})}, ${hm(s)} to ${hm(e)}.${ow.length?' It starts from what is already logged in that time, and replaces it.':pre&&pre.oid?' It starts from what was planned.':''}`,ok:'Save this shift',back:draw,cancel:moX,
   done:E=>{const sv2=JSON.stringify(st);tkPut(E,s,e);if(pre&&pre.oid)st.pls=Object.assign({},st.pls,{[pre.oid]:'done'});/* the latest shift, nothing running after it: it has ended at its finish */if(!st.active&&!st.sessions.some(x=>(x.t||'d')!=='r'&&x.s>=e)&&!(st.se&&st.se>=e))st.se=e;tkJ=null;save();moX();render();flash=`Shift saved: ${hm(s)} to ${hm(e)}. <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`;usnap=sv2;snap=sv2;setTimeout(()=>{flash='';live()},12000);live();tkRunCheck()}})};
 draw()}
/* From a day in the Plan: fill in what you really did on a planned shift (o, an occurrence), or on a day with nothing planned */
function tkFill(o,d,back){if(o){const L=all().filter(x=>!x.live&&x.e>o.S-H&&x.s<o.E+H&&x.t!=='r'),s=L.length?Math.min(...L.map(x=>x.s)):o.S,e=L.length?Math.max(...L.map(x=>x.e)):o.E;
  tkDrops({day:sod(s),s:hm(s),e:hm(Math.min(e,Date.now())),j:o.j,oid:o.oid,pd:o.pd,pr:o.pr,pv:o.pv,name:jobC(o.j).n,ps:o.s.slice(0,5),pe:o.e.slice(0,5),back})}
 else{const L=all().filter(x=>!x.live&&x.t!=='r'&&x.s<nxd(d)&&x.e>d);tkDrops(L.length?{day:d,s:hm(Math.min(...L.map(x=>x.s))),e:hm(Math.max(...L.map(x=>x.e))),back}:{day:d,back})}}

/* The next break when no planned shift is giving advice: for the Today card */
/* With no planned shift (so no finish time), the next break the rules need, as the same card the planned advice uses */
function tkNextCard(){if(!st.active||st.act==='r')return '';const n=Date.now(),A=all(),ss=shiftStart(A),
 /* a planned shift that has reached its finish (you are running over): say so, rather than that nothing is planned */
 over=typeof plOcc==='function'?plOcc(ss-4*H,n).filter(o=>o.st!=='skip'&&o.S<n&&o.E<=n+15*M&&o.E>ss&&Math.abs(o.S-ss)<4*H).pop():null,S=A.filter(x=>x.s>=ss),b=dsbFix(cnt(A,45,x=>x.t==='d'),A),WT=wtS(S,n),act=st.act==='x'?'w':st.act,tc=isTc();
 /* the same clocks as the top of Today: what you are doing now decides which limit comes next */
 const L=[];if(act==='d'&&tc)L.push({at:n+270*M-b.d,len:b.q?30:45,why:'4h 30m of driving since your last full break',dk:1});if(act==='d'||act==='w')L.push({at:n+6*H-WT.rn,len:15,why:'6 hours of work in a row'});L.sort((x,y)=>x.at-y.at);const x=L[0];
 const item=(len,t,c)=>`<div class="bki"><span class="bkn${c?' '+c:''}">${len}<small>min</small></span><span class="bkt">${t}</span></div>`,need=WT.tot>9*H?45:WT.tot>6*H?30:0,had=Math.round(WT.brk/M);
 const side=[];if(tc&&act!=='d'&&b.d>0)side.push(`Driving: ${fmt(Math.max(0,270*M-b.d))} left before a ${b.q?30:45} minute break.`);if(act==='p')side.push('POA pauses your work clock, so nothing is building up right now.');if(need&&had<need*M/M)side.push(`Over ${need===45?9:6} hours of work you need ${need} minutes of breaks in all; you have had ${had}.`);
 side.push(over?`You are past your planned finish (${hm(Math.max(over.E,ss+(over.E-over.S)))}), so this is your next break only. The 6 hour and 4h 30m limits still apply however long you carry on.`:'No planned shift, so this is the next break only. Add the shift to your Plan to see every break up to your finish.');
 if(!x)return `<div class="bkh"><span>☕ Your breaks</span></div>${side.map(t=>`<div class="bkn2">${t}</div>`).join('')}`;const due=x.at<=n+6e4;
 return `<div class="bkh"><span>☕ Your breaks</span><span class="bkc${due?' due':''}">${due?'Due now':'Next by '+hm(x.at)}</span></div><div class="bkr">${item(x.len,due?'<b class="bkx">now</b>':'by '+hm(x.at),due?'bkx':'')}<div class="bkn2" style="margin-top:4px">${due?'You have reached':'When you reach'} ${x.why}.${x.dk&&!b.q&&!due?` Or 15 now and 30 by ${hm(x.at)}.`:x.dk&&b.q?' In one go: it finishes the 15 you had.':''}</div></div>${side.map(t=>`<div class="bkn2">${t}</div>`).join('')}`}

document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')setTimeout(tkAway,400);else tkMark()});
setInterval(()=>{if(!document.hidden&&$('mo').hidden){tkMark();if(tkLocOn()){const l=tkLocs().pop();if(!l||Date.now()-l.t>10*M)tkGeoCheck()}}},30000);
/* once: offer location check-ins (they need the phone's permission, so they cannot just be on) */
setTimeout(()=>{if(st.gloc!==undefined||st.glq||!navigator.geolocation||!$('mo').hidden)return;
 mo(`<h3>Turn On Location Check-ins?</h3><p>Each time you open TachoGuard it notes roughly where you are. If you have moved a fair way while it has you on other work, POA or a break, it asks if you drove, so your driving is not missed.</p><p class="note">Kept on this phone only, for 3 days. It never tracks you while the app is closed. Your phone will ask to allow location.</p><button class="tg big fpri" data-k="ok">Turn on</button><button class="tg big" data-k="no">Not now</button>`);
 mcb={no:()=>{st.glq=1;save();moX()},ok:async()=>{st.glq=1;st.gloc=true;save();moX();live();const c=await tkPos(0,true);if(!c&&tkLocErr==='blocked'){st.gloc=false;save();live();flash='Location is blocked, so check-ins are off. Allow location for this site in Chrome, then turn them on in Settings.';setTimeout(()=>{flash='';live()},9000);live()}}}},6000);
setTimeout(tkAway,1500);

/* ===== Check against my tacho =====
   Put in what the tacho shows (start of the day, total driving, driving since the last break) and the log is corrected to
   match, changing as little as it can: the start moves, other work or POA becomes driving (or the other way) next to what you
   say, and the driving since your break is remembered as the tacho's figure (dsbFix in index.html). Rough figures still help. */
function tcCheck(){const n=Date.now(),A=all(),l=A[A.length-1];if(!l)return;const ss=shiftStart(A),S=A.filter(x=>x.s>=ss);
 const sumD=L=>L.filter(x=>x.t==='d').reduce((q,x)=>q+Math.min(x.e,n)-x.s,0),logD=sumD(S),b=dsbFix(cnt(A,45,x=>x.t==='d'),A),fd=S.find(x=>x.t==='d');
 let dsbT=false,st0=ss,drv=true,tot=Math.round(logD/M),dsb=Math.round(b.d/M),dsbK=true,where='now',pre='w',fdT=fd?hm(fd.s):'';
 const step=(k,vals)=>`<div class="tcs">${vals.map(v=>`<button type="button" data-tc="${k}:${v}">${v>0?'+':'−'}${Math.abs(v)}</button>`).join('')}</div>`,hmF=m=>Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m';
 const draw=()=>{const dS=Math.round((ss-st0)/M),/* driving the log keeps from the new start (a later start cuts some off) */kept=Math.round(S.filter(x=>x.t==='d').reduce((q,x)=>q+Math.max(0,Math.min(x.e,n)-Math.max(x.s,st0)),0)/M),
  dD=drv?tot-kept-(st0<ss&&pre==='d'?dS:0):-kept,ch=[];
  if(dS>0)ch.push(`Start moves to <b>${hm(st0)}</b>: ${tkF(dS)} of ${pre==='d'?'driving':'other work'} added before ${hm(ss)}.`);else if(dS<0)ch.push(`Start moves to <b>${hm(st0)}</b>: anything before it is taken off.`);
  if(dD>0)ch.push(`<b>${tkF(dD)}</b> of other work or POA becomes driving, ${where==='now'?'working back from now':'from '+(fdT||hm(st0))}.`);else if(dD<0)ch.push(`<b>${tkF(-dD)}</b> of driving becomes other work, starting with the most recent.`);
  /* until you change it, driving since the break follows the total (missing driving goes in most recently) */
  if(!dsbT)dsb=Math.max(0,Math.min(tot,Math.round(b.d/M)+(where==='now'?Math.max(0,dD):0)+Math.min(0,dD)));
  if(drv&&dsbK&&dsbT&&Math.abs(dsb-Math.round(b.d/M)-(where==='now'?Math.max(0,dD):0))>=2)ch.push(`Driving since your last break counts from <b>${hmF(dsb)}</b>, your tacho's figure.`);
  mo(`<h3>Check Against Your Tacho</h3><p class="note">Put in what your tacho shows. To the minute is best, but a good guess still helps. Most tachos show today's driving and the driving since your last break on the main screen, or in the menu under driver 1.</p>
  <div class="fsec"><div class="flb">When did this shift start?</div><div class="tr"><input type="time" id="tcs0" value="${hm(st0)}"></div>${step('s',[-15,-5,-1,1,5,15])}${st0<ss?`<div class="fsub">From ${hm(st0)} to ${hm(ss)} you were:</div><div class="fchips fsm"><button type="button" class="fchip${pre==='w'?' on':''}" data-tc="p:w">Other work</button><button type="button" class="fchip${pre==='d'?' on':''}" data-tc="p:d">Driving</button></div>`:''}</div>
  <div class="fsec"><label class="fsw"><span>🚛 Have you driven this shift?</span><span class="swt"><input type="checkbox" data-tc="drv"${drv?' checked':''}><i></i></span></label>
  ${drv?`<div class="fsub">Total driving today, from your tacho</div><div class="tcv"><b>${hmF(tot)}</b> <span class="note">(your log: ${hmF(Math.round(logD/M))})</span></div>${step('t',[-15,-5,-1,1,5,15])}
  <div class="fsub">Driving since your last break, from your tacho</div><label class="fsw" style="margin:4px 0"><span>I can see it on my tacho</span><span class="swt"><input type="checkbox" data-tc="dk"${dsbK?' checked':''}><i></i></span></label>${dsbK?`<div class="tcv"><b>${hmF(dsb)}</b> <span class="note">(your log: ${hmF(Math.round(b.d/M))})</span></div>${step('b',[-15,-5,-1,1,5,15])}`:''}
  ${dD>0?`<div class="fsub">Where was the driving your log is missing?</div><div class="fchips fsm"><button type="button" class="fchip${where==='now'?' on':''}" data-tc="w:now">Most recently</button><button type="button" class="fchip${where==='st'?' on':''}" data-tc="w:st">From when I started driving</button></div>${where==='st'?`<div class="tr" style="margin-top:6px"><label>I started driving at<input type="time" id="tcfd" value="${fdT||hm(st0)}"></label></div>`:''}`:''}`:''}</div>
  <div class="fsum">${ch.length?ch.map(x=>'• '+x).join('<br>'):'✓ Your log already matches. Nothing to change.'}</div><div class="note bad" id="tcerr"></div>
  ${typeof tachoTotals==='function'?`<button type="button" class="flink" data-k="tt">🧾 Match this week's or two weeks' totals instead</button>`:''}  <button class="tg big fpri" data-k="ok">${ch.length?'Correct my log':'Done'}</button><button class="tg big" data-k="no">Cancel</button>`);
  const i0=$('tcs0');i0.onchange=()=>{if(i0.value){const t=prevT(i0.value,n);if(t>=n){$('tcerr').textContent='That is after now.';return}st0=t;draw()}};if($('tcfd'))$('tcfd').onchange=e=>{fdT=e.target.value};
  mcb={no:moX,tt:()=>{moX();tachoTotals()},ok:()=>{if(!ch.length){moX();return}apply(dS,dD)}}};
 const apply=(dS,dD)=>{const sv=JSON.stringify(st),now=Date.now();
  /* the running activity is put into the log up to now and carries on from now, so it can be changed like the rest */
  if(st.active&&st.act&&st.act!=='r'&&now-st.active>=6e4){st.sessions.push(rec(st.active,now));st.active=now}
  const T=x=>x.t||'d',inS=x=>x.e>Math.min(st0,ss)-6e4&&x.s<now+6e4&&T(x)!=='r';
  /* breaks logged before the shift's first work are tidied away with the old start */
  st.sessions=st.sessions.filter(x=>!(T(x)==='r'&&x.e>Math.min(st0,ss)-12*H&&x.s<Math.max(st0,ss)&&x.e<=Math.max(st0,ss)+6e4&&!st.sessions.some(y=>T(y)!=='r'&&y.e<=x.s&&y.e>x.s-9*H)));
  if(dS>0)st.sessions.push(Object.assign({s:st0,e:ss,t:pre,chk:1},jobsOn()?{j:st.cj,c:pre==='d'?1:isTc()?1:0}:{}));
  else if(dS<0){st.sessions=st.sessions.filter(x=>!(inS(x)&&x.e<=st0));st.sessions.forEach(x=>{if(inS(x)&&x.s<st0)x.s=st0})}
  /* change kind, minute by minute along the shift: back from now, or forward from when driving started */
  const conv=(from,to,amt,back,at)=>{let left=amt*M;const L=st.sessions.filter(x=>inS(x)&&from.includes(T(x))&&x.s>=st0-6e4).sort((a,b)=>back?b.e-a.e:a.s-b.s);
   for(const x of L){if(left<=0)break;const o0=Math.max(x.s,at||0),len=x.e-o0;if(len<=0)continue;const take=Math.min(len,left);left-=take;
    const part=Object.assign({},x,{t:to});if(to!=='p')delete part.cd;
    if(back){part.s=x.e-take;part.e=x.e;x.e=part.s}else{part.s=o0;part.e=o0+take;if(o0>x.s){const tail=Object.assign({},x,{s:part.e});x.e=o0;st.sessions.push(tail)}else x.s=part.e}
    st.sessions.push(part)}
   st.sessions=st.sessions.filter(x=>x.e-x.s>=3e4);return left};
  let miss=0;if(dD>0){const at=where==='st'&&fdT?prevT(fdT,now):0;miss=conv(['w','p'],'d',dD,where==='now',at)}else if(dD<0)conv(['d'],'w',-dD,true);
  delete st.dsb;if(drv&&dsbK&&dsbT){const A2=all(),b2=cnt(A2,45,x=>x.t==='d');if(Math.abs(dsb*M-b2.d)>=2*M)st.dsb={t:now,v:dsb*M}}
  st.sessions.sort((a,b)=>a.s-b.s);if(typeof fixOv==='function')fixOv();if(st.rs&&st0<st.rs)st.rs=st0;save();moX();render();
  usnap=sv;snap=sv;flash=`Log corrected to match your tacho.${miss>6e4?` ${tkF(miss/M)} of driving could not be placed: there was not enough other work or POA. Use Edit shift to add it.`:''} <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`;setTimeout(()=>{if(usnap===sv){flash='';live()}},15000);live()};
 const ev=e=>{const t=e.target.closest('[data-tc]');if(!t||!$('mo').contains(t))return;const[k,v]=t.dataset.tc.split(':');
  if(k==='drv'){drv=t.checked;if(!drv)tot=0}else if(k==='dk')dsbK=t.checked;else if(k==='s')st0=Math.min(n-M,st0+ +v*M);else if(k==='t')tot=Math.max(0,Math.min(15*60,tot+ +v));
  else if(k==='b'){dsbT=true;dsb=Math.max(0,Math.min(tot||600,dsb+ +v))}else if(k==='p')pre=v;else if(k==='w')where=v;draw()};
 tcEv=ev;draw()}
let tcEv=null;
document.addEventListener('click',e=>{const b=e.target.closest('[data-tc]');if(tcEv&&b&&b.tagName!=='INPUT'&&!$('mo').hidden)tcEv(e)});
document.addEventListener('change',e=>{if(tcEv&&e.target.closest&&e.target.closest('[data-tc]')&&e.target.tagName==='INPUT'&&!$('mo').hidden)tcEv(e)});

/* Fill in a shift drop by drop, for a day not logged as you went (a rough guide, not a record from the tacho).
   Step 1: when it started and finished (or up to now, if the shift is still running) and yes or no to driving, other work, breaks and two drivers.
   Step 2: how many drops, then one line per part of the day: checks and loading, each drive and drop, the drive back and the end of the day.
   Breaks go where the 4h 30m driving and 6 hour work limits need them (or spread out on a short day), and each can be moved.
   Saving replaces what is logged in that time. */
let dwEv=null;
let dwGo=null;
function tkDrops(pre,opt){const Q=!!(opt&&opt.quick),n0=Date.now(),td=sod(n0),actOn=!!(st.active&&st.act),run=actOn&&!pre,
 ss=run?shiftStart(all().filter(x=>x.t!=='r')):0,tc=pre&&pre.j?jobC(pre.j).tc!==false:isTc(),jb=pre&&pre.j||st.cj;
 const FG=!!(opt&&opt.forgot)&&run,R={live:run,fin:run&&(n0-ss>12*H||FG),day:pre&&pre.day||td,sv:run?hm(ss):pre&&pre.s||'',ev:pre&&pre.e||'',dr:tc,wk:true,br:true,mm:tc&&run&&mmOn(),nd:2,L:null,B:null,P:{},log:false,
  /* rough amounts (minutes, null = not sure), POA yes/no, total break and how it was taken, vehicle swaps, reloads and what a reload was */
  pa:tc&&run&&mmOn(),tD:null,tW:null,tP:null,tB:null,bl:[],bh:'one',nv:0,nl:0,lh:'w',tt:false,gq:null,
  /* runs of drops, with what came between them (v a vehicle swap, l a reload), and how long one vehicle check takes */
  runs:[{n:Q?0:2}],sep:[],chk:st.vchk||15,
  /* breaks with times (page 1): bt the times as HH:MM, bx 1 when you said the time is exact; pdr the planned driving in hours */
  bt:[],bx:[],pdr:pre&&pre.dr||0};
 if(Q)R.br=true;
 /* the counts follow the runs */
 const syncR=()=>{R.nd=R.runs.reduce((q,r)=>q+r.n,0);R.nv=R.sep.filter(k=>k==='v').length;R.nl=R.sep.filter(k=>k==='l').length};
 /* the planned shift's drops, reloads and swaps start the runs: in the order you ticked them off on Today, the rest spread out */
 {const po=pre&&pre.oid?pre:run&&typeof plChkOcc==='function'?plChkOcc():null;if(po&&(po.pd||po.pr||po.pv)){const T=(st.pck||{})[po.oid||pre&&pre.oid]||{},tk=[];['x','l','v'].forEach(k=>(T[k]||[]).forEach(t=>tk.push([t,k])));tk.sort((a,b)=>a[0]-b[0]);
  const seq=tk.map(x=>x[1]),left={x:Math.max(0,(po.pd||0)-(T.x||[]).length),l:Math.max(0,(po.pr||0)-(T.l||[]).length),v:Math.max(0,(po.pv||0)-(T.v||[]).length)},ev=[];
  for(let i=0;i<left.v;i++)ev.push('v');for(let i=0;i<left.l;i++)ev.push('l');for(let i=0;i<left.x;i++){seq.push('x');const j=ev.length&&Math.round((i+1)*left.x/(ev.length+1))===i+1?ev.shift():null;if(j)seq.push(j)}ev.forEach(k=>seq.push(k));
  R.runs=[{n:0}];R.sep=[];seq.forEach(k=>{if(k==='x')R.runs[R.runs.length-1].n++;else if(R.runs.length<6){R.sep.push(k);R.runs.push({n:0})}});syncR()}}
 let from=0,to=0;
 const T=()=>(to-from)/M,r5=m=>Math.max(0,Math.round(m/5)*5);
 /* how each drive was spent: d I drove, c my co-driver drove (POA as co-driver), p a passenger (POA), x driving on a job with no tacho */
 const asDef=()=>!tc?'x':R.dr?'d':R.mm?'c':'p';
 /* enough break in all (30 over 6 hours of work, 45 over 9, and 45 on a driving day long enough to pass 4h 30m of driving) and enough stops that no stretch passes 6 hours of work: a long day gets 15 + 30 */
 const wantB=()=>{if(!R.br)return [];const w=T(),need=w>9*60+45?45:w>6*60+30?(R.dr?45:30):15,stops=Math.max(1,Math.ceil((w-need)/360)-1);
  if(stops<=1&&w<=9*60+45)return [need];const B=[15,30];while(B.length<stops)B.push(15);return B};
 /* breaks from the total you gave and how you took it: in one go, 15 first then the rest, or in 15s */
 const splitB=()=>{if(R.br&&R.bl.length)return R.bl.slice();const t=R.tB;if(!R.br||!t)return null;if(R.bh==='15'&&t>=30)return [15,t-15];if(R.bh==='15s'&&t>=30){const B=[];let r=t;while(r>0&&B.length<6){const x=B.length===5?r:Math.min(15,r);B.push(x);r-=x}return B}return [t]};
 /* a stop's time: other work if you did any, else waiting (POA) */
 const stop=(k,m)=>R.wk?{k,m,w:0}:{k,m:0,w:m};
 /* the parts of the day for nd drops; durations fill the time, drives a bit longer than drops */
 /* The parts of the day: checks and loading at the start, a drive to each stop (drops, with any vehicle swaps and reloads spread
    between them), the drive back and the end of the day. The rough amounts you gave are shared out the way a day usually goes:
    checks at the start (30 minutes) and at a vehicle swap (15), loading at a reload (30, or 45 when you emptied the vehicle too,
    or waiting when you were on POA), 15 at the end, and the rest of the work, and any waiting, across the drops. What you were
    not sure of takes the rest of the time. */
 const mkLegs=()=>{const nd=R.nd,B=R.B||splitB()||wantB(),bt=B.reduce((q,x)=>q+x,0),as=asDef(),L=[];
  /* the stops in order: each run's drops, with the vehicle swap or reload between runs */
  const SK=[];R.runs.forEach((r,i)=>{if(i)SK.push(R.sep[i-1]);for(let j=0;j<r.n;j++)SK.push('x')});const rbT=R.lh==='r'?SK.filter(k=>k==='l').length*30:0,av=Math.max(0,T()-bt-rbT);
  const on={D:SK.length>0||R.dr||R.mm,W:R.wk,P:R.pa},val={D:on.D?R.tD:0,W:on.W?R.tW:0,P:on.P?R.tP:0},wt={D:.55,W:.35,P:.1};
  /* waiting at a reload is POA even when you did not mention POA */const PF0=R.lh==='p'?SK.filter(k=>k==='l').length*30:0;if(PF0&&(val.P===null||val.P<PF0)){on.P=true;val.P=PF0}
  let known=0,wsum=0;Object.keys(val).forEach(k=>{if(val[k]!==null)known+=val[k];else if(on[k])wsum+=wt[k]});const rest=Math.max(0,av-known);
  Object.keys(val).forEach(k=>{if(val[k]===null)val[k]=on[k]&&wsum?rest*wt[k]/wsum:0});
  /* a guess never makes more than 9 hours of driving: the rest of a not sure share is other work (or waiting) */if(R.tD===null&&val.D>540){const ex=val.D-540;val.D=540;if(on.W)val.W+=ex;else if(on.P)val.P+=ex;else val.D+=ex}
  if(!SK.length&&!R.dr&&!R.mm){L.push({k:'s',m:Math.max(0,val.W),w:Math.max(0,val.P)});L.push({k:'d',m:0,as});L.push({k:'e',m:0,w:0})}
  else{/* work: the fixed parts first, scaled down if there is not enough, then the drops share what is left */
   /* a vehicle check before each vehicle is used and after it: the start has the first one and loading, a swap has the after check on one and the before check on the next, the end has the last after check */const ck=R.chk||15,fx={s:ck+15,e:ck,v:2*ck,l:R.lh==='u'||R.lh==='w'?30:0},F=fx.s+fx.e+SK.reduce((q,k)=>q+(k==='v'?fx.v:k==='l'?fx.l:0),0),sc=F>0?Math.min(1,val.W/F):0,wx=nd?Math.max(0,val.W-F*sc)/nd:0;
   /* evenly: the start, each drop and the end get the same share of the other work, the start and end at least their checks
      (a swap or reload keeps its own checks). Only when there is not enough for the checks are they scaled down instead. */
   const wf=(mins,tot)=>{const n=mins.length,srt=mins.slice().sort((a,b)=>b-a);let fixed=0,L=tot/n;for(let k=0;k<n;k++){L=(tot-fixed)/(n-k);if(srt[k]<=L)break;fixed+=srt[k]}return mins.map(m=>Math.max(m,L))};
   const Fv=SK.reduce((q,k)=>q+(k==='v'?fx.v:k==='l'?fx.l:0),0),share=sc>=1?wf([fx.s].concat(SK.filter(k=>k==='x').map(()=>0),[fx.e]),Math.max(0,val.W-Fv)):null;let xi=0;
   const pl=R.lh==='p'?30:0,PF=SK.filter(k=>k==='l').length*pl,psc=PF>0?Math.min(1,val.P/PF):0,px=nd?Math.max(0,val.P-PF*psc)/nd:0;
   const nl=SK.filter(k=>k==='l').length,dvT=R.lh==='d'?nl*30:0,N=SK.length+1,dv=Math.max(0,val.D-dvT)/N;
   L.push({k:'s',m:r5(share?share[0]:fx.s*sc),w:!nd&&!PF?r5(val.P):0});
   SK.forEach(k=>{L.push({k:'d',m:r5(dv),as});const s0={k,m:r5(k==='x'?(share?share[++xi]:wx):k==='v'?fx.v*sc:fx.l*sc),w:r5(k==='x'?px:k==='l'?pl*psc:0)};/* at a reload you can be on a break or driving (a shunt, say) instead */if(k==='l'&&R.lh==='r')s0.rb=30;if(k==='l'&&R.lh==='d')s0.dv=30;L.push(s0)});
   L.push({k:'d',m:r5(dv),as});L.push({k:'e',m:r5(share?share[share.length-1]:fx.e*sc),w:0});
   /* no drops: the work past the checks goes at the start and the end, not into the driving */if(!nd&&!share){const ex=Math.max(0,val.W-F*sc);L[0].m+=r5(ex/2);L[L.length-1].m+=r5(ex-r5(ex/2))}
   /* what the rounding left goes on other work (the end of the day, or the start), so it adds up and the driving stays as you set it;
      with no other work, on the drive back */const lf=Math.round(T()-bt-L.reduce((q,x)=>q+x.m+(x.w||0)+(x.rb||0)+(x.dv||0),0));if(lf){const g=on.W||!(R.dr||R.mm)?L[L.length-1]:L[L.length-2];if(g.m+lf>=0)g.m+=lf;else L[0].m=Math.max(0,L[0].m+lf)}}
  R.L=L;R.P={};R.B=B;fitB()};
 /* what is already logged in that time, as parts of the day: a break always ends a part, so the log comes back as it was */
/* forgot to stop the timer: build a normal day from the usual amounts, not from the runaway entry */
 const fromLog=()=>{if(FG)return false;/* the entries as saved (all() shows a co-driver's first 45 minutes as a break), and what is running now */const S0=st.sessions.concat(actOn?[{s:st.active,e:Date.now(),t:st.act,cd:st.act==='p'&&st.pcd?1:0,mm:mmOn()?1:0}]:[]),A=S0.filter(x=>x.e>from&&x.s<to).map(x=>Object.assign({},x,{s:Math.max(x.s,from),e:Math.min(x.e,to)})).sort((x,y)=>x.s-y.s),W=A.filter(x=>x.t!=='r');
  /* a saved shift always opens as saved; a shift still running opens as saved only once it has driving in it or a few entries (else you get the rough list to fill in) */if(!W.length||(R.live&&!(W.some(x=>x.t==='d'||x.t==='x'||(x.t==='p'&&x.cd))||W.length>=4)))return false;
  const U=[],B=[],P=[];let c=W[0].s;
  W.forEach(x=>{const g=(x.s-c)/M,l0=U[U.length-1];if(g>=1&&U.length){/* under a minute is not a break (the log joins entries that close) */B.push(g);P.push(U.length);U.push(null)}else if(g>0&&l0){/* seconds between entries stay with the part before */if(l0.k!=='d'&&!l0.m)l0.w+=g;else l0.m+=g}
   const dv=x.t==='d'||x.t==='x'||(x.t==='p'&&x.cd),as=x.t==='d'?'d':x.t==='x'?'x':'c',m=(x.e-x.s)/M,l=U[U.length-1];
   if(dv){if(l&&l.k==='d'&&l.as===as)l.m+=m;else U.push({k:'d',m,as})}
   else{if(l&&l.k!=='d'&&(x.t!=='p'||!l.m))x.t==='p'?l.w+=m:l.m+=m;else U.push({k:'x',m:x.t==='p'?0:m,w:x.t==='p'?m:0})}c=Math.max(c,x.e)});
  /* null marks where a break was: drop the markers, keeping each break before the part after it */
  const L=[],P2=[];U.forEach(u=>{if(u===null)P2.push(L.length);else L.push(u)});
  const fd=L.findIndex(x=>x.k==='d');let ld=-1;L.forEach((x,i)=>{if(x.k==='d')ld=i});
  L.forEach((x,i)=>{if(x.k!=='d')x.k=i<fd?'s':i>ld?'e':'x'});
  let off=0;if(L[0].k!=='s'){L.unshift(stop('s',0));off=1}if(L[L.length-1].k!=='e')L.push(stop('e',0));
  L.forEach(x=>{if(x.k!=='d')x.w=x.w||0});
  /* a start before the first thing logged: that time is other work at the start */const g0=(W[0].s-from)/M;if(g0>=1){L.unshift(stop('s',g0));off++}else from=W[0].s;
  /* and a finish within a minute of the last thing logged is that finish */const le=Math.max(...W.map(x=>x.e));if(!(R.live&&!R.fin)&&to>le&&to-le<M)to=le;R.L=L;R.B=B;R.P={};P2.forEach((v,k)=>R.P[k]=Math.max(1,Math.min(L.length-1,v+off)));
  R.nd=L.filter((x,i)=>x.k==='x'&&L[i-1].k!=='x').length;R.runs=[{n:R.nd}];R.sep=[];R.nv=R.nl=0;R.dr=L.some(x=>x.k==='d'&&x.as==='d');if(W.some(x=>x.mm||x.cd))R.mm=true;if(B.length)R.br=true;return true};
 const legT=x=>x.m+(x.w||0)+(x.rb||0)+(x.dv||0);
 /* The breaks go where the rules need them, not only between parts: walking through the day, where a part would take you past
    4h 30m of driving or 6 hours of work in a row, it is split at that point (a break part way through a drive, at services, say)
    and the next break goes there. So the day built for you never breaks a rule by itself; breaks you move stay where you put them. */
 const fitB=()=>{const L=R.L,B=R.B||[];if(!L||!B.length)return;R.P={};const BT=R.btUse&&R.bt&&R.bt.length===B.length?R.bt:null;
  /* pieces of a part cut by an earlier fit join up again first */
  for(let i=L.length-1;i>0;i--)if(L[i].sp&&L[i-1].k===L[i].k&&L[i-1].as===L[i].as){const a=L[i-1],b=L[i];a.m+=b.m;a.w=(a.w||0)+(b.w||0);a.rb=(a.rb||0)+(b.rb||0);a.dv=(a.dv||0)+(b.dv||0);L.splice(i,1)}
  const drv=x=>x.k==='d'?(x.as==='d'?x.m:0):(x.dv||0),wkm=x=>x.k==='d'?(x.as==='d'||x.as==='x'||x.as==='w'?x.m:0):x.m+(x.dv||0);
  /* the day as a line of minutes with the breaks left out: where each part starts and how fast driving and work build up in it */
  /* a break taken at a reload comes at the end of that part and counts like any other break (X) */
  const S=[],X=[];let c0=0;L.forEach((x,i)=>{const t=legT(x),rb=x.rb||0,ta=t-rb;S.push({i,s:c0,t:ta,dr:ta>0?drv(x)/ta:0,wk:ta>0?wkm(x)/ta:0});if(rb>0){S.push({i,s:c0+ta,t:rb,dr:0,wk:0,rb:1});if(rb>=15)X.push({p:c0+ta,b:rb,e:c0+t})}c0+=t});const END=c0;if(END<=10)return;
  const F=(f,t)=>{let v=0;for(const g of S){if(t<=g.s)break;v+=g[f]*Math.min(g.t,t-g.s)}return v};
  /* the latest time the total is still within v, and the first time it reaches v */
  const late=(f,v)=>{let a=0;for(const g of S){const inc=g[f]*g.t;if(g[f]>0&&a+inc>v+1e-6)return g.s+Math.max(0,v-a)/g[f];a+=inc}return END};
  const early=(f,v)=>{if(v<=0)return 0;let a=0;for(const g of S){const inc=g[f]*g.t;if(g[f]>0&&a+inc>=v-1e-6)return g.s+(v-a)/g[f];a+=inc}return END};
  /* a gap between parts up to 30 minutes earlier is used instead, so a part is only cut when it has to be */
  const snap=(t,lo)=>{let b=null;S.forEach(g=>{if(!g.rb&&g.s<=t+1e-6&&g.s>=t-30&&g.s>=lo)b=g.s});if(b!==null)return b;
   /* and a cut that would leave only a few minutes of the part after the break goes at the start of that part instead */const h=S.find(g=>!g.rb&&g.s<t&&g.s+g.t>t);if(h&&h.s+h.t-t<15&&h.s>=lo&&h.s>=t-90)return h.s;return Math.floor(t/5)*5};
  const rst=(b,t)=>{const Dt=F('dr',t);if(b>=45||(b>=30&&half)){Dr=Dt;half=false}else if(b<30&&Dt>Dr)half=true};
  const Tm=[];let tl=0,Wl=0,Dr=0,half=false;
  for(let k=0;k<B.length;k++){const b=B[k],rem=B.length-k,tw=late('wk',Wl+360),td=late('dr',Dr+270),rs=b>=45||(b>=30&&half);let t,lo=tl+5;
   /* a reload break before the point the rules need one: it counts, then look again from after it */
   const xb=X.find(e=>!e.u&&e.p>=tl-1e-6&&e.p<Math.min(tw,td));if(xb){xb.u=1;rst(xb.b,xb.p);tl=xb.e;Wl=F('wk',xb.e);k--;continue}
   /* a break you gave a time for (page 1) goes at that time */
   if(BT&&BT[k]){let pb=0;for(let j=0;j<k;j++)pb+=B[j];t=Math.max(tl,Math.min(END,Math.round((atOf(BT[k])-from)/M)-pb));Tm.push(t);rst(b,t);tl=t;Wl=F('wk',t);continue}
   if(rs)t=Math.min(tw,td);
   else if(b<30&&!half&&(B[k+1]||0)>=30&&F('dr',END)>Dr){/* the first part of a split: early enough that the 30 can still come before 4h 30m of driving and 6 hours of work after it */
    const t2=Math.min(td,late('wk',Wl+720));lo=Math.max(lo,early('wk',F('wk',t2)-360),early('dr',Dr+5));t=t2>=END-1?tl+(END-tl)/(rem+1):Math.min(tw,(tl+t2)/2);t=Math.max(t,lo)}
   else t=tw;
   if(t>=END-1)t=Math.max(lo,tl+(END-tl)/(rem+1));
   t=Math.max(tl+5,Math.min(END-5,snap(t,lo)));Tm.push(t);
   rst(b,t);tl=t;Wl=F('wk',t)}
  /* each break before the part that starts there, cutting a part where the break falls inside it (the rest of it carries on after) */
  Tm.forEach((t,k)=>{let c=0,i=0;for(;i<L.length;i++){const lt=legT(L[i]);if(t<c+lt-0.5)break;c+=lt}
   if(i>=L.length){R.P[k]=L.length-1;return}const off=Math.round(t-c);if(off<=0){R.P[k]=Math.max(1,i);return}
   if(off>=legT(L[i])-(L[i].rb||0)-2){R.P[k]=Math.min(L.length-1,i+1);return}
   const x=L[i],T0=legT(x)-(x.rb||0),f=off/T0,x1=Object.assign({},x,{rb:0,dv:0}),x2=Object.assign({},x,{sp:1});
   if(x.k==='d'){x1.m=off;x2.m=x.m-off}else{x1.m=Math.min(x.m,Math.round(x.m*f));x1.w=Math.max(0,Math.min(x.w||0,off-x1.m));x2.m=x.m-x1.m;x2.w=(x.w||0)-x1.w}
   delete x1.lk;L.splice(i,1,x1,x2);R.P[k]=i+1});
  /* still a stretch over the limits with the breaks given? When the breaks were the app's own guess, add one and build again */
  let d=0,rn=0,hf=false,k=0,bad='';for(let i=0;i<L.length;i++){while(k<B.length&&R.P[k]===i){const b=B[k];if(b>=45){d=0;rn=0;hf=false}else if(b>=30){rn=0;if(hf){d=0;hf=false}}else{rn=0;if(d>0)hf=true}k++}
   d+=drv(L[i]);rn+=wkm(L[i]);if(d>270.5)bad='d';else if(rn>360.5&&!bad)bad='w';const rb=L[i].rb||0;if(rb>=45){d=0;rn=0;hf=false}else if(rb>=30){rn=0;if(hf){d=0;hf=false}}else if(rb>=15){rn=0;if(d>0)hf=true}}
  if(bad&&R.Bdef&&!R.log&&B.length<5){R.B=B.concat([bad==='d'?45:15]);mkLegs()}};
 const used=()=>R.L.reduce((q,x)=>q+legT(x),0)+(R.B||[]).reduce((q,x)=>q+x,0);
 /* names, from where each part sits: a drive goes to the next drop, or back to the depot */
 const lbl=i=>{const L=R.L,x=L[i],wt=y=>y.k!=='d'&&!y.m&&y.w>0,p=L[i-1],cont=p&&p.k===x.k&&wt(p)===wt(x)?' (carried on)':'';
  /* a drop split by a break or by waiting is still one drop */const dropNo=j=>L.slice(0,j+1).filter((y,q)=>y.k==='x'&&!(L[q-1]&&L[q-1].k==='x')).length;
  if(x.k==='v')return (wt(x)?'Waiting (POA) at the vehicle swap':'Vehicle swap: checks on both vehicles')+cont;
  if(x.k==='l')return (wt(x)?'Reload: waiting (POA)':x.dv&&!x.m?'Reload: driving':x.rb&&!x.m?'Reload: break':'Reload: other work')+cont;
  if(x.k!=='d'){const at=x.k==='s'?(R.nd||L.some(y=>y.k==='d'&&y.m>0)?'at the depot':''):x.k==='e'?'back at the depot':'at drop '+dropNo(i);
   if(wt(x))return 'Waiting (POA)'+(at?' '+at:'')+cont;
   return (x.k==='s'?(at?'At the depot: vehicle check and loading':'Your day'):x.k==='e'?'Back at the depot: vehicle check, paperwork':'Drop '+dropNo(i))+cont}
  let j=i+1;while(j<L.length&&L[j].k==='d')j++;const w=x.as==='d'||x.as==='x'||x.as==='w'?'Drive':'Travel',nx=j<L.length?L[j].k:'';
  return (nx==='x'?w+' to drop '+dropNo(j):nx==='v'?w+' to swap vehicles':nx==='l'?w+' back for a reload':w+' back to the depot')+cont};
 /* where each break goes: before part i. Where a limit would be passed, else spread through the day */
 const autoPos=()=>{/* a logged day keeps its breaks where they were */if(!R.log&&R.L&&R.B&&R.B.length&&!Object.keys(R.P||{}).length)fitB();const L=R.L,B=R.B||[],pos=[],tot=L.reduce((q,x)=>q+legT(x),0);let d=0,rn=0,half=false,t=0,k=0;
  const drv=x=>x.k==='d'?(x.as==='d'?x.m:0):(x.dv||0),wkm=x=>x.k==='d'?(x.as==='d'||x.as==='x'||x.as==='w'?x.m:0):x.m+(x.dv||0);
  for(let i=0;i<L.length;i++){const x=L[i];
   while(i>0&&k<B.length&&(R.P[k]!==undefined?R.P[k]===i:(d+drv(x)>270||rn+wkm(x)>360||t>=tot*(k+1)/(B.length+1)))){const b=B[k];pos.push(i);
    if(b>=45){d=0;rn=0;half=false}else if(b>=30){rn=0;if(half){d=0;half=false}}else{rn=0;if(d>0)half=true}k++}
   d+=drv(x);rn+=wkm(x);t+=legT(x);/* a break taken at a reload counts like any other break */if(x.rb>=45){d=0;rn=0;half=false}else if(x.rb>=30){rn=0;if(half){d=0;half=false}}else if(x.rb>=15){rn=0;if(d>0)half=true}}
  while(k<B.length){pos.push(R.P[k]!==undefined?R.P[k]:L.length-1);k++}return pos};
 const build=()=>{const E=[],B=R.B||[],P=autoPos();let c=from;
  const job=o=>{if(jobsOn()&&jb)o.j=jb;if(jobsOn())o.c=o.t==='d'||tc?1:0;if(R.mm)o.mm=1;return o};
  const add=(t,m,cd)=>{if(m<=0)return;const l=E[E.length-1];if(l&&l.t===t&&l.e===c&&!!l.cd===!!cd)l.e+=m*M;else{const o=job({s:c,e:c+m*M,t});if(cd)o.cd=1;E.push(o)}c+=m*M};
  R.L.forEach((x,i)=>{B.forEach((b,k)=>{if(P[k]===i){E.push({s:c,e:c+b*M,t:'r'});c+=b*M}});if(x.k==='d')add(x.as==='c'?'p':x.as,x.m,x.as==='c');else{add('p',x.w||0);add('w',x.m);if(x.dv){const a0=asDef();add(a0==='c'?'p':a0,x.dv,a0==='c')}if(x.rb){E.push({s:c,e:c+x.rb*M,t:'r'});c+=x.rb*M}}});
  if(c>to+3e4)return null;if(to-c>=1000)add('w',(to-c)/M);E.forEach(x=>{if(x.e>to)x.e=to});/* a break at the very end is just the start of your rest */while(E.length&&E[E.length-1].t==='r')E.pop();return E.filter(x=>x.e>x.s)};
 const times=()=>{const B=R.B||[],P=autoPos(),out=[];let c=from;out.bk=[];R.L.forEach((x,i)=>{B.forEach((b,k)=>{if(P[k]===i){out.bk[k]=c;c+=b*M}});out.push(c);c+=legT(x)*M});return out};
 const dwSave=E=>{const sv=JSON.stringify(st);
  const endAt=E.length?E[E.length-1].e:to;
  if(R.live&&R.fin){const n=Date.now();tkPut(E,from,n);if(st.act==='d'&&typeof gpsOff==='function')gpsOff();st.active=null;st.act=null;st.ad=0;st.as=st.ae=null;st.se=endAt}
  /* still working: what you are doing now carries on from where the answers end */
  else if(R.live){tkPut(E,from,to);st.active=to}
  else{/* a finish moved earlier (or a start moved later) leaves nothing of the old times behind */let c0=Math.min(from,R.c0),c1=Math.max(to,R.c1);/* the logged shift the times came from, when it is still the same day's shift */if(R.o1&&R.o0<to&&R.o1>from){c0=Math.min(c0,R.o0);c1=Math.max(c1,R.o1)}tkPut(E,c0,c1);/* the latest shift, nothing after it: it ended at this finish (also when the finish moved earlier) */if(!st.active&&!st.sessions.some(x=>(x.t||'d')!=='r'&&x.s>=c1))st.se=endAt}
  if(pre&&pre.oid)st.pls=Object.assign({},st.pls,{[pre.oid]:'done'});
  st.sessions.sort((a,b)=>a.s-b.s);if(typeof fixOv==='function')fixOv();save();moX();render();/* the Plan and the day page show it straight away */try{if(typeof plRender==='function')plRender();if(typeof dayPage==='function'&&typeof dayView!=='undefined'&&dayView!=null)dayPage()}catch(e){}usnap=sv;snap=sv;
  flash=(R.live&&R.fin?`Shift filled in and ended: ${hm(from)} to ${hm(to)}. Daily rest is counting from ${hm(to)}.`:R.live?`Your day so far is filled in, ${hm(from)} to now. ${TKN[st.act]||NM[st.act]} carries on from now: if you are doing something else, tap it below.`:`Shift filled in: ${hm(from)} to ${hm(to)}. To change it, open it again with Fill in my day.`)+' <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>';
  setTimeout(()=>{if(usnap===sv){flash='';live()}},14000);live();if(!R.live&&typeof tkRunCheck==='function')tkRunCheck();/* the start of a shift carries on after this */if(opt&&opt.done)setTimeout(opt.done,30)};
 /* what you did, as toggles in one row */
 const tgl=()=>`<div class="fchips dwtg">${[tc&&['dr','🚛','Driving'],['wk','⚒','Other work'],['br','🛏','Breaks'],['pa','◪','POA'],tc&&['mm','👥','Two drivers']].filter(Boolean).map(([k,ic,t])=>`<button type="button" class="fchip${R[k]?' on':''}" data-dw="y:${k}:${R[k]?0:1}" aria-pressed="${!!R[k]}">${R[k]?'✓':ic} ${t}</button>`).join('')}</div>`;
 const yn=(k,q,v)=>`<div class="dwq"><span>${q}</span><span class="fchips fsm"><button type="button" class="fchip${v?' on':''}" data-dw="y:${k}:1">Yes</button><button type="button" class="fchip${v?'':' on'}" data-dw="y:${k}:0">No</button></span></div>`;
 /* redraw without moving the page: keep the scroll, and if the button you tapped moved (a break moved later, say), follow it so it stays under your finger */
 const keepSc=f=>{const b=MO.querySelector('.mb'),y=b?b.scrollTop:0,k=dwTap,el=k&&MO.querySelector('[data-dw="'+k+'"]'),t0=el?el.getBoundingClientRect().top:null;f();const b2=MO.querySelector('.mb');if(!b2)return;b2.scrollTop=y;
  const e2=t0!==null&&MO.querySelector('[data-dw="'+k+'"]');if(e2)b2.scrollTop+=e2.getBoundingClientRect().top-t0};
 /* rough amounts: a stepper in 30 minute steps, starting from a usual amount, with Not sure to clear it */
 const amt=(k,lab,start)=>{const v=R[k];return `<div class="dwq"><span>${lab}</span><span class="dws"><button type="button" data-dw="a:${k}:-30:${start}" aria-label="30 minutes less">−30</button><b>${v===null?'Not sure':tkF(v)}</b><button type="button" data-dw="a:${k}:30:${start}" aria-label="30 minutes more">+30</button></span></div>`};
 const cnt=(k,lab,mx)=>`<div class="dwq"><span>${lab}</span><span class="dws"><button type="button" data-dw="e:${k}:-1" aria-label="One fewer">−</button><b>${R[k]}</b><button type="button" data-dw="e:${k}:1" aria-label="One more">+</button></span></div>`;
 const chip=(on,dw,t)=>`<button type="button" class="fchip${on?' on':''}" data-dw="${dw}">${t}</button>`;

 /* how long the shift is so far, from the times given (null until both are set), for the gauge */
 const span=()=>{const n=Date.now();if(!R.sv)return null;let f,t;
  if(R.live){f=nearT(R.sv,n);if(f==null)return null;if(f>=n)f-=864e5;if(R.fin){if(!R.ev)return null;t=plAt(sod(f),R.ev);if(t<=f)t=plAt(nxd(sod(f)),R.ev)}else t=n}
  else{if(!R.ev)return null;f=plAt(R.day,R.sv);t=plAt(R.day,R.ev);if(t<=f)t=plAt(nxd(R.day),R.ev)}
  const m=(t-f)/M;return m>=30&&m<=21*60?m:null};
 const cats1=()=>[['tD',R.dr||R.mm,R.dr?'Driving':'On the road','var(--acc)'],['tW',R.wk,'Other work','var(--ok)'],['tP',R.pa,'POA','var(--warn)'],['tB',R.br,'Break','var(--mut)']].filter(c=>c[1]);
 const sumBl=()=>R.bl.reduce((q,x)=>q+x,0);
 /* a gauge of how much of the shift the amounts fill, with one-tap buttons to put the rest somewhere */
 const gauge=()=>{const sp=span();if(sp===null)return '';const cs=cats1(),K=cs.reduce((q,c)=>q+(R[c[0]]||0),0),left=Math.round(sp-K),unk=cs.some(c=>R[c[0]]===null);
  const bar=cs.map(c=>R[c[0]]?`<i style="width:${Math.min(100,R[c[0]]/sp*100)}%;background:${c[3]}"></i>`:'').join('');
  const key=cs.map(c=>`<span><i style="background:${c[3]}"></i>${c[2]} ${R[c[0]]===null?'not sure':tkF(R[c[0]])}</span>`).join('');
  const none=cs.every(c=>R[c[0]]===null),msg=none?`<b>${tkF(sp)}</b> to share out. Set any you know; the rest is shared between them.`:left>=5&&unk?(cs.filter(c=>R[c[0]]===null).length===1?`<b>${tkF(left)}</b> left: it goes in ${cs.find(c=>R[c[0]]===null)[2]}`:`<b>${tkF(left)}</b> left, shared between the ones you are not sure of`):left>=5?`<b>${tkF(left)}</b> still to fill of ${tkF(sp)}`:left<=-5?`<b class="bad">${tkF(-left)} over</b> your ${tkF(sp)}. Take some off.`:`<b>Fills your ${tkF(sp)}</b>`;
  return `<div class="dwg" role="status"><div class="dwgt">${msg}</div><div class="dwgb">${bar}</div><div class="dwgk">${key}</div>${left>=5&&!none&&cs.filter(c=>R[c[0]]===null).length!==1?`<div class="dwgq"><span>Put the rest in:</span>${cs.map(c=>`<button type="button" class="fchip" data-dw="g2:${c[0]}">${c[2]}</button>`).join('')}</div>`:''}</div>`};
 /* the breaks as taken, one by one: any length, in any order, so a day of 15 + 30 + 15 + 30 is exactly that */
 const RLH=[['w','Other work'],['r','Break'],['d','Driving'],['p','POA']];
 const bks=()=>{if(!R.br)return '';const bl=R.bl;
  return `<div class="fsub">🛏 Breaks, in the order you took them</div><div class="dwbl">${bl.length?bl.map((b,k)=>`<span class="dwbp"><button type="button" data-dw="bl:m:${k}:-5" aria-label="5 minutes less">−</button>${b}m<button type="button" data-dw="bl:m:${k}:5" aria-label="5 minutes more">+</button><button type="button" data-dw="bl:x:${k}" aria-label="Remove break ${k+1}">✕</button></span>`).join('<span class="dwbs">then</span>'):'<span class="note">Not sure? Leave it and the breaks the rules need go in.</span>'}</div>
   <div class="fchips fsm">${[15,30,45,60].map(m=>chip(false,'bl:+:'+m,'+'+m)).join('')}${['15+30','15+30+15+30','45'].map(q=>chip(bl.join('+')===q,'bl:p:'+q,q.replace(/\+/g,'+'))).join('')}</div>`};
 const p1more=()=>`<div class="cs" style="margin-top:12px">Your day, roughly</div>${gauge()}<div class="acq">
  <div class="fchips fsm" style="margin:0 0 6px"><button type="button" class="fchip" data-dw="ra:v">+ Vehicle swap</button><button type="button" class="fchip" data-dw="ra:l">+ Reload</button></div>
  ${R.runs.map((r,i)=>{const vn=1+R.sep.slice(0,i).filter(k=>k==='v').length,ln=R.sep.slice(0,i).filter(k=>k==='l').length,many=R.runs.length>1;
   return (i?`<div class="dwsep"><span>${R.sep[i-1]==='v'?'🔄 Then a vehicle swap':'📥 Then a reload'}</span><span class="dwmv"><button type="button" data-dw="rs:${i-1}" aria-label="Change to a ${R.sep[i-1]==='v'?'reload':'vehicle swap'}">${R.sep[i-1]==='v'?'Make it a reload':'Make it a swap'}</button><button type="button" data-dw="rx:${i-1}" aria-label="Remove">✕</button></span></div>`:'')
    +`<div class="dwq"><span>📦 Drops${many?` on run ${i+1}`:''}${many&&R.sep.includes('v')?` <small>(vehicle ${vn}${ln?', after reload '+ln:''})</small>`:many&&ln?` <small>(after reload ${ln})</small>`:''}</span><span class="dws"><button type="button" data-dw="rn:${i}:-1" aria-label="One fewer drop">−</button><b>${r.n}</b><button type="button" data-dw="rn:${i}:1" aria-label="One more drop">+</button></span></div>`}).join('')}
  ${R.nv?`<div class="fsub">🔍 One vehicle check takes</div><div class="fchips fsm">${[10,15,20,30].map(m=>chip(R.chk===m,'ck:'+m,m+' min')).join('')}</div><p class="note" style="margin:2px 0 0">A check before and after each vehicle: with ${R.nv+1} vehicles that is ${tkF(2*(R.nv+1)*R.chk)} of checks.</p>`:''}
  ${R.nl?`<div class="fsub">At a reload you were mostly on</div><div class="fchips fsm">${RLH.map(([k,t])=>chip(R.lh===k||(k==='w'&&R.lh==='u'),'lh:'+k,t)).join('')}</div>`:''}
  ${R.dr?amt('tD','🚛 Driving',240):R.mm?amt('tD','👥 On the road, co-driver driving',240):''}
  ${R.wk?amt('tW','⚒ Other work',120):''}
  ${R.pa?amt('tP','◪ POA',60):''}
  ${bks()}
  </div>`;
 /* the amounts you gave do not fill the shift: ask what the rest was (or, when they are more, offer to move the finish) */
 const gapBox=()=>{const q=R.gq,g=q.g;return g>0?`<div class="wn" style="margin-top:10px"><b>Your amounts add up to ${tkF(q.K)}, but ${hm(from)} to ${R.live&&!R.fin?'now':hm(to)} is ${tkF(T())}.</b> What was the other ${tkF(g)}?<div class="fchips fsm" style="margin-top:6px">${(R.dr||R.mm?[['tD',R.dr?'Driving':'On the road']]:[]).concat(R.wk?[['tW','Other work']]:[],[['tP','POA'],['tB','Break']]).map(([k,t])=>chip(false,'g:'+k,t)).join('')}${chip(false,'g:S','Share it out')}</div></div>`
  :`<div class="wn" style="margin-top:10px"><b>Your amounts add up to ${tkF(q.K)}, which is ${tkF(-g)} more than ${hm(from)} to ${R.live&&!R.fin?'now':hm(to)}.</b> Take some off${!(R.live&&!R.fin)&&from+q.K*M<=Date.now()?`, or <button type="button" class="tg" data-dw="g:F">Finish at ${hm(from+q.K*M)} instead</button>`:''}.</div>`};
 const addHm=(v,m)=>{const[h,mi]=v.split(':').map(Number);const t=((h*60+mi+m)%1440+1440)%1440;return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
 /* quick finish: a shift length from the start, and for a planned shift, early or late against its planned finish */
 const fq=()=>{if(R.live&&!R.fin||!R.sv)return '';const pe=pre&&pre.oid&&(pre.pe||pre.e);
  return `<div class="fgrid dwfq" style="--n:7" role="group" aria-label="Shift length">${[8,9,10,11,12,13,14].map(h=>chip(R.ev===addHm(R.sv,h*60),'el:'+h*60,h+'h')).join('')}</div>${pe?`<div class="fchips fsm dwfq"><span class="note">Finished early or late?</span>${[[-60,'1h early'],[-30,'30m early'],[0,'On time'],[30,'30m late'],[60,'1h late'],[120,'2h late']].map(([m,t])=>chip(R.ev===addHm(pe,m),'eo:'+m,t)).join('')}</div>`:''}`};
 if(FG&&!R.ev){R.ev=hm(Math.min(n0,ss+(st.plLen||720)*M));R.evA=true}
 if(!R.ev&&R.sv&&!(R.live&&!R.fin)&&!(pre&&pre.e)){R.ev=addHm(R.sv,12*60);R.evA=true}

 /* the quick version, for catching up a running shift: drops, breaks, driving, then POA, and the rest is other work */
 const quickHtml=()=>`<h3>What Have You Done So Far?</h3><p>${pre&&pre.oid?'':'Your shift has been running since '+esc(R.sv)+'. '}Tell it what you have done up to now, roughly. Anything you leave out counts as other work. You can change it after.</p>
  <div class="tr"><label>You started at<input type="time" id="dws" value="${R.sv}"></label></div>
  ${gauge()}
  <div class="acq">${cnt2()}${bks()}${R.dr||R.runs[0].n>0?amt('tD','🚛 Driving so far',tc?240:60):''}<div class="fchips dwtg"><button type="button" class="fchip${R.pa?' on':''}" data-dw="y:pa:${R.pa?0:1}" aria-pressed="${!!R.pa}">${R.pa?'✓':'◪'} I had POA (waiting)</button></div>${R.pa?amt('tP','◪ POA',60):''}</div>
  <p class="note">The rest of the time up to now is counted as other work (loading, checks, drops). It then shows when your next break is due.</p>
  ${R.gq?gapBox():''}
  <div class="note bad" id="dwerr"></div><button class="tg big fpri" data-k="ok">Save what I have done</button><button class="tg big" data-k="rv">Check it part by part</button><button class="tg big" data-k="no">Cancel</button>`;
 const cnt2=()=>`<div class="dwq"><span>📦 Drops or collections done</span><span class="dws"><button type="button" data-dw="rn:0:-1" aria-label="One fewer">−</button><b>${R.runs[0].n}</b><button type="button" data-dw="rn:0:1" aria-label="One more">+</button></span></div>`;

 /* ===== The first page, the quick way =====
    The times start from that day's own shift (planned or logged), else your last shift. Driving starts at 4h 30m, or your usual
    when your recent shifts drove more (or what was planned), the breaks are what the rules need, and the rest is other work. You can
    save from here; drop by drop is there to set each part. A day already logged shows what is logged until you change something. */
 const ZL=()=>{const A=st.sessions.filter(x=>(x.t||'d')!=='r'&&x.e>x.s).sort((a,b)=>a.s-b.s),Z=[];A.forEach(x=>{const l=Z[Z.length-1];if(l&&x.s-l.e<9*H){l.e=Math.max(l.e,x.e);if(x.t==='d')l.d+=x.e-x.s}else Z.push({s:x.s,e:x.e,d:x.t==='d'?x.e-x.s:0})});return Z};
 /* the times for a day: a shift logged that day first (q[3] is it), then the planned one, then your last shift */
 const dayTimes=d=>{const Z=ZL(),zd=Z.find(z=>z.s>=d&&z.s<nxd(d));if(zd)return[hm(zd.s),hm(zd.e),null,zd];
  try{if(typeof plOcc==='function'){const o=plOcc(d,nxd(d)).filter(o=>o.st!=='skip'&&o.S>=d&&o.S<nxd(d))[0];if(o)return[o.s.slice(0,5),o.e.slice(0,5),o]}}catch(e){}
  const z=Z.filter(z=>z.s<d).pop()||Z[Z.length-1];return z?[hm(z.s),hm(z.e)]:[st.plS||'',''];};
 /* the logged shift those times came from: saving replaces all of it, so a finish moved earlier leaves nothing behind */
 const oSet=z=>{R.o0=z&&z.e-z.s<=21*H?z.s:0;R.o1=R.o0?z.e:0};
 const dDef=()=>{if(R.pdr>0)return Math.round(R.pdr*60/15)*15;const Z=ZL().filter(z=>z.d>=H&&z.s<R.day).slice(-8),av=Z.length?Math.round(Z.reduce((q,z)=>q+z.d,0)/Z.length/M/15)*15:0;return Math.max(270,av)};
 /* the times as a start and finish (null until both make sense) */
 const rng=()=>{const n=Date.now();if(!R.sv)return null;let f,t;
  if(R.live){f=nearT(R.sv,n);if(f==null)return null;if(f>=n)f-=864e5;if(R.fin){if(!R.ev)return null;t=plAt(sod(f),R.ev);if(t<=f)t=plAt(nxd(sod(f)),R.ev)}else t=n}
  else{if(!R.ev)return null;f=plAt(R.day,R.sv);t=plAt(R.day,R.ev);if(t<=f)t=plAt(nxd(R.day),R.ev)}
  return t-f>=30*M&&t-f<=21*H?[f,t]:null};
 /* a break time (HH:MM) on the shift's own day, or the next day for a shift past midnight */
 const atOf=v=>{const r=from?null:rng(),f=from||(r?r[0]:plAt(R.day,R.sv||'00:00'));let t=plAt(sod(f),v);if(t<f-60*M)t=plAt(nxd(sod(f)),v);return t};
 /* what is logged in those times, as amounts and breaks (a shift still going only once it has driving in it or a few entries) */
 const logAt=r=>{if(FG)return null;const S0=st.sessions.concat(actOn?[{s:st.active,e:Date.now(),t:st.act,cd:st.act==='p'&&st.pcd?1:0}]:[]),A=S0.filter(x=>x.e>r[0]&&x.s<r[1]).map(x=>Object.assign({},x,{s:Math.max(x.s,r[0]),e:Math.min(x.e,r[1])})).sort((a,b)=>a.s-b.s),W=A.filter(x=>x.t!=='r');
  if(!W.length||(R.live&&!(W.some(x=>x.t==='d'||x.t==='x'||(x.t==='p'&&x.cd))||W.length>=4)))return null;
  const o={D:0,W:0,P:0,B:[],E:[]};let c=null;W.forEach(x=>{if(c!==null&&x.s-c>=M){o.B.push({at:c,len:Math.round((x.s-c)/M)});o.E.push({s:c,e:x.s,t:'r'})}const m=(x.e-x.s)/M;if(x.t==='d'||x.t==='x'||(x.t==='p'&&x.cd))o.D+=m;else if(x.t==='p')o.P+=m;else o.W+=m;o.E.push(x);c=c===null?x.e:Math.max(c,x.e)});return o};
 /* driving starts at its usual (with room left for the breaks and a little work); with no other work, driving is the rest */
 const setDef=sp=>{R.tW=null;if(R.pa&&R.tP==null)R.tP=60;R.tB=R.bl.length?sumBl():null;if(!R.wk){R.tD=null;return}
  if((R.dr||R.mm)&&!R.tDu){const bs=(R.br?(R.bl.length?R.bl:wantB()):[]).reduce((q,x)=>q+x,0),P=R.pa?(R.tP||0):0;R.tD=Math.max(0,Math.min(dDef(),Math.floor((sp-bs-P-Math.min(45,sp*.2))/15)*15))}};
 /* how close each break came to the 4h 30m and 6 hour limits: minutes to spare when it started (below 0: passed) */
 const limAt=E=>{const G=E.filter(x=>x.e>x.s).slice().sort((a,b)=>a.s-b.s),out=[];let d=0,rn=0,half=false,c=null;
  const brk=(at,L)=>{const fd=d>0&&(L>=45||(half&&L>=30));out.push({at,md:fd?Math.round(270-d):null,mw:rn>0&&L>=15?Math.round(360-rn):null});if(L>=45||(half&&L>=30)){d=0;half=false}else if(L>=15&&d>0)half=true;if(L>=15)rn=0};
  G.forEach(x=>{if(c!==null&&x.s-c>=M&&x.t!=='r')brk(c,(x.s-c)/M);if(x.t==='r'){brk(x.s,(x.e-x.s)/M)}else{const m=(x.e-x.s)/M;if(x.t==='d')d+=m;if(x.t!=='p')rn+=m}c=Math.max(c||0,x.e)});return out};
 /* the day as it would be saved, with its totals */
 const prev=()=>{const r=rng();if(!r)return null;from=r[0];to=r[1];const sp=T();
  const lg=!R.tt?logAt(r):null;
  if(lg)return{sp,E:lg.E,D:Math.round(lg.D),W:Math.round(lg.W),P:Math.round(lg.P),B:lg.B.map(b=>({len:b.len,at:b.at,ex:1})),log:1};
  setDef(sp);const bt=R.br&&R.bl.length>0;R.Bdef=!splitB();R.B=splitB()||wantB();R.btUse=bt;
  const Bt=R.B.reduce((q,x)=>q+x,0),P=R.pa?(R.tP||0):0,D0=R.dr||R.mm?R.tD:0;
  if(D0!=null&&D0+P+Bt>sp+0.5)return{sp,E:[],D:D0,P,W:0,B:bt?R.bl.map((l,k)=>({len:l,at:atOf(R.bt[k]),ex:!!R.bx[k]})):[],over:Math.round(D0+P+Bt-sp),Bt};
  mkLegs();const E=build()||[];
  const tot=f=>Math.round(E.filter(f).reduce((q,x)=>q+(x.e-x.s),0)/M);
  const BB=E.filter(x=>x.t==='r').map(x=>({len:Math.round((x.e-x.s)/M),at:x.s,auto:1}));
  const B=bt?R.bl.map((l,k)=>({len:l,at:atOf(R.bt[k]),ex:!!R.bx[k]})):BB;
  /* a rough time close to a limit: ask for the exact time */
  if(bt){const LA=limAt(E);B.forEach(b=>{if(b.ex)return;const q=LA.reduce((m,x)=>!m||Math.abs(x.at-b.at)<Math.abs(m.at-b.at)?x:m,null);if(!q||Math.abs(q.at-b.at)>20*M)return;
   const c=[q.md!=null?[q.md,'4h 30m of driving']:null,q.mw!=null?[q.mw,'6 hours of work in a row']:null].filter(Boolean).sort((a,b)=>a[0]-b[0])[0];
   if(c&&c[0]<30)b.near={m:c[0],what:c[1],at:b.at+c[0]*M}})}
  return{sp,E,D:tot(x=>x.t==='d'||x.t==='x'||(x.t==='p'&&x.cd)),P:tot(x=>x.t==='p'&&!x.cd),W:tot(x=>x.t==='w'),B,Bt}};
 /* the first change on a logged day starts from what is logged (and its breaks at their times) */
 const seed=()=>{if(R.tt)return;const V=prev();R.tt=true;if(V&&V.log){if(R.dr||R.mm){R.tD=V.D;R.tDu=true}if(V.P>0){R.pa=true;R.tP=V.P}R.bl=V.B.map(b=>b.len);R.bt=V.B.map(b=>hm(b.at));R.bx=V.B.map(()=>1);if(R.bl.length)R.br=true;R.tB=R.bl.length?sumBl():null}};
 /* the breaks become your own list, at the times they are shown at, so one can be added or changed */
 const seedB=()=>{seed();if(R.bl.length)return;const V=prev();if(V&&R.br)V.B.forEach(b=>{R.bl.push(b.len);R.bt.push(hm(b.at));R.bx.push(1)});R.tB=R.bl.length?sumBl():null};
 const sortB=()=>{const L=R.bl.map((l,k)=>[l,R.bt[k],R.bx[k]]).sort((a,b)=>atOf(a[1])-atOf(b[1]));R.bl=L.map(x=>x[0]);R.bt=L.map(x=>x[1]);R.bx=L.map(x=>x[2]);R.tB=R.bl.length?sumBl():null};
 const setDay=d=>{R.day=d;if(!(pre&&pre.s)){const q=dayTimes(d);if(q[0]){R.sv=q[0];R.ev=q[1]||addHm(q[0],12*60);R.evA=!q[1]}R.pdr=q[2]?q[2].dr||0:0;oSet(q[3])}R.tt=false;R.tDu=false;R.bl=[];R.bt=[];R.bx=[];R.gq=null};
 /* a time in 15 minute steps: − and + either side of a list to pick from */
 const st1=(k,v,max,lab)=>{const o=[];for(let m=0;m<=Math.max(max,v);m+=15)o.push(m);if(v%15)o.push(v);o.sort((a,b)=>a-b);
  return `<span class="fst dwst"><button type="button" data-dw="${k}:-15" aria-label="15 minutes less ${lab}">−</button><select data-dwc="${k}" aria-label="${lab}">${o.map(m=>`<option value="${m}"${m===v?' selected':''}>${m?tkF(m):'None'}</option>`).join('')}</select><button type="button" data-dw="${k}:15" aria-label="15 minutes more ${lab}">+</button></span>`};
 const BLN=[5,10,15,20,25,30,35,40,45,50,60,75,90,120];
 const p1day=V=>{if(!V)return `<p class="note" style="margin-top:10px">Set when it started and finished.</p>`;
  const ex=V.log||R.bl.length>0,maxD=Math.max(V.D||0,Math.floor((V.sp-(V.Bt||0)-(V.P||0))/15)*15),maxP=Math.max(V.P||0,Math.floor((V.sp-(V.Bt||0)-(V.D||0))/15)*15);
  const seg=[];{let c=from;V.E.slice().sort((a,b)=>a.s-b.s).forEach(x=>{if(x.s>c+M/2)seg.push({s:c,e:x.s,t:'r'});seg.push(x);c=Math.max(c,x.e)});if(V.E.length&&to>c+M/2)seg.push({s:c,e:to,t:'r'})}
  const RR=V.E.length?tkRules(V.E):null,bad=RR?RR.N.filter(q=>q&&q.k==='bad').map(q=>q.t).concat(RR.sum.filter(q=>q.k==='bad').map(q=>q.t)):[],inf=RR?RR.sum.filter(q=>q.k==='info').map(q=>q.t):[];V.bad=bad.length>0;
  const brow=(b,k)=>ex?`<div class="dwbk"><select data-dwc="bl:${k}" aria-label="Break ${k+1}, how long">${BLN.concat(BLN.includes(b.len)?[]:[b.len]).sort((a,c)=>a-c).map(m=>`<option value="${m}"${m===b.len?' selected':''}>${m} min</option>`).join('')}</select><span class="dwbat">at</span><input type="time" data-dwc="bt:${k}" value="${hm(b.at)}" aria-label="Break ${k+1} started at"><span class="dwbe${b.ex?' ok':''}">${b.ex?'exact':'≈ rough'}</span><button type="button" data-dw="bd:${k}" aria-label="Remove break ${k+1}">✕</button></div>`
    +(b.near?`<div class="dwbn${b.near.m<0?' bad':''}" role="status">${b.near.m<0?`⚠ With the driving shared out evenly, you pass ${b.near.what} at about <b>${hm(b.near.at)}</b>, ${-b.near.m} min before this break. If it really started by then, it is fine.`:`⏱ Close to a limit: with the driving shared out evenly, you reach ${b.near.what} at about <b>${hm(b.near.at)}</b>, only ${b.near.m} min after this break starts.`} If this time is rough, check your tacho for the exact time. <button type="button" class="fchip" data-dw="bx1:${k}">✓ This time is exact</button></div>`:'')
   :`<div class="dwbk ro"><span>${b.len} min</span><span>about ${hm(b.at)}–${hm(b.at+b.len*M)}</span></div>`;
  return `<div class="dwy"><div class="dwyh"><b>Your day</b><span>${tkF(V.sp)}, ${hm(from)} to ${R.live&&!R.fin?'now':hm(to)}</span></div>
  ${V.log?'<div class="note dwyl">From your log. Change anything and the day is built again from these amounts.</div>':''}
  ${R.dr||R.mm||V.log&&V.D?`<div class="frow dwyr"><span class="frl">${R.dr||!R.mm?'🚛 Driving':'👥 On the road'}${!R.wk&&!V.log?'<small>the rest</small>':''}</span>${R.wk||V.log?st1('dv',V.D||0,maxD,'Driving'):`<b class="dwyv">${tkF(V.D||0)}</b>`}</div>`:''}
  ${R.pa||V.log&&V.P?`<div class="frow dwyr"><span class="frl">◪ ${R.mm?'Passenger (POA)':'POA'}</span>${st1('pv',V.P||0,maxP,'POA')}</div>`:''}
  ${R.wk||V.log&&V.W?`<div class="frow dwyr"><span class="frl">⚒ Other work<small>${V.log?'':'the rest'}</small></span><b class="dwyv">${tkF(V.W||0)}</b></div>`:''}
  ${R.br||V.log&&V.B.length?`<div class="dwyb"><div class="frow dwyr"><span class="frl">🛏 Breaks${ex?'':'<small>where the rules need them</small>'}</span><b class="dwyv">${V.B.length?tkF(V.B.reduce((q,b)=>q+b.len,0)):'None'}</b></div>${V.B.map(brow).join('')}<button type="button" class="fchip dwadd" data-dw="bn">+ Add a break${ex?'':', with a time'}</button></div>`:''}
  ${!V.log&&(R.dr||R.mm||R.nd||R.runs.length>1)?(R.runs.length>1?R.runs.map((r,i)=>(i?`<div class="dwsep"><span>${R.sep[i-1]==='v'?'🔄 Then a vehicle swap':'📥 Then a reload'}</span><span class="dwmv"><button type="button" data-dw="rx:${i-1}" aria-label="Remove this ${R.sep[i-1]==='v'?'vehicle swap':'reload'}">✕</button></span></div>`:'')+`<div class="frow dwyr"><span class="frl">📦 Drops${i?' after it':''}</span><span class="fst"><button type="button" data-dw="rn:${i}:-1" aria-label="One fewer drop">−</button><b class="dwyn">${r.n}</b><button type="button" data-dw="rn:${i}:1" aria-label="One more drop">+</button></span></div>`).join('')
   :`<div class="frow dwyr"><span class="frl">📦 Drops</span><span class="fst"><button type="button" data-dw="rl:-1" aria-label="One fewer drop">−</button><b class="dwyn">${R.nd}</b><button type="button" data-dw="rl:1" aria-label="One more drop">+</button></span></div>`)
   +(R.runs.length<6?`<div class="fchips fsm dwra"><button type="button" class="fchip" data-dw="ra:l">+ Reload</button><button type="button" class="fchip" data-dw="ra:v">+ Vehicle swap</button></div>`:''):''}
  ${V.over?`<div class="note bad" role="alert" style="margin-top:8px">That is ${tkF(V.over)} more than ${hm(from)} to ${R.live&&!R.fin?'now':hm(to)}. Take some off, or move the finish.</div>`:`<div class="tkb dwbar" aria-hidden="true">${seg.map(x=>`<i class="k-${x.t}" style="flex:${Math.max(1,Math.round((x.e-x.s)/M))} 0 0"></i>`).join('')}</div><div class="tkt"><span>${hm(from)}</span><span>${R.live&&!R.fin?'now':hm(to)}</span></div>
  ${bad.length?`<div class="dwrl bad" role="alert">${bad.map(t=>`<div>${t}</div>`).join('')}</div>`:`<div class="dwrl ok">✓ No rules broken</div>`}${inf.map(t=>`<div class="note">${t}</div>`).join('')}`}
  </div>`};
 const page1=()=>{/* the first time: the times from that day's own shift, else your last one */if(!R.pf0){R.pf0=1;if(!Q&&!R.live&&!(pre&&pre.s)){const q=dayTimes(R.day);if(q[0]){R.sv=q[0];R.ev=q[1]||addHm(q[0],12*60);R.evA=!q[1]}if(q[2]&&!R.pdr)R.pdr=q[2].dr||0;oSet(q[3])}if(pre&&pre.o1){R.o0=pre.o0;R.o1=pre.o1}}
  const days=[0,1,2].map(k=>sod(td-k*864e5)),V=Q?null:prev();
  mo(Q?quickHtml():`<h3>${pre&&pre.title||(pre&&pre.oid?'What Did You Do?':'Fill In My Day')}</h3><p>${pre&&pre.lead?pre.lead:pre&&pre.oid?`<b>${esc(pre.name||'')}</b>, planned ${pre.ps||pre.s} to ${pre.pe||pre.e}. Set when you really started and finished.`:'Set the times and what you did, roughly. Driving starts at your usual, the breaks go where the rules need them, and the rest is other work.'}</p>
  ${run?`<div class="fchips"><button type="button" class="fchip${R.live?' on':''}" data-dw="l:1">This shift (still going)</button><button type="button" class="fchip${R.live?'':' on'}" data-dw="l:0">An earlier shift</button></div>`:''}
  ${R.live?`<div style="margin-top:10px">${time1('dws',R.sv,'Your shift started at')}</div><div class="fsub">Have you finished?</div><div class="fchips"><button type="button" class="fchip${R.fin?' on':''}" data-dw="f:1">Yes, I finished at…</button><button type="button" class="fchip${R.fin?'':' on'}" data-dw="f:0">No, still working</button></div>${R.fin?`<div style="margin-top:8px">${time1('dwe',R.ev,'You finished at')}</div>${fq()}<p class="note">Your shift ends at that time and your daily rest counts from then. Anything logged after it is replaced.</p>`:`<p class="note">It fills in up to now (${hm(n0)}). What you are doing now carries on afterwards.</p>`}`
   :`${pre&&(pre.oid||pre.fix)?`<p><b>${new Date(R.day).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</b></p>`:`<div style="margin-top:8px">${dayGrid(days,R.day,d=>`data-dw="d:${d}"`,'dwd')}</div>`}<div style="margin-top:10px">${timePair('dws',R.sv,'dwe',R.ev)}</div>${fq()}`}
  <div class="fsub" style="margin-top:12px">What did you do?</div>${tgl()}
  ${p1day(V)}
  ${R.gq?gapBox():''}
  <div class="note bad" id="dwerr"></div><button class="tg big fpri" data-k="ok"${V&&V.over?' disabled':''}>${V&&(V.bad||V.log&&!R.tt)?'Save as it is':'Save'}</button>${pre&&pre.back?'<button class="tg big" data-k="bk">← Back</button>':''}<button class="tg big" data-k="no">Cancel</button><button type="button" class="flink" data-k="dd">Set each drive and drop ›</button>`);
  const keep=()=>{const a=$('dws'),b=$('dwe');if(a)R.sv=a.value;if(b&&b.value!==R.ev){R.ev=b.value;R.evA=false}
   /* a finish nobody has set yet follows the start, 12 hours on */if(R.sv&&(!R.ev||R.evA)&&!(R.live&&!R.fin)){R.ev=addHm(R.sv,12*60);R.evA=true}};if($('dwd'))$('dwd').onchange=e=>{keep();if(e.target.value){setDay(pdt(e.target.value));page1()}};
  ['dws','dwe'].forEach(id=>{if($(id))$(id).onchange=()=>{keep();keepSc(page1)}});
  mcb={no:opt&&opt.cancel||moX,bk:pre&&pre.back,rv:()=>{R.rv=true;go()},dd:()=>{R.rv=true;go()},ok:()=>{if(!Q)R.rv=false;go()}};
  const go=()=>{keep();const er=m=>{$('dwerr').textContent=m},n=Date.now();if(Q)R.tt=true;if(!R.sv||((!R.live||R.fin)&&!R.ev)){er(R.live&&!R.fin?'Enter when your shift started.':'Enter when it started and finished.');return}
   if(R.live){to=n;from=nearT(R.sv,n);if(from>=n)from-=864e5;if(n-from>21*H&&!R.fin){er('That is over 21 hours ago. Check the time.');return}
    if(R.fin){to=plAt(sod(from),R.ev);if(to<=from)to=plAt(nxd(sod(from)),R.ev);if(to>n){er('That is later than now. If you are still working, pick No, still working.');return}if(to-from>21*H){er('That is over 21 hours. Check the times.');return}}}
   else{from=plAt(R.day,R.sv);to=plAt(R.day,R.ev);if(to<=from)to=plAt(nxd(R.day),R.ev);if(to>n){er(run?'That finishes after now. If you are still on this shift, pick This shift (still going).':'That finishes after now. If you are still working, start your shift on the Today screen first.');return}if(to-from>21*H){er('That is over 21 hours. Check the times.');return}}
   if(to-from<(Q?10:30)*M){er(Q?'That is under 10 minutes, so there is nothing to fill in yet.':'That is under 30 minutes. Check the times.');return}
   /* a time that runs into the shift still going in the app finishes that shift, so the two never overlap */
   if(!R.live&&actOn&&to>st.active){R.live=true;R.fin=true;R.ov=1}
   /* every amount given (and some were): do they fill the shift? */
   const cats=[['tD',R.dr||R.mm],['tW',R.wk],['tP',R.pa],['tB',R.br]].filter(c=>c[1]);
   if(R.tt&&cats.length&&cats.every(c=>R[c[0]]!==null)){const K=cats.reduce((q,c)=>q+R[c[0]],0),g=Math.round(T()-K);if(Math.abs(g)>=5){R.gq={g,K,rv:R.rv};page1();return}}R.gq=null;
   /* the time to replace on saving: what you asked for here, widened by any change on the next page */R.c0=from;R.c1=to;const f0=from;R.log=!R.tt&&fromLog();if(!R.log){from=f0;if(!R.tt&&!R.dr&&!R.mm){R.runs=[{n:0}];R.sep=[];syncR()}if(!Q)setDef(T());R.Bdef=!splitB();R.B=splitB()||wantB();R.btUse=!Q&&R.br&&R.bl.length>0;
    if(!Q){const Bt=R.B.reduce((q,x)=>q+x,0),P=R.pa?R.tP||0:0,D=R.dr||R.mm?R.tD||0:0;if(D+P+Bt>T()+0.5){er('That adds up to more than the time from start to finish. Take some off, or move the finish.');return}}mkLegs()}
   if(!R.rv){const E=build();if(E){/* saved knowing it breaks a rule: the check that asks about it afterwards does not ask again */const bad=!Q&&tkRules(E).probs>0;dwSave(E);if(bad)tkAck(from,to);return}}page2()};
  /* Fix it: straight to each drive and drop, at the part that breaks the rule (never a save as it is) */if(dwGo&&!R.go1){R.go1=true;R.focus=dwGo.at;dwGo=null;setTimeout(()=>{if(!$('mo').hidden&&mcb.dd)mcb.dd()},0)}
  dwEv=e=>{const b=e.target.closest('[data-dw]');const[k,a,v,w]=b.dataset.dw.split(':');keep();
   if(k==='dv'){seed();R.tD=Math.max(0,(R.tD||0)+ +a);R.tDu=true}else if(k==='pv'){seed();R.tP=Math.max(0,(R.tP||0)+ +a);if(!R.pa)R.pa=true}
   else if(k==='bn'){/* one more break: your list at the times shown, then a new one in the longest stretch without a break (rough) */seedB();R.br=true;const V=prev(),E=V&&V.E||[];let g=null,c=from;E.slice().sort((x,y)=>x.s-y.s).concat([{s:to,e:to,t:'r'}]).forEach(x=>{if(x.t==='r'){if(!g||x.s-c>g.e-g.s)g={s:c,e:x.s};c=x.e}});
    const tot=R.bl.reduce((q,x)=>q+x,0),len=tot===15?30:tot>=45?15:tot>=30?15:45,at=g?Math.round((g.s+(g.e-g.s)/2-len*M/2)/(5*M))*5*M:from+3*H;R.bl.push(len);R.bt.push(hm(at));R.bx.push(0);sortB()}
   else if(k==='bd'){seedB();const i=+a;R.bl.splice(i,1);R.bt.splice(i,1);R.bx.splice(i,1);R.tB=R.bl.length?sumBl():null;if(!R.bl.length)R.br=false}
   else if(k==='bx1'){R.bx[+a]=1}
   else if(k==='rl'){seed();const r=R.runs[R.runs.length-1];r.n=Math.max(0,Math.min(20,r.n+ +a));syncR()}
   else if(k==='l')R.live=a==='1';else if(k==='f')R.fin=a==='1';else if(k==='d')setDay(+a);else if(k==='y'){if(!Q)seed();R[a]=v==='1';if(a==='pa'&&R.pa&&R.tP==null)R.tP=60;R.gq=null}
   else if(k==='a'){/* the first tap starts from a usual amount; going below none goes back to not sure */R[a]=v==='x'?null:R[a]===null?(+v<0?null:+w):R[a]===0&&+v<0?null:Math.max(0,Math.min(20*60,R[a]+ +v));R.tt=true;R.gq=null}
   else if(k==='e'){R[a]=Math.max(0,Math.min(a==='nd'?20:4,R[a]+ +v));R.tt=true}
   else if(k==='el'){R.ev=addHm(R.sv,+a);R.evA=false}else if(k==='eo'){R.ev=addHm(pre.pe||pre.e,+a);R.evA=false}
   else if(k==='rn'){if(!Q)seed();const r=R.runs[+a];r.n=Math.max(R.runs.length>1?0:0,Math.min(20,r.n+ +v));syncR();R.tt=true}
   else if(k==='ra'){/* a swap or reload is not a drop: the run after it starts empty, add its drops there */if(!Q)seed();if(R.runs.length<6){R.sep.push(a);R.runs.push({n:0});syncR();R.tt=true}}
   else if(k==='rx'){if(!Q)seed();const i=+a;R.runs[i].n+=R.runs[i+1].n;R.runs.splice(i+1,1);R.sep.splice(i,1);syncR();R.tt=true}
   else if(k==='rs'){R.sep[+a]=R.sep[+a]==='v'?'l':'v';syncR();R.tt=true}
   else if(k==='ck'){R.chk=+a;st.vchk=R.chk;R.tt=true}
   else if(k==='lh'){R.lh=a;R.tt=true}else if(k==='bl'){const bl=R.bl;if(a==='+')bl.push(+v);else if(a==='x')bl.splice(+v,1);else if(a==='m')bl[+v]=Math.max(5,Math.min(180,bl[+v]+ +w));else if(a==='p')R.bl=v.split('+').map(Number);R.tB=R.bl.length?sumBl():null;R.tt=true;R.gq=null}
   else if(k==='g2'){const sp=span();if(sp!==null){const left=Math.round(sp-cats1().reduce((q,c)=>q+(R[c[0]]||0),0));if(left>0){if(a==='tB'){R.bl.push(left);R.tB=sumBl()}else R[a]=(R[a]||0)+left;R.tt=true;R.gq=null}}}
   else if(k==='b1'){R.tB=a==='n'?null:+a;R.tt=true;R.gq=null}else if(k==='bh'){R.bh=a;R.tt=true}
   else if(k==='g'&&R.gq){const g=R.gq.g;if(a==='F'){R.ev=hm(from+R.gq.K*M)}else if(a==='S'){const cs=[['tD',R.dr||R.mm],['tW',R.wk],['tP',R.pa],['tB',R.br]].filter(c=>c[1]&&R[c[0]]),K=cs.reduce((q,c)=>q+R[c[0]],0);let left=g;cs.forEach((c,i)=>{const add=i===cs.length-1?left:Math.round(g*R[c[0]]/K/5)*5;R[c[0]]+=add;left-=add})}
    else{if(a==='tP'&&!R.pa){R.pa=true;R.tP=0}if(a==='tB'&&!R.br){R.br=true;R.tB=0}R[a]=(R[a]||0)+g}
    /* the breaks list follows the break total */if(R.br&&R.tB){if(!R.bl.length)R.bl=[R.tB];else{const d=R.tB-sumBl();if(d)R.bl[R.bl.length-1]=Math.max(5,R.bl[R.bl.length-1]+d)}R.tB=sumBl()}/* then on as you asked: saved, or each drive and drop */const rv=R.gq.rv;R.gq=null;page1();if(rv&&mcb.dd)mcb.dd();else mcb.ok();return}
   /* redraw where you are, not back at the top */keepSc(page1)};
  dwCh=b=>{const[k,a]=b.dataset.dwc.split(':'),v=b.value;keep();
   if(k==='dv'){seed();R.tD=+v;R.tDu=true}else if(k==='pv'){seed();R.tP=+v}
   else if(k==='bl'){seedB();R.bl[+a]=+v;R.tB=sumBl()}
   else if(k==='bt'){if(!v)return;seedB();R.bt[+a]=v;R.bx[+a]=0;sortB()}
   keepSc(page1)}};
 const stp=(i,f,m,lab)=>`<span class="dws"><button type="button" data-dw="m:${i}:${f}:-15" aria-label="15 minutes less">−15</button><button type="button" data-dw="m:${i}:${f}:-5" aria-label="5 minutes less">−5</button><b aria-label="${esc(lab)}">${tkF(m)}</b><button type="button" data-dw="m:${i}:${f}:5" aria-label="5 minutes more">+5</button><button type="button" data-dw="m:${i}:${f}:15" aria-label="15 minutes more">+15</button></span>`;
 /* totals by kind, as the parts stand now */
 const legsOf=c=>c==='d'?R.L.filter(x=>x.k==='d'):R.L.filter(x=>x.k!=='d'),fOf=c=>c==='p'?'w':'m',totOf=c=>legsOf(c).reduce((q,x)=>q+(x[fOf(c)]||0),0)+(c==='d'?R.L.reduce((q,x)=>q+(x.k!=='d'&&x.dv||0),0):0);
 /* change one kind by d minutes, shared over its parts in proportion (or the drops, or the start, when it has none yet); returns what was applied */
 const addTo=(c,d)=>{const f=fOf(c);let L=legsOf(c).filter(x=>!(x.lk&&x.lk[f])&&(d>0||x[f]>0));if(d>0&&!L.some(x=>x[f]>0)){const xs=R.L.filter(x=>!(x.lk&&x.lk[f])&&(c==='d'?x.k==='d':x.k==='x'));L=xs.length?xs:legsOf(c).filter(x=>!(x.lk&&x.lk[f]))}if(!L.length)return 0;
  const tot=L.reduce((q,x)=>q+(x[f]||0),0)||L.length;let left=d;L.forEach((x,j)=>{const want=j===L.length-1?left:Math.round(d*((x[f]||0)||(tot===L.length?1:0))/tot);const nv=Math.max(0,(x[f]||0)+want);left-=nv-(x[f]||0);x[f]=nv});return d-left};
 /* a step in one kind is matched in another (other work first), so the shift still adds up */
 const swapT=(c,d)=>{const got=addTo(c,d);let need=-got;for(const o of (c==='w'?['p','d']:c==='p'?['w','d']:['w','p'])){if(!need)break;need-=addTo(o,need)}};
 const totBar=()=>`<div class="dwt">${[['d',R.dr?'🚛 Driving':'🚛 On road'],['w','⚒ Work'],['p','◪ POA']].map(([c,t])=>`<span class="dwcc"><span><small>${t}</small><b>${tkF(totOf(c))}</b></span><span class="dws"><button type="button" data-dw="tt:${c}:-15" aria-label="15 minutes less">−</button><button type="button" data-dw="tt:${c}:15" aria-label="15 minutes more">+</button></span></span>`).join('')}<p class="note" style="margin:0;flex-basis:100%">Change one and the others move to match. Parts you set stay put.</p></div>`;
 const page2=()=>{const tm=times(),B=R.B||[],P=autoPos(),u=used(),left=T()-u,E=left>-0.5?build():null,J=E?tkJudge(E,from,to,R.live&&!R.fin):null;
  const ico={s:'⚒',d:'🚛',x:'📦',e:'⚒',v:'🔄',l:'📥'},asN={d:'I drove',c:'My co-driver drove',p:'I was a passenger (POA)'};
  /* you drove, or you did not: then with two drivers your co-driver drove, else you were a passenger (both are POA for you) */const opts=['d',R.mm?'c':'p'];
  /* a break you moved that now leaves the driving or work uncovered: red, why, and where it would cover it */
  const RR=E?tkRules(E):null,bad1=RR?RR.N.find(q=>q&&q.k==='bad'):null,wrong={};
  /* where each limit was passed: the part of the day it happened in (the last part starting at or before that time) */
  const legBad={};if(RR)RR.N.forEach(q=>{if(!q||q.k!=='bad'||!q.at)return;let j=-1;R.L.forEach((x,jj)=>{if(legT(x)>0&&tm[jj]<=q.at)j=jj});if(j>=0&&!legBad[j])legBad[j]=q});
  /* compare with where the rules put every break: each one you moved away from there is marked, and one tap puts them all back, when that clears it */
  let fixAll=false;if(bad1&&Object.keys(R.P).length){const P0=R.P;R.P={};const AP=autoPos(),E2=build();fixAll=!!E2&&!tkRules(E2).N.some(q=>q&&q.k==='bad');R.P=P0;B.forEach((b,k)=>{if(R.P[k]!==undefined&&AP[k]!==P[k])wrong[k]={ap:AP[k]}})}
  const rows=R.L.map((x,i)=>{const bs=B.map((b,k)=>P[k]===i?`<div class="dwb${wrong[k]?' bad':''}"><span>🛏 <b>${Math.round(b)} min break</b> <small>${hm(tm.bk[k])}–${hm(tm.bk[k]+b*M)}</small></span><span class="dwud"><button type="button" data-dw="bp:${k}:-1"${i<=1?' disabled':''} aria-label="Move this break earlier">↑</button><button type="button" data-dw="bp:${k}:1"${i>=R.L.length-1?' disabled':''} aria-label="Move this break later">↓</button></span></div>${wrong[k]?`<div class="dwbh" role="alert">⚠ Not in the right place. ${esc(bad1.t.replace(/^⚠\s*/,''))} It would cover it before ${esc(lbl(wrong[k].ap).toLowerCase())}.${fixAll?` <button type="button" class="tg" data-dw="bfix:all">Put the breaks there</button>`:' Even there it is not enough: it needs a longer break, or another one.'}</div>`:''}`:'').join('');
   const st0=tm[i],en=st0+legT(x)*M,stopW=x.k!=='d';
   const mvb=i>0&&i<R.L.length-1?`<span class="dwud"><button type="button" data-dw="mu:${i}:-1"${i>1?'':' disabled'} aria-label="Move earlier">↑</button><button type="button" data-dw="mu:${i}:1"${i<R.L.length-2?'':' disabled'} aria-label="Move later">↓</button></span>`:'';
   const lb=legBad[i],lbh=lb?`<div class="dwbh" role="alert">${esc(lb.t)}${i>0&&legT(x)>=lb.need?` <button type="button" class="tg" data-dw="addb:${i}:${lb.need}">+ Add a ${lb.need} minute break before this</button>`:''}</div>`:'';
   /* the small extra beside the time: on a drive, riding as a passenger (two drivers: who drove); at a stop, waiting (POA) */
   const two=x.k==='d'&&tc&&(R.mm||x.as==='c'),xtra=x.k==='d'?(tc&&!two?`<button type="button" class="dwmini${x.as==='p'?' on':''}" data-dw="c:${i}:${x.as==='p'?'d':'p'}" aria-pressed="${x.as==='p'}">${x.as==='p'?'✓ ':''}Passenger</button>`:''):stopW&&!x.w?`<button type="button" class="dwmini" data-dw="w:${i}" aria-label="I was kept waiting here (POA)">+ POA</button>`:'';
   const sub=(f,t,v)=>`<div class="dwr"><span class="dwsl">${t}</span>${stp(i,f,v,t)}</div>`,mixed=stopW&&(x.w||x.rb||x.dv);
   return bs+`<div class="dwl dw-${x.k==='v'||x.k==='l'?'x':x.k}${lb?' bad':''}"><div class="dwh"><span>${ico[x.k]} ${esc(lbl(i))}</span><small>${legT(x)?hm(st0)+'–'+hm(en):'none'}</small>${mvb}</div>${x.lk?`<div class="dwlk">✎ Set by you <button type="button" data-dw="ul:${i}">let it change</button></div>`:''}
   ${x.k==='d'||x.m||!(x.w||x.rb||x.dv)?`<div class="dwr">${mixed?'<span class="dwsl">Work</span>':''}${stp(i,'m',x.m,lbl(i))}${xtra}</div>`:''}${x.dv?sub('dv','Driving',x.dv):''}${x.rb?sub('rb','Break',x.rb):''}
   ${two?`<div class="fchips fsm dwas">${opts.concat(opts.indexOf(x.as)<0?[x.as]:[]).map(a=>`<button type="button" class="fchip${x.as===a?' on':''}" data-dw="c:${i}:${a}">${asN[a]}</button>`).join('')}</div>`:''}
   ${stopW&&x.w?sub('w','POA',x.w):''}${lbh}</div>`}).join('');
  mo(`<h3>Your Drops</h3><p>${new Date(from).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'})}, ${hm(from)} to ${R.live&&!R.fin?'now ('+hm(to)+')':hm(to)}: <b>${tkF(T())}</b> to fill. ${R.ov?`This finishes the shift still running in the app, at ${hm(to)}. `:''}${R.log?'It starts from what is already logged in that time. ':''}Set roughly how long each part took.</p>
  ${R.live&&!R.fin?'':`${timePair('dw2s',hm(from),'dw2e',hm(to))}<div class="note bad" id="dw2err" role="alert"></div>`}
  ${totBar()}
  <div class="dwcn">${[['nl','📥','reload',R.nl],['nv','🔄','swap',R.nv],['n','📦','drop',R.nd]].map(([k,ic,t,v])=>`<span class="dwcc"><span>${ic} <b>${v}</b> ${t}${v===1?'':'s'}</span><span class="dws"><button type="button" data-dw="${k}:-1" aria-label="One fewer">−</button><button type="button" data-dw="${k}:1" aria-label="One more">+</button></span></span>`).join('')}</div>
  ${R.nl?`<div class="fchips fsm" style="margin-top:4px"><span class="note" style="align-self:center">At a reload:</span>${RLH.map(([k,t])=>`<button type="button" class="fchip${R.lh===k||(k==='w'&&R.lh==='u')?' on':''}" data-dw="lh:${k}">${t}</button>`).join('')}</div>`:''}
  ${R.log?'<p class="note" style="margin:2px 0 0">Changing the number of drops, swaps or reloads starts the parts again with rough times.</p>':''}
  ${R.br?`<div class="dwbl" style="margin-top:6px"><span class="dwbs">🛏 Breaks:</span>${B.map((b,k)=>`<span class="dwbp"><button type="button" data-dw="bm:${k}:-5" aria-label="5 minutes less">−</button>${Math.round(b)}m<button type="button" data-dw="bm:${k}:5" aria-label="5 minutes more">+</button><button type="button" data-dw="bx:${k}" aria-label="Remove break ${k+1}">✕</button></span>`).join('')}${[15,30,45].map(m=>`<button type="button" class="fchip dwba" data-dw="ba:${m}" aria-label="Add a ${m} minute break">+${m}</button>`).join('')}</div>`:''}
  <div class="dwlist">${rows}</div>
  <div class="fsum">${left<=-0.5?`<span class="bad">That is ${tkF(-left)} more than your ${hm(from)} to ${R.live&&!R.fin?'now':hm(to)}. ${R.live&&!R.fin?'Take some off, or fit it to the time so far.':'Forgot something? Move your finish. Or take some off.'}</span>`:left>=1?`Adds up to ${tkF(u)}. What was the other <b>${tkF(left)}</b>? <span class="fchips fsm" style="display:flex;margin-top:6px">${[['d',R.dr?'Driving':'On the road'],['w','Other work'],['p','POA'],['r','A break']].map(([k,t])=>`<button type="button" class="fchip" data-dw="gf:${k}">${t}</button>`).join('')}</span>If you leave it, it goes on the end as other work.`:`Adds up to your ${tkF(T())}.`}${Math.abs(left)>=1&&!(R.live&&!R.fin)&&from+u*M<=Date.now()&&u<=21*60?` <button type="button" class="tg" data-dw="fe:1" style="margin-left:4px">Finish at ${hm(from+Math.round(u)*M)} instead</button>`:''}${Math.abs(left)>=0.5?' <button type="button" class="tg" data-dw="fit:1" style="margin-left:4px">Fit to my times</button>':''}</div>
  ${E?tkLogView(E,from,to,1):''}
  ${J&&J.pen&&J.pen.length?tkPen(J.pen,Object.keys(legBad).length?`Where it happens is marked in red above. <button type="button" class="tg" data-dw="show:1">Show me</button> Move a break or change the times if that is not right.`:'Move a break or change the times if that is not right.'):''}
  ${J&&J.next?`<div class="note" style="margin-top:8px">${J.next}</div>`:''}
  <p class="note">This is a rough guide built from your answers. Your tacho is the real record: check it against your printout if you can.</p>
  <button class="tg big fpri" data-k="ok"${E?'':' disabled'}>Save my day${J&&J.pen&&J.pen.length?' as it is':''}</button><button class="tg big" data-k="bk">← Back</button><button class="tg big" data-k="no">Cancel</button>`);
  /* change the start or finish here: the parts stay as they are, so a part you forgot can make the day longer */
  const tch=()=>{const a=$('dw2s').value,b=$('dw2e').value,er=m=>{$('dw2err').textContent=m};if(!a||!b)return;const d0=sod(from);let f=plAt(d0,a),t=plAt(d0,b);if(t<=f)t=plAt(nxd(d0),b);
   if(t>Date.now()){er('That finish is later than now.');return}if(t-f>21*H){er('That is over 21 hours. Check the times.');return}if(t-f<30*M){er('That is under 30 minutes.');return}
   from=f;to=t;R.sv=a;R.ev=b;R.c0=Math.min(R.c0,f);R.c1=Math.max(R.c1,t);keepSc(page2)};['dw2s','dw2e'].forEach(id=>{if($(id))$(id).onchange=tch});
  mcb={no:opt&&opt.cancel||moX,bk:page1,ok:()=>{const E2=build();if(E2){dwSave(E2);if(J&&J.pen&&J.pen.length)tkAck(from,to)}}};
  if(R.focus!=null){R.focus=null;setTimeout(()=>{const el=MO.querySelector('.dwl.bad')||MO.querySelector('.fsum'),mb=MO.querySelector('.mb');if(el&&mb)mb.scrollTop+=el.getBoundingClientRect().top-mb.getBoundingClientRect().top-60},0)}
  dwEv=e=>{const b=e.target.closest('[data-dw]');const p=b.dataset.dw.split(':'),k=p[0];/* moving or changing a break here: the times from the first page no longer hold it */if(['b','bm','ba','bx','bp','addb','bfix','gf'].includes(k))R.btUse=false;
   if(k==='m'){/* a part you change keeps your time, and the other kind of time makes room for it so the day still adds up:
     a drive is matched in other work, other work in driving, waiting in other work then driving; anything they cannot take is shown
     below to put somewhere */const x=R.L[+p[1]],f=p[2],o=x[f]||0;x[f]=Math.max(0,Math.min(16*60,o+ +p[3]));const d=x[f]-o;x.lk=Object.assign({},x.lk,{[f]:1});
    if(d){const ord=x.k==='d'||f==='dv'?['w','p']:f==='w'?['w','d']:f==='rb'?['w','p','d']:['d','p'];let need=-d;for(const c of ord){if(!need)break;need-=addTo(c,need)}}}
   else if(k==='ul'){/* let the others adjust this part again */const x=R.L[+p[1]];if(x)delete x.lk}
   else if(k==='w'){R.L[+p[1]].w=15}
   else if(k==='c'){R.L[+p[1]].as=p[2]}
   else if(k==='n'){const r=R.runs[R.runs.length-1],v=Math.max(0,Math.min(20,r.n+ +p[1]));if(v!==r.n||R.log){r.n=v;syncR();R.log=false;if(!R.B)R.Bdef=true;R.B=R.B||wantB();mkLegs()}}
   else if(k==='nv'||k==='nl'){const t=k==='nv'?'v':'l';if(+p[1]>0){if(R.runs.length<6){R.sep.push(t);R.runs.push({n:0})}}else{const i=R.sep.lastIndexOf(t);if(i>=0){R.runs[i].n+=R.runs[i+1].n;R.runs.splice(i+1,1);R.sep.splice(i,1)}}syncR();R.log=false;if(!R.B)R.Bdef=true;R.B=R.B||wantB();mkLegs()}
   else if(k==='lh'){R.lh=p[1];R.log=false;mkLegs()}
   else if(k==='mv'){/* a swap or reload moves past the next stop: the two stops change places, the drives stay */const i=+p[1],j=i+2*(+p[2]);if(R.L[j]&&R.L[j].k!=='d'&&R.L[j].k!=='s'&&R.L[j].k!=='e'){const t=R.L[i];R.L[i]=R.L[j];R.L[j]=t}}
   else if(k==='b'){R.Bdef=false;R.B=p[1].split('+').map(Number);R.P={}}
   else if(k==='bm'){R.Bdef=false;R.B=R.B||[];const q=+p[1],o=R.B[q];R.B[q]=Math.max(5,Math.min(180,R.B[q]+ +p[2]));const d=R.B[q]-o;if(d){let need=-d;for(const c of ['w','p','d']){if(!need)break;need-=addTo(c,need)}}}
   else if(k==='ba'){R.Bdef=false;R.B=(R.B||[]).concat([+p[1]]);R.P={};let need=-(+p[1]);for(const c of ['w','p','d']){if(!need)break;need-=addTo(c,need)}}
   else if(k==='bx'){R.Bdef=false;R.B=R.B||[];const o=R.B[+p[1]]||0;R.B.splice(+p[1],1);R.P={};addTo('w',o)}
   else if(k==='bp'){/* move a break one part earlier or later, past parts with no time; the other breaks stay where they are */const P0=autoPos(),q=+p[1],dir=+p[2];P0.forEach((v,j)=>R.P[j]=v);let j=P0[q];
    do{j+=dir}while(j>1&&j<R.L.length-1&&legT(R.L[dir>0?j-1:j])===0);R.P[q]=Math.max(1,Math.min(R.L.length-1,j))}
   else if(k==='gf'){/* fill what is left: shared over the drives, the drops' work or waiting, or as one more break the rules place */const lf=Math.floor(T()-used());if(lf>0){
    if(p[1]==='r'){R.Bdef=false;R.B=(R.B||[]).concat([lf]);R.P={}}
    else{const D=p[1]==='d'?R.L.filter(x=>x.k==='d'):R.L.filter(x=>x.k==='x').length?R.L.filter(x=>x.k==='x'):R.L.filter(x=>x.k!=='d'),f=p[1]==='p'?'w':'m';let left=lf;D.forEach((x,j)=>{const add=j===D.length-1?left:Math.round(lf/D.length);x[f]=(x[f]||0)+add;left-=add})}}}
   else if(k==='tt'){swapT(p[1],+p[2])}
   else if(k==='mu'){/* move a part earlier or later. A stop moves with the drive that leads to it (drive to it and the stop itself), past the
     drive and stop before or after it; a drive on its own moves one place. The breaks keep their places in the day. */
    const L=R.L,i=+p[1],dir=+p[2],P0=autoPos();(R.B||[]).forEach((b,q)=>R.P[q]=P0[q]);
    const unit=x=>L[x]&&L[x].k!=='d'&&L[x-1]&&L[x-1].k==='d'&&x-1>0?[x-1,x]:[x,x];const [a0,a1]=unit(i);
    if(dir<0){const [b0,b1]=unit(a0-1);if(b0>0&&a0-1>0){const A=L.slice(a0,a1+1),B2=L.slice(b0,b1+1);L.splice(b0,a1-b0+1,...A,...B2)}}
    else{const [b0,b1]=unit(a1+1+(L[a1+1]&&L[a1+1].k==='d'&&L[a1+2]&&L[a1+2].k!=='d'?1:0));if(b1<L.length-1&&a1+1<L.length-1){const A=L.slice(a0,a1+1),B2=L.slice(a1+1,b1+1);L.splice(a0,b1-a0+1,...B2,...A)}}}
   else if(k==='bfix'){R.P={}}
   else if(k==='addb'){R.Bdef=false;/* a break just before this part, taken out of this part so the day still adds up */const j=+p[1],len=+p[2],x=R.L[j],P0=autoPos();(R.B||[]).forEach((b,q)=>R.P[q]=P0[q]);R.B=(R.B||[]).concat([len]);R.P[R.B.length-1]=j;
    let take=len;const f=x.m>=take?'m':(x.w||0)>=take?'w':'m';x[f]=Math.max(0,x[f]-take)}
   else if(k==='show'){const el=MO.querySelector('.dwl.bad'),mb=MO.querySelector('.mb');if(el&&mb){mb.scrollTop+=el.getBoundingClientRect().top-mb.getBoundingClientRect().top-60}return}
   else if(k==='fe'){to=from+Math.round(used())*M;R.ev=hm(to);R.c1=Math.max(R.c1,to)}
   else if(k==='fit'){/* share the difference over the drives and drops (then the depot parts), in proportion, until it adds up */const fk=x=>x.k!=='d'&&!x.m&&x.w?'w':'m';
    for(let pass=0;pass<6;pass++){const lf=T()-used();if(Math.abs(lf)<0.5)break;let D=R.L.filter(x=>(x.k==='d'||x.k==='x')&&(lf>0||x[fk(x)]>0));if(!D.length)D=R.L.filter(x=>lf>0||x[fk(x)]>0);if(!D.length)break;
     const tot=D.reduce((q,x)=>q+x[fk(x)],0)||D.length;let rem=lf;D.forEach((x,j)=>{const f=fk(x),ch=j===D.length-1?rem:Math.round(lf*(tot===D.length&&!x[f]?1:x[f])/tot);const nm=Math.max(0,x[f]+ch);rem-=nm-x[f];x[f]=nm})}}
   keepSc(page2)}};
 page1()}
document.addEventListener('click',e=>{const f=e.target.closest('[data-rfx]');if(f&&typeof tkFill==='function'){const[d,at]=f.dataset.rfx.split(':');dwGo={day:+d,at:+at};moX();tkFill(null,+d,()=>{moX();if(typeof dayPage==='function')dayPage()});return}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-dw]');if(dwEv&&b&&!$('mo').hidden&&$('mo').contains(b)){dwTap=b.dataset.dw;try{dwEv(e)}catch(er){moStuck(er)}}});let dwTap=null;
let dwCh=null;document.addEventListener('change',e=>{const b=e.target.closest&&e.target.closest('[data-dwc]');if(dwCh&&b&&!$('mo').hidden&&$('mo').contains(b)){dwTap=null;try{dwCh(b)}catch(er){moStuck(er)}}});
/* if something goes wrong while a pop-up is open, it must never be left stuck: say so and offer a way out */
function moStuck(er){try{const mb=$('mo').querySelector('.mb');if(!mb||$('mo').hidden||mb.querySelector('.moerr'))return;mb.insertAdjacentHTML('afterbegin','<div class="moerr wn" role="alert" style="margin-bottom:8px">Something went wrong on this screen. <button type="button" class="tg" data-k="no">Close it</button></div>');mcb=Object.assign({},mcb,{no:moX});console.error(er)}catch(e){}}
window.addEventListener('error',e=>{if(!$('mo').hidden)moStuck(e.error||e.message)});

/* The rules on one shift, part by part: what each break covered (the 4h 30m driving clock, the 6 hours of work in a row),
   when riding as co-driver covered a driving break, and where a limit was passed. S: the shift's entries in order (gaps and
   break entries are breaks). Returns the parts (G), a note for each (N: {k: ok, info, bad}) and summary lines. */
function tkRules(S){const L=S.filter(x=>x.e>x.s).slice().sort((a,b)=>a.s-b.s),seg=[];let c=null;
 L.forEach(x=>{if(c!==null&&x.s>c+M/2)seg.push({s:c,e:x.s,t:'r',gap:1});seg.push(x);c=c===null?x.e:Math.max(c,x.e)});
 const G=[];seg.forEach(x=>{const l=G[G.length-1];if(l&&l.t==='r'&&x.t==='r'&&x.s<=l.e+M/2)l.e=Math.max(l.e,x.e);else G.push(Object.assign({},x))});
 while(G.length&&G[0].t==='r')G.shift();while(G.length&&G[G.length-1].t==='r')G.pop();
 let d=0,half=false,rn=0,wk=0,brk=0,drv=0,dW=false,rW=false,night=false,probs=0;const N=G.map(()=>null),sum=[],mm=G.some(x=>x.mm||x.cd),tc0=G.some(x=>x.t==='d');
 const drvBrk=g=>{if(d<=0)return '';if(g>=45*M){d=0;half=false;dW=false;return 'full'}if(half&&g>=30*M){d=0;half=false;dW=false;return 'second'}if(half&&g>=15*M)return 'short2';if(g>=15*M){half=true;return 'first'}return ''};
 let t6=0,t9=0;const work=(x,i,len,isDrv)=>{const r0=rn,w0=wk;rn+=len;wk+=len;if(!t6&&wk>6*H)t6=x.s+(6*H-w0);if(!t9&&wk>9*H)t9=x.s+(9*H-w0);if(!rW&&rn>6*H){rW=true;probs++;N[i]={k:'bad',at:x.s+(6*H-r0),need:15,t:`⚠ Passed 6 hours of work in a row at ${hm(x.s+(6*H-r0))} with no break of 15 minutes or more. A break of at least 15 minutes was needed by ${hm(x.s+(6*H-r0))}.`}}
  if(isDrv){const d0=d;d+=len;drv+=len;if(!dW&&d>270*M){dW=true;probs++;const q0=N[i]&&N[i].k==='bad'?N[i]:null;N[i]={k:'bad',q0,at:x.s+(270*M-d0),need:half?30:45,t:`⚠ Passed 4h 30m of driving at ${hm(x.s+(270*M-d0))} without a full break. ${half?`You had the first 15 of a split, so a 30 minute break was needed by ${hm(x.s+(270*M-d0))}.`:`A 45 minute break was needed by ${hm(x.s+(270*M-d0))}, or a 15 earlier and a 30 by then.`}`}}if(N[i]&&N[i].q0){const q=N[i].q0;N[i].t=q.t+' '+N[i].t;N[i].at=Math.min(q.at,N[i].at);N[i].need=Math.max(q.need,N[i].need);delete N[i].q0}else if(N[i])delete N[i].q0}
  for(let q=sod(x.s);q<x.e;q=nxd(q)){if(x.s<at4(q)&&x.e>q)night=true}};
 G.forEach((x,i)=>{const len=x.e-x.s;
  if(x.t==='r'){if(len<15*M){N[i]={k:'info',t:'Under 15 minutes, so it does not count as a break.'};return}
   const had=rn>0,dv=drvBrk(len),P=[];if(had){rn=0;rW=false;P.push('starts your 6 hours of work again')}brk+=len;
   if(dv==='full')P.push('covers your 45 minute driving break, so 4h 30m starts again');else if(dv==='second')P.push('finishes your split break (15 then 30), so 4h 30m starts again');else if(dv==='first')P.push('is the first part of a split driving break: a 30 later finishes it');else if(dv==='short2')P.push('does not finish your split driving break: after the first 15, the second part has to be 30 minutes or more');
   N[i]=P.length?{k:'ok',t:'✓ This break '+P.join(', and ')+'.'}:{k:'info',t:'A break before any work, so there was nothing for it to cover.'};return}
  if(x.t==='p'&&x.cd){const dv=drvBrk(Math.min(len,45*M));
   N[i]={k:dv?'ok':'info',t:dv==='full'?'👥 ✓ Riding as co-driver: the first 45 minutes is your driving break, so 4h 30m starts again. It is not a working time break.':dv==='second'?'👥 ✓ Riding as co-driver finishes your split driving break, so 4h 30m starts again.':dv==='first'?'👥 ✓ Riding as co-driver for under 45 minutes: it counts as the first part of a split driving break.':dv==='short2'?'👥 Riding as co-driver for under 30 minutes: not long enough to finish your split driving break.':'👥 Riding as co-driver: POA, so it is not working time.'};return}
  if(x.t==='p')return;
  work(x,i,len,x.t==='d');
  if(x.t==='d'&&mm&&!N[i])N[i]={k:'info',t:'👥 While you drive, your co-driver can take their 45 minute driving break riding with you.'}});
 /* the same plain note on every co-driver stretch says nothing new: keep the first */{const seen=new Set();N.forEach((q,i)=>{if(q&&q.k==='info'){if(seen.has(q.t))N[i]=null;else seen.add(q.t)}})}
 const need=wk>9*H?45:wk>6*H?30:0,bm=Math.round(brk/M);
 if(need)sum.push(bm>=need?{k:'ok',t:`✓ Breaks: ${bm} minutes in all, ${need} needed for ${fmt(wk)} of work.`}:(probs++,{k:'bad',t:`⚠ Breaks: only ${bm} minutes in all. ${fmt(wk)} of work needs ${need}: another ${need-bm} minutes of break were needed${need===45&&t9?` by ${hm(t9)}, when you passed 9 hours of work`:t6?` by ${hm(t6)}, when you passed 6 hours of work`:''}.`}));
 else if(wk>0)sum.push({k:'ok',t:`✓ ${fmt(wk)} of work: no total break needed for 6 hours or less.`});
 if(tc0){if(drv>10*H){probs++;sum.push({k:'bad',t:`⚠ ${fmt(drv)} of driving: over the 10 hour daily limit.`})}else if(drv>9*H)sum.push({k:'info',t:`${fmt(drv)} of driving: over 9 hours, so this uses one of your two 10 hour days this week.`})}
 if(night&&wk>10*H){probs++;sum.push({k:'bad',t:`⚠ Night work (00:00 to 04:00) with ${fmt(wk)} of work: over the 10 hour limit, unless a workforce or collective agreement allows more.`})}
 if(!dW&&!rW&&!G.some((x,i)=>N[i]&&N[i].k==='bad'))sum.push({k:'ok',t:`✓ No stretch went over ${tc0?'4h 30m of driving or ':''}6 hours of work in a row.`});
 return{G,N,sum,probs}}
/* The shifts that started on a day, each read by tkRules (entries as saved, plus what is running now) */
function tkDayRules(day){const SS=st.sessions.concat(st.active&&st.act?[{s:st.active,e:Date.now(),t:st.act,cd:st.act==='p'&&st.pcd?1:0,mm:mmOn()?1:0}]:[]).filter(x=>x.e>x.s).sort((a,b)=>a.s-b.s),W=SS.filter(x=>x.t!=='r'),sh=[];
 W.forEach(x=>{const l=sh[sh.length-1];if(l&&x.s-l.e<9*H)l.e=Math.max(l.e,x.e);else sh.push({s:x.s,e:x.e})});
 return sh.filter(z=>z.s>=day&&z.s<nxd(day)).map(z=>({z,R:tkRules(SS.filter(x=>x.s>=z.s&&x.e<=z.e))}))}
/* The rules box: the parts that have something to say, then the summary */
/* fx: how a problem can be fixed from here: {day} opens Fill in my day on that day at the red part, {ed:1} (Edit shift) sets up the break to add */
function tkRulesHtml(R,head,fx){if(!R||!R.G.length)return '';fx=fx||{};
 const fix=q=>q&&q.k==='bad'?(fx.ed&&q.at?`<button type="button" class="tg rfx" data-sk="rfb:${q.at}:${q.need||15}">+ Add the ${q.need||15} minute break here</button>`:fx.day!=null?`<button type="button" class="tg rfx" data-rfx="${fx.day}:${q.at||0}">Fix it</button>`:''):'';
 const rows=R.G.map((x,i)=>R.N[i]?`<div class="rln ${R.N[i].k}"><span class="rlt">${hm(x.s)}–${hm(x.e)} ${TKI[x.t]||''} ${x.t==='p'&&x.cd?'Riding as co-driver':TKN[x.t]||''}</span><span>${R.N[i].t}</span>${fix(R.N[i])}</div>`:'').join('');
 return `<div class="rlx">${head?`<div class="rlh">${head}</div>`:''}${R.sum.map(q=>`<div class="rls ${q.k}">${q.t}${q.k==='bad'&&fx.day!=null?' '+fix({k:'bad'}):''}</div>`).join('')}${rows}</div>`}

/* Starting a break: how long it will be and what comes after, so it carries on by itself if you forget to tap (st.bpl).
   When it is due, the break is logged at that length and what you said comes next starts then; the next time the app is in
   front of you it checks how long the break really was (st.bcf), in case a planned 15 turned into a 45. */
function brkPlanAsk(){if(st.act!=='r'||!st.active||!$('mo').hidden)return;const s=st.active,tc=isTc(),A=st.sessions.filter(x=>x.t!=='r'&&x.e<=s+M).sort((a,b)=>a.e-b.e),lw=A[A.length-1];
 /* a 15 taken earlier: this break is the second part of the split, so 30 finishes it */let sp2=false;if(tc&&typeof brkp==='function'){try{brkp(all());sp2=bp}catch(e){}}
 const own=st.bpl&&st.bpl.s===s;let len=own?st.bpl.len:(sp2?30:null),nx=own?st.bpl.nx:(lw&&lw.e>s-30*M?lw.t:'w');if(nx==='d'&&!tc)nx='x';if(nx==='x'&&tc)nx='d';
 const K=[tc?'d':'x','w','p','e'];
 const draw=()=>{mo(`<h3>Break From ${hm(s)}</h3><p>So TachoGuard can carry on for you if you forget to tap: how long is your break, and what are you doing after it?</p>
  ${sp2?`<div class="note ok" style="margin:4px 0 8px">You had a 15 minute break earlier, so <b>30 minutes</b> finishes your driving break (15 + 30).</div>`:''}<div class="fsub">How long?</div><div class="fchips">${[15,30,45,60].map(m=>`<button type="button" class="fchip${len===m?' on':''}" data-k="l${m}">${m} min<small> until ${hm(s+m*M)}${sp2&&m===30?' · finishes the split':''}</small></button>`).join('')}</div>
  <div class="fsub" style="margin-top:10px">Then</div><div class="fchips">${K.map(k=>`<button type="button" class="fchip${nx===k?' on':''}" data-k="n${k}">${k==='e'?'🏁 End my shift':TKI[k]+' '+TKN[k]}</button>`).join('')}</div>
  ${len?`<div class="note" style="margin-top:8px">At <b>${hm(s+len*M)}</b> ${nx==='e'?`your shift ends, at ${hm(s)} when the break started, and your daily rest counts from then`:`<b>${TKN[nx].toLowerCase()}</b> starts by itself`}. Tap something before then to change it. Next time you open TachoGuard it checks how long the break really was.</div>`:''}
  <button class="tg big fpri" data-k="ok"${len?'':' disabled'}>Save</button><button class="tg big" data-k="no">Not sure, I will tap when I am back</button>`);
  mcb={no:()=>{delete st.bpl;save();moX()},ok:()=>{st.bpl={s,len,nx};save();moX();render();const m=`Break until ${hm(s+len*M)}, then ${nx==='e'?'your shift ends':TKN[nx].toLowerCase()+' carries on by itself'}.`;flash=m;setTimeout(()=>{if(flash===m){flash='';live()}},8000);live()}};
  [15,30,45,60].forEach(m=>mcb['l'+m]=()=>{len=m;draw()});K.forEach(k=>mcb['n'+k]=()=>{nx=k;draw()})};draw()}
function bplTick(){const b=st.bpl;if(!b)return;if(st.act!=='r'||st.active!==b.s){delete st.bpl;save();return}const n=Date.now(),e=b.s+b.len*M;if(n<e)return;delete st.bpl;
 if(b.nx==='e'){st.active=null;st.act=null;st.ad=0;st.as=st.ae=null;st.se=b.s;st.bcf={s:b.s,len:b.len,nx:'e'}}
 else{st.sessions.push({s:b.s,e,t:'r'});let t=b.nx;if(t==='d'&&!isTc())t='x';if(t==='x'&&isTc())t='d';st.active=e;st.act=t;st.pcd=0;st.ad=0;st.as=st.ae=null;if(t==='d'&&!document.hidden&&typeof gpsOn==='function')gpsOn();st.bcf={s:b.s,e,len:b.len,nx:t}}
 st.sessions.sort((a,b)=>a.s-b.s);save();render()}
function bcfAsk(){const c=st.bcf;if(!c||document.hidden||!$('mo').hidden)return;const n=Date.now();if(n-c.s>18*H){delete st.bcf;save();return}
 const fin=m=>{delete st.bcf;save();moX();render();if(m){flash=m;setTimeout(()=>{if(flash===m){flash='';live()}},10000);live()}setTimeout(tkAway,400)};
 if(c.nx==='e'){mo(`<h3>Shift Ended</h3><p>You started a break at <b>${hm(c.s)}</b> and said your shift would end after it, so TachoGuard ended your shift at ${hm(c.s)}. Your daily rest counts from then.</p><button class="tg big fpri" data-k="ok">Yes, that is right</button><button class="tg big" data-k="on">No, I carried on working after the break</button>`);
  mcb={no:()=>fin(),ok:()=>fin(),on:()=>{delete st.bcf;delete st.se;st.active=c.s;st.act='r';save();moX();render();breakLen(c.s)}};return}
 let L=c.len;
 const still=()=>{delete st.bcf;if(st.act==='d'&&typeof gpsOff==='function')gpsOff();st.sessions=st.sessions.filter(x=>!(x.s>=c.s&&x.e<=n+M));st.active=c.s;st.act='r';st.ad=0;st.as=st.ae=null;save();moX();render();brkPlanAsk()};
 const apply=m=>{if(m===c.len){fin();return}const e2=c.s+m*M;if(e2>=n-M){still();return}const br=st.sessions.find(x=>x.t==='r'&&x.s===c.s),f=st.sessions.find(x=>x.t!=='r'&&x.s===c.e);
  if(!br||!(st.active===c.e&&st.act!=='r'||f&&e2<f.e)){fin('Other things are logged after that break, so change it with Edit shift on Today.');return}
  const sv=JSON.stringify(st);br.e=e2;if(st.active===c.e&&st.act!=='r')st.active=e2;else f.s=e2;if(typeof fixOv==='function')fixOv();usnap=sv;snap=sv;
  fin(`Break changed to ${m} minutes, ${hm(c.s)}–${hm(e2)}. <button class="tg" data-ua="1" style="margin-left:6px">Undo</button>`)};
 const draw=()=>{mo(`<h3>How Long Was Your Break?</h3><p>Your break started at <b>${hm(c.s)}</b> and you planned <b>${c.len} minutes</b>, so at ${hm(c.e)} TachoGuard carried on with <b>${TKN[c.nx].toLowerCase()}</b>. Was it that long?</p>
  <div class="fchips">${[15,20,30,45,60].filter(m=>c.s+m*M<n).map(m=>`<button type="button" class="fchip${L===m?' on':''}" data-k="l${m}">${m} min<small> to ${hm(c.s+m*M)}</small></button>`).join('')}</div>
  <div class="tr" style="margin-top:8px"><label>Or it ended at<input type="time" id="bcfe"></label><button class="tg" data-k="at">Use time</button></div><div class="note bad" id="bcferr"></div>
  <button class="tg big fpri" data-k="ok">${L===c.len?`Yes, ${c.len} minutes`:`Save: ${L} minutes, ${hm(c.s)}–${hm(c.s+L*M)}`}</button><button class="tg big" data-k="still">I am still on my break</button>`);
  mcb={no:()=>fin(),ok:()=>apply(L),still,at:()=>{const v=$('bcfe').value;if(!v){$('bcferr').textContent='Enter when it ended.';return}const t=nearT(v,n);if(t<=c.s+M||t>n){$('bcferr').textContent='Pick a time after '+hm(c.s)+' and not in the future.';return}apply(Math.round((t-c.s)/M))}};
  [15,20,30,45,60].forEach(m=>mcb['l'+m]=()=>{L=m;draw()})};draw()}
setTimeout(()=>{try{bplTick();bcfAsk()}catch(e){}},1000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')setTimeout(()=>{try{bplTick();bcfAsk()}catch(e){}},200)});
setInterval(()=>{try{bplTick();if(!document.hidden)bcfAsk()}catch(e){}},20000);

/* Over the limits: it can always be saved as it really happened, with what it could mean spelled out (list from audRules: [what, penalty]) */
function tkPen(L,extra){return `<div class="wn tkpen"><b>⚠ Possible infringement${L.length>1?'s':''}</b><p>You can still save it like this: if it is what really happened, an honest record is always better than a wrong one. But if it is true, it could mean:</p>${L.map(r=>`<div class="tkpi"><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>`).join('')}<p>${extra?extra+' ':''}If something out of your control caused it (a road closure, an accident, a breakdown), write down why on the back of your tacho printout and tell your transport manager. Going over to reach a safe place to stop is allowed, as long as the reason is written down.</p></div>`}
/* saved as it is, knowing: the after-save break check does not ask again about that stretch */
function tkAck(from,to){if(typeof longFind!=='function')return;for(let i=0;i<20;i++){const r=longFind();if(!r||r.x.s<from-M||r.x.s>to+M)break;r.x.bq=1;delete r.x.chk}save()}
