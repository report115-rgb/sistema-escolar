import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {updateVersions,publishVersions,deploymentVersion} from '../server/versioning.mjs';
test('versão detecta novos módulos, preserva rodapé e não incrementa sem mudança',async()=>{const root=await mkdtemp(join(tmpdir(),'se7-version-'));try{await mkdir(join(root,'assets'));await mkdir(join(root,'server'));const files={matriz:'index.html',aluno:'app-aluno.html',financeiro:'app-financeiro.html',totem:'totem.html',preceptor:'app-preceptor.html'},apps={};for(const [app,file]of Object.entries(files)){apps[app]={version:'1.0.0',revision:''};await writeFile(join(root,file),'<p>Rodapé <span data-se7-version="'+app+'">v1.0.0</span> local original</p>');}await writeFile(join(root,'assets/se7-versions.json'),JSON.stringify({schema:1,apps}));await writeFile(join(root,'assets/new-feature.js'),'versão inicial');const first=await updateVersions(root),second=await updateVersions(root);assert.deepEqual(first,second);await writeFile(join(root,'server/new-module.mjs'),'export const novaFuncao=true;');const changed=await updateVersions(root);for(const [app,file]of Object.entries(files)){assert.equal(changed.apps[app].version,'1.0.1');assert.equal(await readFile(join(root,file),'utf8'),'<p>Rodapé <span data-se7-version="'+app+'">v1.0.1</span> local original</p>');}assert.deepEqual(await updateVersions(root),changed);}finally{await rm(root,{recursive:true,force:true});}});

test('cada implantação limpa gera uma nova versão e mantém aliases e rodapés sincronizados',async()=>{
 const root=await mkdtemp(join(tmpdir(),'se7-publish-'));
 try{
  await mkdir(join(root,'assets'));
  const base={schema:1,apps:{matriz:{version:'1.7.52',revision:'old'},aluno:{version:'1.7.32',revision:'old'},financeiro:{version:'1.11.29',revision:'old'}}};
  const files={'index.html':'matriz','matriz-se7-index.html':'matriz','app-aluno.html':'aluno','aluno-se7.html':'aluno','app-financeiro.html':'financeiro'};
  const clean=async()=>{await writeFile(join(root,'assets/se7-versions.json'),JSON.stringify(base));for(const [file,app] of Object.entries(files))await writeFile(join(root,file),'<html lang="pt-BR"><span data-se7-version="'+app+'">v'+base.apps[app].version+'</span></html>');};
  await clean();
  const first=await publishVersions(root,{now:new Date('2026-12-19T01:00:01Z'),commit:'a'.repeat(40),deploymentId:'first'});
  assert.equal(first.release.version,'2026.12.18.220001');
  for(const [file,app]of Object.entries(files)){
   const page=await readFile(join(root,file),'utf8');
   assert(page.includes('data-se7-build="2026.12.18.220001"'));
   assert(page.includes('>v2026.12.18.220001</span>'));
   assert.equal(first.apps[app].version,first.release.version);
  }
  await clean();
  const second=await publishVersions(root,{now:new Date('2026-12-19T01:01:02Z'),commit:'b'.repeat(40),deploymentId:'second'});
  assert.equal(second.release.version,'2026.12.18.220102');
  assert.notEqual(second.release.version,first.release.version);
  assert.equal(second.release.commit,'b'.repeat(40));
  assert.equal(JSON.parse(await readFile(join(root,'assets/se7-versions.json'),'utf8')).release.version,second.release.version);
  assert.equal(deploymentVersion(new Date('2026-12-19T03:00:00Z')),'2026.12.19.000000');
 }finally{await rm(root,{recursive:true,force:true});}
});
