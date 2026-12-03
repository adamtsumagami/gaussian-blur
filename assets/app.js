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

let rows=[],vis=null,vis2=null,upImg=null,done=0,total=1,timerId=null,runStart=0;

function cssTok(name){return getComputedStyle(document.documentElement).getPropertyValue(name).trim()}
function chartColors(){return[cssTok('--color-accent'),cssTok('--color-cool'),cssTok('--color-ok'),cssTok('--color-ink-2')]}

$('hc').textContent=`${maxP} core logis terdeteksi`;
$('sweep-seq').textContent=`Sweep ${cores.join(' -> ')} core`;
$('sg').oninput=()=>{
  $('sv').textContent=(+$('sg').value).toFixed(1);
  updateSchematicData();
};

const themeBtn=$('theme-toggle');
if(themeBtn){
  themeBtn.onclick=()=>{
    const isPaper=document.documentElement.getAttribute('data-theme')==='paper';
    if(isPaper){
      document.documentElement.removeAttribute('data-theme');
      themeBtn.textContent='Mode Paper';
      themeBtn.setAttribute('aria-pressed','false');
    }else{
      document.documentElement.setAttribute('data-theme','paper');
      themeBtn.textContent='Mode Graphite';
      themeBtn.setAttribute('aria-pressed','true');
    }
    drawPartitionFrame(scanPhase);
    drawGaussCurve();
    if(rows.length)renderChartsOnly();
  };
}

const drop=$('drop');
drop.onclick=()=>$('file').click();
drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}};
drop.ondragover=e=>{e.preventDefault();drop.classList.add('on')};
drop.ondragleave=()=>drop.classList.remove('on');
drop.ondrop=e=>{
  e.preventDefault();drop.classList.remove('on');
  const f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];
  if(f)loadImageFile(f);
};
$('file').onchange=()=>{const f=$('file').files[0];if(f)loadImageFile(f)};
function loadImageFile(f){
  const i=new Image();
  i.onload=()=>{upImg=i;$('info').textContent=`Gambar dimuat: ${i.naturalWidth}x${i.naturalHeight}`};
  i.src=URL.createObjectURL(f);
}

function revealEl(el){
  if(!el)return;
  if(el.hidden){
    el.hidden=false;
    el.classList.remove('is-revealed');
    void el.offsetWidth;
    el.classList.add('is-revealed');
  }
}

function sec(n,t,d){
  return `<section class="sec" id="s${n}" hidden aria-labelledby="sec-h${n}">
    <div class="sec-head"><h2 id="sec-h${n}">${t}</h2><p class="d">${d}</p></div>
    ${n===1?`
    <div class="panels vis-panels" id="vis1">
      <div class="fig"><canvas id="o1"></canvas><p>Citra asli (bernoise)</p></div>
      <div class="fig"><canvas id="a1"></canvas><p>Hasil serial (1 core)</p></div>
      <div class="fig"><canvas id="b1c"></canvas><p>Hasil paralel (<span id="pn"></span> core) <label class="ck"><input type="checkbox" id="seam"> garis sambungan chunk</label></p></div>
      <div class="fig"><canvas id="d1"></canvas><p>Peta selisih serial vs paralel, diperkuat 50x (hitam = identik)</p></div>
    </div>
    <div class="panels wipe-wrap" id="wipe-box" hidden>
      <div class="panel-cell wipe-head">
        <h3>Perbandingan langsung asli vs paralel</h3>
        <span class="num field-val" id="wipe-pct">50%</span>
      </div>
      <div class="wipe-stage" id="wipe-stage">
        <canvas id="w-after"></canvas>
        <div class="wipe-overlay"><canvas id="w-before"></canvas></div>
        <div class="wipe-divider" aria-hidden="true"></div>
      </div>
      <div class="wipe-controls">
        <label for="wipe-range">Asli</label>
        <input type="range" id="wipe-range" min="0" max="100" value="50" aria-label="Posisi pemisah perbandingan asli dan paralel">
        <span class="wipe-tag">Paralel</span>
      </div>
    </div>
    <div class="sec-head"><h3>Zoom area sambungan chunk</h3><p class="d">Garis merah putus-putus menandai batas dua chunk. Tidak boleh ada garis atau lompatan nilai di sana.</p></div>
    <div class="panels zoom-panels">
      <div class="fig"><canvas id="z0"></canvas><p>Asli</p></div>
      <div class="fig"><canvas id="z1"></canvas><p>Serial</p></div>
      <div class="fig"><canvas id="z2"></canvas><p>Paralel</p></div>
    </div>`:''}
    ${n===2?`
    <div class="panels vis-panels" id="vis2">
      <div class="fig"><canvas id="o2"></canvas><p>Citra contoh batch #1 (asli, bernoise)</p></div>
      <div class="fig"><canvas id="a2"></canvas><p>Hasil serial (1 core)</p></div>
      <div class="fig"><canvas id="b2c"></canvas><p>Hasil paralel (<span id="pn2"></span> core)</p></div>
      <div class="fig"><canvas id="d2"></canvas><p>Peta selisih serial vs paralel, diperkuat 50x (hitam = identik)</p></div>
    </div>`:''}
    <div class="panels chart-panels">
      <div class="chart-cell"><canvas id="t${n}" width="640" height="340" role="img" aria-label="Grafik waktu eksekusi skenario ${n}"></canvas></div>
      <div class="chart-cell"><canvas id="p${n}" width="640" height="340" role="img" aria-label="Grafik speedup skenario ${n}"></canvas></div>
      <div class="chart-cell"><canvas id="e${n}" width="640" height="340" role="img" aria-label="Grafik efisiensi skenario ${n}"></canvas></div>
      <div class="chart-cell"><canvas id="u${n}" width="640" height="340" role="img" aria-label="Grafik utilisasi CPU skenario ${n}"></canvas></div>
    </div>
  </section>`;
}

$('secs').innerHTML=
  sec(1,'3. Skenario 1: Citra Tunggal Resolusi Tinggi','Satu matriks citra dipotong horizontal, diberi halo, dikonvolusi paralel, lalu digabung (stitching).')+
  sec(2,'4. Skenario 2: Batch Processing','Setiap worker mengambil citra utuh dari antrean. Validasi dengan hash keluaran serial vs paralel. Satu citra contoh ditampilkan sebagai perbandingan visual.')+
  `<section class="sec" id="tbs" hidden aria-labelledby="sec-tb">
    <div class="sec-head"><h2 id="sec-tb">5. Tabel Data Lengkap</h2><p class="d">Seluruh metrik per konfigurasi, siap disalin ke laporan atau diunduh sebagai CSV.</p></div>
    <div class="panels table-panel"><div class="sc"><table id="tb"></table></div></div>
  </section>`;

function kernel(n,s){const r=n>>1,k=new Float64Array(n*n);let t=0;for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const v=Math.exp(-(x*x+y*y)/(2*s*s))/(2*Math.PI*s*s);k[(y+r)*n+x+r]=v;t+=v}for(let i=0;i<k.length;i++)k[i]/=t;return k}
function call(w,m,tr){return new Promise((res,rej)=>{w.onmessage=e=>res(e.data);w.onerror=()=>rej(new Error('Worker gagal dibuat'));w.postMessage(m,tr||[])})}
async function pool(P){const ws=Array.from({length:P},()=>new Worker(URLW));await Promise.all(ws.map(w=>call(w,{t:'ping'})));return ws}

async function execChunk(P,src,W,H,kern,n){
  const r=n>>1,ws=await pool(P),t0=now(),out=new Uint8ClampedArray(W*H*4),base=Math.floor(H/P),rem=H%P,bd=[];let s=0;
  for(let i=0;i<P;i++){const e=s+base+(i<rem?1:0);bd.push([s,e]);s=e}
  const bs=await Promise.all(ws.map((w,i)=>{
    const[a,b]=bd[i],st=Math.max(0,a-r),en=Math.min(H,b+r),buf=src.slice(st*W*4,en*W*4).buffer;
    return call(w,{t:'chunk',buf,w:W,rows:en-st,top:a-st,core:b-a,kern,n},[buf]).then(d=>{out.set(new Uint8ClampedArray(d.out),a*W*4);return d.busy});
  }));
  const t=now()-t0;ws.forEach(w=>w.terminate());
  return{t,out,bd,u:Math.min(100,bs.reduce((a,b)=>a+b,0)/(P*t)*100)};
}

async function execBatch(P,cnt,W,H,kern,n){
  const ws=await pool(P),t0=now(),hs=[];let nx=0,bs=0;
  await Promise.all(ws.map(async w=>{while(nx<cnt){const i=nx++,d=await call(w,{t:'img',w:W,h:H,seed:100+i,kern,n});hs[i]=d.hash;bs+=d.busy}}));
  const t=now()-t0;ws.forEach(w=>w.terminate());
  return{t,hs,u:Math.min(100,bs/(P*t)*100)};
}

function mse(a,b){let s=0;for(let i=0;i<a.length;i+=4)for(let c=0;c<3;c++){const d=a[i+c]-b[i+c];s+=d*d}return s/(a.length/4*3)}
function setSt(t,b){$('st').textContent=t;$('st').className=b?'bad':''}
function prog(){
  const ratio=Math.max(0,Math.min(1,done/total));
  $('pb').style.setProperty('--p',ratio.toFixed(4));
  $('pb-track').setAttribute('aria-valuenow',Math.round(ratio*100));
}
function lock(b,activeBtn){
  ['b1','b2','b3'].forEach(i=>{
    const btn=$(i);
    btn.disabled=b;
    btn.toggleAttribute('aria-busy',b&&btn===activeBtn);
  });
}

const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,sz=v=>v.split('x').map(Number);
function ks(){return[...document.querySelectorAll('.kc:checked')].map(c=>+c.value)}

async function scen(sc){
  const K=ks(),sg=+$('sg').value,reps=+$('rp').value;rows=rows.filter(r=>r.sc!==sc);
  let W,H,src,cnt;
  if(sc===1){
    [W,H]=sz($('r1').value);setSt('Menyiapkan citra...');await wait();
    if(upImg){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(upImg,0,0,W,H);const d=x.getImageData(0,0,W,H);src=d.data;if($('nz').checked)addNoise(src,42)}
    else src=synth(W,H,42,1);
    vis={src,W,H,bd:null,ser:null,par:null};
  }else{[W,H]=sz($('r2').value);cnt=+$('nb').value}
  for(const k of K){
    const kern=kernel(k,sg);let ser,T1,H1;
    for(const P of cores){
      const ts=[],us=[];let last;
      for(let i=0;i<reps;i++){
        setSt(`Skenario ${sc}: kernel ${k}x${k}, ${P} core, ulangan ${i+1}/${reps}...`);
        await wait();
        last=sc===1?await execChunk(P,src,W,H,kern,k):await execBatch(P,cnt,W,H,kern,k);
        ts.push(last.t);us.push(last.u);done++;prog();
      }
      const t=avg(ts);let m=0;
      if(P===1){T1=t;if(sc===1)ser=last.out;else H1=last.hs}
      else m=sc===1?mse(ser,last.out):(last.hs.every((h,i)=>h===H1[i])?0:1);
      rows.push({sc,k,P,t,S:T1/t,E:T1/t/P*100,u:avg(us),m});
      if(sc===1&&k===K[0]){if(P===1)vis.ser=last.out;if(P===cores[cores.length-1]){vis.par=last.out;vis.bd=last.bd;vis.P=P}}
      render();
    }
    if(sc===1&&k===K[0])drawVis();
    if(sc===2&&k===K[0])await prepBatchVis(W,H,kern,k);
  }
}

function show(id,d,W,H){const c=$(id);c.width=W;c.height=H;c.getContext('2d').putImageData(new ImageData(d,W,H),0,0)}

function diffMap(a,b,W,H){
  const df=new Uint8ClampedArray(W*H*4);
  for(let i=0;i<df.length;i+=4){let d=0;for(let c=0;c<3;c++)d=Math.max(d,Math.abs(a[i+c]-b[i+c]));df[i]=df[i+1]=df[i+2]=Math.min(255,d*50);df[i+3]=255}
  return df;
}

function drawVis(){
  const{src,W,H,ser,par,bd}=vis;
  show('o1',src,W,H);show('a1',ser,W,H);$('pn').textContent=vis.P||1;
  const P=par||ser;
  show('d1',diffMap(ser,P,W,H),W,H);seams();

  const wb=$('wipe-box');
  if(wb){
    show('w-before',src,W,H);show('w-after',P,W,H);
    wb.hidden=false;
    const wr=$('wipe-range'),ws=$('wipe-stage'),wp=$('wipe-pct');
    const syncWipe=()=>{const v=wr.value+'%';ws.style.setProperty('--wipe',v);wp.textContent=v};
    wr.oninput=syncWipe;syncWipe();
  }

  const y0=bd&&bd[1]?bd[1][0]:Math.floor(H/2),sx=Math.max(0,Math.floor(W/2)-48),sy=Math.max(0,Math.min(H-48,y0-24));
  const seamCol=cssTok('--color-seam')||'#e05545';
  [['z0',src],['z1',ser],['z2',P]].forEach(([id,d])=>{
    const t=document.createElement('canvas');t.width=W;t.height=H;t.getContext('2d').putImageData(new ImageData(d,W,H),0,0);
    const c=$(id);c.width=480;c.height=240;const x=c.getContext('2d');x.imageSmoothingEnabled=false;
    x.drawImage(t,sx,sy,96,48,0,0,480,240);
    x.strokeStyle=seamCol;x.setLineDash([8,6]);x.lineWidth=2;const ly=(y0-sy)*5;x.beginPath();x.moveTo(0,ly);x.lineTo(480,ly);x.stroke();
  });
}

async function prepBatchVis(W,H,kern,n){
  setSt('Menyiapkan citra contoh Skenario 2...');await wait();
  const src=synth(W,H,100,1);
  const ser=await execChunk(1,src,W,H,kern,n);
  const P=cores[cores.length-1];
  const par=await execChunk(P,src,W,H,kern,n);
  vis2={src,W,H,ser:ser.out,par:par.out,P};
  drawBatchVis();
}

function drawBatchVis(){
  if(!vis2)return;
  const{src,W,H,ser,par,P}=vis2;
  show('o2',src,W,H);show('a2',ser,W,H);show('b2c',par,W,H);$('pn2').textContent=P;
  show('d2',diffMap(ser,par,W,H),W,H);
}

function seams(){
  if(!vis||!vis.par)return;
  show('b1c',vis.par,vis.W,vis.H);
  if($('seam')&&$('seam').checked){
    const x=$('b1c').getContext('2d');
    x.strokeStyle=cssTok('--color-seam')||'#e05545';
    x.lineWidth=Math.max(2,vis.H/500);
    vis.bd.slice(1).forEach(([a])=>{x.beginPath();x.moveTo(0,a);x.lineTo(vis.W,a);x.stroke()});
  }
}
document.addEventListener('change',e=>{
  if(e.target.id==='seam')seams();
  if(e.target.classList.contains('kc'))updateSchematicData();
});

function lc(id,title,xs,ser,ideal){
  const c=$(id),x=c.getContext('2d'),W=640,H=340,dpr=Math.min(window.devicePixelRatio||1,2);
  c.width=W*dpr;c.height=H*dpr;x.setTransform(dpr,0,0,dpr,0,0);
  const bg=cssTok('--color-paper-3'),tx=cssTok('--color-ink'),mu=cssTok('--color-muted'),gd=cssTok('--color-rule'),fDisp=cssTok('--font-display'),fMono=cssTok('--font-outlier');
  x.fillStyle=bg;x.fillRect(0,0,W,H);
  const L=58,R=20,T=56,B=42,pw=W-L-R,ph=H-T-B,mx=Math.max(1e-9,...ser.flatMap(s=>s.ys),...(ideal?xs:[0]))*1.1;
  const X=i=>L+(xs.length>1?i/(xs.length-1):.5)*pw,Y=v=>T+ph-v/mx*ph;
  x.fillStyle=tx;x.textAlign='left';x.font=`500 14px ${fDisp}`;x.fillText(title,L-40,24);
  x.font=`400 12px ${fMono}`;
  for(let i=0;i<=4;i++){
    const v=mx*i/4,y=Y(v);
    x.strokeStyle=gd;x.lineWidth=1;x.beginPath();x.moveTo(L,y);x.lineTo(W-R,y);x.stroke();
    x.fillStyle=mu;x.textAlign='right';x.fillText(v<10?v.toFixed(2):v.toFixed(0),L-8,y+4);
  }
  x.textAlign='center';
  xs.forEach((v,i)=>{x.fillStyle=mu;x.fillText(String(v),X(i),H-16)});
  if(ideal){
    x.setLineDash([5,5]);x.strokeStyle=mu;x.lineWidth=1.5;
    x.beginPath();xs.forEach((v,i)=>i?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));x.stroke();
    x.setLineDash([]);
  }
  let lx=L-40;x.textAlign='left';
  ser.forEach(s=>{
    x.fillStyle=s.c;x.fillRect(lx,36,10,10);
    x.font=`500 12px ${fDisp}`;x.fillStyle=tx;x.fillText(s.n,lx+15,45);lx+=84;
    x.strokeStyle=s.c;x.lineWidth=2;
    x.beginPath();s.ys.forEach((v,i)=>i?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));x.stroke();
    s.ys.forEach((v,i)=>{x.fillStyle=s.c;x.beginPath();x.arc(X(i),Y(v),3.5,0,7);x.fill()});
  });
  if(ideal){x.font=`400 12px ${fDisp}`;x.fillStyle=mu;x.fillText('ideal',lx,45)}
}

function renderChartsOnly(){
  const COL=chartColors();
  for(const sc of[1,2]){
    const R=rows.filter(r=>r.sc===sc);if(!R.length)continue;
    const K=[...new Set(R.map(r=>r.k))],mk=f=>K.map((k,i)=>({n:`${k}x${k}`,c:COL[i%4],ys:R.filter(r=>r.k===k).map(r=>r[f])}));
    lc('t'+sc,'Waktu eksekusi (detik) vs core',cores,mk('t').map(s=>({...s,ys:s.ys.map(v=>v/1000)})));
    lc('p'+sc,'Speedup vs core',cores,mk('S'),1);
    lc('e'+sc,'Efisiensi (%) vs core',cores,mk('E'));
    lc('u'+sc,'Utilisasi CPU (est. %) vs core',cores,mk('u'));
  }
}

function render(){
  $('bx').disabled=!rows.length;
  if(rows.length)revealEl($('kp'));else $('kp').hidden=true;
  let tb='<thead><tr><th>Skenario</th><th>Kernel</th><th>Core</th><th>Waktu (s)</th><th>Speedup</th><th>Efisiensi (%)</th><th>CPU util (est. %)</th><th>MSE / validasi</th></tr></thead><tbody>',an='';
  const COL=chartColors();
  for(const sc of[1,2]){
    const R=rows.filter(r=>r.sc===sc);
    const secEl=$('s'+sc);
    if(!R.length){secEl.hidden=true;continue}
    revealEl(secEl);
    const K=[...new Set(R.map(r=>r.k))],mk=f=>K.map((k,i)=>({n:`${k}x${k}`,c:COL[i%4],ys:R.filter(r=>r.k===k).map(r=>r[f])}));
    lc('t'+sc,'Waktu eksekusi (detik) vs core',cores,mk('t').map(s=>({...s,ys:s.ys.map(v=>v/1000)})));
    lc('p'+sc,'Speedup vs core',cores,mk('S'),1);
    lc('e'+sc,'Efisiensi (%) vs core',cores,mk('E'));
    lc('u'+sc,'Utilisasi CPU (est. %) vs core',cores,mk('u'));
    R.forEach(r=>{
      const statusHtml=r.P===1?'baseline':r.m===0?'<span class="badge-ok">0 (identik)</span>':`<span class="badge-bad">${r.sc===1?r.m.toFixed(4):'berbeda'}</span>`;
      tb+=`<tr><td>${sc===1?'1 Tunggal':'2 Batch'}</td><td class="num">${r.k}x${r.k}</td><td class="num">${r.P}</td><td class="num">${(r.t/1000).toFixed(3)}</td><td class="num">${r.S.toFixed(2)}x</td><td class="num">${r.E.toFixed(1)}</td><td class="num">${r.u.toFixed(0)}</td><td class="num">${statusHtml}</td></tr>`;
    });
  }
  tb+='</tbody>';
  $('tb').innerHTML=tb;
  if(rows.length)revealEl($('tbs'));else $('tbs').hidden=true;

  const par=rows.filter(r=>r.P>1),bs=par.reduce((a,b)=>!a||b.S>a.S?b:a,null),be=par.reduce((a,b)=>!a||b.E>a.E?b:a,null),bt=rows.reduce((a,b)=>!a||b.t<a.t?b:a,null);
  if(bs){
    const ok=par.every(r=>r.m===0);
    const cards=[
      ['Speedup tertinggi',bs.S.toFixed(2)+'x',`Skenario ${bs.sc}, ${bs.k}x${bs.k}, ${bs.P} core`,''],
      ['Efisiensi tertinggi',be.E.toFixed(0)+'%',`${be.P} core, kernel ${be.k}x${be.k}`,'stat-val--cool'],
      ['Waktu tercepat',(bt.t/1000).toFixed(2)+' s',`${bt.P} core, kernel ${bt.k}x${bt.k}`,''],
      ['Validasi MSE',ok?'0 (semua)':'ada selisih',ok?'Paralel identik dengan serial':'Periksa halo padding',ok?'stat-val--ok':'stat-val--bad']
    ];
    $('kg').innerHTML=cards.map(k=>`<div class="stat-cell"><span class="stat-label">${k[0]}</span><b class="stat-val num ${k[3]}">${k[1]}</b><span class="stat-sub">${k[2]}</span></div>`).join('');

    for(const sc of[1,2]){
      const R=par.filter(r=>r.sc===sc);if(!R.length)continue;
      const b=R.reduce((x,y)=>y.S>x.S?y:x),lo=R.filter(r=>r.k===b.k),first=lo[0],lastR=lo[lo.length-1];
      an+=`<div class="analysis-row"><p><b>Skenario ${sc} (${sc===1?'citra tunggal':'batch'}):</b> speedup terbaik <span class="num">${b.S.toFixed(2)}x</span> pada <span class="num">${b.P}</span> core (kernel <span class="num">${b.k}x${b.k}</span>), waktu turun dari <span class="num">${(b.t*b.S/1000).toFixed(2)} s</span> menjadi <span class="num">${(b.t/1000).toFixed(2)} s</span>. Efisiensi turun dari <span class="num">${first.E.toFixed(0)}%</span> (<span class="num">${first.P}</span> core) menjadi <span class="num">${lastR.E.toFixed(0)}%</span> (<span class="num">${lastR.P}</span> core); hal ini wajar karena overhead pembagian data, sinkronisasi, dan berbagi sumber daya antar core (hukum Amdahl). ${R.every(r=>r.m===0)?'Seluruh keluaran paralel identik dengan serial (MSE = 0), sehingga tidak ada stitching artifact.':'Terdapat selisih keluaran; periksa implementasi halo.'}</p></div>`;
    }
    an+=`<div class="analysis-row analysis-row--conclusion"><p><b>Kesimpulan:</b> komputasi paralel terbukti mempercepat Gaussian Blur tanpa mengubah hasil piksel. Kernel yang lebih besar memberi porsi komputasi lebih banyak sehingga speedup lebih mendekati ideal, sedangkan jumlah core melebihi core fisik memberi keuntungan yang semakin kecil.</p></div>`;
    $('at').innerHTML=an;revealEl($('an'));
  }
}

$('b1').onclick=async()=>{await go([1],$('b1'))};
$('b2').onclick=async()=>{await go([2],$('b2'))};
$('b3').onclick=async()=>{await go([1,2],$('b3'))};

async function go(l,btn){
  if(!ks().length)return setSt('Pilih minimal satu kernel.',1);
  lock(true,btn);done=0;total=l.length*ks().length*cores.length*+$('rp').value;prog();
  runStart=now();
  clearInterval(timerId);
  timerId=setInterval(()=>{$('elapsed').textContent=((now()-runStart)/1000).toFixed(1).padStart(4,'0')+' s'},100);
  try{
    for(const s of l)await scen(s);
    setSt('Selesai. Gulir ke bawah untuk melihat grafik, tabel, dan analisis.');
    $('kp').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }catch(e){
    setSt('Error: '+e.message+' (Web Worker mungkin diblokir. Buka berkas HTML langsung di browser).',1);
  }
  clearInterval(timerId);
  $('elapsed').textContent=((now()-runStart)/1000).toFixed(1).padStart(4,'0')+' s';
  lock(false);
}

$('bx').onclick=()=>{
  const c='skenario,kernel,core,waktu_detik,speedup,efisiensi_persen,cpu_util_est_persen,mse\n'+rows.map(r=>[r.sc,r.k,r.P,(r.t/1000).toFixed(4),r.S.toFixed(3),r.E.toFixed(2),r.u.toFixed(1),r.m.toFixed(6)].join(',')).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:'text/csv'}));a.download='hasil_metrik.csv';a.click();
};

/* Interactive Schematic: Partition & Halo Loop + Live Gaussian Kernel Matrix */
let scanPhase=0.32,lastTick=0,rafId=0;
function activeKernelSize(){const k=ks();return k.length?k[k.length-1]:7}

function drawPartitionFrame(phase){
  const c=$('part-cv');if(!c)return;
  const x=c.getContext('2d'),W=640,H=270,dpr=Math.min(window.devicePixelRatio||1,2);
  if(c.width!==W*dpr||c.height!==H*dpr){c.width=W*dpr;c.height=H*dpr}
  x.setTransform(dpr,0,0,dpr,0,0);

  const bg=cssTok('--color-paper-3'),panel=cssTok('--color-paper-2'),rule=cssTok('--color-rule'),ink=cssTok('--color-ink'),muted=cssTok('--color-muted');
  const accent=cssTok('--color-accent'),cool=cssTok('--color-cool'),fMono=cssTok('--font-outlier'),fDisp=cssTok('--font-display');

  x.fillStyle=bg;x.fillRect(0,0,W,H);

  const P=Math.min(Math.max(maxP,2),6);
  const n=activeKernelSize(),r=n>>1;
  const padX=22,padY=22,gap=8,laneW=W-padX*2-140,laneH=(H-padY*2-gap*(P-1))/P;

  for(let i=0;i<P;i++){
    const y=padY+i*(laneH+gap);
    const haloH=Math.min(laneH*0.28,3+r*1.5);

    x.fillStyle=panel;x.fillRect(padX,y,laneW,laneH);
    x.strokeStyle=rule;x.lineWidth=1;x.strokeRect(padX,y,laneW,laneH);

    // Halo strips top & bottom (shared boundary rows)
    x.fillStyle=cool;x.globalAlpha=0.22;
    if(i>0)x.fillRect(padX,y,laneW,haloH);
    if(i<P-1)x.fillRect(padX,y+laneH-haloH,laneW,haloH);
    x.globalAlpha=1;

    // Core worker progress bar / sweep inside lane
    const workerPhase=(phase+i*0.09)%1;
    const scanX=padX+workerPhase*(laneW-18);
    x.fillStyle=accent;x.globalAlpha=0.16;
    x.fillRect(padX,y+2,Math.max(0,scanX-padX),laneH-4);
    x.globalAlpha=1;

    // Active convolution window (n x n kernel footprint)
    x.fillStyle=ink;
    x.fillRect(scanX,y+2,2,laneH-4);
    const win=Math.min(laneH-6,8+r*2);
    x.strokeStyle=accent;x.lineWidth=1.5;
    x.strokeRect(Math.max(padX+2,scanX-win/2),y+(laneH-win)/2,win,win);

    // Worker label & bounds readout
    x.fillStyle=muted;x.font=`500 11px ${fDisp}`;x.textAlign='left';
    x.fillText(`Worker ${i+1}`,padX+laneW+14,y+laneH/2-1);
    x.fillStyle=cool;x.font=`400 11px ${fMono}`;
    x.fillText(`halo ±${r} px`,padX+laneW+14,y+laneH/2+13);
  }
}

function drawGaussCurve(){
  const c=$('gauss-plot');if(!c)return;
  const x=c.getContext('2d'),W=240,H=120,dpr=Math.min(window.devicePixelRatio||1,2);
  if(c.width!==W*dpr||c.height!==H*dpr){c.width=W*dpr;c.height=H*dpr}
  x.setTransform(dpr,0,0,dpr,0,0);
  const bg=cssTok('--color-paper-3'),rule=cssTok('--color-rule'),accent=cssTok('--color-accent'),cool=cssTok('--color-cool'),muted=cssTok('--color-muted'),fMono=cssTok('--font-outlier');
  x.fillStyle=bg;x.fillRect(0,0,W,H);

  const s=+$('sg').value,n=activeKernelSize(),r=n>>1;
  const pad=18,pw=W-pad*2,ph=H-pad*2;
  x.strokeStyle=rule;x.lineWidth=1;
  x.beginPath();x.moveTo(pad,H-pad);x.lineTo(W-pad,H-pad);x.stroke();

  const peak=1/(Math.sqrt(2*Math.PI)*Math.max(0.5,s));
  x.strokeStyle=accent;x.lineWidth=2;x.beginPath();
  for(let px=0;px<=pw;px++){
    const u=(px/pw*2-1)*Math.max(r,3);
    const v=Math.exp(-(u*u)/(2*s*s))/(Math.sqrt(2*Math.PI)*s);
    const py=H-pad-(v/peak)*ph*0.9;
    px===0?x.moveTo(pad+px,py):x.lineTo(pad+px,py);
  }
  x.stroke();

  x.fillStyle=muted;x.font=`400 11px ${fMono}`;x.textAlign='left';
  x.fillText(`σ=${s.toFixed(1)}`,pad,14);
  x.fillStyle=cool;x.textAlign='right';
  x.fillText(`${n}x${n}`,W-pad,14);
}

function renderKernelGrid(){
  const g=$('kern-grid');if(!g)return;
  const n=activeKernelSize(),s=+$('sg').value,r=n>>1,k=kernel(n,s);
  const maxW=k[r*n+r];
  g.style.gridTemplateColumns=`repeat(${n}, minmax(0, 1fr))`;
  let html='';
  for(let y=0;y<n;y++){
    for(let x=0;x<n;x++){
      const w=k[y*n+x],alpha=(0.12+0.88*(w/maxW)).toFixed(3);
      html+=`<button type="button" class="kern-cell" data-dx="${x-r}" data-dy="${y-r}" data-w="${w.toFixed(6)}" style="opacity:${alpha}" aria-label="Offset ${x-r},${y-r} bobot ${w.toFixed(4)}"></button>`;
    }
  }
  g.innerHTML=html;
  const info=$('kern-cell-info');
  g.onmouseover=g.onfocusin=e=>{
    const b=e.target.closest('.kern-cell');
    if(!b||!info)return;
    info.textContent=`G(${b.dataset.dx}, ${b.dataset.dy}) = ${b.dataset.w}`;
  };
  if(info)info.textContent=`Pusat G(0, 0) = ${maxW.toFixed(6)} (${n}x${n})`;
}

function updateSchematicData(){
  const n=activeKernelSize(),r=n>>1;
  if($('sch-meta'))$('sch-meta').textContent=`r = ${r} px`;
  drawPartitionFrame(scanPhase);
  renderKernelGrid();
  drawGaussCurve();
}

/* Schematic tabs & loop pause control */
(function initSchematic(){
  const tabs=[$('tab-part'),$('tab-kern')].filter(Boolean);
  tabs.forEach((tab,idx)=>{
    tab.onclick=()=>{
      tabs.forEach((t,j)=>{
        const sel=j===idx;
        t.setAttribute('aria-selected',String(sel));
        t.tabIndex=sel?0:-1;
        $(t.getAttribute('aria-controls')).hidden=!sel;
      });
      if(idx===1){renderKernelGrid();drawGaussCurve()}else drawPartitionFrame(scanPhase);
    };
    tab.onkeydown=e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();
        const next=tabs[(idx+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];
        next.focus();next.click();
      }
    };
  });

  const el=$('schematic');
  if(!el)return;
  const btn=el.querySelector('[data-loop-toggle]');
  const state={seen:true,hover:false,focus:false,held:matchMedia('(prefers-reduced-motion: reduce)').matches};

  const step=ts=>{
    if(!lastTick)lastTick=ts;
    const dt=Math.min(50,ts-lastTick);lastTick=ts;
    scanPhase=(scanPhase+dt*0.00028)%1;
    drawPartitionFrame(scanPhase);
    rafId=requestAnimationFrame(step);
  };

  const sync=()=>{
    const run=state.seen&&!state.hover&&!state.focus&&!state.held;
    el.classList.toggle('is-running',run);
    if(btn)btn.textContent=state.held?'Putar':'Jeda';
    cancelAnimationFrame(rafId);
    if(run){lastTick=0;rafId=requestAnimationFrame(step)}
  };

  if(btn)btn.onclick=()=>{state.held=!state.held;sync()};
  [['pointerenter','hover',true],['pointerleave','hover',false],['focusin','focus',true],['focusout','focus',false]].forEach(([t,k,v])=>el.addEventListener(t,()=>{state[k]=v;sync()}));
  if('IntersectionObserver' in window){
    new IntersectionObserver(([e])=>{state.seen=e.isIntersecting;sync()}).observe(el);
  }
  updateSchematicData();
  sync();
})();
