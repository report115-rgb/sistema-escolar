// Compatibilidade entre matrículas da ficha online e cadastros do Matriz.
const clean=v=>typeof v==='string'?v.trim():typeof v==='number'&&Number.isFinite(v)?String(v):'';
const first=(...values)=>values.map(clean).find(Boolean)||'';
const aliases={cep:['cep'],street:['logradouro','endereco','street'],number:['numero','number'],district:['bairro','neighborhood','district'],city:['cidade','city'],state:['estado','state']};
function splitLegacy(value){
 const raw=clean(value);if(!raw)return null;
 // Formato histórico da ficha online: Rua, nº Número, Bairro - Cidade/UF (CEP: CEP).
 const m=raw.match(/^(.+?),\s*n\s*[º°o.]\s*([^,]+),\s*(.+?)\s+[-–—]\s+([^/]+)\s*\/\s*([A-Za-z]{2})(?:\s*\(CEP:\s*([\d.-]+)\))?\s*$/i);
 if(m)return {street:clean(m[1]),number:clean(m[2]),district:clean(m[3]),city:clean(m[4]),state:m[5].toUpperCase(),cep:clean(m[6])};
 // Endereço parcial com número explícito e bairro, sem supor a cidade.
 const p=raw.match(/^(.+?),\s*n\s*[º°o.]\s*([^,]+),\s*([^,()]+)$/i);
 return p?{street:clean(p[1]),number:clean(p[2]),district:clean(p[3])}:null;
}
export function resolveStudentAddress(data={}){
 const pt=first(data.endereco,data.logradouro),en=first(data.street),full=first(data.address);
 const ptParsed=splitLegacy(pt),enParsed=splitLegacy(en),legacy=ptParsed||splitLegacy(full)||enParsed;
 const street=first(ptParsed?(enParsed?.street||en||ptParsed.street):pt,enParsed?.street||en,legacy?.street,full);
 return {cep:first(data.cep,legacy?.cep),street,number:first(data.numero,data.number,legacy?.number),district:first(data.bairro,data.neighborhood,data.district,legacy?.district),city:first(data.cidade,data.city,legacy?.city),state:first(data.estado,data.state,legacy?.state).toUpperCase()};
}
export function studentAddressFields(a={}){
 const cep=clean(a.cep),street=clean(a.street),number=clean(a.number),district=clean(a.district),city=clean(a.city),state=clean(a.state).toUpperCase();
 const local=[city,state].filter(Boolean).join('/'),line=[street,number?'nº '+number:'',district].filter(Boolean).join(', ');
 const address=[line,local].filter(Boolean).join(' - ')+(cep?' (CEP: '+cep+')':'');
 return {cep,endereco:street,logradouro:street,numero:number,bairro:district,cidade:city,estado:state,street,number,neighborhood:district,city,state,address:address.trim()};
}
export function studentAddressPatch(input={},previous={}){
 if(!Object.values(aliases).flat().some(k=>Object.hasOwn(input,k))&&!Object.hasOwn(input,'address'))return {};
 const old=resolveStudentAddress(previous),current=resolveStudentAddress(input);
 const result={...old};
 for(const [key,keys] of Object.entries(aliases)){
  if(keys.some(k=>Object.hasOwn(input,k)))result[key]=current[key];
  else if(current[key])result[key]=current[key];
 }
 return studentAddressFields(result);
}
if(typeof window!=='undefined')window.SE7StudentAddress={resolve:resolveStudentAddress,fields:studentAddressFields,patch:studentAddressPatch};
