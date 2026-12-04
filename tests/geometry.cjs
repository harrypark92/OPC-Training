const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const nodes=new Map();function node(id){if(!nodes.has(id))nodes.set(id,{style:{},classList:{toggle(){}},setAttribute(){},appendChild(){},closest(){return null}});return nodes.get(id)}
const canvas=()=>({getContext(){return {createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){}}},toDataURL(){return 'data:image/png;base64,TEST'}});
const context=vm.createContext({document:{getElementById:node,querySelector:node,querySelectorAll:()=>[],createElement:t=>t==='canvas'?canvas():node('created'),addEventListener(){},body:node('body')},matchMedia:()=>({matches:false}),requestAnimationFrame(){},console});
vm.runInContext(fs.readFileSync('app.js','utf8'),context);function run(s){return vm.runInContext(s,context)}
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0]},0)/2);
const base=run('basePolys');assert.equal(base.length,8,'L + two contacts + five lines');assert.equal(base.filter(p=>p.length===6).length,1);assert.equal(base.filter(p=>p.length===4).length,7);
assert.equal(run('Object.keys(drawn).length'),12);assert(run('booleanSteps.some(s=>s.title.includes("NOT"))'));assert(run('booleanSteps.some(s=>s.title.includes("AND"))'));
for(const p of base){assert(area(run(`offsetPolygon(${JSON.stringify(p)},12)`))>area(p));assert(area(run(`offsetPolygon(${JSON.stringify(p)},-8)`))<area(p));}
for(const p of run('targetPolys()'))for(const f of [0,.3,.65,1]){const corrected=run(`corrected(${JSON.stringify(p)},${f})`);for(let i=0;i<corrected.length;i++){const a=corrected[i],b=corrected[(i+1)%corrected.length];assert(Math.abs(a[0]-b[0])<.00001||Math.abs(a[1]-b[1])<.00001,'Every OPC edge is Manhattan');}}
assert(run('dissect(targetPolys()[0]).length>targetPolys()[0].length'));assert(run('new Set(dissect(targetPolys()[0]).map(movement)).size')>1);
const field=run('field(0)');assert(field.data.some(v=>v>.8));assert(field.data.some(v=>v===0));assert(field.segments.length>0);assert(field.d.includes('M'));assert(run('field(1,true).data.some((v,i)=>v!==field(1).data[i])'));
for(let i=0;i<6;i++){run('playing=false');run(`startStage(${i})`);assert(run('playing'),'stage click starts playback');for(const time of [0,3000,6000,9000,12000,16000,20000,24000,28000,31000]){run(`time=${time};draw()`);assert(!nodes.get('layout').innerHTML.includes('NaN'));}}
run('startStage(5);time=19000;draw()');assert(nodes.get('layout').innerHTML.includes('Mo / Si'));assert(run('shotsFor(targetPolys().map(p=>corrected(p))).length')>100);
run('startStage(2);time=12000;draw()');assert(nodes.get('layout').innerHTML.includes('EPE'));
run('startStage(0)');assert.equal(run('controls.hidden'),true,'BLN has no slider');assert(!nodes.get('layout').innerHTML.includes('boolReveal'),'BLN has no slide wipe');
run('startStage(1)');assert.equal(run('controls.hidden'),false);assert(!nodes.get('details').innerHTML.includes('type="range"'),'TDLO has no global bias');
assert.deepEqual(Array.from(run('[...new Set(allEdgeRules.map(r=>r.bias))].sort((a,b)=>a-b)')),[4,8,12]);
assert(run('edgeRules.some(rs=>new Set(rs.map(r=>r.bias)).size>1)'),'same polygon has different edge bias');
assert(run('basePolys.every((p,pi)=>p.every((a,ei)=>{const b=p[(ei+1)%p.length],q=targetPolys()[pi],n=normal(a,b);return Math.abs(((q[ei][0]+q[(ei+1)%p.length][0]-a[0]-b[0])/2)*n[0]+((q[ei][1]+q[(ei+1)%p.length][1]-a[1]-b[1])/2)*n[1]-edgeRules[pi][ei].bias)<1e-6}))'),'each edge follows its own table bias');
const measured=Array.from(run('epeSequence.map((_,i)=>measuredEpe(convergenceField(i)).signed)'));console.log('Measured EPE:',measured);
[12,3,-2,.1].forEach((wanted,i)=>assert(Math.abs(measured[i]-wanted)<.1,'EPE is measured from contour and converges to requested value'));
run('startStage(3);time=0;draw()');assert(nodes.get('layout').innerHTML.includes('OPC-CORRECTED LAYOUT'));assert(!nodes.get('layout').innerHTML.includes('<image'),'ORC previews layout before aerial');
run('time=7000;draw()');assert(nodes.get('layout').innerHTML.includes('<image'));
for(const time of [13000,28500,44000,60000]){run(`startStage(2);time=${time};draw()`);assert(nodes.get('layout').innerHTML.includes('MEASURED EPE'));}
console.log('PASS: Boolean without slider/wipe; spacing-based edge offsets and table; measured signed EPE convergence; Manhattan OPC; ORC layout preview; all stage frames; mask block and interior shots.');
