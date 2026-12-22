import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../assets/se7-auth.js', import.meta.url), 'utf8');

function setup(outcomes, {hasUser = true} = {}) {
 const user = {uid:'master', getIdToken(force) {
  assert.equal(force, undefined, 'A restauração não exige uma segunda renovação do token');
  return 'firebase-token';
 }};
 const auth = {currentUser:hasUser ? user : null, onAuthStateChanged(callback) {
  queueMicrotask(() => callback(this.currentUser));
  return () => {};
 }};
 const delays = [];
 const window = {};
 let calls = 0;
 runInNewContext(source, {
  window, AbortSignal, firebase:{auth:() => auth},
  setTimeout(callback, delay) { delays.push(delay); queueMicrotask(callback); },
  async fetch() {
   const outcome = outcomes[calls++];
   if (outcome instanceof Error) throw outcome;
   return {status:outcome, ok:outcome === 200,
    json:async () => outcome === 200 ? {role:'master',profile:{perfil:'master'}} : {error:'Acesso indisponível'}};
  }
 });
 return {restore:kind => window.SE7.restore(kind),delays,calls:() => calls};
}

test('Matriz mantém a sessão durante falha temporária de rede e recupera após reconexão', async () => {
 const attempt = setup([new TypeError('Failed to fetch'),503,200]);
 assert.equal((await attempt.restore('matriz')).perfil,'master');
 assert.deepEqual(attempt.delays,[1000,2000]);
 assert.equal(attempt.calls(),3);
});

test('Matriz abre login sem conta Firebase ou quando o acesso é negado', async () => {
 const noUser = setup([],{hasUser:false});
 assert.equal(await noUser.restore('matriz'),null);
 assert.equal(noUser.calls(),0);
 for(const status of [401,403]){
  const denied = setup([status]);
  assert.equal(await denied.restore('matriz'),null);
  assert.equal(denied.calls(),1);
  assert.deepEqual(denied.delays,[]);
 }
});

test('recuperação automática permanece específica ao Matriz', async () => {
 const finance = setup([503]);
 assert.equal(await finance.restore('financeiro'),null);
 assert.deepEqual(finance.delays,[]);
});
