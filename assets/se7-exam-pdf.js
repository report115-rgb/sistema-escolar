(()=>{const {PDFDocument,rgb}=PDFLib;const regular='/assets/vendor/receipt-sans-regular.ttf',bold='/assets/vendor/receipt-sans-bold.ttf';
function qr(text){const host=document.createElement('div');new QRCode(host,{text,width:220,height:220,correctLevel:QRCode.CorrectLevel.M});return host.querySelector('canvas').toDataURL('image/png');}
async function make(sets){const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);const f=await pdf.embedFont(await (await fetch(regular)).arrayBuffer()),b=await pdf.embedFont(await (await fetch(bold)).arrayBuffer());const ink=rgb(.08,.13,.22),blue=rgb(.04,.2,.42);const design=await import('/assets/se7-document-design.js').then(m=>m.createDesign(pdf,sets[0]?.institution||{})),logo=design.logo;
const text=(p,s,x,y,size=10,font=f)=>p.drawText(String(s||''),{x,y,size,font,color:ink});
const wrap=(s,size,width,font=f)=>{const lines=[];for(const paragraph of String(s).split('\n')){let line='';for(const word of paragraph.split(/\s+/)){const next=line?line+' '+word:word;if(font.widthOfTextAtSize(next,size)>width&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);}return lines;};
for(const set of sets){const v=set.version,teacherLabel=v.questions.some(q=>q.teacherNames?.length)?'Responsável: ':'Professor(a): ',qrImg=await pdf.embedPng(qr('SE7:EXAM:1:'+v.token+':CARD'));let pageNo=0,current,y;const header=(p,label,codeImg)=>{design.relief(p);if(logo){const dim=logo.scale(Math.min(90/logo.width,43/logo.height));p.drawImage(logo,{x:35,y:771+(55-dim.height)/2,width:dim.width,height:dim.height});}text(p,label,142,816,12,b);text(p,'Aluno: '+v.studentName,142,800,10,b);text(p,'Curso: '+v.courseName,142,785,9);text(p,'Semestre: '+v.semester+' • Data: '+v.eventDate.split('-').reverse().join('/'),142,771,9);text(p,teacherLabel+v.teacherName,35,745,9);text(p,'Turma: '+v.className+' • Matrícula: '+v.studentCode,35,731,9);p.drawImage(codeImg,{x:491,y:762,width:69,height:69});p.drawLine({start:{x:35,y:719},end:{x:560,y:719},thickness:.7,color:blue});};
const addPage=async()=>{pageNo++;current=pdf.addPage([595.28,841.89]);const q=await pdf.embedPng(qr('SE7:EXAM:1:'+v.token+':P'+pageNo));header(current,v.title,q);current.drawLine({start:{x:36,y:45},end:{x:559,y:45},thickness:.5,color:rgb(.8,.85,.9)});text(current,'Página '+pageNo+' • Versão '+v.id.slice(0,10)+(v.id.startsWith('SIMULACAO')?' • SIMULAÇÃO SEM VALIDADE':''),35,23,8);y=695;return current;};
const drawJustified=(page,line,x,baseline,width,size,font,justify)=>{const words=String(line).trim().split(/\s+/).filter(Boolean);if(!justify||words.length<2){text(page,line,x,baseline,size,font);return;}const total=words.reduce((sum,w)=>sum+font.widthOfTextAtSize(w,size),0),space=(width-total)/(words.length-1);if(space<0||space>35){text(page,line,x,baseline,size,font);return;}let px=x;for(const word of words){text(page,word,px,baseline,size,font);px+=font.widthOfTextAtSize(word,size)+space;}};
const drawParagraph=(page,value,x,baseline,width,size,font,leading)=>{const lines=wrap(value,size,width,font);lines.forEach((line,i)=>drawJustified(page,line,x,baseline-i*leading,width,size,font,i<lines.length-1));return lines.length*leading;};
await addPage();text(current,'ATENÇÃO! ORIENTAÇÕES IMPORTANTES — LEIA ATENTAMENTE',35,y,10,b);y-=16;const intro='Caro(a) aluno(a), confira seus dados. Responda exclusivamente no cartão-resposta ao final deste caderno. Preencha uma única alternativa por questão. Marcação múltipla, rasura sem resposta única ou questão em branco recebem zero ponto.';y-=drawParagraph(current,intro,35,y,525,10,b,13);y-=10;
for(let i=0;i<v.questions.length;i++){
const q=v.questions[i],newSubject=i===0||String(v.questions[i-1].subjectId||v.questions[i-1].subjectName)!==String(q.subjectId||q.subjectName);
const questionLines=wrap((i+1)+'. '+q.text,11,520,b),alts=q.options.map((a,j)=>wrap(String.fromCharCode(65+j)+') '+a,10,510));
const questionHeight=questionLines.length*14+4+alts.reduce((n,a)=>n+a.length*13+2,0)+11;
const subjectLines=newSubject?wrap('DISCIPLINA: '+q.subjectName,11,520,b):[];
if(newSubject&&q.teacherNames?.length){
 subjectLines.push(...wrap((q.teacherNames.length===1?'Docente: ':'Docentes: ')+q.teacherNames.join(' · '),11,520,b));
}
const subjectHeight=newSubject?subjectLines.length*15+13:0;
const totalHeight=questionHeight+subjectHeight;
if(y-Math.min(totalHeight,625)<54)await addPage();
if(newSubject){if(y<690){current.drawLine({start:{x:35,y:y},end:{x:560,y:y},thickness:.6,color:blue});y-=17;}else y-=3;for(const line of subjectLines){text(current,line,35,y,11,b);y-=15;}y-=10;}
const writeLines=async(lines,x,width,size,font,leading)=>{
 for(const [index,line] of lines.entries()){
  if(y-leading<54){
   await addPage();
   text(current,'Questão '+(i+1)+' — continuação',35,y,10,b);
   y-=17;
  }
  drawJustified(current,line,x,y,width,size,font,index<lines.length-1);
  y-=leading;
 }
};
await writeLines(questionLines,35,520,11,b,14);
y-=4;
for(const alt of alts){
 await writeLines(alt,45,510,10,f,13);
 y-=2;
}
y-=11;
}
const p=pdf.addPage([595.28,841.89]),sx=595.28/1000,sy=841.89/1414,xy=([x,y])=>({x:x*sx,y:841.89-y*sy}),T=(s,x,y,size=10,font=f)=>text(p,s,x*sx,841.89-y*sy,size,font);
for(const center of SE7OMR.layout.markers){const pos=xy([center[0]-14,center[1]+14]);p.drawRectangle({...pos,width:28*sx,height:28*sy,color:rgb(0,0,0)});}
if(logo){const dim=logo.scale(Math.min(125/logo.width,62/logo.height));p.drawImage(logo,{x:85*sx,y:841.89-170*sy,width:dim.width,height:dim.height});}p.drawLine({start:{x:85*sx,y:841.89-180*sy},end:{x:760*sx,y:841.89-180*sy},thickness:.6,color:blue});T('CARTÃO-RESPOSTA',340,120,15,b);T(v.title,340,153,8,b);p.drawImage(qrImg,{x:810*sx,y:841.89-250*sy,width:130*sx,height:130*sy});T('Aluno: '+v.studentName,85,215,11,b);T('Curso: '+v.courseName+' • Turma: '+v.className,85,245,9);T('Semestre: '+v.semester+' • Data: '+v.eventDate.split('-').reverse().join('/'),85,272,9);T(teacherLabel+v.teacherName,85,297,9);T('Preencha completamente UMA bolha por questão, com caneta preta ou azul.',85,330,9,b);T('Não dobre. Não risque os quadrados de alinhamento ou o QR Code.',85,353,8);const rows=SE7OMR.layout.bubbles(v.questions.length);const groups=[];v.questions.forEach((q,i)=>{const name=String(q.subjectName||'Disciplina');const last=groups[groups.length-1];if(last&&last.name===name)last.end=i+1;else groups.push({name,start:i+1,end:i+1});});const bottomBubbleY=Math.max(...rows.flat().map(center=>center[1]));const legendTop=Math.max(1236,bottomBubbleY+35);T('QUESTÕES POR DISCIPLINA',85,legendTop,9,b);const perColumn=Math.ceil(groups.length/2);groups.forEach((g,i)=>{const col=Math.floor(i/perColumn),row=i%perColumn;const label=String(g.start).padStart(2,'0')+'–'+String(g.end).padStart(2,'0')+'  '+g.name;const maxWidth=col===0?380:360;const clipped=label.length>52?label.slice(0,49)+'…':label;T(clipped,85+col*445,legendTop+17+row*15,8);});rows.forEach((r,i)=>{T(String(i+1).padStart(2,'0'),r[0][0]-100,r[0][1]+6,10,b);r.forEach((c,j)=>{p.drawEllipse({...xy(c),xScale:13*sx,yScale:13*sy,borderWidth:.7,borderColor:rgb(0,0,0)});T(String.fromCharCode(65+j),c[0]-5,c[1]-19,8);});});T('Assinatura do aluno: ___________________________________________',85,1320,10);T('Matrícula: '+v.studentCode+' • Versão: '+v.id.slice(0,14),85,1340,8);T('Página '+(pageNo+1),850,1340,8);T('Esta folha corresponde exclusivamente à prova nominal identificada acima.',85,1360,8);
}
return pdf.save();}
async function show(sets){const bytes=await make(sets),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),d=document.createElement('dialog');d.className='se7-exam-dialog';const frame=document.createElement('iframe');frame.src=url;frame.style.cssText='width:100%;height:70vh;border:0;background:white';const a=document.createElement('a');a.href=url;a.download='avaliacoes-nominais-SE7.pdf';a.textContent='Baixar PDF';a.className='se7-exam-button';const close=document.createElement('button');close.textContent='Fechar';close.onclick=()=>d.close();d.append(a,close,frame);d.onclose=()=>{d.remove();URL.revokeObjectURL(url);};document.body.append(d);d.showModal();}
window.SE7ExamPDF={make,show,qr};})();
