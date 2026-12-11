(() => {
  const $ = id => document.getElementById(id);
  const fileInput=$('file'), video=$('video'), analyzeBtn=$('analyze'), clearBtn=$('clear');
  const status=$('status'), progress=$('progress'), scenesEl=$('scenes'), downloadBtn=$('download');
  const downloadBoardBtn=$('downloadBoard'), storyboardEl=$('storyboard');
  const interval=$('interval'), threshold=$('threshold');
  let objectUrl=null, selectedFile=null, report=null, busy=false, storyboardFrames=[];

  const fmtTime = s => {
    if (!Number.isFinite(s)) return '—';
    const h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sec=Math.floor(s%60);
    return h ? `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}` : `${m}:${String(sec).padStart(2,'0')}`;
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
    let timer;
    const done=()=>{cleanup();resolve();}, bad=()=>{cleanup();reject(new Error('Gagal berpindah ke frame video.'))};
    const cleanup=()=>{video.removeEventListener('seeked',done);video.removeEventListener('error',bad);clearTimeout(timer)};
    video.addEventListener('seeked',done,{once:true});video.addEventListener('error',bad,{once:true});
    timer=setTimeout(()=>{cleanup();reject(new Error('Waktu pemrosesan frame habis.'))},10000);
    video.currentTime=time;
  });
  function frameSignature(ctx,w,h) {
    ctx.drawImage(video,0,0,w,h);
    const d=ctx.getImageData(0,0,w,h).data, out=new Uint8Array(w*h);
    for(let i=0,j=0;i<d.length;i+=4,j++) out[j]=(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2])|0;
    return out;
  }
  function difference(a,b) {
    let sum=0; for(let i=0;i<a.length;i++) sum+=Math.abs(a[i]-b[i]);
    return sum/a.length;
  }
  function resetResults(){
    scenesEl.replaceChildren();storyboardEl.replaceChildren();$('summary').hidden=true;
    $('storyboardTitle').hidden=true;downloadBtn.disabled=true;downloadBoardBtn.disabled=true;
    report=null;storyboardFrames=[];setProgress(0);
  }
  function makeThumbnail(ctx, width, height) {
    const vw=video.videoWidth, vh=video.videoHeight;
    const scale=Math.min(width/vw,height/vh), dw=vw*scale, dh=vh*scale;
    const dx=(width-dw)/2, dy=(height-dh)/2;
    ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
    ctx.drawImage(video,dx,dy,dw,dh);
    return ctx.canvas.toDataURL('image/jpeg',0.76);
  }
  function addStoryboardCard(item, imageUrl) {
    const card=document.createElement('div');card.className='thumb-card';
    const img=document.createElement('img');img.src=imageUrl;img.alt=`Thumbnail adegan ${fmtTime(item.time)}`;
    const info=document.createElement('div');info.className='thumb-info';
    const title=document.createElement('strong');title.textContent=item.time===0?'Adegan awal':`Adegan sekitar ${fmtTime(item.time)}`;
    const score=document.createElement('div');score.className='small';score.textContent=item.time===0?'Titik awal':`Skor perubahan: ${item.score.toFixed(1)}`;
    const btn=document.createElement('button');btn.className='secondary';btn.textContent='Putar dari sini';
    btn.onclick=()=>{video.currentTime=item.time;video.play().catch(()=>{});};
    info.append(title,score,btn);card.append(img,info);storyboardEl.append(card);
  }
  async function buildStoryboard(cuts) {
    storyboardEl.replaceChildren();storyboardFrames=[];
    $('storyboardTitle').hidden=false;
    const c=document.createElement('canvas');c.width=320;c.height=180;
    const ctx=c.getContext('2d');
    for(let i=0;i<cuts.length;i++){
      const item=cuts[i];
      await seekTo(Math.min(item.time,Math.max(0,video.duration-0.05)));
      const thumb=makeThumbnail(ctx,c.width,c.height);
      storyboardFrames.push({time:item.time,score:item.score,dataUrl:thumb});
      addStoryboardCard(item,thumb);
      setStatus(`Membuat thumbnail storyboard… ${i+1}/${cuts.length}`);
      await new Promise(r=>setTimeout(r,0));
    }
  }
  function downloadStoryboard() {
    if(!storyboardFrames.length) {
      setStatus('Storyboard belum tersedia. Jalankan deteksi adegan terlebih dahulu.');
      return;
    }
    // Thumbnail sudah tampil di halaman, jadi gunakan gambar yang telah selesai dimuat.
    // Hindari Image.onload + toBlob: pada Android, unduhan yang dipicu setelah callback
    // asynchronous sering diblokir karena tidak lagi berada dalam aksi sentuhan pengguna.
    const images = [...storyboardEl.querySelectorAll('.thumb-card img')];
    if(images.length !== storyboardFrames.length || images.some(img => !img.complete || !img.naturalWidth)) {
      setStatus('Thumbnail belum siap. Tunggu sampai semua gambar storyboard tampil, lalu tekan unduh lagi.');
      return;
    }
    const cols=2, cellW=480, cellH=300, rows=Math.ceil(storyboardFrames.length/cols);
    const c=document.createElement('canvas');c.width=cols*cellW;c.height=rows*cellH;
    const ctx=c.getContext('2d');
    if(!ctx) {
      setStatus('Browser tidak dapat membuat gambar PNG.');
      return;
    }
    ctx.fillStyle='#101827';ctx.fillRect(0,0,c.width,c.height);
    storyboardFrames.forEach((frame,i)=>{
      const img=images[i];
      const x=(i%cols)*cellW,y=Math.floor(i/cols)*cellH;
      ctx.fillStyle='#000';ctx.fillRect(x+12,y+12,cellW-24,cellH-70);
      const maxW=cellW-24,maxH=cellH-70,scale=Math.min(maxW/img.naturalWidth,maxH/img.naturalHeight);
      const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
      ctx.drawImage(img,x+(cellW-w)/2,y+12+(maxH-h)/2,w,h);
      ctx.fillStyle='#fff';ctx.font='bold 20px system-ui';ctx.fillText(`Adegan ${i+1} • ${fmtTime(frame.time)}`,x+14,y+cellH-35);
    });
    try {
      // toDataURL bersifat sinkron sehingga klik unduh tetap terjadi dalam sentuhan pengguna.
      const dataUrl=c.toDataURL('image/png');
      const a=document.createElement('a');
      a.href=dataUrl;a.download='fair-use-auto-editor-storyboard.png';
      document.body.appendChild(a);a.click();a.remove();
      setStatus('Perintah unduh PNG dikirim. Periksa folder Download pada HP.');
    } catch(e) {
      setStatus(`Gagal membuat PNG: ${e.message}`);
    }
  }

  fileInput.addEventListener('change', async ()=>{
    resetResults();selectedFile=fileInput.files?.[0]||null;
    analyzeBtn.disabled=!selectedFile;clearBtn.disabled=!selectedFile;
    if(!selectedFile){video.hidden=true;return;}
    if(!selectedFile.type.startsWith('video/')){setStatus('File yang dipilih bukan video.');return;}
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=URL.createObjectURL(selectedFile);video.src=objectUrl;video.hidden=false;
    setStatus('Membaca metadata video…');
    try{
      if(video.readyState<1)await waitEvent(video,'loadedmetadata');
      $('meta').hidden=false;$('duration').textContent=fmtTime(video.duration);
      $('resolution').textContent=`${video.videoWidth} × ${video.videoHeight}`;
      $('filesize').textContent=fmtBytes(selectedFile.size);$('filetype').textContent=selectedFile.type||'Tidak diketahui';
      setStatus('Video siap. Tekan “Deteksi perubahan adegan”.');
    }catch(e){setStatus(e.message);}
  });
  interval.addEventListener('input',()=> $('intervalValue').textContent=interval.value);
  threshold.addEventListener('input',()=> $('thresholdValue').textContent=threshold.value);

  analyzeBtn.addEventListener('click',async()=>{
    if(!selectedFile||busy)return;
    if(!Number.isFinite(video.duration)||video.duration<=0){setStatus('Durasi video tidak terbaca.');return;}
    busy=true;analyzeBtn.disabled=true;resetResults();
    const step=Number(interval.value),limit=Number(threshold.value),duration=video.duration;
    const w=64,h=36,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const total=Math.max(1,Math.floor(duration/step)+1);
    const cuts=[{time:0,score:0}];let previous=null,processed=0;
    try{
      video.pause();
      for(let t=0;t<duration;t+=step){
        await seekTo(Math.min(t,Math.max(0,duration-0.05)));
        const sig=frameSignature(ctx,w,h);
        if(previous){
          const score=difference(previous,sig);
          if(score>=limit)cuts.push({time:t,score});
        }
        previous=sig;processed++;setProgress(processed/total*75);
        setStatus(`Menganalisis perubahan gambar… ${processed}/${total}\nWaktu video: ${fmtTime(t)} dari ${fmtTime(duration)}`);
        await new Promise(r=>setTimeout(r,0));
      }
      await buildStoryboard(cuts);
      report={
        app:'Fair Use Auto Editor Web MVP',
        createdAt:new Date().toISOString(),
        file:{name:selectedFile.name,type:selectedFile.type,size:selectedFile.size,duration,width:video.videoWidth,height:video.videoHeight},
        method:'Perbandingan luminance frame 64x36 pada interval tetap',
        intervalSeconds:step,threshold:limit,
        disclaimer:'Perkiraan perubahan gambar, bukan analisis semantik atau penentuan Fair Use.',
        sceneChanges:cuts
      };
      $('summary').hidden=false;$('cutCount').textContent=String(Math.max(0,cuts.length-1));
      $('sampleRate').textContent=`${step} detik`;
      setStatus(`Selesai. Ditemukan ${Math.max(0,cuts.length-1)} perkiraan perubahan adegan dan dibuat ${storyboardFrames.length} thumbnail.`);
      downloadBtn.disabled=false;downloadBoardBtn.disabled=false;setProgress(100);
    }catch(e){setStatus(`Analisis terhenti: ${e.message}\nCoba video lebih pendek atau interval lebih besar.`);}
    finally{busy=false;analyzeBtn.disabled=false;}
  });
  downloadBtn.addEventListener('click',()=>{
    if(!report)return;
    const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='fair-use-auto-editor-report.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  });
  downloadBoardBtn.addEventListener('click',downloadStoryboard);
  clearBtn.addEventListener('click',()=>{
    if(busy)return;
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=null;selectedFile=null;video.pause();video.removeAttribute('src');video.load();video.hidden=true;
    fileInput.value='';$('meta').hidden=true;analyzeBtn.disabled=true;clearBtn.disabled=true;
    resetResults();setStatus('Belum ada video yang dipilih.');
  });
  if('serviceWorker'in navigator&&location.protocol.startsWith('http')){
    window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
  }
})();