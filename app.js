(() => {
  const $ = id => document.getElementById(id);
  const fileInput=$('file'), video=$('video'), analyzeBtn=$('analyze'), clearBtn=$('clear');
  const status=$('status'), progress=$('progress'), scenesEl=$('scenes'), downloadBtn=$('download');
  const interval=$('interval'), threshold=$('threshold');
  let objectUrl=null, selectedFile=null, report=null, busy=false;

  const fmtTime = s => {
    if (!Number.isFinite(s)) return '—';
    const h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sec=(s%60).toFixed(1);
    return h ? `${h}:${String(m).padStart(2,'0')}:${String(Math.floor(Number(sec))).padStart(2,'0')}` : `${m}:${String(Math.floor(Number(sec))).padStart(2,'0')}.${String(sec).split('.')[1]||'0'}`;
  };
  const fmtBytes = n => n < 1024**2 ? `${(n/1024).toFixed(1)} KB` : `${(n/1024**2).toFixed(1)} MB`;
  const setStatus = t => status.textContent=t;
  const setProgress = p => progress.style.width=`${Math.max(0,Math.min(100,p))}%`;
  const waitEvent = (el, name) => new Promise((resolve,reject)=>{
    const ok=()=>{cleanup();resolve();}, bad=()=>{cleanup();reject(new Error('Browser gagal membaca video.'))};
    const cleanup=()=>{el.removeEventListener(name,ok);el.removeEventListener('error',bad)};
    el.addEventListener(name,ok,{once:true});el.addEventListener('error',bad,{once:true});
  });
  const seekTo = time => new Promise((resolve,reject)=>{
    if (Math.abs(video.currentTime-time)<0.03) return resolve();
    const done=()=>{cleanup();resolve();}, bad=()=>{cleanup();reject(new Error('Gagal berpindah ke frame video.'))};
    const cleanup=()=>{video.removeEventListener('seeked',done);video.removeEventListener('error',bad)};
    video.addEventListener('seeked',done,{once:true});video.addEventListener('error',bad,{once:true});
    video.currentTime=time;
    setTimeout(()=>{cleanup();reject(new Error('Waktu pemrosesan frame habis.'))},10000);
  });
  function frameSignature(ctx,w,h) {
    ctx.drawImage(video,0,0,w,h);
    const d=ctx.getImageData(0,0,w,h).data;
    // Luminance on a small frame; enough for a lightweight scene-change estimate.
    const out=new Uint8Array(w*h);
    for(let i=0,j=0;i<d.length;i+=4,j++) out[j]=(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2])|0;
    return out;
  }
  function difference(a,b) {
    let sum=0; for(let i=0;i<a.length;i++) sum+=Math.abs(a[i]-b[i]);
    return sum/a.length;
  }
  function addScene(time, score, first=false) {
    const row=document.createElement('div'); row.className='scene';
    const info=document.createElement('div');
    const strong=document.createElement('strong'); strong.textContent=first?'Awal video':`Perubahan sekitar ${fmtTime(time)}`;
    const sub=document.createElement('div'); sub.className='small'; sub.textContent=first?'Titik awal':`Skor perubahan: ${score.toFixed(1)}`;
    info.append(strong,sub);
    const btn=document.createElement('button'); btn.className='secondary'; btn.textContent='Lihat'; btn.onclick=()=>{video.currentTime=time;video.play().catch(()=>{});};
    row.append(info,btn); scenesEl.append(row);
  }
  function resetResults(){
    scenesEl.replaceChildren(); $('summary').hidden=true; downloadBtn.disabled=true;
    report=null; setProgress(0);
  }

  fileInput.addEventListener('change', async ()=>{
    resetResults(); selectedFile=fileInput.files?.[0]||null;
    analyzeBtn.disabled=!selectedFile; clearBtn.disabled=!selectedFile;
    if(!selectedFile){video.hidden=true;return;}
    if(!selectedFile.type.startsWith('video/')){setStatus('File yang dipilih bukan video.');return;}
    if(objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl=URL.createObjectURL(selectedFile); video.src=objectUrl; video.hidden=false;
    setStatus('Membaca metadata video…');
    try {
      if(video.readyState<1) await waitEvent(video,'loadedmetadata');
      $('meta').hidden=false;
      $('duration').textContent=fmtTime(video.duration);
      $('resolution').textContent=`${video.videoWidth} × ${video.videoHeight}`;
      $('filesize').textContent=fmtBytes(selectedFile.size);
      $('filetype').textContent=selectedFile.type||'Tidak diketahui';
      setStatus('Video siap. Tekan “Deteksi perubahan adegan”.');
    } catch(e){setStatus(e.message);}
  });

  interval.addEventListener('input',()=> $('intervalValue').textContent=interval.value);
  threshold.addEventListener('input',()=> $('thresholdValue').textContent=threshold.value);

  analyzeBtn.addEventListener('click', async ()=>{
    if(!selectedFile||busy) return;
    if(!Number.isFinite(video.duration)||video.duration<=0){setStatus('Durasi video tidak terbaca.');return;}
    busy=true; analyzeBtn.disabled=true; resetResults();
    const step=Number(interval.value), limit=Number(threshold.value);
    const duration=video.duration;
    const w=64,h=36, canvas=document.createElement('canvas'); canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const total=Math.max(1,Math.floor(duration/step)+1);
    const cuts=[{time:0,score:0}]; let previous=null, processed=0;
    try {
      video.pause();
      addScene(0,0,true);
      for(let t=0;t<duration;t+=step){
        await seekTo(Math.min(t,Math.max(0,duration-0.05)));
        const sig=frameSignature(ctx,w,h);
        if(previous){
          const score=difference(previous,sig);
          if(score>=limit){cuts.push({time:t,score});addScene(t,score);}
        }
        previous=sig; processed++;
        setProgress(processed/total*100);
        setStatus(`Menganalisis frame contoh… ${processed}/${total}\nWaktu video: ${fmtTime(t)} dari ${fmtTime(duration)}`);
        // Yield to the browser so the interface remains responsive.
        await new Promise(r=>setTimeout(r,0));
      }
      report={
        app:'Fair Use Auto Editor Web MVP',
        createdAt:new Date().toISOString(),
        file:{name:selectedFile.name,type:selectedFile.type,size:selectedFile.size,duration,width:video.videoWidth,height:video.videoHeight},
        method:'Perbandingan luminance frame 64x36 pada interval tetap',
        intervalSeconds:step,threshold:limit,
        disclaimer:'Perkiraan perubahan gambar, bukan analisis semantik atau penentuan Fair Use.',
        sceneChanges:cuts
      };
      $('summary').hidden=false;$('cutCount').textContent=String(Math.max(0,cuts.length-1));$('sampleRate').textContent=`${step} detik`;
      setStatus(`Selesai. Ditemukan ${Math.max(0,cuts.length-1)} perkiraan perubahan adegan.`);
      downloadBtn.disabled=false;
    } catch(e){setStatus(`Analisis terhenti: ${e.message}\nCoba video lebih pendek atau interval lebih besar.`);}
    finally{busy=false;analyzeBtn.disabled=false;setProgress(100);}
  });

  downloadBtn.addEventListener('click',()=>{
    if(!report)return;
    const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url;a.download='fair-use-auto-editor-report.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  });
  clearBtn.addEventListener('click',()=>{
    if(busy)return;
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=null;selectedFile=null;video.pause();video.removeAttribute('src');video.load();video.hidden=true;
    fileInput.value='';$('meta').hidden=true;analyzeBtn.disabled=true;clearBtn.disabled=true;
    resetResults();setStatus('Belum ada video yang dipilih.');
  });
  if('serviceWorker' in navigator && location.protocol.startsWith('http')){
    window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
  }
})();