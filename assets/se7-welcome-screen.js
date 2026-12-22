(()=>{
 'use strict';
 const shown=new Set();
 const storageKey=id=>'se7-welcome-standard:'+id;
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

 function reset(id){
  shown.delete(id);
  try{sessionStorage.removeItem(storageKey(id));}catch{}
 }

 async function show({id,name,title,role,footer=title,duration=5000}){
  const screen=document.getElementById('se7-welcome');
  if(!screen||!id||!name||shown.has(id)||!screen.hidden)return;
  try{if(sessionStorage.getItem(storageKey(id)))return;}catch{}
  shown.add(id);
  try{sessionStorage.setItem(storageKey(id),'1');}catch{}
  screen.querySelector('.welcome-kicker').textContent=title;
  screen.querySelector('.welcome-name').textContent=name;
  screen.querySelector('.welcome-role').textContent=role;
  screen.querySelector('.welcome-footer').lastChild.textContent=' • '+footer;
  const body=document.body;
  const otherElements=[...body.children].filter(element=>element!==screen).map(element=>[element,element.inert]);
  const overflow=body.style.overflow;
  for(const [element] of otherElements)element.inert=true;
  body.style.overflow='hidden';
  screen.style.setProperty('--se7-welcome-duration',duration+'ms');
  screen.hidden=false;
  void screen.offsetWidth;
  screen.classList.add('is-visible');
  try{
   await wait(duration);
   screen.classList.add('is-leaving');
   if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)await wait(Math.min(450,duration/4));
  }finally{
   screen.hidden=true;
   screen.classList.remove('is-visible','is-leaving');
   for(const [element,inert] of otherElements)element.inert=inert;
   body.style.overflow=overflow;
  }
 }
 window.SE7Welcome={show,reset};
})();
