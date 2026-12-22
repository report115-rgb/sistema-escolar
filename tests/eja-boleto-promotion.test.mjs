import test from 'node:test';import assert from 'node:assert/strict';
import {settings,currentOffer,contractFor} from '../server/eja-policy.mjs';
const normal={active:true,cashCents:140000,installmentCents:150000,revision:9};
const cfg=settings({...normal,cashPromotion:{cashCents:120000,endsOn:'2026-12-19'}});
const active=new Date('2026-12-20T02:59:59Z'),expired=new Date('2026-12-20T03:00:00Z');
test('promo vigente até fim de 19/12: 1200 vista, 1300 boleto, 1500 cartão',()=>{
 const offer=currentOffer(cfg,active);assert.deepEqual(offer,{cashCents:120000,boletoCents:130000,installmentCents:150000,revision:'promo-9'});
 const quote={pricingRevision:offer.revision};
 assert.equal(contractFor({...quote,paymentMode:'cash'},cfg,active).totalCents,120000);
 const boleto=contractFor({...quote,paymentMode:'boleto'},cfg,active);
 assert.equal(boleto.totalCents,130000);assert.equal(boleto.firstCents,65000);assert.equal(boleto.secondCents,65000);
 assert.equal(contractFor({...quote,paymentMode:'card'},cfg,active).totalCents,150000);
 assert.throws(()=>contractFor({paymentMode:'boleto',pricingRevision:9},cfg,active),{status:409});
});
test('expiração sem prorrogar a promoção nem alterar cartão',()=>{
 assert.deepEqual(currentOffer(cfg,expired),{cashCents:140000,boletoCents:150000,installmentCents:150000,revision:9});
 assert.throws(()=>contractFor({paymentMode:'boleto',pricingRevision:'promo-9'},cfg,expired),{status:409});
 assert.equal(contractFor({paymentMode:'boleto',pricingRevision:9},cfg,expired).totalCents,150000);
});
test('configuração explicitamente desligada ou outra promoção não recebe boleto automático',()=>{
 for(const cashPromotion of [{cashCents:120000,endsOn:'2026-12-19',boletoCents:null},{cashCents:120000,endsOn:'2026-12-20'}]){
  assert.equal(currentOffer(settings({...normal,cashPromotion}),active).boletoCents,150000);
 }
 assert.throws(()=>settings({...normal,cashPromotion:{cashCents:120000,endsOn:'2026-12-19',boletoCents:130001}}),{status:400});
});
