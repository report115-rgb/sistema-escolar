(() => {
 'use strict';
 const create=(tag,text)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
 };

 function describe(answer) {
  if(answer.type==='single')return 'ABCDE'[answer.choice]||'Marcação indisponível';
  return {blank:'Em branco',multiple:'Múltiplas alternativas',rasura:'Rasura',unclear:'Leitura duvidosa'}[answer.type]
   ||'Marcação indisponível';
 }

 function render(answers) {
  const section=create('section');
  section.className='se7-marked-answers';
  section.append(create('h4','Marcações registradas no cartão'));
  if(!answers?.some(answer=>answer.type)){
   section.append(create('p','As marcações deste cartão não estão disponíveis. Consulte a foto.'));
   return section;
  }
  const groups=new Map();
  for(const answer of answers){
   const name=answer.subjectName||'Disciplina';
   if(!groups.has(name))groups.set(name,[]);
   groups.get(name).push(answer);
  }
  for(const [subject,rows] of groups){
   const group=create('details');
   group.open=groups.size===1;
   const list=create('ul');
   for(const answer of rows){
    const row=create('li');
    row.append(create('strong','Questão '+answer.number),create('span',describe(answer)));
    if(answer.annulled)row.append(create('small','Anulada'));
    if(answer.manual)row.append(create('small','Ajuste manual'));
    list.append(row);
   }
   group.append(create('summary',subject),list);
   section.append(group);
  }
  return section;
 }

 window.SE7ExamAnswers={render};
})();
