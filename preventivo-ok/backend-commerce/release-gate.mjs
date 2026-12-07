export const requiredReviews=Object.freeze(["legal_review_reference","tax_registration_reference","security_review_reference","catalog_review_reference","commercial_approval_reference","privacy_notice_reference","terms_reference","consumer_rights_review_reference","processor_review_reference","retention_review_reference","acceptance_flow_review_reference","webhook_reconciliation_review_reference","delivery_recovery_review_reference","contract_confirmation_review_reference","support_operations_review_reference","operations_retention_review_reference"]);
export function releaseApproved(policy){
 return policy?.schema===1&&policy.product==="PREVENTIVO OK"&&policy.environment==="live"&&policy.sales_allowed===true&&requiredReviews.every(k=>typeof policy[k]==="string"&&policy[k].trim().length>0);
}
// These references record external human approvals; non-empty references alone are not proof of legal compliance.
