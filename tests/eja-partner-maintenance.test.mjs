import test from 'node:test';
import assert from 'node:assert/strict';
import {financeFixture} from './finance-fixture.mjs';
import {maintenanceAction,partnerMaintenance} from '../server/eja-partner-maintenance.mjs';
import {partnerAction,partnerReferral} from '../server/eja-partners.mjs';
import {partnerEnrollmentOffer} from '../server/eja-partner-asaas.mjs';

const notice='Estamos realizando melhorias no ambiente comercial. Por favor, aguarde.';

test('agendamento usa horário de Brasília, separa parceiros e libera no fim',async()=>{
 const db=financeFixture(),now=Date.parse('2026-12-07T18:00:00Z');
 const master={role:'master',uid:'master'},alfa={role:'parceiro',uid:'parceiro_alfa'};
 db.data.set('se7EjaPartners/'+alfa.uid,{active:true,state:'active'});
 const b={action:'eja-partner-maintenance-save',scope:alfa.uid,startsAt:'2026-12-07T15:05',endsAt:'2026-12-07T16:00',message:'Atualização'};
 await assert.rejects(maintenanceAction(db,b,alfa,now),{status:403});
 await assert.rejects(maintenanceAction(db,{...b,endsAt:'2026-02-30T16:00'},master,now),{status:400});
 await maintenanceAction(db,b,master,now);
 assert.equal(await partnerMaintenance(db,alfa.uid,null,now),null);
 const start=Date.parse('2026-12-07T18:05:00Z'),end=Date.parse('2026-12-07T19:00:00Z');
 assert.equal((await partnerMaintenance(db,alfa.uid,null,start)).message,notice);
 assert.equal(await partnerMaintenance(db,'parceiro_beta',null,start),null);
 assert.equal(await partnerMaintenance(db,alfa.uid,null,end),null);
 await maintenanceAction(db,{...b,scope:'all',immediate:true,message:'Manutenção geral'},master,now);
 assert.equal((await partnerMaintenance(db,alfa.uid,null,start)).startsAt,new Date(now).toISOString());
 assert.equal((await partnerMaintenance(db,'parceiro_beta',null,start)).message,notice);
 await maintenanceAction(db,{action:'eja-partner-maintenance-cancel',scope:'all'},master,start);
 assert.equal(await partnerMaintenance(db,'parceiro_beta',null,start),null);
 assert.equal((await partnerMaintenance(db,alfa.uid,null,start)).message,notice);
});

test('bloqueio ativo é aplicado no painel e na matrícula, com consulta de status disponível',async()=>{
 const db=financeFixture(),uid='parceiro_alfa',user={role:'parceiro',uid};
 db.data.set('se7EjaPartnerMaintenance/'+uid,{startsAt:'2000-01-01T00:00:00.000Z',endsAt:'2099-01-01T00:00:00.000Z',message:'Em manutenção'});
 const actions=['dashboard','pricing-save','charges-emit','asaas-connect'];
 for(const action of actions)
  await assert.rejects(partnerAction(db,null,{action:'eja-partner-'+action},user),{status:503,message:notice});
 await assert.rejects(partnerEnrollmentOffer(db,uid),{status:503});
 await assert.rejects(db.runTransaction(tx=>partnerReferral(db,tx,{partnerId:uid},{nivel:'Supletivo',ejaMode:'modular'})),{status:503});
 assert.equal((await partnerAction(db,null,{action:'eja-partner-maintenance-status'},user)).maintenance.message,notice);
});


test('bloqueio sem datas inicia imediatamente, aparece na lista e só termina por ação do Master',async()=>{
 const db=financeFixture(),now=Date.parse('2026-12-07T18:00:00Z'),master={role:'master',uid:'master'};
 await maintenanceAction(db,{action:'eja-partner-maintenance-save',scope:'all',indefinite:true},master,now);
 const later=Date.parse('2099-12-07T18:00:00Z');
 const maintenance=await partnerMaintenance(db,'parceiro_alfa',null,later);
 assert.deepEqual(maintenance,{startsAt:new Date(now).toISOString(),endsAt:null,message:notice});
 const listed=await maintenanceAction(db,{action:'eja-partner-maintenance-list'},master,later);
 assert.deepEqual(listed.rows,[{scope:'all',...maintenance,active:true}]);
 await maintenanceAction(db,{action:'eja-partner-maintenance-cancel',scope:'all'},master,later);
 assert.equal(await partnerMaintenance(db,'parceiro_alfa',null,later),null);
});

test('visualização do Master mostra o mesmo bloqueio do parceiro e preserva a gestão',async()=>{
 const db=financeFixture(),uid='parceiro_alfa',master={role:'master',uid:'master'};
 db.data.set('se7EjaPartners/'+uid,{name:'Alfa',active:true,state:'active',isDemo:true});
 db.data.set('se7EjaPartnerMaintenance/all',{startsAt:'2000-01-01T00:00:00.000Z',endsAt:null});
 const status={action:'eja-partner-maintenance-status',previewPartnerId:uid};
 const preview=await partnerAction(db,null,status,master);
 const own=await partnerAction(db,null,{action:status.action},{role:'parceiro',uid});
 assert.deepEqual(preview,own);
 assert.equal(preview.maintenance.endsAt,null);
 await assert.rejects(partnerAction(db,null,{action:'eja-partner-dashboard',previewPartnerId:uid},master),{status:503});
 await assert.rejects(partnerAction(db,null,status,{role:'parceiro',uid}),{status:403});
 await assert.rejects(partnerAction(db,null,{action:'eja-partner-maintenance-cancel',scope:'all',previewPartnerId:uid},master),{status:403});
 await partnerAction(db,null,{action:'eja-partner-maintenance-cancel',scope:'all'},master);
 assert.equal((await partnerAction(db,null,status,master)).maintenance,null);
});
