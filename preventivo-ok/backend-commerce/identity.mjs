import {createHmac,randomBytes,randomInt,timingSafeEqual} from "node:crypto";
import {seal,unseal} from "./operations.mjs";
const must=(v,m)=>{if(!v)throw Error(m)};
const token=()=>randomBytes(32).toString("base64url");
const validToken=t=>typeof t==="string"&&/^[A-Za-z0-9_-]{43}$/.test(t);
const emailValue=v=>{const s=String(v??"").trim();must(s.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_{}|~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(s),"Invalid email");const at=s.lastIndexOf("@");return s.slice(0,at)+"@"+s.slice(at+1).toLowerCase()};
export function brevoSandbox({apiKey,sender,allowedRecipients,fetchImpl=fetch}){
 must(typeof apiKey==="string"&&apiKey.length>16&&Array.isArray(allowedRecipients)&&allowedRecipients.length>0,"Explicit Brevo test settings required");
 const from=emailValue(sender),allow=new Set(allowedRecipients.map(emailValue));
 return async(email,code)=>{
  must(allow.has(emailValue(email)),"Recipient not approved for testing");
  const res=await fetchImpl("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":apiKey,"content-type":"application/json",accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000),body:JSON.stringify({sender:{email:from,name:"MYTICS Solution"},to:[{email}],subject:"PREVENTIVO OK - codice di verifica (test)",textContent:"Codice di verifica: "+code+"\nScade tra 10 minuti. Non condividere il codice. Nessun pagamento effettuato."})});
  must(res.ok,"Email delivery unavailable");const data=await res.json();must(typeof data.messageId==="string","Invalid email response");
 };
}
export class Identity{
 constructor({key,send,maxEntries=2000}){must(Buffer.isBuffer(key)&&key.length===32&&typeof send==="function","Invalid identity configuration");Object.assign(this,{key,send,maxEntries,challenges:new Map(),sessions:new Map(),rates:new Map()})}
 hash(label,value){return createHmac("sha256",this.key).update(label+"\0"+value).digest("hex")}
 sweep(now){for(const map of [this.challenges,this.sessions,this.rates])for(const [k,v] of map)if(v.expires<=now)map.delete(k)}
 rate(k,limit,window,now){const v=this.rates.get(k)||{count:0,expires:now+window};must(v.count<limit,"Request limit reached");must(this.rates.has(k)||this.rates.size<this.maxEntries,"Service busy");v.count++;this.rates.set(k,v)}
 async request(email,ip,now=Date.now()){
  this.sweep(now);email=emailValue(email);const contactHash=this.hash("contact",email);
  this.rate("all",100,3600000,now);this.rate("ip:"+ip,5,3600000,now);this.rate("mail:"+contactHash,3,3600000,now);
  must(this.challenges.size<this.maxEntries,"Service busy");
  const id=token(),code=String(randomInt(0,1000000)).padStart(6,"0"),k=this.hash("challenge",id);
  this.challenges.set(k,{hash:this.hash("code",id+":"+code),contactHash,recipient:seal(this.key,"challenge:"+k,email),expires:now+600000,attempts:0,ready:false});
  try{await this.send(email,code);const ch=this.challenges.get(k);must(ch,"Challenge expired");ch.ready=true;return id}catch(e){this.challenges.delete(k);throw e}
 }
 verify(id,code,ip,now=Date.now()){
  this.sweep(now);this.rate("verify:"+ip,25,3600000,now);must(validToken(id)&&typeof code==="string"&&/^\d{6}$/.test(code),"Invalid code");
  const k=this.hash("challenge",id),ch=this.challenges.get(k);must(ch?.ready&&ch.attempts<5,"Invalid or expired code");
  ch.attempts++;const actual=this.hash("code",id+":"+code);
  if(!timingSafeEqual(Buffer.from(actual,"hex"),Buffer.from(ch.hash,"hex"))){if(ch.attempts>=5)this.challenges.delete(k);throw Error("Invalid or expired code")}
  must(this.sessions.size<this.maxEntries,"Service busy");this.challenges.delete(k);
  const session=token(),sk=this.hash("session",session),auth={verified:true,contactHash:ch.contactHash,ownerId:this.hash("owner",ch.contactHash)},recipient=seal(this.key,"session:"+sk,unseal(this.key,"challenge:"+k,ch.recipient));
  this.sessions.set(sk,{auth,recipient,expires:now+24*3600000});return session;
 }
 auth(session,now=Date.now()){this.sweep(now);must(validToken(session),"Authentication required");const s=this.sessions.get(this.hash("session",session));must(s,"Authentication required");return {...s.auth,email:unseal(this.key,"session:"+this.hash("session",session),s.recipient)}}
 logout(session){if(validToken(session))this.sessions.delete(this.hash("session",session))}
}

export function brevoLive({apiKey,sender,enabled=false,fetchImpl=fetch}){
 must(typeof apiKey==="string"&&apiKey.length>16,"Brevo API key required");
 const from=emailValue(sender);
 return async(email,code)=>{
  must(enabled===true,"Email dispatch locked");
  email=emailValue(email);must(/^\d{6}$/.test(code),"Invalid code");
  const res=await fetchImpl("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":apiKey,"content-type":"application/json",accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000),body:JSON.stringify({sender:{email:from,name:"MYTICS Solution"},to:[{email}],subject:"PREVENTIVO OK - codice di verifica",textContent:"Codice di verifica: "+code+"\nScade tra 10 minuti. Non condividere il codice. Nessun pagamento effettuato."})});
  must(res.ok,"Email delivery unavailable");const data=await res.json();must(typeof data.messageId==="string","Invalid email response");
 };
}
export async function checkBrevo({apiKey,sender,fetchImpl=fetch}){
 must(typeof apiKey==="string"&&apiKey.length>16,"Brevo API key required");const from=emailValue(sender);
 const r=await fetchImpl("https://api.brevo.com/v3/senders",{headers:{"api-key":apiKey,accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000)});
 must(r.ok,"Brevo sender lookup failed");const j=await r.json();must(Array.isArray(j.senders)&&j.senders.some(s=>s.active===true&&emailValue(s.email)===from),"Configured sender not active");return true;
}

export function brevoReceipt({apiKey,sender,enabled=false,fetchImpl=fetch}){
 must(typeof apiKey==="string"&&apiKey.length>16,"Brevo API key required");const from=emailValue(sender);
 return async({email,text,subject="PREVENTIVO OK - conferma contrattuale"})=>{must(["PREVENTIVO OK - conferma contrattuale","PREVENTIVO OK - ricezione richiesta"].includes(subject),"Invalid confirmation subject");must(enabled===true,"Confirmation dispatch locked");email=emailValue(email);must(typeof text==="string"&&text.length<=210000,"Invalid confirmation");
 const res=await fetchImpl("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":apiKey,"content-type":"application/json",accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000),body:JSON.stringify({sender:{email:from,name:"MYTICS Solution"},to:[{email}],subject,textContent:text})});must(res.ok,"Confirmation unavailable");const data=await res.json();must(typeof data.messageId==="string"&&data.messageId.length>0&&data.messageId.length<=512,"Invalid confirmation response");return data.messageId;
 };
}
