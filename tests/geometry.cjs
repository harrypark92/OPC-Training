const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const nodes=new Map();function node(id){if(!nodes.has(id))nodes.set(id,{style:{},classList:{toggle(){}},setAttribute(){},appendChild(){},closest(){return null}});return nodes.get(id)}
const canvas=()=>({getContext(){return {createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){}}},toDataURL(){return 'data:image/png;base64,TEST'}});
const context=vm.createContext({document:{getElementById:node,querySelector:node,querySelectorAll:()=>[],createElement:t=>t==='canvas'?canvas():node('created'),addEventListener(){},body:node('body')},matchMedia:()=>({matches:false}),requestAnimationFrame(){},console});
vm.runInContext(fs.readFileSync('app.js','utf8'),context);function run(s){return vm.runInContext(s,context)}
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0]},0)/2);
const base=run('basePolys');assert.equal(base.length,8,'L + two contacts + five lines');assert.equal(base.filter(p=>p.length===6).length,1);assert.equal(base.filter(p=>p.length===4).length,7);
assert.equal(run('Object.keys(drawn).length'),12);assert(run('booleanSteps.some(s=>s.title.includes("NOT"))'));assert(run('booleanSteps.some(s=>s.title.includes("AND"))'));
for(const p of base){assert(area(run(`offsetPolygon(${JSON.stringify(p)},12)`))>area(p));assert(area(run(`offsetPolygon(${JSON.stringify(p)},-8)`))<area(p));}
run('bias=10');for(const p of run('targetPolys()'))for(const f of [0,.3,.65,1]){const corrected=run(`corrected(${JSON.stringify(p)},${f})`);for(let i=0;i<corrected.length;i++){const a=corrected[i],b=corrected[(i+1)%corrected.length];assert(Math.abs(a[0]-b[0])<.00001||Math.abs(a[1]-b[1])<.00001,'Every OPC edge is Manhattan');}}
assert(run('dissect(targetPolys()[0]).length>targetPolys()[0].length'));assert(run('new Set(dissect(targetPolys()[0]).map(movement)).size')>1);
const field=run('field(0)');assert(field.data.some(v=>v>.8));assert(field.data.some(v=>v===0));assert(field.segments.length>0);assert(field.d.includes('M'));assert(run('field(1,true).data.some((v,i)=>v!==field(1).data[i])'));
for(let i=0;i<6;i++){run('playing=false');run(`startStage(${i})`);assert(run('playing'),'stage click starts playback');for(const time of [0,3000,6000,9000,12000,16000,20000,24000,28000,31000]){run(`time=${time};draw()`);assert(!nodes.get('layout').innerHTML.includes('NaN'));}}
run('startStage(5);time=19000;draw()');assert(nodes.get('layout').innerHTML.includes('Mo / Si'));assert(run('shotsFor(targetPolys().map(p=>corrected(p))).length')>100);
run('startStage(2);time=12000;draw()');assert(nodes.get('layout').innerHTML.includes('EPE'));
run('startStage(1);setBias(-8)');assert(run('playing'));assert.equal(run('time'),0);
console.log('PASS: 12-layer Boolean network; 8 polygons; signed polygon offsets; Manhattan OPC at every correction frame; scalar heatmap and marching-squares contour; ORC defect field; click autoplay; all stage frames; 50-pair MDP block and interior shots.');
