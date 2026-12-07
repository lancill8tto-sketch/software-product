import {cp,mkdir,rm,readdir} from "node:fs/promises";
await rm("vendor",{recursive:true,force:true});
for(const p of ["pdf","ocr/core","ocr/lang"])await mkdir("vendor/"+p,{recursive:true});
for(const p of ["pdf.mjs","pdf.worker.mjs"])await cp("node_modules/pdfjs-dist/legacy/build/"+p,"vendor/pdf/"+p);
for(const p of ["cmaps","standard_fonts","wasm"])await cp("node_modules/pdfjs-dist/"+p,"vendor/pdf/"+p,{recursive:true});
for(const p of ["tesseract.min.js","worker.min.js"])await cp("node_modules/tesseract.js/dist/"+p,"vendor/ocr/"+p);
for(const p of await readdir("node_modules/tesseract.js-core"))if(/\.wasm(?:\.js)?$/.test(p))await cp("node_modules/tesseract.js-core/"+p,"vendor/ocr/core/"+p);
await cp("node_modules/@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz","vendor/ocr/lang/ita.traineddata.gz");
