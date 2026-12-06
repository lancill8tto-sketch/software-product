import test from "node:test";
import assert from "node:assert/strict";
import {economics} from "./unit-economics.mjs";
const cases=[["single",{"priceCents":399,"documents":1},"margin",198],["compare",{"priceCents":890,"documents":3},"margin",557],["single VAT",{"priceCents":399,"documents":1,"vatBps":2200},"margin",126],["compare VAT",{"priceCents":890,"documents":3,"vatBps":2200},"margin",397],["break-even",{"priceCents":399,"documents":1},"breakEven",16],["loss",{"priceCents":399,"documents":1,"acquisitionCents":500},"breakEven",null],["fixed fee",{"priceCents":399,"documents":1},"fee",31],["compare fee",{"priceCents":890,"documents":3},"fee",38]];
for(const [n,b,k,e] of cases)test(n,()=>assert.equal(economics(b)[k],e));
test("invalid inputs",()=>assert.throws(()=>economics({priceCents:399,documents:0})));