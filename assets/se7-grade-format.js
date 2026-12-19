/* Formatação visual de notas: elimina zeros decimais sem modificar o registro acadêmico. */
(()=>{const numeric=value=>{
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 if(typeof value!=='string'||!/^[-+]?\d+(?:[.,]\d+)?$/.test(value.trim()))return null;
 const n=Number(value.trim().replace(',','.'));return Number.isFinite(n)?n:null;
};
const format=(value,fallback='—')=>{
 const n=numeric(value);if(n===null)return fallback;
 if(typeof value==='string'){
  const parts=value.trim().replace(',','.').split('.');
  const whole=String(Number(parts[0])),fraction=(parts[1]||'').replace(/0+$/,'');
  return whole+(fraction?','+fraction:'');
 }
 return n.toLocaleString('pt-BR',{useGrouping:false,maximumFractionDigits:12});
};
window.SE7GradeFormat={numeric,format,input:value=>format(value,'').replace(',','.')};})();
