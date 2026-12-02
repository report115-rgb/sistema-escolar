import test from 'node:test';
import assert from 'node:assert/strict';
import {financeFixture,masterUser,financeUser} from './finance-fixture.mjs';
import {consultantArtworkAction} from '../server/eja-consultant-artwork.mjs';

const consultant={uid:'consultor_a',role:'consultor'};
const jpeg=Buffer.from([255,216,255,224,0,255,217]).toString('base64');
const run=(db,u,action,data={})=>consultantArtworkAction(db,{action:'eja-consultant-artwork-'+action,...data},u);

test('Master publica; consultor só consulta peças publicadas; demais perfis ficam fora',async()=>{
 const db=financeFixture();
 await assert.rejects(run(db,consultant,'save',{title:'Arte',image:jpeg}),{status:403});
 await assert.rejects(run(db,financeUser,'list'),{status:403});
 await assert.rejects(run(db,masterUser,'save',{title:'Arte',image:Buffer.from('<svg>').toString('base64')}),{status:400});
 const {id}=await run(db,masterUser,'save',{title:'Prova Única',image:jpeg});
 const {rows}=await run(db,consultant,'list');
 assert.equal(rows[0].id,id);
 assert.equal(rows[0].title,'Prova Única');
 assert.equal(Object.hasOwn(rows[0],'image'),false);
 assert.deepEqual(await run(db,consultant,'get',{id}),{image:jpeg});
 await run(db,masterUser,'state',{id,published:false});
 assert.deepEqual((await run(db,consultant,'list')).rows,[]);
 await assert.rejects(run(db,consultant,'get',{id}),{status:404});
 await run(db,masterUser,'state',{id,published:true});
 assert.deepEqual(await run(db,consultant,'get',{id}),{image:jpeg});
});
