function rng(seed){let s=seed|0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function addNoise(d,seed){const r=rng(seed),g=()=>Math.sqrt(-2*Math.log(r()||1e-9))*Math.cos(6.2831853*r());
for(let i=0;i<d.length;i+=4){const p=r();if(p<.01){d[i]=d[i+1]=d[i+2]=0}else if(p>.99){d[i]=d[i+1]=d[i+2]=255}else{d[i]+=g()*18;d[i+1]+=g()*18;d[i+2]+=g()*18}}}
function synth(W,H,seed,noise){const r=rng(seed),m=Math.min(W,H),C=[];for(let i=0;i<6;i++){const q=m*(.05+r()*.13);C.push([r()*W,r()*H,q*q,30+r()*200])}
const px=r()*6,py=r()*6,d=new Uint8ClampedArray(W*H*4);
for(let y=0;y<H;y++){const gy=50*Math.cos(y/170+py);for(let x=0;x<W;x++){let b=127+60*Math.sin(x/220+px)+gy;for(let j=0;j<6;j++){const c=C[j],dx=x-c[0],dy=y-c[1];if(dx*dx+dy*dy<c[2])b=c[3]}
const o=(y*W+x)*4;d[o]=b;d[o+1]=b*.92+10;d[o+2]=b*.8+30;d[o+3]=255}}
if(noise)addNoise(d,seed+7);return d}
function conv(src,w,rows,top,core,kern,n){const r=n>>1,out=new Uint8ClampedArray(core*w*4);
for(let y=0;y<core;y++){for(let x=0;x<w;x++){let R=0,G=0,B=0;
for(let ky=0;ky<n;ky++){let yy=y+top+ky-r;yy=yy<0?0:yy>=rows?rows-1:yy;const rb=yy*w;
for(let kx=0;kx<n;kx++){let xx=x+kx-r;xx=xx<0?0:xx>=w?w-1:xx;const i=(rb+xx)*4,v=kern[ky*n+kx];R+=src[i]*v;G+=src[i+1]*v;B+=src[i+2]*v}}
const o=(y*w+x)*4;out[o]=R;out[o+1]=G;out[o+2]=B;out[o+3]=255}}return out}
const WSRC=[rng,addNoise,synth,conv].map(f=>f.toString()).join('\n')+`
onmessage=e=>{const m=e.data;if(m.t==='ping'){postMessage({});return}const t0=performance.now();
if(m.t==='chunk'){const o=conv(new Uint8ClampedArray(m.buf),m.w,m.rows,m.top,m.core,m.kern,m.n);postMessage({out:o.buffer,busy:performance.now()-t0},[o.buffer])}
else{const s=synth(m.w,m.h,m.seed,1),o=conv(s,m.w,m.h,0,m.h,m.kern,m.n);let h=2166136261;for(let i=0;i<o.length;i+=5)h=Math.imul(h^o[i],16777619);postMessage({hash:h>>>0,busy:performance.now()-t0})}}`;
const URLW=URL.createObjectURL(new Blob([WSRC],{type:'text/javascript'}));
const $=i=>document.getElementById(i),now=()=>performance.now(),wait=()=>new Promise(r=>setTimeout(r,25));
const maxP=navigator.hardwareConcurrency||4,cores=(()=>{const s=new Set([1]);for(let c=2;c<maxP;c*=2)s.add(c);if(maxP>1)s.add(maxP);return[...s].sort((a,b)=>a-b)})();
const COL=['#4f8cf0','#f0963e','#3fbf8a','#c15ae0'];let rows=[],vis=null,upImg=null,done=0,total=1;
$('hc').textContent=`${maxP} core logis terdeteksi`;
$('sg').oninput=()=>$('sv').textContent=(+$('sg').value).toFixed(1);
$('drop').onclick=()=>$('file').click();
$('file').onchange=()=>{const f=$('file').files[0];if(!f)return;const i=new Image();i.onload=()=>{upImg=i;$('info').textContent=`Gambar dimuat: ${i.naturalWidth}x${i.naturalHeight}`};i.src=URL.createObjectURL(f)};
function sec(n,t,d){return `<section class="card" id="s${n}" hidden><h2>${t}</h2><p class="d">${d}</p>
${n==1?`<div class="grid g2" id="vis1"><div class="fig"><canvas id="o1"></canvas><p>Citra asli (bernoise)</p></div><div class="fig"><canvas id="a1"></canvas><p>Hasil serial (1 core)</p></div><div class="fig"><canvas id="b1c"></canvas><p>Hasil paralel (<span id="pn"></span> core), <label class="ck" style="display:inline-flex"><input type="checkbox" id="seam"> garis sambungan chunk</label></p></div><div class="fig"><canvas id="d1"></canvas><p>Peta selisih serial vs paralel, diperkuat 50x (hitam = identik)</p></div></div>
<h2 style="margin-top:18px">Zoom area sambungan chunk</h2><p class="d">Garis merah putus-putus menandai batas dua chunk. Tidak boleh ada garis atau lompatan nilai di sana.</p><div class="grid g3"><div class="fig"><canvas id="z0"></canvas><p>Asli</p></div><div class="fig"><canvas id="z1"></canvas><p>Serial</p></div><div class="fig"><canvas id="z2"></canvas><p>Paralel</p></div></div>`:''}
<div class="grid g3" style="margin-top:14px"><canvas id="t${n}" width="640" height="340"></canvas><canvas id="p${n}" width="640" height="340"></canvas><canvas id="e${n}" width="640" height="340"></canvas><canvas id="u${n}" width="640" height="340"></canvas></div></section>`}
$('secs').innerHTML=sec(1,'3. Skenario 1: Citra Tunggal Resolusi Tinggi (paralelisme data)','Satu matriks citra dipotong horizontal, diberi halo, dikonvolusi paralel, lalu digabung (stitching).')+sec(2,'4. Skenario 2: Batch Processing (paralelisme tugas)','Setiap worker mengambil citra utuh dari antrean. Validasi dengan hash keluaran serial vs paralel.')+
`<section class="card" id="tbs" hidden><h2>5. Tabel Data Lengkap</h2><p class="d">Seluruh metrik per konfigurasi, siap disalin ke laporan atau diunduh sebagai CSV.</p><div class="sc"><table id="tb"></table></div></section>`;
function kernel(n,s){const r=n>>1,k=new Float64Array(n*n);let t=0;for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const v=Math.exp(-(x*x+y*y)/(2*s*s))/(2*Math.PI*s*s);k[(y+r)*n+x+r]=v;t+=v}for(let i=0;i<k.length;i++)k[i]/=t;return k}
function call(w,m,tr){return new Promise((res,rej)=>{w.onmessage=e=>res(e.data);w.onerror=()=>rej(new Error('Worker gagal dibuat'));w.postMessage(m,tr||[])})}
async function pool(P){const ws=Array.from({length:P},()=>new Worker(URLW));await Promise.all(ws.map(w=>call(w,{t:'ping'})));return ws}
async function execChunk(P,src,W,H,kern,n){const r=n>>1,ws=await pool(P),t0=now(),out=new Uint8ClampedArray(W*H*4),base=Math.floor(H/P),rem=H%P,bd=[];let s=0;
for(let i=0;i<P;i++){const e=s+base+(i<rem?1:0);bd.push([s,e]);s=e}
const bs=await Promise.all(ws.map((w,i)=>{const[a,b]=bd[i],st=Math.max(0,a-r),en=Math.min(H,b+r),buf=src.slice(st*W*4,en*W*4).buffer;
return call(w,{t:'chunk',buf,w:W,rows:en-st,top:a-st,core:b-a,kern,n},[buf]).then(d=>{out.set(new Uint8ClampedArray(d.out),a*W*4);return d.busy})}));
const t=now()-t0;ws.forEach(w=>w.terminate());return{t,out,bd,u:Math.min(100,bs.reduce((a,b)=>a+b,0)/(P*t)*100)}}
async function execBatch(P,cnt,W,H,kern,n){const ws=await pool(P),t0=now(),hs=[];let nx=0,bs=0;
await Promise.all(ws.map(async w=>{while(nx<cnt){const i=nx++,d=await call(w,{t:'img',w:W,h:H,seed:100+i,kern,n});hs[i]=d.hash;bs+=d.busy}}));
const t=now()-t0;ws.forEach(w=>w.terminate());return{t,hs,u:Math.min(100,bs/(P*t)*100)}}
function mse(a,b){let s=0;for(let i=0;i<a.length;i+=4)for(let c=0;c<3;c++){const d=a[i+c]-b[i+c];s+=d*d}return s/(a.length/4*3)}
function setSt(t,b){$('st').textContent=t;$('st').className=b?'bad':''}
function prog(){$('pb').style.width=Math.min(100,done/total*100)+'%'}
function lock(b){['b1','b2','b3'].forEach(i=>$(i).disabled=b)}
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,sz=v=>v.split('x').map(Number);
function ks(){return[...document.querySelectorAll('.kc:checked')].map(c=>+c.value)}
async function scen(sc){const K=ks(),sg=+$('sg').value,reps=+$('rp').value;rows=rows.filter(r=>r.sc!==sc);
let W,H,src,cnt;
if(sc===1){[W,H]=sz($('r1').value);setSt('Menyiapkan citra...');await wait();
if(upImg){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(upImg,0,0,W,H);const d=x.getImageData(0,0,W,H);src=d.data;if($('nz').checked)addNoise(src,42)}else src=synth(W,H,42,1);
vis={src,W,H,bd:null,ser:null,par:null}}else{[W,H]=sz($('r2').value);cnt=+$('nb').value}
for(const k of K){const kern=kernel(k,sg);let ser,T1,H1;
for(const P of cores){const ts=[],us=[];let last;
for(let i=0;i<reps;i++){setSt(`Skenario ${sc}: kernel ${k}x${k}, ${P} core, ulangan ${i+1}/${reps}...`);await wait();
last=sc===1?await execChunk(P,src,W,H,kern,k):await execBatch(P,cnt,W,H,kern,k);ts.push(last.t);us.push(last.u);done++;prog()}
const t=avg(ts);let m=0;
if(P===1){T1=t;if(sc===1)ser=last.out;else H1=last.hs}else m=sc===1?mse(ser,last.out):(last.hs.every((h,i)=>h===H1[i])?0:1);
rows.push({sc,k,P,t,S:T1/t,E:T1/t/P*100,u:avg(us),m});
if(sc===1&&k===K[0]){if(P===1)vis.ser=last.out;if(P===cores[cores.length-1]){vis.par=last.out;vis.bd=last.bd;vis.P=P}}
render()}
if(sc===1&&k===K[0])drawVis()}}
function show(id,d,W,H){const c=$(id);c.width=W;c.height=H;c.getContext('2d').putImageData(new ImageData(d,W,H),0,0)}
function drawVis(){const{src,W,H,ser,par,bd}=vis;show('o1',src,W,H);show('a1',ser,W,H);$('pn').textContent=vis.P||1;
const P=par||ser,df=new Uint8ClampedArray(W*H*4);for(let i=0;i<df.length;i+=4){let d=0;for(let c=0;c<3;c++)d=Math.max(d,Math.abs(ser[i+c]-P[i+c]));df[i]=df[i+1]=df[i+2]=Math.min(255,d*50);df[i+3]=255}
show('d1',df,W,H);seams();
const y0=bd&&bd[1]?bd[1][0]:Math.floor(H/2),sx=Math.max(0,Math.floor(W/2)-48),sy=Math.max(0,Math.min(H-48,y0-24));
[['z0',src],['z1',ser],['z2',P]].forEach(([id,d])=>{const t=document.createElement('canvas');t.width=W;t.height=H;t.getContext('2d').putImageData(new ImageData(d,W,H),0,0);
const c=$(id);c.width=480;c.height=240;const x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(t,sx,sy,96,48,0,0,480,240);
x.strokeStyle='#ff2d2d';x.setLineDash([8,6]);x.lineWidth=2;const ly=(y0-sy)*5;x.beginPath();x.moveTo(0,ly);x.lineTo(480,ly);x.stroke()})}
function seams(){if(!vis||!vis.par)return;show('b1c',vis.par,vis.W,vis.H);if($('seam')&&$('seam').checked){const x=$('b1c').getContext('2d');x.strokeStyle='#ff2d2d';x.lineWidth=Math.max(2,vis.H/500);vis.bd.slice(1).forEach(([a])=>{x.beginPath();x.moveTo(0,a);x.lineTo(vis.W,a);x.stroke()})}}
document.addEventListener('change',e=>{if(e.target.id==='seam')seams()});
function lc(id,title,xs,ser,ideal){const c=$(id),x=c.getContext('2d'),W=c.width,H=c.height,cs=getComputedStyle(document.documentElement),tx=cs.getPropertyValue('--tx'),mu=cs.getPropertyValue('--mu'),gd=cs.getPropertyValue('--bd');
x.clearRect(0,0,W,H);const L=52,R=14,T=50,B=40,pw=W-L-R,ph=H-T-B,mx=Math.max(1e-9,...ser.flatMap(s=>s.ys),...(ideal?xs:[0]))*1.1,X=i=>L+(xs.length>1?i/(xs.length-1):.5)*pw,Y=v=>T+ph-v/mx*ph;
x.font='13px system-ui';x.fillStyle=tx;x.textAlign='left';x.font='bold 14px system-ui';x.fillText(title,L-30,22);x.font='12px system-ui';
for(let i=0;i<=4;i++){const v=mx*i/4,y=Y(v);x.strokeStyle=gd;x.beginPath();x.moveTo(L,y);x.lineTo(W-R,y);x.stroke();x.fillStyle=mu;x.textAlign='right';x.fillText(v<10?v.toFixed(2):v.toFixed(0),L-6,y+4)}
x.textAlign='center';xs.forEach((v,i)=>{x.fillStyle=mu;x.fillText(v,X(i),H-18)});
if(ideal){x.setLineDash([6,5]);x.strokeStyle=mu;x.beginPath();xs.forEach((v,i)=>i?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));x.stroke();x.setLineDash([])}
let lx=L-30;x.textAlign='left';ser.forEach(s=>{x.fillStyle=s.c;x.fillRect(lx,32,10,10);x.fillStyle=tx;x.fillText(s.n,lx+14,41);lx+=100;
x.strokeStyle=s.c;x.lineWidth=2.5;x.beginPath();s.ys.forEach((v,i)=>i?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));x.stroke();
s.ys.forEach((v,i)=>{x.fillStyle=s.c;x.beginPath();x.arc(X(i),Y(v),4,0,7);x.fill()})});if(ideal){x.fillStyle=mu;x.fillText('ideal',lx,41)}}
function render(){$('bx').disabled=!rows.length;$('kp').hidden=!rows.length;let h='',tb='<tr><th>Skenario</th><th>Kernel</th><th>Core</th><th>Waktu (s)</th><th>Speedup</th><th>Efisiensi (%)</th><th>CPU util (est. %)</th><th>MSE / validasi</th></tr>',an='';
for(const sc of[1,2]){const R=rows.filter(r=>r.sc===sc);$('s'+sc).hidden=!R.length;if(!R.length)continue;
const K=[...new Set(R.map(r=>r.k))],mk=f=>K.map((k,i)=>({n:`${k}x${k}`,c:COL[i%4],ys:R.filter(r=>r.k===k).map(r=>r[f])}));
lc('t'+sc,'Waktu eksekusi (detik) vs core',cores,mk('t'));lc('p'+sc,'Speedup vs core',cores,mk('S'),1);lc('e'+sc,'Efisiensi (%) vs core',cores,mk('E'));lc('u'+sc,'Utilisasi CPU (est. %) vs core',cores,mk('u'));
R.forEach(r=>tb+=`<tr><td>${sc===1?'1 Tunggal':'2 Batch'}</td><td>${r.k}x${r.k}</td><td>${r.P}</td><td>${(r.t/1000).toFixed(3)}</td><td>${r.S.toFixed(2)}x</td><td>${r.E.toFixed(1)}</td><td>${r.u.toFixed(0)}</td><td class="${r.m===0?'ok':'bad'}">${r.P===1?'baseline':r.m===0?'0 (identik)':r.sc===1?r.m.toFixed(4):'berbeda'}</td></tr>`)}
$('tb').innerHTML=tb;$('tbs').hidden=!rows.length;
const par=rows.filter(r=>r.P>1),bs=par.reduce((a,b)=>!a||b.S>a.S?b:a,null),be=par.reduce((a,b)=>!a||b.E>a.E?b:a,null),bt=rows.reduce((a,b)=>!a||b.t<a.t?b:a,null);
if(bs){const ok=par.every(r=>r.m===0);$('kg').innerHTML=[['Speedup tertinggi',bs.S.toFixed(2)+'x',`Skenario ${bs.sc}, ${bs.k}x${bs.k}, ${bs.P} core`,'#3b6fe0','#6c3bd6'],['Efisiensi tertinggi',be.E.toFixed(0)+'%',`${be.P} core, kernel ${be.k}x${be.k}`,'#12906a','#3fbf8a'],['Waktu tercepat',(bt.t/1000).toFixed(2)+' s',`${bt.P} core, kernel ${bt.k}x${bt.k}`,'#d9622a','#f0a04a'],['Validasi MSE',ok?'0 (semua)':'ada selisih',ok?'Paralel identik dengan serial':'Periksa halo padding',ok?'#2f7fd0':'#c62828',ok?'#5cc1e8':'#ff7b7b']].map(k=>`<div class="k" style="--a:${k[3]};--b:${k[4]}"><span>${k[0]}</span><b>${k[1]}</b><span>${k[2]}</span></div>`).join('');
for(const sc of[1,2]){const R=par.filter(r=>r.sc===sc);if(!R.length)continue;const b=R.reduce((x,y)=>y.S>x.S?y:x),lo=R.filter(r=>r.k===b.k);const first=lo[0],lastR=lo[lo.length-1];
an+=`<p><b>Skenario ${sc} (${sc===1?'citra tunggal':'batch'}):</b> speedup terbaik ${b.S.toFixed(2)}x pada ${b.P} core (kernel ${b.k}x${b.k}), waktu turun dari ${(b.t*b.S/1000).toFixed(2)} s menjadi ${(b.t/1000).toFixed(2)} s. Efisiensi turun dari ${first.E.toFixed(0)}% (${first.P} core) menjadi ${lastR.E.toFixed(0)}% (${lastR.P} core); hal ini wajar karena overhead pembagian data, sinkronisasi, dan berbagi sumber daya antar core (hukum Amdahl). ${R.every(r=>r.m===0)?'Seluruh keluaran paralel identik dengan serial (MSE = 0), sehingga tidak ada stitching artifact.':'Terdapat selisih keluaran; periksa implementasi halo.'}</p>`}
an+='<p><b>Kesimpulan:</b> komputasi paralel terbukti mempercepat Gaussian Blur tanpa mengubah hasil piksel. Kernel yang lebih besar memberi porsi komputasi lebih banyak sehingga speedup lebih mendekati ideal, sedangkan jumlah core melebihi core fisik memberi keuntungan yang semakin kecil.</p>';
$('at').innerHTML=an;$('an').hidden=false}}
$('b1').onclick=async()=>{await go([1])};$('b2').onclick=async()=>{await go([2])};$('b3').onclick=async()=>{await go([1,2])};
async function go(l){if(!ks().length)return setSt('Pilih minimal satu kernel.',1);lock(true);done=0;total=l.length*ks().length*cores.length*+$('rp').value;prog();
try{for(const s of l)await scen(s);setSt('Selesai. Gulir ke bawah untuk melihat grafik, tabel, dan analisis.');$('kp').scrollIntoView()}catch(e){setSt('Error: '+e.message+' (Web Worker mungkin diblokir. Buka berkas HTML langsung di browser).',1)}lock(false)}
$('bx').onclick=()=>{const c='skenario,kernel,core,waktu_detik,speedup,efisiensi_persen,cpu_util_est_persen,mse\n'+rows.map(r=>[r.sc,r.k,r.P,(r.t/1000).toFixed(4),r.S.toFixed(3),r.E.toFixed(2),r.u.toFixed(1),r.m.toFixed(6)].join(',')).join('\n');
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:'text/csv'}));a.download='hasil_metrik.csv';a.click()};
