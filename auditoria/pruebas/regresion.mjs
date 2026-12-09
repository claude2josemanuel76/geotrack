// Reconstruccion nueva; no es el script historico. Uso: node regresion.mjs RUTA_PROYECTO
import {resolve} from 'node:path'; import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]||'.'); const load=p=>import(pathToFileURL(resolve(root,p)).href);
(await load('test/catalogos-prueba.mjs')).cargarFabrica();
const z=await load('src/js/core/zapata/calculo.js'), zm=await load('src/js/core/zapata/modelo.js');
const mm=await load('src/js/core/muro/modelo.js'), mc=await load('src/js/core/muro/calculo.js'), ma=await load('src/js/core/muro/armado.js');
let failures=0; function check(id,ok,data){console.log(JSON.stringify({id,ok,...data}));if(!ok)failures++;}
for(const [ex,ey] of [[0,0],[.45,.3],[.95,1.4],[.96,1.44],[.97,1.45]]){const c=z.contacto(1000,ex,ey,2,3);let N=0,X=0,Y=0;const n=800;for(let i=0;i<n;i++)for(let j=0;j<n;j++){let x=-1+(i+.5)*2/n,y=-1.5+(j+.5)*3/n,q=c.sigma(x,y)*6/n**2;N+=q;X+=q*x;Y+=q*y;}check('GT-01',!c.ok||Math.max(Math.abs(N-1000)/1000,Math.abs(X-1000*ex)/1000,Math.abs(Y-1000*ey)/1500)<=.01,{ex,ey,N,X,Y,aceptado:c.ok});}
for(const [k,v] of Object.entries({hund:-3,desliz:-1,vuelco:-2,asiento:-25,psi2:2})){const m=zm.modeloPorDefecto();m.normativa[k]=v;let rejected=false;try{rejected=zm.validar(m).length>0;z.exigenciasZapata(m.normativa);}catch{rejected=true;}check('GT-02',rejected,{k,v});}
const m=mm.modeloPorDefecto();m.estratos=[{n:'Arena',dr:'gran',e:20,g:18,gs:20,phi:30,c:0,cu:0,N:20,dd:.5,kh:20000}];m.cargas.q=0;Object.assign(m.geom,{modo:'manual',plantilla:'T',H:4,hf:2,tc:.3,tb:.3,B:3,Lp:.8,hz:.5});
console.log(JSON.stringify({id:'GT-04',agua:m.agua}));
for(const [k,v] of Object.entries({phi:90,c:-10,gs:Infinity,e:Infinity})){const m=zm.modeloPorDefecto();m.estratos[0][k]=v;check('GT-22',zm.validar(m).length>0,{k,v:String(v)});}
console.log(JSON.stringify({failures}));process.exitCode=failures?1:0;
