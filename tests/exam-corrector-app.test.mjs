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
 const context={
  File,window:{},firebase:{auth:firebaseAuth},
  document:{createElement:()=>new Element(),getElementById},
  navigator:{mediaDevices:{getUserMedia:async()=>{
   cameraStarts++;
   return {getTracks:()=>[{stop(){cameraStops++;}}]};
  }}},
  setTimeout(callback){timer=callback;return 1;},clearTimeout(){timer=null;},
  SE7:{api:async(action,payload)=>{calls.push(action);if(action==='exam-scan-commit')submitted=payload;return response[action];}},
  SE7OMR:{
   photo:async()=>({qr:{data:'cartão fictício'},image:'foto fictícia'}),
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
 const panel=area.children.find(node=>node.children[0]?.textContent==='Nota de atividades em sala');
 panel.children[2].children[1].value='4,5';
 await area.children.find(node=>node.textContent==='Confirmar e registrar nota').onclick();
 assert.equal(submitted.activityGrades.sus,4.5);
 assert.equal(calls.at(-1),'exam-scan-commit');
 assert(area.children.some(node=>node.textContent==='Correção registrada e notas lançadas.'));
 await area.children.find(node=>node.textContent==='Ler próximo cartão').onclick();
 assert.equal(cameraStarts,2);
});
