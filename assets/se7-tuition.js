export function tuitionFor(course,group){return {...course,...(course?.ejaMode==='modular'?course.modularFinance||{}:{}),...(group?.financeConfig||{})};}
export function validateTuition(data){const fail=m=>{throw Object.assign(Error(m),{status:400});};const count=Number(data.qtdParcelas),amount=Number(data.valorParcela),discount=Number(data.valorDesconto),day=Number(data.vencimento);if(!Number.isInteger(count)||count<1||count>60)fail('Informe de 1 a 60 parcelas.');if(!Number.isFinite(amount)||amount<=0||Math.abs(amount*100-Math.round(amount*100))>0.00001)fail('Informe um valor de parcela positivo, com até duas casas decimais.');if(!Number.isFinite(discount)||discount<0||discount>amount||Math.abs(discount*100-Math.round(discount*100))>0.00001)fail('O valor com desconto deve estar entre zero e o valor normal.');if(!Number.isInteger(day)||day<1||day>31)fail('Informe um dia de vencimento de 1 a 31.');return {qtdParcelas:count,valorParcela:amount,valorDesconto:discount,vencimento:day,valorTotal:Math.round(count*amount*100)/100};}
if(typeof window!=='undefined')window.SE7Tuition={tuitionFor,validateTuition};

export function isNursingTechnical(course){const clean=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const level=clean(course?.nivel),name=clean(course?.name);return (!level||level==='tecnico')&&/\benfermagem\b/.test(name);}
export function nursingEnrollmentDates(count,entry){
 if(!Number.isInteger(count)||count<1||count>60)throw Error('Configuração de parcelas inválida.');
 if(entry?.state!=='scheduled'||!entry.firstClassDate||!entry.startDate||!entry.enrollmentDate){
  throw Error('O calendário da turma precisa ter uma primeira aula disponível para definir o vencimento de Enfermagem.');
 }
 const beforeStart=entry.enrollmentDate<entry.firstClassDate;
 const lesson=new Date((beforeStart?entry.firstClassDate:entry.startDate)+'T12:00:00Z');
 const first=new Date(lesson);
 if(beforeStart)first.setUTCDate(first.getUTCDate()+1);
 return Array.from({length:count},(_,index)=>{
  const due=index===0?first:new Date(Date.UTC(lesson.getUTCFullYear(),lesson.getUTCMonth()+index,10,12));
  return due.toISOString().slice(0,10);
 });
}
if(typeof window!=='undefined')Object.assign(window.SE7Tuition,{isNursingTechnical,nursingEnrollmentDates});
