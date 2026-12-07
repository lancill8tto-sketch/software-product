import {createHmac,timingSafeEqual} from "node:crypto";
const must=(v,m)=>{if(!v)throw Error(m)};
const id=(s,p)=>typeof s==="string"&&new RegExp("^"+p+"_[a-z0-9]{26}$").test(s);
export const validTransaction=s=>id(s,"txn");
export const validEvent=s=>id(s,"evt");
function verifyAuthenticatedEvent(raw,header,secret,now,diagnostic){
 must(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=1024*1024,"Invalid webhook body");
 must(typeof header==="string"&&header.length<=2048&&typeof secret==="string"&&secret.length>=16,"Missing webhook authentication");
 const parts=header.split(";").map(s=>s.trim().split("=")),timestamps=parts.filter(p=>p[0]==="ts").map(p=>p[1]),sigs=parts.filter(p=>p[0]==="h1").map(p=>p[1]);
 must(timestamps.length===1&&/^\d{10}$/.test(timestamps[0])&&sigs.length>0&&sigs.length<=8,"Invalid signature header");
 const ts=timestamps[0];must(Math.abs(now-Number(ts)*1000)<=5000,"Expired webhook signature");
 const expected=createHmac("sha256",secret).update(ts+":").update(raw).digest();
 must(sigs.some(s=>/^[a-f0-9]{64}$/i.test(s)&&timingSafeEqual(expected,Buffer.from(s,"hex"))),"Invalid signature");
 const event=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));must(event&&typeof event==="object"&&!Array.isArray(event)&&(validEvent(event.event_id)||(diagnostic&&id(event.event_id,"ntfsimevt")))&&typeof event.event_type==="string","Invalid webhook event");
 return event;
}
export function verifySignature(raw,header,secret,now=Date.now()){return verifyAuthenticatedEvent(raw,header,secret,now,false)}
// Simulator IDs are accepted solely in the locked, non-commercial diagnostic path.
export function verifyDiagnosticSignature(raw,header,secret,now=Date.now()){return verifyAuthenticatedEvent(raw,header,secret,now,true)}
export function configCheck(c){
 must(c&&((c.mode==="sandbox"&&c.checkout_enabled===true&&c.delivery_enabled===true&&c.release_approved===false)||(c.mode==="live"&&((c.checkout_enabled===false&&c.delivery_enabled===false&&c.release_approved===false)||(c.checkout_enabled===true&&c.delivery_enabled===true&&c.release_approved===true)))),"Invalid commercial configuration");
 must(c.currency==="EUR"&&c.gross_cents===1500&&c.billing==="one_time"&&id(c.price_id,"pri")&&id(c.product_id,"pro"),"Invalid price configuration");
}
export function assertPrice(price,c){
 must(price?.id===c.price_id&&price.product_id===c.product_id&&price.status==="active"&&price.billing_cycle===null&&price.trial_period===null&&price.unit_price?.amount==="1500"&&price.unit_price?.currency_code==="EUR"&&price.tax_mode==="internal"&&Array.isArray(price.unit_price_overrides)&&price.unit_price_overrides.length===0&&price.quantity?.minimum===1&&price.quantity?.maximum===1,"Price must be EUR 15 gross, one-time, fixed quantity and no overrides");
}
export function reconcileCompleted(tx,o){
 const items=tx?.items,tot=tx?.details?.totals;
 must(tx?.id===o.transactionId&&tx.status==="completed"&&tx.collection_mode==="automatic"&&tx.currency_code==="EUR"&&tx.custom_data?.po_order===o.id,"Transaction not bound or not completed");
 must(Array.isArray(items)&&items.length===1&&items[0].quantity===1&&items[0].price?.id===o.priceId&&items[0].price?.product_id===o.productId&&items[0].price?.billing_cycle===null,"Unexpected price or quantity");
 must(tot?.currency_code==="EUR"&&tot.grand_total==="1500"&&tot.total==="1500"&&tot.balance==="0"&&tot.credit==="0"&&tot.discount==="0","Unexpected checkout amount");
 const captured=(tx.payments||[]).filter(p=>p.status==="captured");
 must(captured.length===1&&captured[0].amount==="1500","Payment not captured in full");
 return true;
}
export function revokedAdjustment(a,transactionId){
 return a?.transaction_id===transactionId&&((a.action==="refund"&&["approved","pending_approval"].includes(a.status))||["chargeback","chargeback_warning"].includes(a.action));
}
function adapter(config,{apiKey,checkoutOrigin,fetchImpl=fetch}={},environment){
 configCheck(config);must(config.mode===environment&&typeof apiKey==="string"&&apiKey.length>16,"Invalid API credentials");
 if(environment==="live")must(/^pdl_live_apikey_[a-z\d]{26}_[a-zA-Z\d]{22}_[a-zA-Z\d]{3}$/.test(apiKey),"Dedicated modern LIVE API key required");
 const origin=new URL(checkoutOrigin);must(origin.protocol==="https:"&&origin.origin===checkoutOrigin,"Approved HTTPS checkout origin required");
 const base=environment==="live"?"https://api.paddle.com":"https://sandbox-api.paddle.com";
 async function call(path,method="GET",body){
  const res=await fetchImpl(base+path,{method,headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Paddle-Version":"1"},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(15000)});
  must(res.ok,"Paddle API error "+res.status);const json=await res.json();must(json.data,"Invalid Paddle response");return json;
 }
 return {
  async preflight(){
   const {data:product}=await call("/products/"+config.product_id);must(product.id===config.product_id&&product.status==="active"&&product.name.trim().toUpperCase()==="PREVENTIVO OK","Wrong product or inactive product");
   const {data:price}=await call("/prices/"+config.price_id);assertPrice(price,config);return {productId:product.id,priceId:price.id,amount:1500,currency:"EUR"};
  },
  async create(order){
   must(config.checkout_enabled===true&&(environment!=="live"||config.release_approved===true),"Sales locked");
   const {data:price}=await call("/prices/"+config.price_id);assertPrice(price,config);
   if(environment==="live"){const {data:product}=await call("/products/"+config.product_id);must(product.id===config.product_id&&product.status==="active"&&product.name.trim().toUpperCase()==="PREVENTIVO OK","Wrong product");}
   const {data:tx}=await call("/transactions","POST",{items:[{price_id:config.price_id,quantity:1}],currency_code:"EUR",collection_mode:"automatic",checkout:{url:checkoutOrigin+"/checkout"},custom_data:{po_order:order.id}});
   must(validTransaction(tx.id)&&tx.custom_data?.po_order===order.id,"Invalid created transaction");
   const u=new URL(tx.checkout.url);must(u.origin===checkoutOrigin&&u.pathname==="/checkout"&&u.searchParams.get("_ptxn")===tx.id,"Unexpected checkout URL");
   return {id:tx.id,url:u.href};
  },
  async transaction(tx){must(validTransaction(tx),"Invalid transaction ID");return (await call("/transactions/"+tx)).data},
  async adjustment(adj){must(id(adj,"adj"),"Invalid adjustment ID");return (await call("/adjustments/"+adj)).data},
  async adjustments(tx){must(validTransaction(tx),"Invalid transaction ID");const j=await call("/adjustments?transaction_id="+encodeURIComponent(tx)+"&per_page=50");must(Array.isArray(j.data)&&j.meta?.pagination?.has_more===false,"Adjustment list incomplete");return j.data}
 };
}

export const sandboxAdapter=(config,options)=>adapter(config,options,"sandbox"); // historical automated fixtures only
export const liveAdapter=(config,options)=>adapter(config,options,"live");
