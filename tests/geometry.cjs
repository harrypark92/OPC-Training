const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const nodes=new Map();function node(id){if(!nodes.has(id))nodes.set(id,{style:{},classList:{toggle(){}},setAttribute(){},appendChild(){},closest(){return null}});return nodes.get(id)}
const context=vm.createContext({document:{getElementById:node,querySelector:node,querySelectorAll:()=>[],createElement:()=>node('created'),addEventListener(){},body:node('body')},matchMedia:()=>({matches:false}),requestAnimationFrame(){}});
vm.runInContext(fs.readFileSync('app.js','utf8'),context);function run(s){return vm.runInContext(s,context)}
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0]},0)/2);
const base=run('basePolys');assert.equal(base.length,8,'L + two contacts + five lines');assert.equal(base.filter(p=>p.length===6).length,1,'one L polygon');assert.equal(base.filter(p=>p.length===4).length,7,'two contacts and five lines');
assert.equal(base.reduce((s,p)=>s+area(p),0),54900,'Boolean union preserves exact expected area');
for(const p of base){const grown=run(`offsetPolygon(${JSON.stringify(p)},5)`),shrunk=run(`offsetPolygon(${JSON.stringify(p)},-5)`);assert(area(grown)>area(p));assert(area(shrunk)<area(p));}
run('bias=4');assert.deepEqual(run('targetPolys()'),run('basePolys.map(p=>offsetPolygon(p,4))'),'TDLO shares BLN geometry');
const segs=run('dissect(targetPolys()[0])');assert(segs.length>base[0].length,'edges subdivided');assert(run('new Set(dissect(targetPolys()[0]).map(movement)).size')>1,'segment offsets vary');assert.deepEqual(run('corrected(targetPolys()[0],0)'),run('dissect(targetPolys()[0]).flatMap(s=>[s.a,s.b])'),'zero correction matches target boundary');
for(let i=0;i<6;i++){run(`select(${i})`);for(const time of [0,1500,4500,7500,10500,15000,24000,27000])run(`time=${time};draw()`)}
assert(!nodes.get('layout').innerHTML.includes('NaN'));
console.log('PASS: exact Boolean geometry, 8 polygons, signed offsets, shared target, segment subdivision and unequal movements, all animation stages');
