import test from "node:test";
import assert from "node:assert/strict";
import {validateCheckout,releasePolicy} from "./checkout-policy.mjs";
const policy={
  "enabled": true,
  "legalApproved": true,
  "privacyApproved": true,
  "deliveryApproved": true,
  "paymentApproved": true,
  "priceApproved": true,
  "withdrawalApproved": true,
  "termsVersion": "TEST-1",
  "privacyVersion": "TEST-1",
  "products": {
    "CHECK": {
      "priceCents": 499,
      "currency": "EUR",
      "credits": 1
    }
  }
};
const cases=[
  [
    "valid",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    true
  ],
  [
    "blocked",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": false,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "legal blocked",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": false,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "email forbidden",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true,
      "email": "example@example.invalid"
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "document forbidden",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true,
      "document": "test"
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "client price forbidden",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true,
      "priceCents": 1
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "privacy version",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "old",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "terms missing",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": false,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "early execution missing",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": false,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "loss acknowledgement missing",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": false
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "deferred",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "after_withdrawal_period",
      "earlyExecutionRequested": false,
      "lossAfterCompletionAcknowledged": false
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    true
  ],
  [
    "deferred inconsistent",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "after_withdrawal_period",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "bad product",
    {
      "product": "OTHER",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "invalid price",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": true,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 0,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ],
  [
    "delivery blocked",
    {
      "product": "CHECK",
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "termsAccepted": true,
      "privacyAcknowledged": true,
      "executionMode": "immediate",
      "earlyExecutionRequested": true,
      "lossAfterCompletionAcknowledged": true
    },
    {
      "enabled": true,
      "legalApproved": true,
      "privacyApproved": true,
      "deliveryApproved": false,
      "paymentApproved": true,
      "priceApproved": true,
      "withdrawalApproved": true,
      "termsVersion": "TEST-1",
      "privacyVersion": "TEST-1",
      "products": {
        "CHECK": {
          "priceCents": 499,
          "currency": "EUR",
          "credits": 1
        }
      }
    },
    false
  ]
];
for(const [name,body,config,expected] of cases) test(name,()=>assert.equal(validateCheckout(body,config).ok,expected));
test("production default remains blocked",()=>assert.equal(validateCheckout(cases[0][1],releasePolicy).reason,"RELEASE_BLOCKED"));
test("price only from server policy",()=>assert.equal(validateCheckout(cases[0][1],policy).order.priceCents,499));

const valid=cases[0][1];
test("approved compare",()=>{const result=validateCheckout({...valid,product:"COMPARE"},{...policy,products:{COMPARE:{priceCents:1190,currency:"EUR",credits:1}}});assert.equal(result.ok,true);assert.equal(result.order.maxDocuments,3);assert.equal(result.order.priceCents,1190);});
test("old price rejected",()=>assert.equal(validateCheckout(valid,{...policy,products:{CHECK:{priceCents:399,currency:"EUR",credits:1}}}).reason,"CATALOG_MISMATCH"));
test("old compare price rejected",()=>assert.equal(validateCheckout({...valid,product:"COMPARE"},{...policy,products:{COMPARE:{priceCents:890,currency:"EUR",credits:1}}}).reason,"CATALOG_MISMATCH"));
test("extra credits rejected",()=>assert.equal(validateCheckout(valid,{...policy,products:{CHECK:{priceCents:499,currency:"EUR",credits:3}}}).reason,"CATALOG_MISMATCH"));
