export const billingToday=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{
 timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'
}).format(now);

export function followingDue(date){
 const [year,month]=date.split('-').map(Number);
 return new Date(Date.UTC(year,month,10)).toISOString().slice(0,10);
}
export const firstDue=date=>date.slice(8,10)<'10'?date.slice(0,7)+'-10':followingDue(date);
