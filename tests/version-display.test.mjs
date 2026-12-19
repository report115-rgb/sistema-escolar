import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../assets/se7-version.js',import.meta.url),'utf8');
async function render(loaded,latest){
 const node={dataset:{se7Version:'matriz'},textContent:'v1.7.47',setAttribute(k,v){this[k]=v;}};
 const ctx=vm.createContext({document:{documentElement:{dataset:{se7Build:loaded}},querySelectorAll:()=>[node],addEventListener(){}},window:{addEventListener(){}},fetch:async()=>({ok:true,json:async()=>({apps:{matriz:{version:latest}},release:{commit:'abcdef1234567890'}})})});
 vm.runInContext(source,ctx);
 await new Promise(resolve=>setImmediate(resolve));
 return node;
}
test('rodapé exibe a versão efetivamente carregada e avisa se há outra disponível',async()=>{
 const old=await render('2026.12.18.220001','2026.12.18.220102');
 assert.equal(old.textContent,'v2026.12.18.220001');
 assert.match(old.title,/2026\.12\.18\.220102/);
 const current=await render('2026.12.18.220102','2026.12.18.220102');
 assert.equal(current.textContent,'v2026.12.18.220102');
 assert.match(current.title,/abcdef123456/);
});
test('página legada consulta a versão publicada',async()=>{
 const node=await render('','2026.12.18.220102');
 assert.equal(node.textContent,'v2026.12.18.220102');
});
