import {partnerSandboxConfig,sandboxWebSource} from './partner-sandbox.mjs';
const sandbox=partnerSandboxConfig();
import {validateServerDependencies,validateDeploymentConfig} from './deployment-files.mjs';
await validateDeploymentConfig();
await validateServerDependencies(process.cwd(),['api/se7.js','api/asaas-webhook.js','api/whatsapp-webhook.js','api/eja-maintenance.js','api/eja-partner-monthly.js','api/annual-statements.js']);
import {buildSafeHandlers} from './security-handlers.mjs';
await buildSafeHandlers();
const {updateVersions}=await import('./versioning.mjs');
await updateVersions();
import {mkdir,copyFile,cp,rm,readFile,writeFile} from 'node:fs/promises';
await rm('public',{recursive:true,force:true});await mkdir('public',{recursive:true});
for(const f of ['index.html','app-aluno.html','app-preceptor.html','app-consultor.html','app-parceiro.html','app-financeiro.html','totem.html','administracao-auth.html','validar-relatorio.html','validar-acordo.html','validar-convenio.html','validar-estagio.html'])await copyFile(f,'public/'+f);
const matriz=await readFile('index.html','utf8');
await writeFile('public/matriz-se7-index.html',matriz.replace('/matriz.webmanifest','/matriz-se7.webmanifest'));
await copyFile('app-aluno.html','public/aluno-se7.html');
await cp('assets','public/assets',{recursive:true});
for(const f of ['matriz.webmanifest','matriz-se7.webmanifest','matriz-sw.js','app-financeiro.webmanifest','app-aluno.webmanifest','aluno-se7.webmanifest','app-aluno-sw.js','corretor-provas.html','corretor-provas.webmanifest','corretor-provas-icon.svg','corretor-provas-sw.js'])await copyFile(f,'public/'+f);

if(sandbox){
 for(const file of ['index.html','matriz-se7-index.html','app-aluno.html','aluno-se7.html','app-preceptor.html',
   'app-financeiro.html','totem.html','administracao-auth.html','corretor-provas.html',
   'assets/se7-consultant-page.js','assets/se7-partner-page.js']){
  const path='public/'+file;
  await writeFile(path,sandboxWebSource(await readFile(path,'utf8'),sandbox));
 }
}
