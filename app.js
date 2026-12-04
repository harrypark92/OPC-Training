const stages=[
{code:'BLN',name:'Boolean Layer Generation',short:'레이어 논리 연산',desc:'Drawn A·B·C·D·E, 다섯 개의 설계 레이어를 조합합니다. AND, OR, NOT과 같은 Boolean 연산으로 이후 공정에 필요한 새로운 레이어를 만듭니다.',input:'Drawn A · B · C · D · E',output:'Derived layer',legend:[['#96b9d0','Drawn layers'],['#b8d68b','Boolean result']]},
{code:'TDLO',name:'Target Definition & Layout Operation',short:'ADI 타겟 생성',desc:'레이어별 sizing·bias 규칙을 표로 정의하고 GDS 형상에 적용해 ADI target을 만듭니다. 원하는 현상 후 패턴을 정의하는 단계입니다.',input:'Derived GDS + bias table',output:'ADI target',legend:[['#96b9d0','Original GDS'],['#b8d68b','ADI target']]},
{code:'OPC',name:'Optical Proximity Correction',short:'광학 근접 효과 보정',desc:'타겟 경계를 나누고(dissection), 인쇄 형상을 simulation합니다. EPE를 확인해 mask edge를 보정하고 simulation부터 반복합니다. 필요에 따라 SRAF를 추가합니다.',input:'ADI target + process model',output:'OPC-corrected mask',legend:[['#91adcc','ADI target'],['#bdd78e','OPC mask'],['#e4ab70','Simulated contour']]},
{code:'ORC',name:'Optical Rule Check',short:'인쇄 결과 검증',desc:'OPC가 적용된 레이아웃을 바탕으로 인쇄 결과를 검증합니다. Pinch, neck, missing pattern, SRAF print처럼 의도와 다른 형상을 찾아냅니다.',input:'OPC layout + process model',output:'Optical violation report',legend:[['#adc98c','OPC layout'],['#e9a775','Print contour'],['#f17d6a','Violation']]},
{code:'MRC',name:'Mask Rule Check',short:'마스크 제작 규칙 검증',desc:'마스크 자체가 제작 가능한 형상인지 검사합니다. 최소 width와 space 등 mask 제작 규칙을 확인하고, 위반 위치를 표시합니다.',input:'OPC-corrected mask',output:'Mask rule violation report',legend:[['#adc98c','Mask geometry'],['#f17d6a','Width / space violation']]},
{code:'MDP',name:'Mask Data Preparation',short:'데이터에서 실물 마스크로',desc:'검증을 마친 OPC 데이터를 fracture하고 E-beam writer가 사용할 데이터로 변환합니다. 이어지는 마스크 제작에서는 EUV blank의 resist에 전자빔으로 기록하고, 현상·식각을 거쳐 absorber 패턴을 형성합니다.',input:'Verified OPC layout',output:'E-beam data → EUV mask',legend:[['#bdd78e','Absorber pattern'],['#839f90','EUV mask blank']]}
];
// Shared geometry: every stage consumes the preceding stage's polygon data.
const drawn={
 A:[[95,105,75,255]], B:[[95,285,190,75]],
 C:[[325,115,40,40],[405,105,70,70]],
 D:Array.from({length:5},(_,i)=>[320,220+i*28,310,14]),
 E:[[85,95,530,280]]
};
const recipes=['A','A OR B','(A OR B) OR C','(A OR B OR C) OR D','(A OR B OR C OR D) AND E','DERIVED LAYOUT'];
const colors=['#91b6d5','#b5a0d6','#e7b67a','#8bc9be','#d1b6a0'];
const $=id=>document.getElementById(id),svg=$('layout');
let current=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,time=0,last=0,bias=3;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const fmt=x=>Math.round(x*100)/100;
function rectPoly([x,y,w,h]){return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]}
// Exact Boolean union/intersection on a coordinate grid, then trace the exposed boundary.
function booleanPolygons(count=4,clip=true){
 const rs=['A','B','C','D'].slice(0,count).flatMap(k=>drawn[k]);const all=[...rs,...drawn.E];
 const xs=[...new Set(all.flatMap(r=>[r[0],r[0]+r[2]]))].sort((a,b)=>a-b);
 const ys=[...new Set(all.flatMap(r=>[r[1],r[1]+r[3]]))].sort((a,b)=>a-b);
 const inside=(r,x,y)=>x>r[0]&&x<r[0]+r[2]&&y>r[1]&&y<r[1]+r[3];
 const cells=new Set();for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++){const x=(xs[i]+xs[i+1])/2,y=(ys[j]+ys[j+1])/2;if(rs.some(r=>inside(r,x,y))&&(!clip||drawn.E.some(r=>inside(r,x,y))))cells.add(`${i},${j}`)}
 const edges=new Map(),add=(a,b)=>edges.set(a.join(','),b);
 for(const c of cells){const [i,j]=c.split(',').map(Number),x=xs[i],X=xs[i+1],y=ys[j],Y=ys[j+1];if(!cells.has(`${i},${j-1}`))add([x,y],[X,y]);if(!cells.has(`${i+1},${j}`))add([X,y],[X,Y]);if(!cells.has(`${i},${j+1}`))add([X,Y],[x,Y]);if(!cells.has(`${i-1},${j}`))add([x,Y],[x,y]);}
 const polys=[];while(edges.size){const start=edges.keys().next().value;let key=start,poly=[];do{poly.push(key.split(',').map(Number));const next=edges.get(key);edges.delete(key);key=next.join(',')}while(key!==start);poly=poly.filter((p,i,a)=>{const u=a[(i+a.length-1)%a.length],v=a[(i+1)%a.length];return (p[0]-u[0])*(v[1]-p[1])!==(p[1]-u[1])*(v[0]-p[0])});polys.push(poly)}return polys;
}
const basePolys=booleanPolygons();
function normal(a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);return [dy/l,-dx/l]}
// Parallel polygon offset: move vertices to adjacent offset-edge intersections.
function offsetPolygon(poly,d){return poly.map((p,i)=>{const prev=poly[(i+poly.length-1)%poly.length],next=poly[(i+1)%poly.length],n1=normal(prev,p),n2=normal(p,next);return [p[0]+d*(n1[0]+n2[0]),p[1]+d*(n1[1]+n2[1])]})}
function targetPolys(){return basePolys.map(p=>offsetPolygon(p,bias))}
function dissect(poly){return poly.flatMap((a,i)=>{const b=poly[(i+1)%poly.length],n=normal(a,b),len=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.ceil(len/24);return Array.from({length:count},(_,j)=>({a:[lerp(a[0],b[0],j/count),lerp(a[1],b[1],j/count)],b:[lerp(a[0],b[0],(j+1)/count),lerp(a[1],b[1],(j+1)/count)],n,edge:i,index:j,count}))})}
function movement(s){const end=s.index===0||s.index===s.count-1;return (end?5.5:-1.8)+(s.edge%3-1)*1.2}
function displaced(s,f){const d=movement(s)*f;return {...s,a:[s.a[0]+s.n[0]*d,s.a[1]+s.n[1]*d],b:[s.b[0]+s.n[0]*d,s.b[1]+s.n[1]*d]}}
function corrected(poly,f=1){return dissect(poly).flatMap(s=>{const m=displaced(s,f);return [m.a,m.b]})}
function dpath(poly){return 'M'+poly.map(p=>p.map(fmt).join(',')).join('L')+'Z'}
function path(poly,color,fill='none',extra=''){return `<path d="${dpath(poly)}" stroke="${color}" stroke-width="1.5" fill="${fill}" ${extra}/>`}
function rect(r,color,opacity=.15,extra=''){return path(rectPoly(r),color,color,`fill-opacity="${opacity}" ${extra}`)}
function text(x,y,t,c='#b3c5ae',size=12){return `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-family="monospace">${t}</text>`}
function line(a,b,c,extra=''){return `<line x1="${fmt(a[0])}" y1="${fmt(a[1])}" x2="${fmt(b[0])}" y2="${fmt(b[1])}" stroke="${c}" ${extra}/>`}
function rounded(poly,r=4){let d='';poly.forEach((p,i)=>{const a=poly[(i+poly.length-1)%poly.length],b=poly[(i+1)%poly.length],la=Math.hypot(p[0]-a[0],p[1]-a[1]),lb=Math.hypot(b[0]-p[0],b[1]-p[1]),q=Math.min(r,la/3,lb/3),u=[p[0]+(a[0]-p[0])*q/la,p[1]+(a[1]-p[1])*q/la],v=[p[0]+(b[0]-p[0])*q/lb,p[1]+(b[1]-p[1])*q/lb];d+=(i?'L':'M')+u.map(fmt).join(',')+'Q'+p.map(fmt).join(',')+' '+v.map(fmt).join(',')});return d+'Z'}
const srafs=[[65,120,7,135],[190,108,7,135]];
function correctedDrawing(polys){return polys.map(p=>path(corrected(p),'#bdd78e','#bdd78e22')).join('')+srafs.map(r=>rect(r,'#bdd78e',.25)).join('')}
$('stages').innerHTML=stages.map((s,i)=>`<button data-stage="${i}"><small>STAGE 0${i+1}</small><strong>${s.code}</strong><span class="nav-sub">${s.short}</span></button>`).join('');
$('stages').onclick=e=>{const b=e.target.closest('button');if(b)select(+b.dataset.stage)};
$('prev').onclick=()=>select(current-1);$('next').onclick=()=>select(current+1);
$('theme').onclick=()=>document.body.classList.toggle('dark');
$('play').onclick=()=>{playing=!playing;syncPlay()};
function syncPlay(){document.body.classList.toggle('paused',!playing);$('play').textContent=playing?'일시정지':'재생'}
document.addEventListener('keydown',e=>{if(['INPUT','BUTTON'].includes(e.target.tagName))return;if(e.key==='ArrowRight')select(current+1);if(e.key==='ArrowLeft')select(current-1)});
const durations=[18000,10000,27000,10000,10000,12000];
function select(i){if(i<0||i>5)return;current=i;time=matchMedia('(prefers-reduced-motion: reduce)').matches?durations[i]:0;const s=stages[i];document.querySelectorAll('[data-stage]').forEach((b,j)=>{b.classList.toggle('active',i===j);b.setAttribute('aria-current',i===j?'step':'false')});
 $('kicker').textContent=`STAGE 0${i+1} / 06 · ${s.short}`;$('title').textContent=s.code;$('subtitle').textContent=s.name;$('description').textContent=s.desc;$('input').textContent=s.input;$('output').textContent=s.output;$('prev').disabled=i===0;$('next').disabled=i===5;
 $('viewer-title').textContent=i===5?'SAME LAYOUT · EUV MASK':'SAME LAYOUT · '+s.code;
 $('legend').innerHTML=s.legend.map(([c,t])=>`<span><i style="background:${c}"></i>${t}</span>`).join('');svg.hidden=i===5;$('mask3d').hidden=i!==5;
 let html='';
 if(i===0)html=`<div class="detail-title">ONE LAYOUT · BOOLEAN RECIPE</div><div class="recipe-list">${['A OR B : ㄴ자 합성','OR C : contact 2개 결합','OR D : line/space 5줄 결합','AND E : 공통 영역 추출'].map((t,j)=>`<button data-seek="${(j+1)*3000}">${t}</button>`).join('')}</div><p class="detail-note">색이 다른 drawn 도형을 순서대로 합성합니다. 최종 결과 전체를 TDLO로 전달합니다.</p>`;
 if(i===1)html=`<table><thead><tr><th>Input polygon</th><th>Operation</th><th>Bias</th></tr></thead><tbody><tr><td>BLN result · 전체</td><td>SIZE</td><td id="bias-cell">${bias} nm</td></tr></tbody></table><p class="detail-note">폴리곤 bias <input id="bias" aria-label="폴리곤 sizing bias" type="range" min="-5" max="5" step="1" value="${bias}"> <b id="bias-value">${bias} nm</b><br>음수: 축소 · 0: 원본 · 양수: 확장<br>좌표를 offset하여 폴리곤 면적과 line/space가 함께 바뀝니다. 1 도식 단위 = 1 nm의 예시입니다.</p>`;
 if(i===2)html=`<div class="detail-title">SEGMENT-BASED CORRECTION</div><div class="chips" id="opc-chips">${['Dissection','Simulation','EPE check','Correction'].map((x,j)=>`<button data-seek="${[1500,4500,7500,12500][j]}">${x}</button>`).join('')}</div><p class="detail-note">각 경계를 짧은 segment로 분할한 뒤, EPE에 따라 각 segment를 법선 방향으로 다르게 이동합니다. 이동한 segment 사이를 연결해 mask polygon을 만듭니다.<br>첫 dissection 후 simulation → EPE → correction 반복.</p>`;
 if(i===3)html='<div class="chips"><span>Pinch / Neck</span><span>Missing contact</span><span>SRAF print</span></div><p class="detail-note">동일한 OPC 출력에 결함이 생긴 예시 인쇄 contour를 겹쳐 확인합니다.</p>';
 if(i===4)html='<div class="chips"><span>Minimum width</span><span>Minimum space</span></div><p class="detail-note">같은 OPC mask의 보조 형상 폭과 line/space 간격을 검사합니다. 규칙 위반 표시는 예시입니다.</p>';
 if(i===5)html='<div class="chips" id="mdp-chips"><span>Fracture</span><span>E-beam write</span><span>Develop / Etch</span></div><p class="detail-note">ㄴ자, contact 2개, line/space 5줄을 포함한 동일한 OPC 패턴을 EUV mask 표면으로 전달합니다.</p>';
 $('details').innerHTML=html;$('details').onclick=e=>{const b=e.target.closest('[data-seek]');if(b){time=+b.dataset.seek;playing=false;syncPlay();draw()}};
 if(i===1)$('bias').oninput=e=>{bias=+e.target.value;time=4500;playing=false;syncPlay();$('bias-value').textContent=$('bias-cell').textContent=`${bias>0?'+':''}${bias} nm`;draw()};
 $('scrubber').value=0;draw();
}
// A shared scrubber makes dissection and individual correction frames inspectable.
const controls=document.createElement('div');controls.className='animation-controls';controls.innerHTML='<label for="scrubber">공정 애니메이션</label><input id="scrubber" type="range" min="0" max="1000" value="0" aria-label="공정 애니메이션 진행 위치"><button id="replay">처음부터</button>';
 document.querySelector('.viewer').appendChild(controls);
 $('scrubber').oninput=e=>{time=+e.target.value/1000*durations[current];playing=false;syncPlay();draw()};$('replay').onclick=()=>{time=0;playing=true;syncPlay();draw()};
function draw(){const duration=durations[current],t=Math.min(time,duration),phase=clamp(t/duration);let out='';const targets=targetPolys();
 out+=text(35,38,'LAYOUT 01  /  L + 2 CONTACTS + 5 LINES','#718b78',11);
 if(current===0){const step=Math.min(5,Math.floor(t/3000)),local=clamp((t%3000)/2000);const count=Math.min(4,step+1);const result=booleanPolygons(count,step>=4);
  ['A','B','C','D'].forEach((key,j)=>{if(j>step)return;const alpha=j===step?local:1;out+=`<g opacity="${step>=5?.15:alpha*.55}">`+drawn[key].map(r=>rect(r,colors[j],.2,'stroke-dasharray="4 3"')).join('')+'</g>'});
  if(step>=4)out+=drawn.E.map(r=>rect(r,colors[4],0,'stroke-dasharray="7 5"')).join('');
  if(step>0&&step<4)out+=booleanPolygons(step,false).map(p=>path(p,'#bdd78e','#bdd78e50')).join('');
  out+=`<g opacity="${step<4?local:1}">`+result.map(p=>path(p,'#bdd78e','#bdd78e50')).join('')+'</g>';
  out+=text(95,393,'L PATTERN',colors[0],11)+text(330,197,'CONTACT S / L',colors[2],11)+text(420,393,'LINE / SPACE × 5',colors[3],11);
  out+=text(95,423,recipes[step], '#d5e8b9',14);
  $('frame-label').textContent=`BOOLEAN ${Math.min(step+1,5)} / 5`;
 }
 if(current===1){const progress=clamp(t/4000);const actual=bias*progress;
  basePolys.forEach(p=>{const resized=offsetPolygon(p,actual);out+=path(resized,'#bdd78e','#bdd78e40');out+=path(p,'#91b6d5','none','stroke-dasharray="4 4"');p.forEach((v,j)=>{if(j%2===0&&Math.abs(actual)>.1){out+=line(v,resized[j],'#e9b478')+`<circle cx="${fmt(resized[j][0])}" cy="${fmt(resized[j][1])}" r="2" fill="#e9b478"/>`}})});
  out+=text(95,418,`POLYGON OFFSET ${actual>=0?'+':''}${actual.toFixed(1)} nm`, '#d5e8b9',14);$('frame-label').textContent='BLN OUTPUT → ADI TARGET';
 }
 if(current===2){const initial=t<3000;const cycle=initial?0:Math.min(1,Math.floor((t-3000)/12000));const ct=initial?0:Math.min(12000,t-3000-cycle*12000);const step=initial?0:ct<4000?1:ct<8000?2:3;
  const before=initial?0:cycle===0?0:.65;const after=cycle===0?.65:1;const f=step===3?lerp(before,after,clamp((ct-8000)/3500)):before;
  document.querySelectorAll('#opc-chips button').forEach((b,j)=>b.classList.toggle('selected',j===step));
  targets.forEach((p,pi)=>{out+=path(p,'#91b6d5','none','stroke-dasharray="4 4"');const segs=dissect(p),visible=initial?Math.ceil(segs.length*clamp(t/2200)):segs.length;
   out+=path(corrected(p,f),'#bdd78e','#bdd78e18');
   segs.slice(0,visible).forEach((s,j)=>{const m=displaced(s,f),c=j%2?'#bcd88d':'#81c8bf';out+=line(m.a,m.b,c,'stroke-width="2"');out+=`<circle cx="${fmt(m.a[0])}" cy="${fmt(m.a[1])}" r="2" fill="#e9b478"/>`;
    if(step===3&&j%2===0){const old=displaced(s,before),a=[(old.a[0]+old.b[0])/2,(old.a[1]+old.b[1])/2],b=[(m.a[0]+m.b[0])/2,(m.a[1]+m.b[1])/2];out+=line(a,b,'#ff9179','stroke-width="1.8" marker-end="url(#arrow)"')}
    if(step===2&&j%3===0){const a=[(s.a[0]+s.b[0])/2,(s.a[1]+s.b[1])/2],error=(movement(s)-movement(s)*f)*.8,b=[a[0]-s.n[0]*error,a[1]-s.n[1]*error];out+=line(a,b,'#ff9179','stroke-width="2"');out+=`<circle cx="${fmt(b[0])}" cy="${fmt(b[1])}" r="2" fill="#ff9179"/>`}
   });
   if(step===1||step===2){const remain=1-f,sim=offsetPolygon(p,-1.8*remain);out+=`<path d="${rounded(sim,2+5*remain)}" stroke="#e7b67a" stroke-width="1.6" fill="none"/>`}
  });
  if(!initial&&cycle>=1)out+=srafs.map(r=>rect(r,'#bdd78e',.3)).join('')+text(40,100,'SRAF','#bdd78e',10);
  out+=text(95,418,initial?'DISSECTION · EDGE → SEGMENTS':`ITERATION ${cycle+1} · ${['','SIMULATION','EPE CHECK','SEGMENT MOVEMENT'][step]}`,'#d5e8b9',14);
  out+='<defs><marker id="arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L6 3L0 6" fill="#ff9179"/></marker></defs>';
  $('frame-label').textContent=initial?'DISSECT ONCE':`LOOP ${cycle+1} / 2`;
 }
 if(current===3){out+=correctedDrawing(targets);targets.forEach((p,i)=>{if(i===1)return;out+=`<path d="${rounded(offsetPolygon(p,-1),5)}" stroke="#e7b67a" stroke-width="1.5" fill="none"/>`});
  out+=rect([65,160,7,35],'#e7b67a',.8);[[345,135,'Missing contact',290,85],[470,255,'Pinch / neck',500,190],[68,177,'SRAF print',35,390]].forEach(([x,y,title,tx,ty])=>{out+=`<circle cx="${x}" cy="${y}" r="28" fill="#f17d6a10" stroke="#f17d6a" stroke-dasharray="4 3"/>`+line([x,y],[tx,ty+5],'#f17d6a88')+text(tx,ty,title,'#f17d6a',11)});$('frame-label').textContent='SAME OPC MASK · PRINT CHECK';
 }
 if(current===4){out+=correctedDrawing(targets);out+=line([65,180],[72,180],'#f17d6a','stroke-width="3"')+text(35,95,'SRAF WIDTH','#f17d6a',11)+line([68,100],[68,175],'#f17d6a88');const y1=234+bias,y2=248-bias;out+=line([560,y1],[560,y2],'#f17d6a','stroke-width="3"')+text(515,190,'MIN SPACE','#f17d6a',11)+line([555,195],[560,y1],'#f17d6a88');$('frame-label').textContent='SAME OPC MASK · MASK CHECK';
 }
 if(current===5){const n=Math.min(2,Math.floor(phase*3));document.querySelectorAll('#mdp-chips span').forEach((b,j)=>b.style.background=j===n?'#adc48d44':'transparent');$('mask3d').className='mdp-phase-'+n;document.querySelector('.beam').style.opacity=n===1?'1':'0';const el=document.querySelector('.mask-pattern');el.innerHTML=`<svg viewBox="35 75 590 325" aria-label="동일한 OPC 레이아웃의 EUV 마스크 패턴">${targets.map(p=>path(corrected(p),'#b6d58d','#b6d58d',n===0?'stroke-dasharray="3 2"':'')).join('')}${srafs.map(r=>rect(r,'#b6d58d',1)).join('')}</svg>`;el.style.opacity=n===0?'.6':'1';$('frame-label').textContent=['FRACTURE / DATA','E-BEAM WRITE','DEVELOP / ETCH'][n];}
 svg.innerHTML=out;$('timeline-fill').style.width=phase*100+'%';$('scrubber').value=Math.round(phase*1000);
 if(time>=duration&&playing){playing=false;syncPlay()}
}
function animate(t){if(playing)time+=last?Math.min(t-last,100):0;last=t;if(playing)draw();requestAnimationFrame(animate)}
stages[0].desc='Drawn A와 B를 OR 연산해 ㄴ자 패턴을 만들고, C의 크기가 다른 contact 두 개와 D의 line/space 5줄을 순서대로 결합합니다. 마지막으로 E와 AND 연산한 결과를 다음 공정에 그대로 전달합니다.';
stages[1].desc='BLN에서 합성한 동일한 레이아웃의 폴리곤 좌표를 bias 표에 따라 offset합니다. 양수이면 면적이 확장되고, 음수이면 축소되어 ADI target이 만들어집니다.';
stages[2].desc='TDLO의 ADI target 경계를 작은 segment로 분할합니다. Simulation과 EPE check 결과에 따라 각 segment를 개별 이동해 mask를 보정하고, simulation부터 반복합니다. 보조 패턴 SRAF도 추가합니다.';
syncPlay();select(0);requestAnimationFrame(animate);
