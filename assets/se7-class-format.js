export function ejaClassPrefix(course){return course?.ejaMode==='prova-unica'?'EJA-PU':course?.ejaMode==='modular'?'EJA-MOD-'+(course.ejaStage==='medio'?'MED':'FUND'):null;}
export function className(course,number){const eja=ejaClassPrefix(course);if(eja)return eja+'-'+String(number).padStart(3,'0');const raw=String(course?.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'');const technical=/tecnic/i.test(raw)||String(course?.sigla||'').toUpperCase()==='TEC';let area=/enfermagem/i.test(raw)?'ENF':/informatica/i.test(raw)?'INFO':/eja/i.test(raw)?'EJA':String(course?.sigla||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(!area||area==='TEC'){const words=raw.replace(/tecnico|tecnica|curso|\bem\b|\bde\b|\bdo\b|\bda\b/gi,' ').trim().split(/\s+/).filter(Boolean);area=words.length===1?words[0].slice(0,4).toUpperCase():words.map(w=>w[0]).join('').toUpperCase();}return (technical?'TEC • ':'')+(area||'TUR')+'-'+String(number).padStart(3,'0');}
export function classDetails(group={}){const days=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];const time=v=>v?String(Number(v.slice(0,2)))+(v.slice(3)==='00'?'h':'h'+v.slice(3)):'';return {days:(group.weekdays||[]).map(d=>days[d]).join(', ')||'A definir',hours:group.startTime&&group.endTime?'Das '+time(group.startTime)+' às '+time(group.endTime):'A definir',semester:group.ejaMode==='prova-unica'?'Etapa única':group.ejaMode==='modular'?(group.ejaStage==='medio'?'Ensino Médio':'Ensino Fundamental'):group.stage?group.stage+'º semestre':'Não informado'};}
export const acceptsNewStudents=group=>group?.admissionsBlocked!==true&&group?.enrollmentStatus!=='closed';
export function classScheduleLabel(group){
 const start=group?.startTime,end=group?.endTime;
 const valid=/^([01]\d|2[0-3]):[0-5]\d$/;
 if(typeof start!=='string'||typeof end!=='string'||!valid.test(start)||!valid.test(end)||end<=start)return '';
 const shift=start<'12:00'?'Matutino':start<'18:00'?'Vespertino':'Noturno';
 return shift+' · '+start+' às '+end;
}
if(typeof window!=='undefined')window.SE7ClassFormat={className,classDetails,ejaClassPrefix,acceptsNewStudents,classScheduleLabel};
