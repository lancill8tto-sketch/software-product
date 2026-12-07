import {createHash,timingSafeEqual} from "node:crypto";
const must=(v,m)=>{if(!v)throw Error(m)};
const hash=x=>createHash("sha256").update(x).digest("hex");
const digest=x=>hash(JSON.stringify(x));
export function loadLegalBundle(raw,expectedHash){
 must(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=250000&&/^[a-f0-9]{64}$/.test(expectedHash||"")&&hash(raw)===expectedHash,"Approved legal document bundle required");
 const b=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
 must(b?.schema===1&&b.product==="PREVENTIVO OK"&&b.status==="approved"&&b.amountCents===1500&&b.currency==="EUR"&&b.noAutomaticWaiver===true,"Invalid legal bundle");
 for(const k of ["version","terms","privacy"]){must(typeof b[k]==="string"&&b[k].trim()&&b[k].length<100000&&!/\bBOZZA\b|NON PUBBLICABILE|\[da confermare\]/i.test(b[k]),"Incomplete legal document")}
 must(/^[A-Za-z0-9._-]{1,60}$/.test(b.version)&&b.terms.length>=200&&b.privacy.length>=200,"Incomplete legal document");
 return Object.freeze({version:b.version,terms:b.terms,privacy:b.privacy,bundleHash:expectedHash,termsHash:hash(b.terms),privacyHash:hash(b.privacy),amountCents:1500,currency:"EUR"});
}
export function legalOffer(bundle,a,auth,source,now){
 must(bundle&&auth?.verified===true&&auth.ownerId===a.ownerId&&auth.contactHash===a.contactHash&&a.confirmed===true,"Legal offer not available");
 must(typeof source?.offerId==="string"&&source.offerId.length===64&&Number.isSafeInteger(a.expires)&&now<a.expires,"Analysis expired");
 const offerId=digest([bundle.bundleHash,bundle.version,a.id,auth.ownerId,auth.contactHash,source.offerId,1500,"EUR",a.expires]);
 return {offerId,version:bundle.version,bundleHash:bundle.bundleHash,termsHash:bundle.termsHash,privacyHash:bundle.privacyHash,amountCents:1500,currency:"EUR",expires:a.expires};
}
export function acceptLegal(bundle,a,auth,source,submitted,now){
 const o=legalOffer(bundle,a,auth,source,now);
 must(submitted?.acceptedTerms===true&&submitted.acknowledgedPrivacy===true&&typeof submitted.legalOfferId==="string"&&/^[a-f0-9]{64}$/.test(submitted.legalOfferId)&&timingSafeEqual(Buffer.from(o.offerId,"hex"),Buffer.from(submitted.legalOfferId,"hex")),"Explicit current legal acceptance required");
 return {...o,acceptedAt:now,acceptedTerms:true,acknowledgedPrivacy:true,automaticWithdrawalWaiver:false};
}
