export const designVersion='institucional-2026-10-v1';
export const reliefPath='M400-80h130l280 365q30 40 0 80L565 685H400l270-360Z';
export async function createDesign(pdf,institution={}){const {rgb}=PDFLib;pdf.registerFontkit(fontkit);const [font,bold]=await Promise.all(['regular','bold'].map(async n=>{const r=await fetch('/assets/vendor/receipt-sans-'+n+'.ttf');if(!r.ok)throw Error('Fonte institucional indisponível.');return pdf.embedFont(await r.arrayBuffer(),{subset:true});}));const r=await fetch('/assets/se7-workforce-symbol.png');if(!r.ok)throw Error('Logomarca institucional indisponível.');const logo=await pdf.embedPng(await r.arrayBuffer()),blue=rgb(.07,.25,.46),gray=rgb(.36,.42,.48),ink=rgb(.1,.16,.22),light=rgb(.93,.96,.98),clean=s=>String(s??'').replace(/[\x00-\x1f]/g,' ');
 const wrap=(text,f=font,size=9.5,w=523)=>{let row='',lines=[];for(const c of clean(text)){if(row&&f.widthOfTextAtSize(row+c,size)>w){const cut=row.lastIndexOf(' ');if(cut>0){lines.push(row.slice(0,cut));row=row.slice(cut+1);}else{lines.push(row);row='';}}row+=c;}if(row)lines.push(row);return lines;};
 function relief(page){page.drawSvgPath(reliefPath,{x:-375,y:842,scale:.936,color:rgb(.145,.51,.725),opacity:.045});}
 function header(page,{label='',demo=false}={}){relief(page);page.drawImage(logo,{x:36,y:778,width:65,height:39});wrap(institution.name||institution.razao||'Instituição de ensino',bold,10,440).slice(0,2).forEach((s,i)=>page.drawText(s,{x:115,y:804-i*13,size:10,font:bold,color:blue}));page.drawText('CNPJ: '+clean(institution.cnpj||'Não informado'),{x:115,y:769,size:8,font,color:gray});page.drawLine({start:{x:36,y:758},end:{x:559,y:758},thickness:.7,color:blue});if(label||demo)page.drawText(demo?'DEMONSTRAÇÃO - DADOS FICTÍCIOS - SEM VALIDADE':clean(label),{x:36,y:742,size:8.5,font:bold,color:demo?rgb(.7,.28,.04):blue});}
 function completeHeader(page,{label=''}){
  relief(page);
  page.drawImage(logo,{x:36,y:778,width:65,height:39});
  let y=808;
  const identity=[
   [institution.name||institution.razao||'Instituição de ensino',bold,10,blue],
   [institution.name&&institution.razao!==institution.name?institution.razao:'',font,8.5,ink],
   [['CNPJ: '+(institution.cnpj||'Não informado'),institution.stateRegistration&&'IE: '+institution.stateRegistration].filter(Boolean).join(' · '),font,8.5,gray],
   [[institution.municipalRegistration&&'IM: '+institution.municipalRegistration,institution.end].filter(Boolean).join(' · '),font,8.5,gray]
  ];
  for(const [value,type,size,color] of identity){
   for(const line of wrap(value,type,size,444)){
    page.drawText(line,{x:115,y,size,font:type,color});
    y-=size+4;
   }
  }
  y=Math.min(y-2,763);
  page.drawLine({start:{x:36,y},end:{x:559,y},thickness:.7,color:blue});
  if(label)page.drawText(clean(label),{x:36,y:y-16,size:8.5,font:bold,color:blue});
  return y-41;
 }
 function footer(page,index,total,code=''){page.drawLine({start:{x:36,y:45},end:{x:559,y:45},thickness:.5,color:rgb(.8,.85,.9)});page.drawText(clean(code).slice(0,80)+' | Página '+index+' de '+total,{x:36,y:30,size:7,font,color:gray});}
 return {font,bold,logo,blue,gray,ink,light,clean,wrap,relief,header,completeHeader,footer};}
export async function createWriter(institution,options={}){const {PDFDocument,rgb}=PDFLib,pdf=await PDFDocument.create(),d=await createDesign(pdf,institution);let page,y;function next(){page=pdf.addPage([595.28,841.89]);if(options.completeInstitutionHeader)y=d.completeHeader(page,options);else{d.header(page,options);y=717;}return page;}const need=n=>{if(y-n<65)next();};function line(text,{size=9.5,strong=false,color=d.ink}={}){const f=strong?d.bold:d.font;for(const s of d.wrap(text,f,size)){need(size+6);page.drawText(s,{x:36,y,size,font:f,color});y-=size+5;}y-=3;}function heading(text){need(65);y-=9;page.drawRectangle({x:36,y:y-6,width:523,height:23,color:d.light});line(text,{size:10,strong:true,color:d.blue});y-=8;}
 function paragraph(text){
  const size=9.5,lineHeight=14.5;
  const plain=d.clean(text).trim().replace(/\s+/g,' ');
  const list=plain.match(/^(?:[•▪◦–-]|\d{1,3}[.)])\s+/);
  const marker=list?.[0]||'';
  const indent=marker?d.font.widthOfTextAtSize(marker,size):0;
  const width=523-indent;
  const lines=d.wrap(plain.slice(marker.length),d.font,size,width).map(value=>value.trim()).filter(Boolean);
  const draw=(value,x)=>page.drawText(value,{x,y,size,font:d.font,color:d.ink});
  const spaceWidth=d.font.widthOfTextAtSize(' ',size);
  for(const [index,row] of lines.entries()){
   need(lineHeight);
   if(index===0&&marker)draw(marker.trim(),36);
   const words=row.split(' ');
   if(index===lines.length-1||words.length===1){
    draw(row,36+indent);
   }else{
    const rowWidth=d.font.widthOfTextAtSize(row,size);
    const gap=spaceWidth+Math.max(0,width-rowWidth)/(words.length-1);
    let x=36+indent;
    for(const word of words){
     draw(word,x);
     x+=d.font.widthOfTextAtSize(word,size)+gap;
    }
   }
   y-=lineHeight;
  }
  if(lines.length)y-=5;
 }
 function fields(rows){for(const [label,value]of rows)line(label+': '+(value||'Não informado'),{size:9});}
 function table(headers,rows,widths){const size=8,w=widths||headers.map(()=>523/headers.length);function row(values,head=false){const lines=values.map((v,i)=>d.wrap(v,head?d.bold:d.font,size,w[i]-12)),h=Math.max(...lines.map(l=>l.length),1)*12+12;if(h>640)throw Error('Linha de tabela extensa demais. Revise os dados.');if(y-h<65){next();if(!head)row(headers,true);}let x=36;for(let n=0;n<values.length;n++){page.drawRectangle({x,y:y-h,width:w[n],height:h,borderColor:rgb(.8,.85,.9),borderWidth:.5,...(head?{color:d.light}:{})});for(let j=0;j<lines[n].length;j++)page.drawText(lines[n][j],{x:x+6,y:y-13-j*12,size,font:head?d.bold:d.font,color:d.ink});x+=w[n];}y-=h;}need(60);row(headers,true);for(const r of rows)row(r);y-=12;}
 function signatures(people){need(Math.ceil(people.length/2)*114+50);heading('ASSINATURAS');for(let n=0;n<people.length;n++){const x=36+(n%2)*269,top=y-Math.floor(n/2)*113,[label,name,doc]=people[n];page.drawRectangle({x,y:top-100,width:254,height:100,borderColor:rgb(.68,.76,.82),borderWidth:.65});page.drawText(label,{x:x+9,y:top-15,size:8,font:d.bold,color:d.blue});page.drawText('Espaço reservado à assinatura digital',{x:x+9,y:top-39,size:8,font:d.font,color:d.gray});d.wrap(name||'Nome: __________________________',d.font,8,235).slice(0,2).forEach((s,j)=>page.drawText(s,{x:x+9,y:top-65-j*11,size:8,font:d.font,color:d.ink}));page.drawText(doc||'________________________________',{x:x+9,y:top-91,size:8,font:d.font,color:d.gray});}y-=Math.ceil(people.length/2)*113+8;}
 async function qr(url,{title='VALIDAÇÃO DO REGISTRO DE EMISSÃO',details=[]}={}){need(112);const h=document.createElement('div');new QRCode(h,{text:url,width:200,height:200,correctLevel:QRCode.CorrectLevel.M});const canvas=h.querySelector('canvas');if(!canvas)throw Error('Não foi possível gerar o QR Code.');const image=await pdf.embedPng(canvas.toDataURL('image/png'));page.drawImage(image,{x:36,y:y-86,width:86,height:86});[title,...details].forEach((t,i)=>d.wrap(t,i===0?d.bold:d.font,8,420).forEach((s,j)=>page.drawText(s,{x:136,y:y-16-i*23-j*10,size:8,font:i===0?d.bold:d.font,color:d.gray})));y-=105;}
 async function finish(code=''){const pages=pdf.getPages();pages.forEach((p,i)=>d.footer(p,i+1,pages.length,code));return new Blob([await pdf.save()],{type:'application/pdf'});}next();return {pdf,...d,next,need,line,paragraph,heading,fields,table,signatures,qr,finish,get page(){return page;},get y(){return y;},set y(v){y=v;}};}
