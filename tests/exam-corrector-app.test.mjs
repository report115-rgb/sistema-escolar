import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate} from 'node:timers/promises';

test('corretor inicia uma câmera e exige confirmação mesmo quando a leitura é clara',async()=>{
 class Element {
  children=[];
  classList={add(){},remove(){}};
  readyState=2;
  videoWidth=1000;
  videoHeight=1414;
  constructor(textContent=''){this.textContent=textContent;}
  get childElementCount(){return this.children.length;}
  add(option){this.children.push(option);}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(){}
  querySelector(){return null;}
  play(){}
  getContext(){return {drawImage(){}};}
  toBlob(callback){callback(new Blob(['foto fictícia']));}
 }
 const nodes=new Map();
 const getElementById=id=>{
  if(!nodes.has(id))nodes.set(id,new Element());
  return nodes.get(id);
 };
 let authChanged,cameraStarts=0,cameraStops=0,timer;
 const user={uid:'operador'};
 const auth={
  currentUser:null,setPersistence:async()=>{},
  onAuthStateChanged(callback){authChanged=callback;},
  async signInWithEmailAndPassword(){this.currentUser=user;await authChanged(user);}
 };
 const firebaseAuth=Object.assign(()=>auth,{Auth:{Persistence:{LOCAL:'local'}}});
 const calls=[];
 let submitted;
 const scores={sus:{name:'Legislação do SUS',grade:5,correct:1,total:1}};
 const answers=[{type:'single',choice:0}];
 const response={
  session:{role:'secretaria'},'exam-scan-start':{count:1},
  'exam-scan-preview':{studentName:'Aluna fictícia',title:'Simulado',semester:'2026/2',answers,scores,activitySubjects:[{id:'sus',name:'Legislação do SUS',activity:''}],planId:'plano'},
  'exam-scan-commit':{scores}
 };
 let wentBack=false;
 const storage=new Map([['se7-corrector-matriz-return',JSON.stringify({path:'/index.html',examId:'prova'})]]);
 const context={
  File,URL,URLSearchParams,Option:class {constructor(text,value){this.text=text;this.value=value;}},window:{},firebase:{auth:firebaseAuth},
  sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},
  location:{origin:'https://se7.example',search:'?origem=matriz'},
  history:{length:2,back(){wentBack=true;}},
  document:{createElement:()=>new Element(),getElementById,referrer:'https://se7.example/index.html'},
  navigator:{mediaDevices:{getUserMedia:async()=>{
   cameraStarts++;
   return {getTracks:()=>[{stop(){cameraStops++;}}]};
  }}},
  setTimeout(callback){timer=callback;return 1;},clearTimeout(){timer=null;},
  SE7:{api:async(action,payload)=>{calls.push(action);if(action==='exam-scan-commit')submitted=payload;return response[action];}},
  SE7OMR:{
   frame:()=>({qr:{data:'cartão fictício'}}),encode:()=> 'foto fictícia',
   markers:()=>({corners:[]}),read:()=>({answers})
  },
  alert(message){assert.fail(message);}
 };
 runInNewContext(readFileSync(new URL('../assets/corretor-provas.js',import.meta.url),'utf8'),context);
 const login=getElementById('login-form');
 await login.onsubmit({preventDefault(){},currentTarget:login});
 assert.equal(cameraStarts,1);
 timer();
 await setImmediate();
 assert.equal(cameraStops,1);
 assert.deepEqual(calls,['session','exam-scan-start','exam-scan-preview']);
 const area=getElementById('scanner').children[2];
 const checkbox=area.children.find(node=>node.children[0]?.textContent?.startsWith('Conferi o cartão físico'));checkbox.children[1].checked=true;
 const panel=area.children.find(node=>node.children[0]?.textContent==='Nota de atividades em sala');
 panel.children[2].children[1].value='4,5';
 await area.children.find(node=>node.textContent==='Confirmar e registrar nota').onclick();
 assert.equal(submitted.activityGrades.sus,4.5);
 assert.equal(calls.at(-1),'exam-scan-commit');
 assert(area.children.some(node=>node.textContent==='Correção registrada e notas lançadas.'));
 await area.children.find(node=>node.textContent==='Ler próximo cartão').onclick();
 assert.equal(cameraStarts,2);
 await getElementById('logout').onclick();
 assert.equal(cameraStops,2);
 assert.equal(getElementById('scanner').children[0].textContent,'Saindo do corretor de prova e retornando ao sistema Matriz.');
 assert.equal(JSON.parse(storage.get('se7-corrector-matriz-return')).returning,true);
 timer();
 assert.equal(wentBack,true);
 assert.equal(auth.currentUser,user);
});
