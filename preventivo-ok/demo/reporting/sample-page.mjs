import {sampleReport} from "./model.mjs";
import {reportMarkup} from "./template.mjs";
document.getElementById("sample").innerHTML=reportMarkup(sampleReport());
document.getElementById("print").onclick=()=>window.print();
