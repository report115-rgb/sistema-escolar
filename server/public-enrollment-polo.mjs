import {requirePolo} from './polos.mjs';

export function needsEnrollmentPolo(course){
 return course.ejaMode!=='prova-unica'&&(course.ejaMode!=='modular'||course.modularDelivery==='presencial');
}

export function enrollmentPoloIds(courseId,classes,available){
 const configured=new Set(classes.filter(group=>group.courseId===courseId&&group.poloId&&!group.autoOnline).map(group=>group.poloId));
 return available.filter(id=>!configured.size||configured.has(id));
}

export async function publicEnrollmentPolo(db,courseId,course,requested){
 if(!needsEnrollmentPolo(course))return {id:'',name:''};
 const polo=await requirePolo(db,requested);
 const groups=await db.collection('classes').where('courseId','==',courseId).get();
 if(!enrollmentPoloIds(courseId,groups.docs.map(doc=>doc.data()),[polo.id]).length){
  throw Object.assign(Error('Selecione um polo que ofereça o curso escolhido.'),{status:400});
 }
 return polo;
}
