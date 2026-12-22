// Anulação excepcional do simulado de 19/12/2026, sem alterar versões impressas.
const normalized=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const subject=normalized('Saúde Indígena, Quilombola e de Comunidades Ribeirinhas');
const stem=normalized('A atuação do técnico de enfermagem na comunidade ribeirinha deve considerar, principalmente:');
export function annulledQuestions(version){
 if(version?.kind!=='simulation'||version.eventDate!=='2026-12-19')return [];
 return (version.questions||[]).flatMap((q,index)=>normalized(q.subjectName)===subject&&normalized(q.text)===stem?[{index,questionId:q.id,subjectId:q.subjectId,subjectName:q.subjectName,reason:'Questão anulada por erro de digitação; pontuação redistribuída entre as questões válidas.'}]:[]);
}
export function score(qs,answers,annulments=[]){
 const totals={},ignored=new Set(annulments.map(q=>q.index));
 qs.forEach((q,i)=>{
  const s=totals[q.subjectId]||={name:q.subjectName,total:0,correct:0,blank:0,invalid:0};
  if(ignored.has(i)){s.annulled=(s.annulled||0)+1;return;}
  const a=answers[i];s.total++;
  if(a.type==='single'&&a.choice===q.correct)s.correct++;
  if(a.type==='blank')s.blank++;
  if(['multiple','rasura'].includes(a.type))s.invalid++;
 });
 return Object.fromEntries(Object.entries(totals).map(([id,s])=>{
  if(!s.total)throw Object.assign(new Error('Disciplina sem questões válidas. Solicite análise da Direção.'),{status:409});
  return [id,{...s,grade:Math.round(s.correct/s.total*500)/100}];
 }));
}
