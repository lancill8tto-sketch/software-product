import test from "node:test";
import assert from "node:assert/strict";
import {economics,approvedPrices} from "./unit-economics.mjs";
const cases=[["single",{"priceCents":499,"documents":1},"margin",292],["compare",{"priceCents":1190,"documents":3},"margin",837],["single VAT",{"priceCents":499,"documents":1,"vatBps":2200},"margin",202],["compare VAT",{"priceCents":1190,"documents":3,"vatBps":2200},"margin",622],["break-even single",{"priceCents":499,"documents":1},"breakEven",11],["break-even compare",{"priceCents":1190,"documents":3},"breakEven",4],["loss",{"priceCents":499,"documents":1,"acquisitionCents":500},"breakEven",null],["single fee",{"priceCents":499,"documents":1},"fee",32],["compare fee",{"priceCents":1190,"documents":3},"fee",43]];
for(const [n,b,k,e] of cases)test(n,()=>assert.equal(economics(b)[k],e));
test("invalid inputs",()=>assert.throws(()=>economics({priceCents:499,documents:0})));
test("approved prices",()=>assert.deepEqual([approvedPrices.CHECK.priceCents,approvedPrices.COMPARE.priceCents],[499,1190]));
test("100 single + 30 compare",()=>assert.equal(100*economics(approvedPrices.CHECK).margin+30*economics(approvedPrices.COMPARE).margin-3000,51310));
