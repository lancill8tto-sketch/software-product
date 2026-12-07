/* Client-only encryption. The 256-bit key must never be sent to MYTICS, Paddle or the email provider. */
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
function unhex(s,max){if(typeof s!=="string"||s.length%2||s.length>max||!/^[a-f0-9]+$/.test(s))throw Error("Invalid encoding");return Uint8Array.from(s.match(/../g),x=>parseInt(x,16));}
const aad=new TextEncoder().encode("MYTICS:TICKET_OK:DOSSIER:v1");
export async function encryptDossier(zipBytes){
 if(!(zipBytes instanceof Uint8Array)||zipBytes.length<22||zipBytes.length>1999984||zipBytes[0]!==80||zipBytes[1]!==75)throw Error("Invalid dossier archive");
 const raw=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]);
 const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad,tagLength:128},key,zipBytes);
 return {envelope:{v:1,alg:"AES-256-GCM",iv:hex(iv),ciphertext:hex(new Uint8Array(ciphertext))},recoveryKey:hex(raw)};
}
export async function decryptDossier(envelope,recoveryKey){
 if(!envelope||Object.keys(envelope).sort().join(",")!=="alg,ciphertext,iv,v"||envelope.v!==1||envelope.alg!=="AES-256-GCM"||typeof recoveryKey!=="string"||recoveryKey.length!==64||typeof envelope.iv!=="string"||envelope.iv.length!==24)throw Error("Invalid encrypted dossier");
 const key=await crypto.subtle.importKey("raw",unhex(recoveryKey,64),"AES-GCM",false,["decrypt"]);
 const bytes=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:unhex(envelope.iv,24),additionalData:aad,tagLength:128},key,unhex(envelope.ciphertext,4000000)));
 if(bytes.length<22||bytes[0]!==80||bytes[1]!==75)throw Error("Invalid decrypted archive");
 return bytes;
}
