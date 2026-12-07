"use strict";
const status=document.getElementById("result");
try{
 if(!/^test_[A-Za-z0-9_]+$/.test(globalThis.PO_TEST_TOKEN||""))throw Error("Token sandbox mancante");
 const tx=new URLSearchParams(location.search).get("_ptxn");if(!/^txn_[a-z0-9]{26}$/.test(tx||""))throw Error("Transazione non valida");
 Paddle.Environment.set("sandbox");
 // Paddle.js automatically opens the transaction from the _ptxn default payment URL.
 Paddle.Initialize({token:globalThis.PO_TEST_TOKEN,eventCallback:e=>{if(e.name==="checkout.completed")status.textContent="Checkout concluso. Verifica la conferma server nel pannello."}});
 status.textContent="Attendi l'apertura del checkout sandbox.";
}catch{status.textContent="Checkout di prova non disponibile."}
