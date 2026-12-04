(() => {
 const $=id=>document.getElementById(id);
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const button=(label,handler)=>{
  const el=node('button',label);el.type='button';el.className='consultant-button';
  el.onclick=()=>void handler(el);
  return el;
 };
 function loadImage(src){
  return new Promise((resolve,reject)=>{
   const image=new Image();
   image.onload=()=>resolve(image);
   image.onerror=()=>reject(Error('Não foi possível abrir esta imagem.'));
   image.src=src;
  });
 }
 async function prepareImage(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024){
   throw Error('Selecione uma imagem PNG, JPG ou WebP de até 20 MB.');
  }
  const url=URL.createObjectURL(file);
  try{
   const image=await loadImage(url);
   const canvas=node('canvas');
   const scale=Math.min(1,1920/Math.max(image.naturalWidth,image.naturalHeight));
   canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#07162a';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [.94,.86,.76,.65,.52,.38]){
    const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
    if(data&&data.length<=850000)return data;
   }
   throw Error('A imagem é muito detalhada. Reduza a resolução e tente novamente.');
  }finally{URL.revokeObjectURL(url);}
 }
 const artworkRefresh=new WeakMap();
 async function manage(root){
  if(!root)return;
  if(artworkRefresh.has(root))return artworkRefresh.get(root)();
  const form=root.querySelector('form'),list=root.querySelector('[data-artwork-list]');
  const status=root.querySelector('[role=status]'),order=root.querySelector('[data-upload-order]');
  const {images,title:inputTitle,carousel}=form.elements;
  let files=[],publishedCards=0,groupId;
  function drawOrder(){
   order.replaceChildren();
   for(const [index,file] of files.entries()){
    const line=node('span',(publishedCards+index+1)+'. '+file.name+' ');
    if(index&&carousel.checked)line.append(button('Subir',()=>{
     if(images.disabled)return;
     [files[index-1],files[index]]=[files[index],files[index-1]];
     drawOrder();
    }));
    order.append(line);
   }
  }
  form.elements.images.onchange=()=>{
   files=[...images.files];publishedCards=0;groupId=undefined;carousel.disabled=false;
   drawOrder();
  };
  carousel.onchange=drawOrder;
  async function refresh(){
   const {rows}=await SE7.api('eja-consultant-artwork-list');
   list.replaceChildren();
   if(!rows.length)list.textContent='Nenhuma peça cadastrada.';
   for(const row of rows){
    const entry=node('div');
    entry.append(node('strong',row.title+(row.carousel?' · Carrossel, card '+row.carousel.position:'')+' · '+(row.published?'Publicado':'Retirado')));
    entry.append(button(row.published?'Retirar':'Republicar',async control=>{
     control.disabled=true;
     try{
      await SE7.api('eja-consultant-artwork-state',{id:row.id,published:!row.published});
      await refresh();
     }catch(error){status.textContent=error.message;control.disabled=false;}
    }));
    list.append(entry);
   }
   return rows;
  }
  form.onsubmit=async event=>{
   event.preventDefault();
   const submit=form.querySelector('[type=submit]');
   if(submit.disabled)return;
   const title=inputTitle.value.trim(),isCarousel=carousel.checked;
   if(isCarousel&&files.length+publishedCards<2){status.textContent='Selecione pelo menos 2 imagens para o carrossel.';return;}
   if(!title||!files.length){status.textContent='Informe o título e selecione as imagens.';return;}
   if(files.length>10){status.textContent='Selecione até 10 imagens por envio.';return;}
   submit.disabled=images.disabled=inputTitle.disabled=carousel.disabled=true;
   if(isCarousel&&!groupId)groupId=crypto.randomUUID();
   const batch=[...files],savedIds=[];
   let saved=0;
   try{
    status.textContent='Preparando imagens…';
    const encoded=[];
    for(const file of batch)encoded.push(await prepareImage(file));
    for(const [index,image] of encoded.entries()){
     status.textContent='Publicando '+(index+1)+' de '+encoded.length+'…';
     const position=publishedCards+index+1;
     const individualTitle=files.length+publishedCards>1&&!isCarousel
      ? (title+' · '+batch[index].name.replace(/\.[^.]+$/,'')).slice(0,120)
      : title;
     const result=await SE7.api('eja-consultant-artwork-save',{
      title:individualTitle,image,...(isCarousel?{carousel:{id:groupId,position}}:{})
     });
     if(!result.id)throw Error('O servidor não confirmou a gravação da peça.');
     savedIds.push(result.id);
     saved++;
    }
    form.reset();files=[];publishedCards=0;groupId=undefined;drawOrder();status.textContent=saved+' imagem(ns) publicada(s).';
   }catch(error){
    if(saved){files=batch.slice(saved);publishedCards+=saved;drawOrder();}
    status.textContent=(saved?saved+' peça(s) publicada(s) antes da interrupção. ':'')+error.message;
   }finally{
    submit.disabled=images.disabled=inputTitle.disabled=false;
    carousel.disabled=publishedCards>0;
   }
    try{
    const rows=await refresh();
    if(savedIds.some(id=>!rows.some(row=>row.id===id&&row.published))){
     status.textContent='O servidor recebeu o envio, mas algumas peças ainda não aparecem na lista.';
    }
   }catch(error){status.textContent+=(status.textContent?' ':'')+'Não foi possível verificar a lista: '+error.message;}
  };
  const loadList=async()=>{
   try{await refresh();}catch(error){status.textContent=error.message;}
  };
  artworkRefresh.set(root,loadList);
  await loadList();
 }
 function brazilianWhatsApp(value){
  let digits=value.replace(/\D/g,'');
  if(/^55\d{10,11}$/.test(digits))digits=digits.slice(2);
  if(!/^[1-9]{2}(?:9\d{8}|[2-5]\d{7})$/.test(digits))throw Error('Informe um WhatsApp válido com DDD.');
  return '('+digits.slice(0,2)+') '+digits.slice(2,-4)+'-'+digits.slice(-4);
 }
 function drawPersonalized(canvas,image,number){
  const width=image.naturalWidth,height=image.naturalHeight;
  const scale=Math.min(1,1920/Math.max(width,height));
  canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  const ctx=canvas.getContext('2d');
  const footer=Math.min(canvas.height*.25,canvas.width*.115);
  const artScale=(canvas.height-footer)/height;
  const artWidth=width*artScale;
  ctx.fillStyle='#07162a';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,(canvas.width-artWidth)/2,0,artWidth,canvas.height-footer);
  ctx.fillStyle='#0c3655';ctx.fillRect(0,canvas.height-footer,canvas.width,footer);
  ctx.fillStyle='#e8faff';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.max(1,Math.round(footer*.45))+'px Arial';
  ctx.fillText('WhatsApp '+number,canvas.width/2,canvas.height-footer/2,canvas.width*.92);
 }
 function shareEnrollmentLink(consultantName){
  const link=$('consultant-enrollment-url'),status=$('consultant-copy-status'),fallback=$('consultant-copy-fallback');
  const dialog=$('consultant-share-dialog');
  const whatsapp=$('consultant-share-whatsapp');
  $('consultant-copy-enrollment').onclick=()=>{
   status.textContent='';
   fallback.hidden=true;
   const name=$('consultant-account-name')?.textContent.trim()||consultantName?.trim();
   const message=[
    name?'Olá! Meu nome é '+name+' e faço parte da equipe de consultores da SE7.':'Olá! Aqui é da equipe de consultores da SE7.',
    '',
    'Para efetivar sua matrícula na EJA Prova Única, preencha a ficha neste link:',
    link.href,
    '',
    'Na pergunta “Como você ficou sabendo do curso?”, selecione “Indicação de consultor”.',
    name?'No campo “Quem indicou?”, procure e selecione meu nome: '+name+'.':'No campo “Quem indicou?”, selecione o nome do consultor que indicou o curso.',
    '',
    'Se precisar de ajuda para preencher a ficha, pode falar comigo.'
   ].join('\n');
   whatsapp.href='https://wa.me/?text='+encodeURIComponent(message);
   dialog.showModal();
  };
  $('consultant-copy-link').onclick=async()=>{
   try{
    await navigator.clipboard.writeText(link.href);
    fallback.hidden=true;
    status.textContent='Link copiado.';
   }catch{
    fallback.value=link.href;fallback.hidden=false;fallback.select();
    let copied=false;
    try{copied=document.execCommand('copy');}catch{}
    status.textContent=copied?'Link copiado.':'Selecione e copie o link de matrícula.';
   }
  };
 }
 async function dashboard(preview,consultantName){
  const artwork=(operation,id)=>preview?SE7.api('eja-consultant-preview',{consultantId:preview,operation:'artwork-'+operation,id}):
   SE7.api('eja-consultant-artwork-'+operation,{id});
  shareEnrollmentLink(consultantName);
  const root=$('consultant-artwork'),phone=root.querySelector('[name=artwork-phone]');
  const list=root.querySelector('[data-artwork-list]'),status=root.querySelector('[role=status]');
  const dialog=$('consultant-artwork-preview'),previewStatus=dialog.querySelector('[role=status]');
  try{
   const {rows}=await artwork('list');
   if(!rows.length){list.textContent='Nenhuma peça disponível no momento.';return;}
   const groups=new Map();
   for(const piece of rows){
    const key=piece.carousel?.id;
    let entry=key?groups.get(key):undefined;
    if(!entry){
     entry=node('article');
     entry.append(node('h3',piece.title+(key?' · Carrossel':'')));
     if(key)groups.set(key,entry);
     list.append(entry);
    }
    entry.append(button(key?'Personalizar e baixar card '+piece.carousel.position:'Personalizar e baixar',async control=>{
     control.disabled=true;status.textContent='';
     try{
      const number=brazilianWhatsApp(phone.value);
      const {image}=await artwork('get',piece.id);
      const original=await loadImage('data:image/jpeg;base64,'+image);
      const canvas=dialog.querySelector('canvas');
      drawPersonalized(canvas,original,number);
      $('consultant-artwork-title').textContent=piece.title;
      previewStatus.textContent='';
      $('consultant-artwork-download').onclick=()=>{
       canvas.toBlob(blob=>{
        if(!blob){previewStatus.textContent='Não foi possível baixar a imagem.';return;}
        const url=URL.createObjectURL(blob),link=node('a');
        link.href=url;
        link.download=(piece.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')||'peca-SE7')+(key?'-card-'+piece.carousel.position:'')+'.png';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
       },'image/png');
      };
      if(!dialog.open)dialog.showModal();
     }catch(error){status.textContent=error.message;}finally{control.disabled=false;}
    }));
   }
  }catch(error){status.textContent=error.message;}
 }
 window.SE7ConsultantArtwork={manage,dashboard};
})();
