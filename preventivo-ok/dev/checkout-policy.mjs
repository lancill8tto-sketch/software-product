// Development-only contract validator, not a payment endpoint or authorization service.
// No personal/quote data, no network, no storage. Policy MUST be supplied by trusted server config.
// Never enable from client values. Immediate execution must be classified by legal counsel.
// Returning ok does not prove payment, record consent, authorize a credit or prove delivery.
import {approvedPrices} from "./product-catalog.mjs";
export function validateCheckout(body, policy) {
  const fail=(reason)=>({ok:false,reason});
  if(!policy || policy.enabled!==true || policy.legalApproved!==true || policy.privacyApproved!==true || policy.deliveryApproved!==true || policy.paymentApproved!==true || policy.priceApproved!==true || policy.withdrawalApproved!==true) return fail("RELEASE_BLOCKED");
  if(!body || typeof body!=="object" || Array.isArray(body) || Object.getPrototypeOf(body)!==Object.prototype) return fail("INVALID_PAYLOAD");
  const required=["product","termsVersion","privacyVersion","termsAccepted","privacyAcknowledged","executionMode","earlyExecutionRequested","lossAfterCompletionAcknowledged"];
  if(Object.keys(body).length!==required.length || required.some(k=>!Object.prototype.hasOwnProperty.call(body,k))) return fail("UNEXPECTED_FIELDS");
  if(!policy.products || !Object.prototype.hasOwnProperty.call(policy.products,body.product) || typeof body.product!=="string" || !/^[A-Z_]{1,32}$/.test(body.product)) return fail("INVALID_PRODUCT");
  if(typeof policy.termsVersion!=="string" || !policy.termsVersion || typeof policy.privacyVersion!=="string" || !policy.privacyVersion || body.termsVersion!==policy.termsVersion || body.privacyVersion!==policy.privacyVersion) return fail("VERSION_MISMATCH");
  if(body.termsAccepted!==true || body.privacyAcknowledged!==true) return fail("ACCEPTANCE_REQUIRED");
  if(body.executionMode==="immediate"){
    if(body.earlyExecutionRequested!==true || body.lossAfterCompletionAcknowledged!==true) return fail("EARLY_EXECUTION_NOT_AUTHORIZED");
  } else if(body.executionMode==="after_withdrawal_period"){
    if(body.earlyExecutionRequested!==false || body.lossAfterCompletionAcknowledged!==false) return fail("INCONSISTENT_EXECUTION_MODE");
  } else return fail("INVALID_EXECUTION_MODE");
  const p=policy.products[body.product];
  if(!p||!Number.isSafeInteger(p.priceCents)||p.priceCents<=0||p.currency!=="EUR"||!Number.isSafeInteger(p.credits)||p.credits<1) return fail("PRICE_NOT_CONFIGURED");
  const approved=approvedPrices[body.product];
  if(!approved||p.priceCents!==approved.priceCents||p.currency!==approved.currency||p.credits!==approved.credits) return fail("CATALOG_MISMATCH");
  return {ok:true,order:{product:body.product,priceCents:p.priceCents,currency:p.currency,credits:p.credits,maxDocuments:approved.documents,termsVersion:body.termsVersion,privacyVersion:body.privacyVersion,termsAccepted:true,privacyAcknowledged:true,executionMode:body.executionMode,earlyExecutionRequested:body.earlyExecutionRequested,lossAfterCompletionAcknowledged:body.lossAfterCompletionAcknowledged}};
}

export const releasePolicy = Object.freeze({enabled:false,legalApproved:false,privacyApproved:false,deliveryApproved:false,paymentApproved:false,priceApproved:false,withdrawalApproved:false,termsVersion:"",privacyVersion:"",products:Object.freeze({})});
