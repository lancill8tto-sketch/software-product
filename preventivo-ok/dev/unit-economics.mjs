// INTERNAL planning only. No live price or payment. Amounts in euro cents; basis points for rates. VAT scenario illustrative, not tax advice.
export const candidatePrices=Object.freeze({CHECK:Object.freeze({priceCents:399,documents:1}),COMPARE:Object.freeze({priceCents:890,documents:3})});
export function economics({priceCents,documents,vatBps=0,feeBps=150,feeFixedCents=25,analysisCents=50,acquisitionCents=100,refundReserveBps=500,fixedCents=3000}) {
 const ints=[priceCents,documents,vatBps,feeBps,feeFixedCents,analysisCents,acquisitionCents,refundReserveBps,fixedCents];
 if(ints.some(v=>!Number.isSafeInteger(v)||v<0||v>100000000)||priceCents===0||documents<1||documents>3||vatBps>10000||feeBps>10000||refundReserveBps>10000) throw Error("Invalid scenario");
 const net=Math.round(priceCents*10000/(10000+vatBps)),fee=Math.round(priceCents*feeBps/10000)+feeFixedCents,reserve=Math.round(priceCents*refundReserveBps/10000);
 const beforeAcquisition=net-fee-analysisCents*documents-reserve,margin=beforeAcquisition-acquisitionCents;
 return {net,fee,reserve,beforeAcquisition,margin,breakEven:margin>0?Math.ceil(fixedCents/margin):null,maxAcquisitionForTargetMargin:Math.max(0,beforeAcquisition-Math.ceil(net*.3))};
}
