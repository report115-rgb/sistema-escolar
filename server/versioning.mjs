import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const appFiles={matriz:'index.html',aluno:'app-aluno.html',financeiro:'app-financeiro.html',totem:'totem.html',preceptor:'app-preceptor.html'};
async function listFiles(root,path=''){let result=[];for(const e of await readdir(resolve(root,path),{withFileTypes:true})){if(e.name.startsWith('.'))continue;const name=path?path+'/'+e.name:e.name;if(e.isDirectory()){if(['assets','server','api'].includes(name)||path)result.push(...await listFiles(root,name));}else if((path||e.name.endsWith('.html')||['package.json','package-lock.json','vercel.json','firestore.rules'].includes(name))&&name!=='assets/se7-versions.json')result.push(name);}return result.sort();}
export async function updateVersions(root=process.cwd(),kind='patch'){
 if(!['patch','minor','major'].includes(kind))throw Error('Tipo de versão inválido.');const file=resolve(root,'assets/se7-versions.json'),manifest=JSON.parse(await readFile(file,'utf8'));manifest.apps.preceptor??={version:'1.0.0',revision:''};const all=await listFiles(root),entries=new Set(Object.values(appFiles));let changed=false;
 for(const [name,html]of Object.entries(appFiles)){const hash=createHash('sha256');for(const path of all.filter(path=>!entries.has(path)||path===html)){hash.update(path);let content=await readFile(resolve(root,path));if(path.endsWith('.html'))content=content.toString().replace(/(<span\b[^>]*data-se7-version="[^"]+"[^>]*>)v\d+\.\d+\.\d+(?:\+[a-f0-9]{8})?(<\/span>)/g,'$1vVERSION$2');hash.update(content);}const revision=hash.digest('hex'),entry=manifest.apps[name];if(!entry||!/^\d+\.\d+\.\d+$/.test(entry.version))throw Error('Versão inválida: '+name);if(entry.revision!==revision){if(entry.revision){let [major,minor,patch]=entry.version.split('.').map(Number);if(kind==='major'){major++;minor=patch=0;}else if(kind==='minor'){minor++;patch=0;}else patch++;entry.version=[major,minor,patch].join('.');}entry.revision=revision;changed=true;}
 }
 if(changed)await writeFile(file,JSON.stringify(manifest,null,2)+'\n');for(const [name,html]of Object.entries(appFiles)){const path=resolve(root,html),original=await readFile(path,'utf8'),next=original.replace(new RegExp('(<span\\b[^>]*data-se7-version="'+name+'"[^>]*>)v\\d+\\.\\d+\\.\\d+(?:\\+[a-f0-9]{8})?(<\\/span>)','g'),'$1v'+manifest.apps[name].version+'$2');if(next!==original)await writeFile(path,next);}return manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const result=await updateVersions(process.cwd(),process.argv[2]||'patch');console.log(Object.entries(result.apps).map(([app,v])=>app+': v'+v.version).join('\n'));}

/** A implantação é a fonte da versão publicada. Um build limpo não pode
 * depender do manifesto alterado no disco por um build anterior.
 * CalVer (Brasília/Fortaleza): ano.mês.dia.HHMMSS. */
export function deploymentVersion(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{
  timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
 }).formatToParts(now).map(({type,value})=>[type,value]));
 return `${parts.year}.${parts.month}.${parts.day}.${parts.hour}${parts.minute}${parts.second}`;
}
export async function publishVersions(publicRoot, {now=new Date(),commit=process.env.VERCEL_GIT_COMMIT_SHA||'',deploymentId=process.env.VERCEL_DEPLOYMENT_ID||''}={}){
 const path=resolve(publicRoot,'assets/se7-versions.json'),manifest=JSON.parse(await readFile(path,'utf8'));
 const version=deploymentVersion(now),release={version,publishedAt:now.toISOString(),commit, deploymentId};
 manifest.schema=2;
 manifest.release=release;
 for(const app of Object.values(manifest.apps)){
  app.version=version;
 }
 // The HTML itself carries the loaded release, including PWA aliases.
 // All existing version labels use the same release number, without any extra deploy.
 const pages=(await readdir(publicRoot,{withFileTypes:true})).filter(e=>e.isFile()&&e.name.endsWith('.html'));
 for(const page of pages){
  const file=resolve(publicRoot,page.name),original=await readFile(file,'utf8');
  if(!original.includes('data-se7-version='))continue;
  const next=original.replace(/(<html\b[^>]*)(>)/i,(_,tag,end)=>tag.replace(/\sdata-se7-build="[^"]*"/i,'')+' data-se7-build="'+version+'"'+end)
   .replace(/(<span\b[^>]*data-se7-version="([^"]+)"[^>]*>)v[0-9.]+(?:\+[a-zA-Z0-9.-]+)?(<\/span>)/g,(match,before,app,after)=>manifest.apps[app]?before+'v'+version+after:match);
  if(next!==original)await writeFile(file,next);
 }
 await writeFile(path,JSON.stringify(manifest,null,2)+'\n');
 return manifest;
}
