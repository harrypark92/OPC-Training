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
 A:[[80,95,190,285]], B:[[145,75,160,230]],
 C:[[345,60,44,180],[470,60,76,180]], D:[[310,100,270,85]],
 E:[[300,250,350,326]], F:Array.from({length:4},(_,i)=>[285,272+i*76,380,54]),
 G:[[300,200,30,430],[620,200,35,430]], H:[[30,30,660,590]],
 I:[[345,138,44,80]], J:[[440,55,135,49]],
 K:[[65,80,220,315]], L:[[335,75,230,140]]
};
const colors=['#91b6d5','#e89aa9','#ba9ae4','#e6be74','#87c7b6','#e79479','#8cb9e1','#b3d27c','#d29bda','#eac783','#8ec5b9','#9eaee3'];
const $=id=>document.getElementById(id),svg=$('layout');
let current=0,playing=true,time=0,last=0,bias=10,biasFrom=0;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const fmt=x=>Math.round(x*100)/100;
function rectPoly([x,y,w,h]){return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]}
const insideRect=(r,x,y)=>x>r[0]&&x<r[0]+r[2]&&y>r[1]&&y<r[1]+r[3];
const inLayer=(key,x,y)=>drawn[key].some(r=>insideRect(r,x,y));
const booleanSteps=[
 {title:'T1 = A NOT B',note:'넓은 면에서 겹치는 cut 영역을 제거해 ㄴ자 생성',keys:['A','B'],test:(x,y)=>inLayer('A',x,y)&&!inLayer('B',x,y)},
 {title:'T2 = (C AND D) NOT (I OR J)',note:'세로 seed와 window의 교집합에서 cut을 제거해 contact 크기 정의',keys:['C','D','I','J'],test:(x,y)=>inLayer('C',x,y)&&inLayer('D',x,y)&&!(inLayer('I',x,y)||inLayer('J',x,y))},
 {title:'T3 = (E NOT F) NOT G',note:'넓은 slab에서 반복 cut과 end trim을 빼서 line/space 생성',keys:['E','F','G'],test:(x,y)=>inLayer('E',x,y)&&!inLayer('F',x,y)&&!inLayer('G',x,y)},
 {title:'T4 = (T1 AND K) OR (T2 AND L)',note:'각 feature 영역을 교차 검증한 뒤 중간 레이어 생성',keys:['K','L'],test:(x,y)=>(booleanSteps[0].test(x,y)&&inLayer('K',x,y))||(booleanSteps[1].test(x,y)&&inLayer('L',x,y))},
 {title:'RESULT = (T4 OR T3) AND H',note:'공통 field로 clipping한 최종 layout · 다음 공정으로 전달',keys:['H'],test:(x,y)=>(booleanSteps[3].test(x,y)||booleanSteps[2].test(x,y))&&inLayer('H',x,y)}
];
function traceBoolean(test){
 const all=Object.values(drawn).flat(),xs=[...new Set(all.flatMap(r=>[r[0],r[0]+r[2]]))].sort((a,b)=>a-b),ys=[...new Set(all.flatMap(r=>[r[1],r[1]+r[3]]))].sort((a,b)=>a-b);
 const cells=new Set();for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++)if(test((xs[i]+xs[i+1])/2,(ys[j]+ys[j+1])/2))cells.add(`${i},${j}`);
 const edges=new Map(),add=(a,b)=>edges.set(a.join(','),b);
 for(const c of cells){const [i,j]=c.split(',').map(Number),x=xs[i],X=xs[i+1],y=ys[j],Y=ys[j+1];if(!cells.has(`${i},${j-1}`))add([x,y],[X,y]);if(!cells.has(`${i+1},${j}`))add([X,y],[X,Y]);if(!cells.has(`${i},${j+1}`))add([X,Y],[x,Y]);if(!cells.has(`${i-1},${j}`))add([x,Y],[x,y]);}
 const polys=[];while(edges.size){const start=edges.keys().next().value;let key=start,poly=[];do{poly.push(key.split(',').map(Number));const next=edges.get(key);edges.delete(key);if(!next)throw Error('Open Boolean boundary');key=next.join(',')}while(key!==start);poly=poly.filter((p,i,a)=>{const u=a[(i+a.length-1)%a.length],v=a[(i+1)%a.length];return (p[0]-u[0])*(v[1]-p[1])!==(p[1]-u[1])*(v[0]-p[0])});polys.push(poly)}return polys;
}
const booleanResults=booleanSteps.map(s=>traceBoolean(s.test));
const basePolys=booleanResults[4];
function normal(a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);return [dy/l,-dx/l]}
// Parallel polygon offset: move vertices to adjacent offset-edge intersections.
function offsetPolygon(poly,d){return poly.map((p,i)=>{const prev=poly[(i+poly.length-1)%poly.length],next=poly[(i+1)%poly.length],n1=normal(prev,p),n2=normal(p,next);return [p[0]+d*(n1[0]+n2[0]),p[1]+d*(n1[1]+n2[1])]})}
function targetPolys(){return basePolys.map(p=>offsetPolygon(p,bias))}
function dissect(poly){return poly.flatMap((a,i)=>{const b=poly[(i+1)%poly.length],n=normal(a,b),len=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.ceil(len/24);return Array.from({length:count},(_,j)=>({a:[lerp(a[0],b[0],j/count),lerp(a[1],b[1],j/count)],b:[lerp(a[0],b[0],(j+1)/count),lerp(a[1],b[1],(j+1)/count)],n,edge:i,index:j,count}))})}
function movement(s){const end=s.index===0||s.index===s.count-1;return end?8: -1.2}
function displaced(s,f){const d=movement(s)*f;return {...s,a:[s.a[0]+s.n[0]*d,s.a[1]+s.n[1]*d],b:[s.b[0]+s.n[0]*d,s.b[1]+s.n[1]*d]}}
function corrected(poly,f=1){
 const segs=dissect(poly).map(s=>displaced(s,f)),points=[];
 segs.forEach((s,i)=>{const prev=segs[(i+segs.length-1)%segs.length];
  if(prev.n[0]!==s.n[0]||prev.n[1]!==s.n[1])points.push(prev.n[0]===0?[s.a[0],prev.b[1]]:[prev.b[0],s.a[1]]);
  points.push(s.a,s.b);
 });return points;
}
function dpath(poly){return 'M'+poly.map(p=>p.map(fmt).join(',')).join('L')+'Z'}
function path(poly,color,fill='none',extra=''){return `<path d="${dpath(poly)}" stroke="${color}" ${extra.includes('stroke-width=')?'':'stroke-width="1.5"'} fill="${fill}" ${extra}/>`}
function rect(r,color,opacity=.15,extra=''){return path(rectPoly(r),color,color,`fill-opacity="${opacity}" ${extra}`)}
function text(x,y,t,c='#b3c5ae',size=12){return `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-family="monospace">${String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}</text>`}
function line(a,b,c,extra=''){return `<line x1="${fmt(a[0])}" y1="${fmt(a[1])}" x2="${fmt(b[0])}" y2="${fmt(b[1])}" stroke="${c}" ${extra}/>`}
function rounded(poly,r=4){let d='';poly.forEach((p,i)=>{const a=poly[(i+poly.length-1)%poly.length],b=poly[(i+1)%poly.length],la=Math.hypot(p[0]-a[0],p[1]-a[1]),lb=Math.hypot(b[0]-p[0],b[1]-p[1]),q=Math.min(r,la/3,lb/3),u=[p[0]+(a[0]-p[0])*q/la,p[1]+(a[1]-p[1])*q/la],v=[p[0]+(b[0]-p[0])*q/lb,p[1]+(b[1]-p[1])*q/lb];d+=(i?'L':'M')+u.map(fmt).join(',')+'Q'+p.map(fmt).join(',')+' '+v.map(fmt).join(',')});return d+'Z'}
const srafs=[[40,115,7,135],[205,105,7,125]];
function correctedDrawing(polys){return polys.map(p=>path(corrected(p),'#bdd78e','#bdd78e22')).join('')+srafs.map(r=>rect(r,'#bdd78e',.25)).join('')}
$('stages').innerHTML=stages.map((s,i)=>`<button data-stage="${i}"><small>STAGE 0${i+1}</small><strong>${s.code}</strong><span class="nav-sub">${s.short}</span></button>`).join('');
$('stages').onclick=e=>{const b=e.target.closest('button');if(b)select(+b.dataset.stage)};
$('prev').onclick=()=>select(current-1);$('next').onclick=()=>select(current+1);
$('theme').onclick=()=>document.body.classList.toggle('dark');
$('play').onclick=()=>{playing=!playing;syncPlay()};
function syncPlay(){document.body.classList.toggle('paused',!playing);$('play').textContent=playing?'일시정지':'재생'}
document.addEventListener('keydown',e=>{if(['INPUT','BUTTON'].includes(e.target.tagName))return;if(e.key==='ArrowRight')select(current+1);if(e.key==='ArrowLeft')select(current-1)});
const durations=[26000,11000,41000,32000,21000,28000];
function select(i){if(i<0||i>5)return;current=i;time=0;playing=true;last=0;syncPlay();const s=stages[i];document.querySelectorAll('[data-stage]').forEach((b,j)=>{b.classList.toggle('active',i===j);b.setAttribute('aria-current',i===j?'step':'false')});
 $('kicker').textContent=`STAGE 0${i+1} / 06 · ${s.short}`;$('title').textContent=s.code;$('subtitle').textContent=s.name;$('description').textContent=s.desc;$('input').textContent=s.input;$('output').textContent=s.output;$('prev').disabled=i===0;$('next').disabled=i===5;
 $('viewer-title').textContent=i===5?'SAME LAYOUT · EUV MASK':'SAME LAYOUT · '+s.code;
 $('legend').innerHTML=s.legend.map(([c,t])=>`<span><i style="background:${c}"></i>${t}</span>`).join('');svg.hidden=i===5;$('mask3d').hidden=true;svg.hidden=false;
 let html='';
 if(i===0)html=`<div class="detail-title">12 DRAWN LAYERS · BOOLEAN NETWORK</div><div class="recipe-list">${booleanSteps.map((s,j)=>`<button data-seek="${j*5000}">${s.title}</button>`).join('')}</div><p class="detail-note">완성된 도형을 나열하지 않고 큰 면·seed·window·cut 레이어를 AND / OR / NOT 연산해 각 패턴을 추출합니다.</p>`;
 if(i===1)html=`<table><thead><tr><th>Polygon</th><th>Operation</th><th>Bias</th></tr></thead><tbody><tr><td>BLN result · 전체</td><td>SIZE</td><td id="bias-cell">${bias} nm</td></tr></tbody></table><p class="detail-note">폴리곤 bias <input id="bias" aria-label="폴리곤 sizing bias" type="range" min="-8" max="12" step="1" value="${bias}"> <b id="bias-value">${bias} nm</b><br>원본 경계는 파란 점선, offset 결과는 채워진 면으로 표시합니다. 넓어진 간격에서 확장과 축소를 비교하세요.</p><div class="chips"><button data-bias="-8">축소 −8</button><button data-bias="0">원본 0</button><button data-bias="12">확장 +12</button></div>`;
 if(i===2)html=`<div class="detail-title">SEGMENTS → MANHATTAN MASK</div><div class="chips" id="opc-chips">${['Dissection','Aerial image','Threshold','EPE zoom','Correction'].map((x,j)=>`<button data-seek="${[0,4000,8000,11000,16000][j]}">${x}</button>`).join('')}</div><p class="detail-note">분할된 segment가 법선 방향으로 이동하며 Manhattan hammerhead와 serif를 만듭니다. Aerial intensity를 threshold하여 contour를 만들고, 확대창에서 target과 contour control point 사이 EPE를 측정합니다.<br>Heatmap은 설명용 Gaussian 영상 모델입니다.</p>`;
 if(i===3)html=`<div class="detail-title">AERIAL → CONTOUR → VIOLATIONS</div><div class="chips">${['Aerial image','Threshold','Missing','Necking','SRAF print'].map((x,j)=>`<button data-seek="${j*6000}">${x}</button>`).join('')}</div><p class="detail-note">같은 OPC 레이아웃의 예시 인쇄 불량을 하나씩 확대합니다. 결함은 교육용으로 주입한 영상 조건입니다.</p>`;
 if(i===4)html=`<div class="detail-title">MASK GEOMETRY → RULE MEASUREMENT</div><div class="chips">${['Width','Space','Corner / notch'].map((x,j)=>`<button data-seek="${j*6500}">${x}</button>`).join('')}</div><p class="detail-note">검사 영역을 순서대로 이동하고 확대창의 치수선으로 mask 폭·간격·notch를 측정합니다. Rule limit은 예시입니다.</p>`;
 if(i===5)html=`<div class="detail-title">MDP → E-BEAM DATA → MASK EXPOSURE</div><div class="chips" id="mdp-chips">${['MDP / fracture','E-beam data','Mask exposure'].map((x,j)=>`<button data-seek="${[0,6000,10000][j]}">${x}</button>`).join('')}</div><p class="detail-note">접합된 substrate·Mo/Si 50쌍·absorber·resist 블록 위에서 패턴 내부만 전자빔으로 기록합니다. 노광 후 현상·식각을 압축해 음각으로 표현했습니다. 빛나는 빔은 전자빔 경로의 시각적 표현입니다.</p>`;
 $('details').innerHTML=html;$('details').onclick=e=>{const b=e.target.closest('[data-seek]');if(b){time=+b.dataset.seek;playing=true;last=0;syncPlay();draw()}const preset=e.target.closest('[data-bias]');if(preset)setBias(+preset.dataset.bias)};
 if(i===1){biasFrom=0;$('bias').oninput=e=>setBias(+e.target.value);}
 $('scrubber').value=0;draw();
}
// A shared scrubber makes dissection and individual correction frames inspectable.
const controls=document.createElement('div');controls.className='animation-controls';controls.innerHTML='<label for="scrubber">공정 애니메이션</label><input id="scrubber" type="range" min="0" max="1000" value="0" aria-label="공정 애니메이션 진행 위치"><button id="replay" aria-label="다시 재생">다시 보기</button>';
 document.querySelector('.viewer').appendChild(controls);
 $('scrubber').oninput=e=>{time=+e.target.value/1000*durations[current];playing=false;syncPlay();draw()};$('replay').onclick=()=>{time=0;playing=true;syncPlay();draw()};
function setBias(value){biasFrom=0;bias=value;time=0;playing=true;last=0;syncPlay();$('bias').value=value;$('bias-value').textContent=$('bias-cell').textContent=`${value>0?'+':''}${value} nm`;fieldCache.clear();draw()}
// Scalar aerial image from rasterized mask transmission and a separable Gaussian PSF.
// This is an illustrative model, not a calibrated lithography simulator.
const fieldCache=new Map(),FW=180,FH=165,SCALE=4,THRESHOLD=.48;
function gaussian(src,w,h,sigma){const radius=Math.ceil(sigma*3),kernel=Array.from({length:radius*2+1},(_,i)=>Math.exp(-.5*((i-radius)/sigma)**2)),sum=kernel.reduce((a,b)=>a+b);kernel.forEach((v,i)=>kernel[i]=v/sum);const temp=new Float32Array(src.length),dst=new Float32Array(src.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let k=-radius;k<=radius;k++)v+=src[y*w+Math.max(0,Math.min(w-1,x+k))]*kernel[k+radius];temp[y*w+x]=v}for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let k=-radius;k<=radius;k++)v+=temp[Math.max(0,Math.min(h-1,y+k))*w+x]*kernel[k+radius];dst[y*w+x]=v}return dst}
function raster(polys){const data=new Float32Array(FW*FH);for(let y=0;y<FH;y++){const py=(y+.5)*SCALE;for(const poly of polys){const hits=[];poly.forEach((a,i)=>{const b=poly[(i+1)%poly.length];if((a[1]>py)!==(b[1]>py))hits.push(a[0]+(py-a[1])*(b[0]-a[0])/(b[1]-a[1]))});hits.sort((a,b)=>a-b);for(let k=0;k<hits.length;k+=2)for(let x=Math.max(0,Math.ceil(hits[k]/SCALE-.5));x<Math.min(FW,Math.ceil(hits[k+1]/SCALE-.5));x++)data[y*FW+x]=1}}return data}
function isoLines(data,threshold=THRESHOLD){const segments=[];for(let y=0;y<FH-1;y++)for(let x=0;x<FW-1;x++){const points=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]],values=[data[y*FW+x],data[y*FW+x+1],data[(y+1)*FW+x+1],data[(y+1)*FW+x]],cuts=[];for(let i=0;i<4;i++){const j=(i+1)%4;if((values[i]>=threshold)!==(values[j]>=threshold)){const a=clamp((threshold-values[i])/(values[j]-values[i]));cuts.push([lerp(points[i][0],points[j][0],a)*SCALE,lerp(points[i][1],points[j][1],a)*SCALE])}}for(let k=0;k<cuts.length;k+=2)if(cuts[k+1])segments.push([cuts[k],cuts[k+1]])}return segments}
function heatColor(v){return [clamp(1.5-Math.abs(4*v-3))*255,clamp(1.5-Math.abs(4*v-2))*255,clamp(1.5-Math.abs(4*v-1))*255]}
function field(f=0,orc=false){const key=`${bias}/${f}/${orc}`;if(fieldCache.has(key))return fieldCache.get(key);let polys=targetPolys().map(p=>corrected(p,f));if(f>0)polys.push(...srafs.map(rectPoly));let data=gaussian(raster(polys),FW,FH,1.7);
 if(orc){for(let y=0;y<FH;y++)for(let x=0;x<FW;x++){const px=(x+.5)*4,py=(y+.5)*4,i=y*FW+x;
  // Dose loss at small contact, local neck and parasitic SRAF print.
  if(px>315&&px<410&&py>78&&py<175)data[i]*=.28;
  if(px>450&&px<525&&py>322&&py<371)data[i]*=1-.8*Math.exp(-(((px-485)/18)**2));
  if(px>34&&px<55&&py>155&&py<205)data[i]=Math.max(data[i],.8*Math.exp(-(((px-44)/7)**2)));
 }}
 const canvas=document.createElement('canvas');canvas.width=FW;canvas.height=FH;const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(FW,FH),binary=ctx.createImageData(FW,FH);for(let i=0;i<data.length;i++){const c=heatColor(data[i]);for(let j=0;j<3;j++){pixels.data[i*4+j]=c[j];binary.data[i*4+j]=data[i]>=THRESHOLD?[185,215,143][j]:[15,29,52][j]}pixels.data[i*4+3]=255;binary.data[i*4+3]=255}ctx.putImageData(pixels,0,0);const url=canvas.toDataURL();ctx.putImageData(binary,0,0);const binaryUrl=canvas.toDataURL();const segments=isoLines(data);const result={data,url,binaryUrl,segments,d:segments.map(([a,b])=>`M${a.map(fmt).join(',')}L${b.map(fmt).join(',')}`).join('')};fieldCache.set(key,result);return result}
function aerialImage(f,opacity=1,binary=false){return `<image href="${binary?f.binaryUrl:f.url}" x="0" y="0" width="720" height="660" opacity="${opacity}" style="image-rendering:auto"/>`}
function contour(f,opacity=1){return `<path d="${f.d}" stroke="#fff4c0" stroke-width="1.5" vector-effect="non-scaling-stroke" fill="none" opacity="${opacity}"/>`}
function heatLegend(){return `<defs><linearGradient id="heat"><stop stop-color="#001d90"/><stop offset=".25" stop-color="#00bfff"/><stop offset=".5" stop-color="#5aff85"/><stop offset=".75" stop-color="#ffcc00"/><stop offset="1" stop-color="#ac0000"/></linearGradient></defs><rect x="455" y="28" width="210" height="8" rx="3" fill="url(#heat)"/>${text(455,52,'LOW 0', '#c1d0df',10)+text(610,52,'HIGH 1', '#ffd6c0',10)}`}
function measure(a,b,labelText,color='#ff927e'){const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,n=[-dy/len*5,dx/len*5];return line(a,b,color,'stroke-width="2"')+line([a[0]-n[0],a[1]-n[1]],[a[0]+n[0],a[1]+n[1]],color)+line([b[0]-n[0],b[1]-n[1]],[b[0]+n[0],b[1]+n[1]],color)+text((a[0]+b[0])/2+8,(a[1]+b[1])/2-9,labelText,color,3.6)}
function zoomPanel(cx,cy,content,title,progress=1){const r=90,z=3.2,x=570,y=150;return `<defs><clipPath id="zoomClip"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath></defs><circle cx="${cx}" cy="${cy}" r="23" stroke="#f5d99a" fill="none" stroke-width="2"/><path d="M${cx+23},${cy}L${x-r},${y}" stroke="#f5d99a88" stroke-dasharray="4 4"/><circle cx="${x}" cy="${y}" r="${r+3}" fill="#10221e" stroke="#f5d99a" stroke-width="2"/><g clip-path="url(#zoomClip)"><g transform="translate(${x} ${y}) scale(${z}) translate(${-cx} ${-cy})">${content}</g></g>${text(x-85,38,title.split(' · ')[0],'#f5d99a',10)+text(x-85,54,title.split(' · ').slice(1).join(' · '),'#f5d99a',10)}`}
function epeZoom(f,target,progress){const p=target[0],s=dissect(p).find(s=>s.edge===0&&s.index===1)||dissect(p)[0],cp=[p[0][0]+3,p[0][1]];let nearest=null,dist=Infinity;for(const [a,b] of f.segments){const vx=b[0]-a[0],vy=b[1]-a[1],u=clamp(((cp[0]-a[0])*vx+(cp[1]-a[1])*vy)/(vx*vx+vy*vy||1)),q=[a[0]+u*vx,a[1]+u*vy],d=Math.hypot(q[0]-cp[0],q[1]-cp[1]);if(d<dist){dist=d;nearest=q}}const q=nearest||[cp[0],cp[1]+8];const end=[lerp(cp[0],q[0],progress),lerp(cp[1],q[1],progress)];const content=target.map(p=>path(p,'#8cb9ed','none','stroke-dasharray="2 2" stroke-width=".8"')).join('')+contour(f)+`<circle cx="${cp[0]}" cy="${cp[1]}" r="1.8" fill="#8cb9ed"/><circle cx="${q[0]}" cy="${q[1]}" r="1.8" fill="#fff4c0"/>`+measure(cp,end,`${dist.toFixed(1)} nm`);return zoomPanel(cp[0],cp[1],content,'TARGET ↔ CONTOUR · EPE')+text(35,450,'Blue: target control point','#91b6d5',10)+text(35,470,'White: threshold contour','#fff4c0',10)}
function arrow(a,b){return line(a,b,'#ff927e','stroke-width="1.8" marker-end="url(#arrow)"')}
const arrowDef='<defs><marker id="arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L6 3L0 6" fill="#ff927e"/></marker></defs>';
function mapPoly(p,dx,dy){return p.map(([x,y])=>[x+dx,y+dy])}
// Contiguous isometric block. All beam positions are selected from mask-interior samples.
function project([x,y],depth=0){return [(x-360)*.72-(y-280)*.32+360,(x-360)*.15+(y-280)*.30+235+depth]}
function face(points,fill,stroke=fill){return path(points,stroke,fill,'stroke-width=".4"')}
let shotCache=null;
function shotsFor(polys){const key=JSON.stringify(polys);if(shotCache?.key===key)return shotCache.shots;const img=raster(polys),shots=[];for(let y=0;y<FH;y+=2){const row=[];for(let x=0;x<FW;x+=2)if(img[y*FW+x]>.5)row.push([(x+.5)*4,(y+.5)*4]);if(y%4)row.reverse();shots.push(...row)}shotCache={key,shots};return shots}
function renderMDP(t,targets){let out='';const stage=t<6000?0:t<10000?1:2,progress=clamp((t-10000)/17000),polys=[...targets.map(p=>corrected(p)),...srafs.map(rectPoly)],shots=shotsFor(polys),count=Math.floor(progress*shots.length),beamPoint=shots[Math.min(count,shots.length-1)],corners=[[30,30],[690,30],[690,630],[30,630]];
 const sides=(a,b,fill)=>{for(const [i,j] of [[1,2],[2,3]])out+=face([project(corners[i],a),project(corners[j],a),project(corners[j],b),project(corners[i],b)],fill)};
 sides(74,114,'#65798b');
 // 50 Mo/Si pairs = 100 adjoining lamellae, not separated floating planes.
 for(let i=99;i>=0;i--)sides(14+i*.6,14+(i+1)*.6,i%2?'#cfdae5':'#344d64');
 sides(4,14,'#5b575f');sides(0,4,'#8b91a2');
 out+=face(corners.map(p=>project(p)),'#637583','#d0dae1');
 const transform='matrix(.72 .15 -.32 .30 190.4 97)';
 // projection x=.72*x-.32*y+190.4, y=.15*x+.30*y+97
 const allPath=polys.map(dpath).join('');const reveal=shots.slice(0,count).map(([x,y])=>`M${x-5},${y-5}h10v10h-10Z`).join('');
 out+=`<defs><clipPath id="engrave"><path d="${allPath}"/></clipPath><filter id="beamGlow"><feGaussianBlur stdDeviation="3"/></filter></defs><g transform="${transform}">`;
 out+=`<path d="${allPath}" fill="#c5cee3" fill-opacity="${stage===0?.08:.17}" stroke="#a9d3dc" stroke-width="1.3" ${stage<2?'stroke-dasharray="5 4"':''}/>`;
 if(stage===0||stage===1){const limit=Math.floor(clamp(t/5500)*shots.length);out+=`<g clip-path="url(#engrave)" fill="none" stroke="#9ee9d0" stroke-width=".6">${shots.slice(0,limit).map(([x,y])=>`<rect x="${x-4}" y="${y-4}" width="8" height="8"/>`).join('')}</g>`}
 if(stage===2){out+=`<g clip-path="url(#engrave)"><path d="${reveal}" fill="#101c2b"/><path d="${allPath}" transform="translate(0 4)" fill="none" stroke="#091421" stroke-width="4" opacity="${progress}"/><path d="${allPath}" fill="none" stroke="#cad6d9" stroke-width="1" opacity="${progress}"/></g>`}
 out+='</g>';
 if(stage===2&&progress<1&&beamPoint){const hit=project(beamPoint);out+=`<path d="M${hit[0]-65},25 L${hit[0]},${hit[1]}" stroke="#79f2ed" stroke-width="7" opacity=".3" filter="url(#beamGlow)"/><path d="M${hit[0]-65},25 L${hit[0]},${hit[1]}" stroke="#d9ffff" stroke-width="1.8"/><circle cx="${hit[0]}" cy="${hit[1]}" r="3" fill="#e4ffff"/>`+text(hit[0]-90,20,'E-BEAM','#b3f5ef',10)}
 out+=text(33,545,'RESIST / E-BEAM PATTERN','#c3d4df',11)+text(33,565,'ABSORBER · RECESSED PATTERN','#c3d4df',11)+text(390,545,'Mo / Si × 50 PAIRS','#c3d4df',11)+text(390,565,'SUBSTRATE · BONDED STACK','#9db1c1',11);
 out+=text(45,635,['MDP · FRACTURE TO SHOTS','E-BEAM DATA · PATTERN TRANSFER',`MASK EXPOSURE → DEVELOP / ETCH · ${Math.round(progress*100)}%`][stage],'#c6e7d1',12);
 document.querySelectorAll('#mdp-chips button').forEach((b,j)=>b.classList.toggle('selected',j===stage));return out;
}
function draw(){const duration=durations[current],t=Math.min(time,duration),phase=clamp(t/duration),targets=targetPolys();let out=arrowDef;
 if(current===0){const step=Math.min(4,Math.floor(t/5000)),local=clamp((t-step*5000)/3500),s=booleanSteps[step];
  // Input layers occupy the same field: subtraction and intersection visibly reveal result.
  s.keys.forEach((key,j)=>{const idx=Object.keys(drawn).indexOf(key),shift=(1-local)*(j%2?22:-22);out+=`<g opacity="${(1-clamp((local-.5)*2))*.65}" transform="translate(${shift} 0)">`+drawn[key].map(r=>rect(r,colors[idx],.25,'stroke-dasharray="4 3"')).join('')+'</g>';out+=text(35+j*130,65,`${key} · DRAWN`,colors[idx],11)});
  const polys=booleanResults[step];if(step===3)out+=booleanResults[0].concat(booleanResults[1]).map(p=>path(p,'#8bb9d2','#8bb9d212')).join('');
  out+=`<defs><clipPath id="boolReveal"><rect x="0" y="0" width="${720*clamp(local*1.4)}" height="620"/></clipPath></defs><g clip-path="url(#boolReveal)">`+polys.map(p=>path(p,'#c4e59d','#b8d68b55')).join('')+'</g>';
  out+=text(35,30,s.title,'#d9edbc',16)+text(35,635,s.note,'#b4c5af',12);$('frame-label').textContent=`BOOLEAN NETWORK ${step+1} / 5`;
  document.querySelectorAll('.recipe-list button').forEach((b,j)=>b.classList.toggle('selected',j===step));
 }
 if(current===1){const actual=bias*clamp(t/4500),sized=basePolys.map(p=>offsetPolygon(p,actual));out+=text(35,34,`POLYGON OFFSET ${actual>=0?'+':''}${actual.toFixed(1)} nm`,'#d5e8b9',15);
  sized.forEach(p=>out+=path(p,'#c4e59d','#b8d68b60'));basePolys.forEach(p=>out+=path(p,'#91b6d5','none','stroke-dasharray="5 4"'));
  basePolys[0].forEach((p,j)=>out+=arrow(p,sized[0][j]));out+=text(35,635,'COORDINATE OFFSET · ORIGINAL → RESIZED POLYGON','#a8c4aa',11);$('frame-label').textContent='BLN OUTPUT → ADI TARGET';
 }
 if(current===2){const initial=t<4000,cycle=initial?0:Math.min(1,Math.floor((t-4000)/18500)),ct=initial?0:t-4000-cycle*18500,step=initial?0:ct<4000?1:ct<7000?2:ct<11500?3:4,before=cycle===0?0:.65,after=cycle===0?.65:1,f=step===4?lerp(before,after,clamp((ct-11500)/6000)):before;
  document.querySelectorAll('#opc-chips button').forEach((b,j)=>b.classList.toggle('selected',j===step));
  const image=!initial&&step!==4?field(before):null;
  if(step===1)out+=aerialImage(image,clamp(ct/1300))+heatLegend();
  if(step===2){const q=clamp((ct-4000)/2400);out+=aerialImage(image,1-q*.7)+aerialImage(image,q*.8,true)+contour(image,q)+heatLegend();out+=text(35,635,`THRESHOLD I ≥ ${THRESHOLD} → PRINT CONTOUR`,'#fff4c0',13)}
  if(step===3)out+=aerialImage(image,.25)+contour(image);
  targets.forEach((p,pi)=>{out+=path(p,'#91b6d5','none','stroke-dasharray="4 4"');if(step===0||step===4){out+=path(corrected(p,f),'#bdd78e','#bdd78e26');const segs=dissect(p),visible=initial?Math.ceil(segs.length*clamp(t/3000)):segs.length;segs.slice(0,visible).forEach((s,j)=>{const m=displaced(s,f);out+=line(m.a,m.b,j%2?'#bdd78e':'#82cbbc','stroke-width="2"')+`<circle cx="${fmt(m.a[0])}" cy="${fmt(m.a[1])}" r="2.1" fill="#e7b67a"/>`;if(step===4&&j%2===0){const old=displaced(s,before);out+=arrow([(old.a[0]+old.b[0])/2,(old.a[1]+old.b[1])/2],[(m.a[0]+m.b[0])/2,(m.a[1]+m.b[1])/2])}})}});
  if(step===3)out+=epeZoom(image,targets,clamp((ct-7000)/2200));
  if(cycle===1)out+=srafs.map(r=>rect(r,'#bdd78e',.3)).join('');
  if(step===4){const p=targets.find(p=>p.length===4&&Math.max(...p.map(v=>v[0]))>600)||targets[3],segs=dissect(p),center=[p[1][0],(p[1][1]+p[2][1])/2],content=path(p,'#91b6d5','none','stroke-dasharray="2 2"')+path(corrected(p,f),'#bdd78e','#bdd78e30');out+=zoomPanel(...center,content,'SEGMENT MOVE · HAMMERHEAD / SERIF');}
  if(step!==2)out+=text(35,635,initial?'DISSECTION · EVERY EDGE → SEGMENTS':`ITERATION ${cycle+1} · ${['','AERIAL INTENSITY','THRESHOLD','CONTROL POINT EPE','MANHATTAN SEGMENT CORRECTION'][step]}`,'#d5e8b9',12);
  $('frame-label').textContent=initial?'DISSECT ONCE':`LOOP ${cycle+1} / 2`;
 }
 if(current===3){const image=field(1,true),step=Math.min(4,Math.floor(t/6000)),local=(t-step*6000)/6000;
  if(step===0)out+=aerialImage(image,clamp(local*3))+heatLegend();else if(step===1)out+=aerialImage(image,1-local*.75)+aerialImage(image,local*.6,true)+contour(image,clamp(local*3))+heatLegend();else{out+=aerialImage(image,.2)+contour(image);targets.forEach(p=>out+=path(p,'#91b6d5','none','stroke-dasharray="4 4"'));
   const defects=[[367,120,'MISSING CONTACT'],[485,337,'NECKING / PINCH'],[44,180,'SRAF PRINT']],d=defects[step-2];const contents=aerialImage(image,.5)+contour(image)+targets.map(p=>path(p,'#91b6d5','none','stroke-dasharray="3 3"')).join('');out+=zoomPanel(d[0],d[1],contents,d[2]);out+=`<circle cx="${d[0]}" cy="${d[1]}" r="${24+Math.sin(local*Math.PI*4)*3}" fill="#ff927e11" stroke="#ff927e" stroke-width="2"/>`;out+=text(40,80,`DETECTED · ${d[2]}`,'#ff927e',15)}
  document.querySelectorAll('#details .chips button').forEach((b,j)=>b.classList.toggle('selected',j===step));out+=text(35,635,['ORC · AERIAL IMAGE','ORC · THRESHOLD → CONTOUR','OPTICAL VIOLATION 1 / 3','OPTICAL VIOLATION 2 / 3','OPTICAL VIOLATION 3 / 3'][step],'#d5e8b9',12);$('frame-label').textContent='PRINT VERIFICATION';
 }
 if(current===4){const step=Math.min(2,Math.floor(t/6500)),local=clamp((t-step*6500)/2500),all=correctedDrawing(targets);out+=all;
  const linePoly=targets.find(p=>Math.max(...p.map(v=>v[0]))>600),ys=linePoly.map(v=>v[1]),top=Math.min(...ys),bottom=Math.max(...ys),measurements=[{a:[40,170],b:[47,170],title:'MIN WIDTH · SRAF',value:'7 nm < 10 nm',limit:10},{a:[615,bottom+8],b:[615,bottom+54-2*bias-8],title:'MIN SPACE · LINE END',value:`${54-2*bias-16} nm < 30 nm`,limit:30},{a:[targets[0][1][0]-8,120],b:[targets[0][1][0]+8,120],title:'CORNER / NOTCH',value:'SEGMENT JOG · RULE CHECK',limit:20}],m=measurements[step],mid=[(m.a[0]+m.b[0])/2,(m.a[1]+m.b[1])/2],end=[lerp(m.a[0],m.b[0],local),lerp(m.a[1],m.b[1],local)];
  const content=all+measure(m.a,end,Math.hypot(end[0]-m.a[0],end[1]-m.a[1]).toFixed(1)+' nm');out+=zoomPanel(...mid,content,m.title)+measure(m.a,end,'');out+=text(35,75,m.value,'#ff927e',15)+text(35,635,'MRC · MEASURE MASK GEOMETRY AGAINST MANUFACTURING RULES','#d5e8b9',11);document.querySelectorAll('#details .chips button').forEach((b,j)=>b.classList.toggle('selected',j===step));$('frame-label').textContent='MASK MANUFACTURABILITY';
 }
 if(current===5){out+=renderMDP(t,targets);$('frame-label').textContent='MDP → E-BEAM DATA → MASK EXPOSURE'}
 svg.innerHTML=out;$('timeline-fill').style.width=phase*100+'%';$('scrubber').value=Math.round(phase*1000);
 if(time>=duration){time=0;last=0;}
}
function animate(t){if(playing)time+=last?Math.min(t-last,100):0;last=t;if(playing)draw();requestAnimationFrame(animate)}
stages[0].desc='12개 drawn layer의 큰 면, seed, window, cut을 교차 연산합니다. NOT으로 ㄴ자와 line/space를 깎아내고, AND로 크기가 다른 contact를 추출한 뒤 최종 레이아웃을 만듭니다.';
stages[0].input='Drawn A — L · 12 layers';stages[1].desc='BLN의 같은 폴리곤을 양수·음수 bias로 확장하거나 축소합니다. 패턴 사이 간격을 넓혀 꼭짓점과 면적이 변하는 과정을 쉽게 비교합니다.';
stages[2].desc='Dissection한 segment를 개별 이동해 Manhattan hammerhead와 serif를 형성합니다. Aerial image → threshold contour → 확대 EPE 측정 → correction을 반복합니다.';
stages[3].desc='OPC mask에서 aerial image와 threshold contour를 생성합니다. Missing contact, necking, SRAF print를 차례로 확대하며 확인합니다.';
stages[5].name='MDP & Mask Exposure';stages[5].legend=[['#9ee9d0','E-beam data'],['#101c2b','Engraved pattern']];stages[5].short='E-beam 데이터와 mask 노광';stages[5].desc='MDP에서 fracture한 데이터를 E-beam shot으로 변환한 뒤 mask를 노광합니다. 접합된 resist·absorber·Mo/Si 50쌍·substrate 위에서 패턴 내부만 기록하고, 현상·식각 후 음각 패턴을 보여줍니다.';
// Stage navigation always starts playback, including after a pause or scrub.
svg.hidden=false;$('mask3d').hidden=true;
svg.onclick=()=>{time=0;playing=true;last=0;syncPlay();draw()};
const originalSelect=select;
// The SVG renderer also owns the connected 3D block in MDP.
function startStage(i){originalSelect(i);svg.hidden=false;$('mask3d').hidden=true;}
$('stages').innerHTML=stages.map((s,i)=>`<button data-stage="${i}"><small>STAGE 0${i+1}</small><strong>${s.code}</strong><span class="nav-sub">${s.short}</span></button>`).join('');
$('stages').onclick=e=>{const b=e.target.closest('button');if(b)startStage(+b.dataset.stage)};$('prev').onclick=()=>startStage(current-1);$('next').onclick=()=>startStage(current+1);
syncPlay();startStage(0);requestAnimationFrame(animate);
