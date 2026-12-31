// Run with: npm i --no-save three esbuild && node tools/render-art.cjs [pieces|board|room]
const {chromium}=require('playwright-core');const fs=require('fs');const {buildSync}=require('esbuild');
const js=buildSync({entryPoints:[__dirname+'/art.js'],bundle:true,write:false,format:'iife'}).outputFiles[0].text;
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage();p.on('pageerror',e=>console.log('PE',e.message));p.on('console',m=>m.type()==='error'&&console.log(m.text().slice(0,300)));
await p.setContent('<body></body>');await p.addScriptTag({content:js});const out=__dirname+'/../public/art/';fs.mkdirSync(out,{recursive:true});const w=(n,d)=>{const f=Buffer.from(d.split(',')[1],'base64');fs.writeFileSync(out+n+'.webp',f);console.log(n,(f.length/1024|0)+'K')};
const what=process.argv[2]||'all';
if(/all|pieces/.test(what))for(const[k,v]of Object.entries(await p.evaluate(()=>window.pieces())))w(k,v);
if(/all|board/.test(what)){const o=await p.evaluate(()=>window.board());w('squares',o.squares);w('frame',o.frame)}
if(/all|room/.test(what)){w('room',await p.evaluate(()=>window.room(1920,1200,5)));}
await b.close()})()
