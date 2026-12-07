export const createDelivery = function makeDelivery({store,crypt,send,paymentLookup,now=()=>Date.now(),enabled=false,processorApproved=false}){
 const MIN=60000,DAY=86400000;
 const fail=(reason)=>({ok:false,reason});
 function emailOf(v){if(typeof v!=="string")return null;const e=v.trim().toLowerCase();return e.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(e)&&!e.includes("..")?e:null;}
 function tokenOk(v){return typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);}
 function same(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
 async function issue(email){
  if(!enabled)return fail("disabled");
  const e=emailOf(email);if(!e)return fail("invalid_email");
  const t=now(),key="otp:"+await crypt.digest("email:"+e),id=crypt.token(),code=crypt.code(),hash=await crypt.digest("otp:"+id+":"+code);
  const global=await store.mutate("rate:"+Math.floor(t/(60*MIN)),old=>{const n=(old?.count||0)+1;return [{count:n,expires:t+60*MIN},n<=100];});
  if(!global)return fail("rate_limit");
  const accepted=await store.mutate(key,old=>{
   if(old&&old.next>t)return [old,false];
   const day=Math.floor(t/DAY),count=old?.day===day?(old.count||0)+1:1;
   if(count>5)return [old,false];
   return [{id,hash,attempts:0,expires:t+10*MIN,next:t+MIN,day,count},true];
  });
  if(!accepted)return fail("rate_limit");
  try{await send({to:e,subject:"MYTICS Solution - Codice di verifica",text:"Il codice di verifica è "+code+". Scade tra 10 minuti. Se non hai richiesto il codice, ignora il messaggio."});}
  catch{return fail("provider_unconfirmed");}
  return {ok:true,challenge:id};
 }
 async function verify({email,challenge,code}){
  if(!enabled)return fail("disabled");
  const e=emailOf(email);if(!e||!tokenOk(challenge)||typeof code!=="string"||!/^\d{8}$/.test(code))return fail("invalid");
  const t=now(),key="otp:"+await crypt.digest("email:"+e),digest=await crypt.digest("otp:"+challenge+":"+code);
  const accepted=await store.mutate(key,old=>{
   if(!old||old.id!==challenge||old.expires<=t||old.attempts>=5||old.used)return [old,false];
   const next={...old,attempts:old.attempts+1};
   if(!same(old.hash,digest))return [next,false];
   return [{...next,used:true,hash:null},true];
  });
  if(!accepted)return fail("invalid_or_expired");
  const session=crypt.token(),sessionDigest=await crypt.digest("session:"+session),caseId=crypt.token();
  await store.mutate("session:"+sessionDigest,()=>[{email:e,caseId,expires:t+60*MIN},true]);
  return {ok:true,session,caseId};
 }
 function validEnvelope(e){
  return e&&Object.keys(e).sort().join(",")==="alg,ciphertext,iv,v"&&e.v===1&&e.alg==="AES-256-GCM"&&typeof e.iv==="string"&&/^[a-f0-9]{24}$/.test(e.iv)&&typeof e.ciphertext==="string"&&e.ciphertext.length>=32&&e.ciphertext.length<=4000000&&e.ciphertext.length%2===0&&/^[a-f0-9]+$/.test(e.ciphertext);
 }
 async function deliver({session,transaction,envelope}){
  if(!enabled||!processorApproved)return fail("disabled");
  if(!tokenOk(session)||typeof transaction!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(transaction)||!validEnvelope(envelope))return fail("invalid");
  const sessionDigest=await crypt.digest("session:"+session),s=await store.get("session:"+sessionDigest),t=now();
  if(!s||s.expires<=t)return fail("verification_required");
  let p;try{p=await paymentLookup(transaction);}catch{return fail("payment_unconfirmed");}
  if(!p||p.id!==transaction||p.status!=="completed"||p.revoked!==false||p.product!=="TICKET_OK_SINGLE"||p.email!==s.email||p.sessionDigest!==sessionDigest||p.caseId!==s.caseId||p.coverageApproved!==true)return fail("payment_or_coverage_unconfirmed");
  const key="delivery:"+await crypt.digest("transaction:"+transaction);
  const claimed=await store.mutate(key,old=>old?[old,false]:[{state:"sending",at:t},true]);
  if(!claimed)return fail("already_claimed");
  try{
   await send({to:s.email,subject:"MYTICS Solution - Il tuo documento è pronto",text:"Il documento cifrato è allegato. Aprilo con lo strumento di decifratura locale e la chiave salvata sul tuo dispositivo. Non inviare la chiave tramite email.",attachment:{name:"documento_cifrato.txt",text:JSON.stringify(envelope)}});
   await store.mutate(key,()=>[{state:"accepted",at:now()},true]);
   return {ok:true,status:"provider_accepted"};
  }catch{
   await store.mutate(key,()=>[{state:"unknown",at:now()},true]);
   return fail("delivery_unconfirmed_manual_review");
  }
 }
 return {issue,verify,deliver};
};

/* Staging-only core. No HTTP routes or deployment configuration; never expose paymentLookup as a public write endpoint. */
export function durableStore(storage){
 return {get:key=>storage.get(key),mutate:(key,fn)=>storage.transaction(async tx=>{const old=await tx.get(key);const [next,result]=fn(old);if(next==null)await tx.delete(key);else await tx.put(key,next);return result;})};
}
export function webCryptoAdapter(pepper){
 if(typeof pepper!=="string"||!(/^[a-f0-9]{64}$/).test(pepper))throw Error("Server secret required");
 const bytes=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16)),hex=b=>Array.from(b,v=>v.toString(16).padStart(2,"0")).join("");
 const key=crypto.subtle.importKey("raw",bytes(pepper),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return {token:()=>hex(crypto.getRandomValues(new Uint8Array(32))),code:()=>{let n;do{n=crypto.getRandomValues(new Uint32Array(1))[0];}while(n>=4200000000);return String(n%100000000).padStart(8,"0");},digest:async value=>hex(new Uint8Array(await crypto.subtle.sign("HMAC",await key,new TextEncoder().encode(value))))};
}
export function brevoSender({apiKey,sender,approved=false}){
 if(!approved||!apiKey||!sender)throw Error("Brevo not authorized for this deployment");
 return async msg=>{
  const payload={sender:{email:sender,name:"MYTICS Solution"},to:[{email:msg.to}],subject:msg.subject,textContent:msg.text};
  if(msg.attachment){const bytes=new TextEncoder().encode(msg.attachment.text);let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));payload.attachment=[{name:msg.attachment.name,content:btoa(raw)}];}
  const response=await fetch("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":apiKey,"content-type":"application/json","accept":"application/json"},body:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error("Provider did not confirm acceptance");
  const data=await response.json();if(typeof data.messageId!=="string")throw Error("Missing provider acknowledgement");
 };
}
