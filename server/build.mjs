import {partnerSandboxConfig,sandboxWebSource} from './partner-sandbox.mjs';
const sandbox=partnerSandboxConfig();
import {validateServerDependencies,validateDeploymentConfig} from './deployment-files.mjs';
await validateDeploymentConfig();
await validateServerDependencies(process.cwd(),['api/se7.js','api/asaas-webhook.js','api/whatsapp-webhook.js','api/eja-maintenance.js','api/eja-partner-monthly.js','api/annual-statements.js']);
import {buildSafeHandlers} from './security-handlers.mjs';
await buildSafeHandlers();
const {updateVersions,publishVersions}=await import('./versioning.mjs');
await updateVersions();
import {mkdir,copyFile,cp,rm,readFile,writeFile} from 'node:fs/promises';
await rm('public',{recursive:true,force:true});await mkdir('public',{recursive:true});
for(const f of ['index.html','app-aluno.html','app-preceptor.html','app-consultor.html','app-parceiro.html','app-financeiro.html','totem.html','administracao-auth.html','validar-relatorio.html','validar-acordo.html','validar-convenio.html','validar-estagio.html'])await copyFile(f,'public/'+f);
const matriz=await readFile('index.html','utf8');
await writeFile('public/matriz-se7-index.html',matriz.replace('/matriz.webmanifest','/matriz-se7.webmanifest'));
await copyFile('app-aluno.html','public/aluno-se7.html');
await cp('assets','public/assets',{recursive:true});
await mkdir('public/assets/leaflet');
for (const file of ['leaflet.js', 'leaflet.js.map', 'leaflet.css']) {
 await copyFile('node_modules/leaflet/dist/'+file, 'public/assets/leaflet/'+file);
}
await mkdir('public/assets/pdfjs');
for (const file of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
 await copyFile('node_modules/pdfjs-dist/build/'+file, 'public/assets/pdfjs/'+file);
}
await copyFile('node_modules/pdfjs-dist/LICENSE', 'public/assets/pdfjs/LICENSE');
await cp('node_modules/leaflet/dist/images', 'public/assets/leaflet/images', {recursive:true});
await copyFile('node_modules/leaflet/LICENSE', 'public/assets/leaflet/LICENSE');
// Keep the institutional welcome artwork and base styles sourced from Matriz.
const welcomeMarkup=matriz.match(/<div id="se7-welcome"[\s\S]*?\r?\n<\/div>/)?.[0];
const welcomeBase=matriz.match(/\/\* Boas-vindas após autenticação:[^\n]*\*\/[\s\S]*?(?=<\/style>)/)?.[0];
if(!welcomeMarkup||!welcomeBase)throw new Error('Tela de boas-vindas da Matriz ausente.');
const welcomeTheme=(await readFile('assets/se7-welcome.css','utf8')).replaceAll('body:not(.se7-matriz)','body:not(.se7-welcome-host)');
await writeFile('public/assets/se7-welcome-standard.css',welcomeBase+'\n'+welcomeTheme);
for(const file of ['app-parceiro.html','app-preceptor.html']){
 const path='public/'+file;
 const html=await readFile(path,'utf8');
 await writeFile(path,html
  .replace('</head>','<link rel="stylesheet" href="/assets/se7-welcome-standard.css"><script src="/assets/se7-welcome-screen.js"></script></head>')
  .replace(/<body(?:\s[^>]*)?>/,body=>body.includes('class="')?body.replace('class="','class="se7-welcome-host '):body.replace('<body','<body class="se7-welcome-host"'))
  .replace('</body>',welcomeMarkup+'</body>'));
}

for(const f of ['matriz.webmanifest','matriz-se7.webmanifest','matriz-sw.js','app-financeiro.webmanifest','app-aluno.webmanifest','aluno-se7.webmanifest','app-aluno-sw.js','corretor-provas.html','corretor-provas.webmanifest','corretor-provas-icon.svg','corretor-provas-sw.js'])await copyFile(f,'public/'+f);

if(sandbox){
 for(const file of ['index.html','matriz-se7-index.html','app-aluno.html','aluno-se7.html','app-preceptor.html',
   'app-financeiro.html','totem.html','administracao-auth.html','corretor-provas.html',
   'assets/se7-consultant-page.js','assets/se7-partner-page.js']){
  const path='public/'+file;
  await writeFile(path,sandboxWebSource(await readFile(path,'utf8'),sandbox));
 }
}

// Stamp the actual published files after all aliases and welcome pages are generated.
const release=await publishVersions('public');
console.log('SE7 versão publicada: v'+release.release.version);
