import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
test('notas removem somente zeros decimais, preservam frações, zero e ausência',()=>{
 const c={window:{}};vm.runInNewContext(readFileSync(new URL('../assets/se7-grade-format.js',import.meta.url),'utf8'),c);
 const f=c.window.SE7GradeFormat;
 for(const [raw,want] of [['10,0','10'],['10.00','10'],[10,'10'],['8,50','8,5'],['7.25','7,25'],['0,00','0'],[0,'0'],['0.50','0,5'],['','—'],[null,'—'],[undefined,'—']])assert.equal(f.format(raw),want);
 assert.equal(f.numeric('7,5'),7.5);assert.equal(f.numeric(''),null);assert.equal(f.input('8,50'),'8.5');
});
