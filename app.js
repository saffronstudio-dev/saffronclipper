const $=id=>document.getElementById(id),v=$('video'),c=$('source'),ctx=c.getContext('2d'),pc=$('preview').getContext('2d');
let id=null,still=null,sourceW=0,sourceH=0,sourceDuration=0,mode='cam',layout='stack',style='saffron',drag=null,highlights=[],words=null,wordRange='',pendingImport=null,importToken=0,selectedTime=0;
let rectEdited=false,layoutClicked=false,layoutSpecs={},editingClip=null,layoutLoadSerial=0,savedRange=null;
let rect={cam:{x:0,y:0,w:.25,h:.3},game:{x:.25,y:0,w:.75,h:1}},camBox=null,previewDrag=null;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const status=t=>$('status').textContent=t;
async function request(path,body){const response=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.detail||'Request failed');return data;}
function signature(){return [id,Number($('start').value),Number($('end').value),$('language').value].join(':');}
function clearWords(){words=null;wordRange='';$('words').replaceChildren();}
function setRange(start,end){$('start').value=start;$('end').value=end;clearWords();}
function setSource(j,seek=0){editingClip=null;$('saved-edit').hidden=true;id=j.id;sourceW=j.w;sourceH=j.h;sourceDuration=j.duration;still=null;v.onloadeddata=()=>{if(seek>0&&seek<v.duration)v.currentTime=seek;};v.src='/media/'+id;c.width=j.w;c.height=j.h;$('empty-source').hidden=true;$('source-mode').textContent='SOURCE READY';if(window.onSourceReady)window.onSourceReady(j);}
async function requireSource(){if(pendingImport&&!id){status('Source is downloading. Your layout is saved; this step will continue when ready.');await pendingImport;}if(!id)throw Error('Add a video link or upload a file first.');}
function showFrame(frame,meta,button){document.querySelectorAll('.frame-btn').forEach(b=>b.classList.remove('active'));button.classList.add('active');selectedTime=frame.time;const image=new Image();image.onload=()=>{still=image;sourceW=image.naturalWidth;sourceH=image.naturalHeight;c.width=sourceW;c.height=sourceH;sourceDuration=meta.duration;$('empty-source').hidden=true;$('source-mode').textContent=frame.kind.includes('storyboard')?'EARLY FRAME · LOW RES':'PREVIEW FRAME';v.pause();};image.src=frame.url+(frame.kind.includes('HD')?'?v=hd':'?v=sb');}
function addFrames(frames,meta){const host=$('frames');if(!frames||!frames.length){host.replaceChildren();return;}
 const sig=frames.map(f=>f.url+'|'+f.kind).join(',');if(host.dataset.sig===sig)return;host.dataset.sig=sig;
 const hadActive=!!host.querySelector('.frame-btn.active');host.replaceChildren();
 frames.forEach((frame,index)=>{const button=document.createElement('button');button.className='frame-btn';if(selectedTime===frame.time)button.classList.add('active');const image=document.createElement('img');image.src=frame.url+(frame.kind.includes('HD')?'?v=hd':'?v=sb');image.alt='Source frame at '+frame.time+' seconds';const label=document.createElement('small');label.textContent=frame.time+'s';button.append(image,label);button.onclick=()=>showFrame(frame,meta,button);host.append(button);if(!hadActive&&index===0&&!id){showFrame(frame,meta,button);if(Number($('end').value)>meta.duration)$('end').value=meta.duration;}});}
const hms=t=>{const p=String(t).trim().split(':').map(Number);if(!p.length||p.length>3||p.some(x=>!isFinite(x)||x<0))return NaN;return p.reduce((a,x)=>a*60+x,0);};
const fmt=s=>{s=Math.round(s);return Math.floor(s/3600)+':'+String(Math.floor(s%3600/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
$('range-go').onclick=()=>{const a=hms($('range-start').value),b=hms($('range-end').value);if(!(b>a)){$('range-text').textContent='End must be later than start (use h:mm:ss).';return;}$('link').onclick(null,{start:a,end:b});};
$('link').onclick=async(_e,range)=>{
 const url=$('url').value.trim();if(!url){status('Paste a video link first.');return;}$('range-pick').hidden=true;
 const token=++importToken;id=null;still=null;selectedTime=0;clearWords();$('frames').dataset.sig='';$('frames').replaceChildren();$('link').disabled=true;$('progress-wrap').hidden=false;$('progress').style.width='2%';$('link-status').textContent='Getting early source frames…';
 const importStartTime=performance.now();
 const operation=(async()=>{const {job}=await request('/link',{url,source_height:Number(($('srcq')||{}).value)||1080,...(range||{})});let completed=false;
  for(;;){const s=await request('/status/'+job);if(token!==importToken)return;if(s.preview_frames)addFrames(s.preview_frames,s.preview_meta);
   const pctVal=s.status==='done'?100:Math.min(99,Math.round((s.progress||.02)*100));
   $('progress').style.width=pctVal+'%';
   if($('import-pct'))$('import-pct').textContent=pctVal+'%';
   const elapsed=(performance.now()-importStartTime)/1000;
   if($('import-eta')){
     if(s.status==='done'){$('import-eta').textContent='✅ Completed';}
     else if(pctVal>3){const estTotal=elapsed/(pctVal/100);const rem=Math.max(1,Math.round(estTotal-elapsed));$('import-eta').textContent=rem<60?`⏱️ ~${rem}s left`:`⏱️ ~${Math.floor(rem/60)}m ${rem%60}s left`;}
     else{$('import-eta').textContent='⏱️ Calculating…';}
   }
   if($('import-speed')){const spMatch=(s.message||'').match(/([\d.]+\s*MB\/s)/);$('import-speed').textContent=spMatch?`⚡ ${spMatch[1]}`:'';}
   $('link-status').textContent=s.status==='done'?'Source ready. Your selected areas are preserved.':(s.message||s.stage||'Importing source');
   if(s.status==='error')throw Error(s.error);
   if(s.status==='needs_range'){$('range-pick').hidden=false;$('range-title').textContent='This video is '+fmt(s.duration_total)+' long';$('range-text').textContent='Downloading all of it would be huge. Choose the part you need (up to '+fmt(s.max_range)+'); only that part is downloaded. Preview frames above still show the whole video.';$('range-end').value=fmt(Math.min(s.duration_total,1800));$('link-status').textContent='Pick the part of this long video to import.';status('Long video: pick the part to import.');$('progress-wrap').hidden=true;return;}
   if(s.status==='done'&&!completed){completed=true;setSource(s,selectedTime);if(!Number($('end').value)||Number($('end').value)>s.duration)$('end').value=Math.min(30,s.duration);$('link-status').textContent='Source ready. Your selected areas are preserved.';status('Source ready. Find highlights or export your selected range.');}
   if(completed&&(s.preview_status!=='loading'||s.preview_frames?.length>=4))break;
   await sleep(700);
  }
 })();pendingImport=operation;
 try{await operation;}catch(e){
  if(e.message&&e.message.includes('This stream is live right now')){
   $('link-status').innerHTML=e.message+'<br><button type="button" id="switch-live-btn" class="primary" style="margin-top:10px;padding:7px 16px;font-size:12px;border-radius:20px;cursor:pointer">⚡ Switch to Live clipping panel with this stream ↗</button>';
   const btn=document.getElementById('switch-live-btn');
   if(btn)btn.onclick=()=>{if($('live-url'))$('live-url').value=url;switchSpaView('live-panel');status('Switched to Live clipping panel. Click "Start live clipping" to begin.');};
  }else{$('link-status').textContent=e.message;}
  status(e.message);
 }finally{if(token===importToken){pendingImport=null;$('link').disabled=false;}}
 if(token===importToken&&id&&$('auto-analyze').checked&&!$('analyze').disabled)await $('analyze').onclick();
};
$('file').onchange=async()=>{try{if(!$('file').files[0])return;++importToken;pendingImport=null;id=null;still=null;$('link').disabled=false;$('frames').replaceChildren();status('Uploading source…');const form=new FormData();form.append('file',$('file').files[0]);const response=await fetch('/upload',{method:'POST',body:form});const j=await response.json();if(!response.ok)throw Error(j.detail);$('url').value='';setSource(j);setRange(0,Math.min(30,j.duration));$('link-status').textContent='File ready';status('Draw the facecam and gameplay areas.');}catch(e){status(e.message);}};
function showHighlights(jobs){
 highlights=jobs.flatMap(job=>(job.clips||[]).map(clip=>({...clip,job:job.job||job.id,video:job.title,channel:job.channel||'',created:job.created||job.updated||0})));
 highlights=highlights.filter(h=>Number.isFinite(h.start)&&Number.isFinite(h.end));
 const select=$('recent');select.replaceChildren();
 if($('import'))$('import').disabled=!highlights.length;
 if(!highlights.length){const option=document.createElement('option');option.textContent='No highlights yet — add a video and Find highlights';select.append(option);return;}
 const cleanName=s=>String(s||'').replace(/^[\s🔴⚡🔥🎮🎬]+/u,'').trim();
 const fmtTime=sec=>{sec=Math.max(0,Math.round(sec));const h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`;};
 const groups=new Map();
 highlights.forEach((h,index)=>{
  const rawVideo=(h.video&&!['Imported video','Uploaded video'].includes(h.video))?cleanName(h.video):'';
  const srcName=cleanName(h.channel)||rawVideo||'Local video';
  const dt=h.created?new Date(Number(h.created)*1000).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'';
  const key=h.job+'|'+srcName;
  if(!groups.has(key)){groups.set(key,{label:srcName.slice(0,44)+(dt?' · '+dt:''),items:[]});}
  groups.get(key).items.push({h,index});
 });
 for(const g of groups.values()){
  const og=document.createElement('optgroup');og.label=g.label;
  g.items.forEach(({h,index},i)=>{
   const option=document.createElement('option');option.value=index;
   const dur=Math.max(1,Math.round(h.end-h.start));
   const range=fmtTime(h.start)+'–'+fmtTime(h.end);
   const rawT=cleanName(h.title);
   const niceT=(rawT&&!/^(Activity highlight|Dialogue candidate)\b/i.test(rawT))?' · '+rawT.slice(0,32):'';
   option.textContent=`Moment ${i+1} · ${dur}s (${range})${niceT}`;
   og.append(option);
  });
  select.append(og);
 }
}
async function openHighlight(){const h=highlights[Number($('recent').value)];if(!h)return;try{const j=await request('/highlight-source',{job:h.job});setSource(j,h.start);setRange(h.start,h.end);status('Moment loaded. Review the source and selected areas.');}catch(e){$('source-mode').textContent=e.message;status(e.message);throw e;}}
$('import').onclick=()=>openHighlight().catch(e=>status(e.message));
$('recent').onchange=()=>{if(highlights.length)openHighlight().catch(()=>{});};
$('analyze').onclick=async()=>{const button=$('analyze');button.disabled=true;try{if(!id&&!pendingImport&&$('url').value.trim()){await $('link').onclick();}await requireSource();status('Finding activity highlights locally…');const {job}=await request('/analyze',{id,url:undefined,source_height:Number(($('srcq')||{}).value)||1080,count:Number($('count').value),length:Number($('length').value),min_len:Number($('minlen').value)});for(;;){const s=await request('/analysis/'+job);status((s.stage||s.status)+' · '+Math.round((s.progress||0)*100)+'%');if(s.status==='error')throw Error(s.error);if(s.status==='done'){showHighlights([s]);await openHighlight();status('Highlights ready. Choose a moment, review it and export.');break;}await sleep(900);}}catch(e){status(e.message);}finally{button.disabled=false;}};
let liveStill=null,liveW=0,liveH=0;
function setMode(k){mode=k;['cam','game'].forEach(x=>$(x)?.classList.toggle('active',x===k));document.querySelectorAll('[data-cropmode]').forEach(b=>b.classList.toggle('active',b.dataset.cropmode===k));}
['cam','game'].forEach(k=>$(k).onclick=()=>setMode(k));
document.querySelectorAll('[data-cropmode]').forEach(b=>b.onclick=()=>setMode(b.dataset.cropmode));
document.querySelectorAll('[data-qlayout]').forEach(b=>b.onclick=()=>{layoutClicked=true;camBox=null;setLayout(b.dataset.qlayout);document.querySelectorAll('[data-qlayout]').forEach(x=>x.classList.toggle('active',x.dataset.qlayout===layout));});
function formatRatioLabel(w,h){if(!w||!h)return '';const r=w/h;if(Math.abs(r-16/9)<0.12)return w+'×'+h+' · 16:9';if(Math.abs(r-9/16)<0.12)return w+'×'+h+' · 9:16';if(Math.abs(r-4/3)<0.1)return w+'×'+h+' · 4:3';if(Math.abs(r-1)<0.08)return w+'×'+h+' · 1:1';return w+'×'+h;}
function wireCropCanvas(el,canDraw){
 if(!el)return;
 let localDrag=null;
 const pt=e=>{const b=el.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))};};
 const hit=p=>{const b=el.getBoundingClientRect(),tolX=16/Math.max(1,b.width),tolY=16/Math.max(1,b.height),r=rect[mode];const left=Math.abs(p.x-r.x)<tolX,right=Math.abs(p.x-(r.x+r.w))<tolX,top=Math.abs(p.y-r.y)<tolY,bottom=Math.abs(p.y-(r.y+r.h))<tolY,corner=(left||right)&&(top||bottom);const inside=p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;return{left,right,top,bottom,corner,inside};};
 el.onpointerdown=e=>{if(!canDraw())return;const p=pt(e),h=hit(p),r=rect[mode];rectEdited=true;
  const fullBox=r.w>=0.96&&r.h>=0.96;
  if(h.corner){localDrag={kind:'resize',left:h.left,right:h.right,top:h.top,bottom:h.bottom,p0:p,r0:{...r}};}
  else if(h.inside&&!fullBox){localDrag={kind:'move',p0:p,r0:{...r}};}
  else{localDrag={kind:'draw',p0:p};}
  el.setPointerCapture(e.pointerId);};
 el.onpointermove=e=>{const p=pt(e);if(!localDrag){const h=hit(p),r=rect[mode],fullBox=r.w>=0.96&&r.h>=0.96;el.style.cursor=h.corner?((h.left&&h.top)||(h.right&&h.bottom)?'nwse-resize':'nesw-resize'):((h.inside&&!fullBox)?'move':'crosshair');return;}
  rectEdited=true;const r=rect[mode];
  if(localDrag.kind==='move'){const r0=localDrag.r0;r.x=Math.max(0,Math.min(1-r0.w,r0.x+p.x-localDrag.p0.x));r.y=Math.max(0,Math.min(1-r0.h,r0.y+p.y-localDrag.p0.y));}
  else if(localDrag.kind==='resize'){const r0=localDrag.r0;if(localDrag.left){const nx=Math.min(p.x,r0.x+r0.w-.03);r.w=r0.x+r0.w-nx;r.x=nx;}if(localDrag.right){r.w=Math.max(.03,Math.min(1-r0.x,p.x-r0.x));}if(localDrag.top){const ny=Math.min(p.y,r0.y+r0.h-.03);r.h=r0.y+r0.h-ny;r.y=ny;}if(localDrag.bottom){r.h=Math.max(.03,Math.min(1-r0.y,p.y-r0.y));}}
  else{rect[mode]={x:Math.min(p.x,localDrag.p0.x),y:Math.min(p.y,localDrag.p0.y),w:Math.max(.01,Math.abs(p.x-localDrag.p0.x)),h:Math.max(.01,Math.abs(p.y-localDrag.p0.y))};}};
 el.onpointerup=()=>localDrag=null;el.onpointercancel=()=>localDrag=null;
}
wireCropCanvas(c,()=>Boolean(still||v.readyState>=2||sourceW));
wireCropCanvas($('quick-source'),()=>Boolean(still||v.readyState>=2||sourceW));
wireCropCanvas($('live-source'),()=>Boolean(liveStill&&liveW));
function drawCropOverlay(el,img){
 if(!el||!img)return;
 const cx=el.getContext('2d');cx.drawImage(img,0,0,el.width,el.height);
 ['cam','game'].forEach(k=>{const r=rect[k],rx=r.x*el.width,ry=r.y*el.height,rw=r.w*el.width,rh=r.h*el.height,col=k==='cam'?'#ff6f00':'#ffd000';cx.strokeStyle=col;cx.lineWidth=Math.max(2,el.width/320);cx.strokeRect(rx,ry,rw,rh);if(k===mode){[[rx,ry],[rx+rw,ry],[rx,ry+rh],[rx+rw,ry+rh]].forEach(([hx,hy])=>{cx.fillStyle='#060a16';cx.fillRect(hx-6,hy-6,12,12);cx.strokeStyle=col;cx.lineWidth=2;cx.strokeRect(hx-6,hy-6,12,12);});}});
}
$('save').onclick=()=>{localStorage.setItem('krish-crop',JSON.stringify({rect,top:$('top').value,layout}));status('Layout saved in this browser.');};$('load').onclick=()=>{try{const j=JSON.parse(localStorage.getItem('krish-crop')||localStorage.getItem('ajay-crop')||'null');if(j){rect=j.rect;rectEdited=true;$('top').value=j.top;setLayout(j.layout||'stack');status('Saved layout loaded.');}else status('No saved layout yet.');}catch(e){status('Saved layout could not be read.');}};
function setLayout(value){layout=value;if($('edit-top'))$('edit-top').value=$('top').value;document.querySelectorAll('[data-layout]').forEach(b=>b.classList.toggle('active',b.dataset.layout===layout));document.querySelectorAll('[data-qlayout]').forEach(b=>b.classList.toggle('active',b.dataset.qlayout===layout));$('height-control').hidden=['blur','fill','game'].includes(layout);}
document.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>{layoutClicked=true;camBox=null;setLayout(b.dataset.layout);});document.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{style=b.dataset.style;document.querySelectorAll('[data-style]').forEach(x=>x.classList.toggle('active',x===b));});
v.onplay=()=>still=null;v.ontimeupdate=()=>{const end=Number($('end').value);if(end>Number($('start').value)&&v.currentTime>end&&end<v.duration)v.pause();};
['start','end','language'].forEach(key=>$(key).addEventListener('change',()=>{clearWords();if(key==='start'&&id)v.currentTime=Math.max(0,Math.min(v.duration||Infinity,Number($('start').value)));}));
function cover(source,r,x,y,w,h){const sw=r.w*sourceW,sh=r.h*sourceH,ratio=Math.max(w/sw,h/sh),cw=w/ratio,ch=h/ratio;pc.drawImage(source,r.x*sourceW+(sw-cw)/2,r.y*sourceH+(sh-ch)/2,cw,ch,x,y,w,h);}
function captionPreview(){if(!$('captions').checked)return;let line='YOUR NEXT BIG MOMENT';if(words&&wordRange===signature()&&words.length){const time=Math.max(0,v.currentTime-Number($('start').value));let index=words.findIndex(w=>time>=w.start&&time<=w.end);if(index<0)index=0;line=words.slice(Math.floor(index/3)*3,Math.floor(index/3)*3+3).map(w=>w.text).join(' ');}const spec=layoutSpecs[layout];if(!spec)return;const scale=pc.canvas.width/spec.width,fs=(style==='clean'?58:72)*Math.min(spec.width/1080,spec.height/1920)*scale;pc.save();pc.textAlign='center';pc.textBaseline='middle';pc.font='900 '+fs+'px Arial';const max=pc.canvas.width*.9;while(pc.measureText(line).width>max){const size=parseFloat(pc.font.match(/(\d+(?:\.\d+)?)px/)[1]);pc.font='900 '+Math.max(8,size-1)+'px Arial';if(size<=8)break;}const position=Number($('caption-y').value)===1450?spec.caption_y:Number($('caption-y').value)/1920*spec.height;pc.lineWidth=3;pc.strokeStyle='#160b22';pc.shadowBlur=style==='gta'?8:0;pc.shadowColor='#ff4ba5';pc.strokeText(line,pc.canvas.width/2,position*scale);pc.fillStyle=style==='gta'?'#58e8f7':style==='bold'?'#d4fb58':'white';pc.fillText(line,pc.canvas.width/2,position*scale);pc.restore();}
function hookPreview(){const text=$('hook').value.trim();if(!text||($('hook-enabled')&&!$('hook-enabled').checked))return;const spec=layoutSpecs[layout];if(!spec)return;const duration=Number($('hook-duration')?.value||8);if(!still&&v.currentTime-Number($('start').value)>duration)return;const factor=pc.canvas.width/spec.width,scale=Math.min(spec.width/1080,spec.height/1920);let raw=text.slice(0,60).toUpperCase(),lines=[],line='';const width=Math.max(12,Math.floor(spec.width/(82*scale*.6)));for(const word of raw.split(/\s+/)){if(line&&(line+' '+word).length>width){lines.push(line);line=word;}else line+=(line?' ':'')+word;}if(line)lines.push(line);lines=lines.slice(0,3);const size=Math.round((lines.length===1?78:lines.length===2?72:66)*scale)*factor,pad=Math.max(8,Math.round(26*scale))*factor,lh=Math.round(size*1.22);pc.save();pc.font='900 '+size+'px Arial';pc.textAlign='center';pc.textBaseline='top';const boxW=Math.min(pc.canvas.width*.94,Math.max(...lines.map(t=>pc.measureText(t).width))+pad*2),boxH=lh*lines.length+pad*2,y=Math.max(pad,Math.min(spec.hook_y*factor,pc.canvas.height-boxH-pad));if($('hook-background')?.checked!==false){pc.fillStyle='rgba(0,0,0,.88)';pc.fillRect((pc.canvas.width-boxW)/2,y,boxW,boxH);}pc.fillStyle='white';pc.strokeStyle='black';pc.lineWidth=2*factor;lines.forEach((value,i)=>{pc.strokeText(value,pc.canvas.width/2,y+pad+i*lh);pc.fillText(value,pc.canvas.width/2,y+pad+i*lh);});pc.restore();}
const lastFrameCanvas=document.createElement('canvas');
function paint(){const source=still||(v.readyState>=2?v:null);if(source){if(!still){sourceW=v.videoWidth;sourceH=v.videoHeight;}if(sourceW&&sourceH){if(lastFrameCanvas.width!==c.width||lastFrameCanvas.height!==c.height){lastFrameCanvas.width=c.width;lastFrameCanvas.height=c.height;}lastFrameCanvas.getContext('2d').drawImage(source,0,0,c.width,c.height);}}const frame=(source||(sourceW&&sourceH&&lastFrameCanvas.width?lastFrameCanvas:null));if(frame&&sourceW&&sourceH){drawCropOverlay(c,frame);pc.clearRect(0,0,540,960);drawNativeLayout(frame);captionPreview();hookPreview();const qb=$('quick-crop-box'),qs=$('quick-source'),qp=$('quick-preview');if(qb&&qs){qb.hidden=false;const qw=Math.max(960,sourceW),qh=Math.round(qw*sourceH/sourceW);if(qs.width!==qw||qs.height!==qh){qs.width=qw;qs.height=qh;}if($('quick-format-badge'))$('quick-format-badge').textContent=formatRatioLabel(sourceW,sourceH)+(sourceW<=480?' · Early preview':'');drawCropOverlay(qs,frame);if(qp){qp.getContext('2d').clearRect(0,0,qp.width,qp.height);qp.getContext('2d').drawImage(pc.canvas,0,0,qp.width,qp.height);}}}if(liveStill&&liveW&&liveH&&$('live-source')){drawCropOverlay($('live-source'),liveStill);}$('height-value').textContent=$('top').value+'%';requestAnimationFrame(paint);}paint();
function collectWords(){if(words&&wordRange===signature()){const duration=Number($('end').value)-Number($('start').value);if(words.some(w=>!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||w.end>duration+.1))throw Error('Check edited subtitle start/end times before exporting.');return words;}return null;}
function renderWords(){const editor=$('words');editor.replaceChildren();const timing=$('timing-editor')?.checked;editor.classList.toggle('timing',timing);for(const word of words||[]){const input=document.createElement('input');input.value=word.text;input.title=word.start.toFixed(2)+'–'+word.end.toFixed(2)+'s';input.oninput=()=>word.text=input.value;if(!timing){editor.append(input);continue;}const row=document.createElement('div');row.className='word-timing';row.append(input);for(const key of ['start','end']){const field=document.createElement('input');field.type='number';field.step='.01';field.min='0';field.value=Math.round(word[key]*1000)/1000;field.setAttribute('aria-label',key+' '+word.text);field.onchange=()=>{word[key]=Number(field.value);field.setAttribute('aria-invalid',String(!Number.isFinite(word[key])||word.start<0||word.end<=word.start));};row.append(field);}const merge=document.createElement('button');merge.textContent='Merge next';const index=words.indexOf(word);merge.disabled=index===words.length-1;merge.onclick=()=>{const next=words[index+1];words.splice(index,2,{start:Math.min(word.start,next.start),end:Math.max(word.end,next.end),text:word.text+' '+next.text});renderWords();};const split=document.createElement('button');split.textContent='Split words';split.onclick=()=>{const tokens=word.text.trim().split(/\s+/);if(tokens.length<2){status('Type two or more words in this row to split it.');return;}const total=tokens.reduce((n,t)=>n+t.length+1,0);let time=word.start;const parts=tokens.map(t=>{const start=time;time+=(word.end-word.start)*(t.length+1)/total;return{start,end:time,text:t};});words.splice(index,1,...parts);renderWords();status('Words split with estimated within-cue timings; review them before applying.');};row.append(merge,split);editor.append(row);}}
async function generateSubtitles(){await requireSource();status('Starting local subtitles…');const range=signature();const {job}=await request('/transcribe',{id,start:Number($('start').value),end:Number($('end').value),language:$('language').value});for(;;){const s=await request('/status/'+job);status(s.message||s.status);if(s.status==='error')throw Error(s.error);if(s.status==='done'){if(signature()!==range)throw Error('Selected range changed. Generate subtitles for the current range.');words=s.words;wordRange=range;renderWords();const text=words.map(w=>w.text).join(' ');if(!$('clip-title').value)$('clip-title').value=text.split(/\s+/).slice(0,9).join(' ');if(!$('post-caption').value)$('post-caption').value=text.slice(0,220)+(text.length>220?'…':'')+'\n\n#Gaming #Clips';status(words.length?'Subtitles ready. Edit any word before exporting.':'No speech detected in this range.');return;}await sleep(1100);}}
$('transcribe').onclick=async()=>{$('transcribe').disabled=true;try{await generateSubtitles();}catch(e){status(e.message);}finally{$('transcribe').disabled=false;}};
function exportSettings(source,start,end){const b={id:source,...rect,cam_box:camBox,cam_frame:$('cam-frame')?.value||'none',layout,aspect:$('aspect').value,resolution:Number($('resolution').value),fps:Number($('fps').value),top:Number($('top').value)/100,start,end,captions:$('captions').checked,caption_style:style,caption_y:Number($('caption-y').value),language:$('language').value,hook:$('hook').value,title:$('clip-title').value,post_caption:$('post-caption').value};if(source===id&&start===Number($('start').value)&&end===Number($('end').value)){const edited=collectWords();if(edited!==null)b.words=edited;}return b;}
async function runExport(body,prefix=''){const {job}=await request('/export',body);for(;;){const s=await request('/status/'+job);status(prefix+(s.message||'Rendering…'));if(s.status==='error')throw Error(s.error);if(s.status==='done')return s;await sleep(1000);}}
function showDownload(s){$('vtt').hidden=!s.srt;if(s.srt)$('vtt').href='/text/'+s.file+'/vtt';$('download').href='/media/'+s.file;$('download').hidden=false;$('srt').hidden=!s.srt;if(s.srt)$('srt').href=s.srt;}
$('export').onclick=async()=>{const button=$('export');button.disabled=true;$('download').hidden=true;$('srt').hidden=true;try{await requireSource();const s=await runExport(exportSettings(id,Number($('start').value),Number($('end').value)));showDownload(s);status('Ready · '+s.meta.w+' × '+s.meta.h+' · '+s.encoder+' · '+s.caption_words+' caption words');await refreshLibrary();}catch(e){status(e.message);}finally{button.disabled=false;}};
$('batch').onclick=async()=>{const button=$('batch');button.disabled=true;$('export').disabled=true;try{await requireSource();const selected=highlights[Number($('recent').value)];if(!selected)throw Error('Find highlights first.');const candidates=highlights.filter(h=>h.job===selected.job);const source=await request('/highlight-source',{job:selected.job});for(let i=0;i<candidates.length;i++){const h=candidates[i],body=exportSettings(source.id,h.start,h.end);body.title=($('clip-title').value||'Highlight')+' '+(i+1);const s=await runExport(body,'Clip '+(i+1)+' / '+candidates.length+' · ');showDownload(s);await refreshLibrary();}status(candidates.length+' clips exported. Open My clips to preview and download.');}catch(e){status(e.message);}finally{button.disabled=false;$('export').disabled=false;}};
// Library with many clips: only fetch a video's metadata once it scrolls near the screen.
const lazyObserver=('IntersectionObserver' in window)?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.preload='metadata';e.target.load();lazyObserver.unobserve(e.target);}}),{rootMargin:'400px'}):null;
function ratingMessage(result){return 'Saved · '+result.ratings+' different moment'+(result.ratings===1?'':'s')+' · '+(result.message||(result.fitted?'Preferences updated.':'Rate at least eight different moments.'));}
function appendVisualReview(parent,review){if(!review?.frames?.length)return;const details=document.createElement('details'),title=document.createElement('summary');title.textContent='AI frame observations';details.append(title);const grid=document.createElement('div');grid.className='vision-grid';review.frames.forEach((frame,index)=>{const figure=document.createElement('figure'),image=document.createElement('img'),caption=document.createElement('figcaption');image.loading='lazy';if(/^\/vision\/frame\/[a-f0-9]{64}\/[012]$/.test(frame.image||''))image.src=frame.image;image.alt='Scene sample '+(index+1);caption.textContent=frame.description;figure.append(image,caption);grid.append(figure);});details.append(grid);parent.append(details);}
function lazyVideo(v){if(lazyObserver){v.preload='none';lazyObserver.observe(v);}else v.preload='metadata';}
async function refreshLibrary(){const clips=await request('/library');$('library-count').textContent=clips.length;const host=$('library');host.replaceChildren();if(!clips.length){const empty=document.createElement('div');empty.className='empty-library';empty.textContent='Your first clip belongs here. Export a moment to start your library.';host.append(empty);}for(const clip of clips){const card=document.createElement('article');card.className='clip-card';const video=document.createElement('video');video.src='/media/'+clip.id;video.controls=true;video.setAttribute('controlsList','nodownload');lazyVideo(video);const title=document.createElement('h3');title.textContent=clip.title;const meta=document.createElement('p');meta.textContent=(clip.meta.duration||0).toFixed(1)+' seconds · '+(clip.settings.layout||'stack')+' · '+new Date(clip.created*1000).toLocaleDateString();const links=document.createElement('div');links.className='card-links';const slug=String(clip.title||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48);const download=document.createElement('a');download.className='card-btn btn-mp4';download.href='/media/'+clip.id;download.download=(slug||'saffronclipper-'+clip.id)+'.mp4';download.textContent='↓ MP4';links.append(download);if(clip.srt){const sub=document.createElement('a');sub.className='card-btn btn-srt';sub.href='/text/'+clip.id+'/srt';sub.textContent='↓ SRT';links.append(sub);}const edit=document.createElement('button');edit.className='card-btn btn-edit';edit.type='button';edit.textContent='Edit clip';edit.onclick=()=>{if(window.openInEditor){window.openInEditor(clip.id);return;}openSavedClip(clip.id).catch(e=>status(e.message));};links.append(edit);const ren=document.createElement('button');ren.className='card-btn btn-edit';ren.type='button';ren.textContent='✏ Rename';ren.title='Rename this clip';ren.onclick=()=>{if(card.querySelector('.clip-rename-row'))return;const row=document.createElement('div');row.className='clip-rename-row';const inp=document.createElement('input');inp.type='text';inp.maxLength=120;inp.value=clip.title;const saveBtn=document.createElement('button');saveBtn.type='button';saveBtn.className='primary';saveBtn.textContent='Save';const cancelBtn=document.createElement('button');cancelBtn.type='button';cancelBtn.className='secondary';cancelBtn.textContent='Cancel';const commitRename=async()=>{const val=inp.value.trim();if(!val){inp.focus();return;}saveBtn.disabled=true;try{await request('/library/rename',{id:clip.id,title:val});await refreshLibrary();status('Clip renamed.');}catch(e){status('Rename failed: '+e.message);saveBtn.disabled=false;}};saveBtn.onclick=commitRename;cancelBtn.onclick=()=>{row.replaceWith(title);};inp.onkeydown=e=>{if(e.key==='Enter')commitRename();else if(e.key==='Escape')cancelBtn.onclick();};row.append(inp,saveBtn,cancelBtn);title.replaceWith(row);inp.focus();inp.select();};links.append(ren);const del=document.createElement('button');del.className='card-btn btn-del delete-clip-btn';del.type='button';del.textContent='🗑 Delete';del.title='Delete this clip from disk';del.onclick=async()=>{if(!confirm('Are you sure you want to delete this clip?'))return;try{await request('/library/delete',{id:clip.id});await refreshLibrary();status('Clip deleted.');}catch(e){status('Delete failed: '+e.message);}};links.append(del);card.append(video,title,meta,links);appendVisualReview(card,clip.settings.visual_review);if(clip.settings.features)liveStars(card,clip.id);host.append(card);}}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{const v=b.dataset.view;switchSpaView(v==='library'?'library':v==='youtube'?'youtube':v==='creators'?'creators-panel':(typeof activeSpaWizardStep!=='undefined'?activeSpaWizardStep:'step-import'));});$('refresh-library').onclick=()=>refreshLibrary().catch(e=>status(e.message));
request('/highlights').then(showHighlights).catch(e=>status(e.message));refreshLibrary().catch(e=>status(e.message));

$('make').onclick=async()=>{const url=$('url').value.trim();if(!url&&!id){status('Paste a video link or upload a file first.');return;}
 const b=$('make');b.disabled=true;$('make-results').hidden=false;$('make-results').querySelector('.star-ask')?.remove();$('make-grid').replaceChildren();$('make-progress').style.width='2%';
 const makeStartTime=performance.now();
 if($('make-pct'))$('make-pct').textContent='2%';
 if($('make-eta'))$('make-eta').textContent='⏱️ Starting AI pipeline…';
 try{const {job}=await request('/make',{...(url?{url}:{id}),count:Number($('count').value),mode:$('mode').value,source_height:Number(($('srcq')||{}).value)||1080,accurate:$('accurate').value,min_len:Number($('minlen').value),max_len:Number($('length').value),layout:makeLayout(),aspect:$('aspect').value,resolution:Number($('resolution').value),fps:Number($('fps').value),cam:rect.cam,game:rect.game,cam_box:camBox,cam_frame:$('cam-frame')?.value||'none',top:Number($('top').value)/100,caption_style:style,language:$('language').value==='auto'?'':$('language').value});
  const shown=new Set();
  for(;;){const s=await request('/make/'+job);
   const pctVal=s.status==='done'?100:Math.min(99,Math.round((s.progress||.02)*100));
   $('make-progress').style.width=pctVal+'%';
   if($('make-pct'))$('make-pct').textContent=pctVal+'%';
   const elapsed=(performance.now()-makeStartTime)/1000;
   if($('make-eta')){
     if(s.status==='done'){$('make-eta').textContent='✅ Finished!';}
     else if(pctVal>3){const estTotal=elapsed/(pctVal/100);const rem=Math.max(1,Math.round(estTotal-elapsed));$('make-eta').textContent=rem<60?`⏱️ ~${rem}s left`:`⏱️ ~${Math.floor(rem/60)}m ${rem%60}s left`;}
     else{$('make-eta').textContent='⏱️ Estimating render…';}
   }
   $('make-status').textContent=(s.stage||s.status)+' · '+pctVal+'%';
   (s.clips||[]).forEach(c=>{if(shown.has(c.file))return;shown.add(c.file);const d=document.createElement('div');d.className='mk';d.dataset.file=c.file;
    if(c.error){d.textContent='Failed: '+c.error.slice(0,120);}else{const vid=document.createElement('video');vid.src='/media/'+c.file;vid.controls=true;vid.setAttribute('controlsList','nodownload');vid.preload='metadata';const t=document.createElement('b');t.textContent=c.title;const m=document.createElement('small');m.textContent=Math.round(c.start)+'–'+Math.round(c.end)+'s · score '+c.score+(c.hook?' · "'+c.hook+'"':'');const a=document.createElement('a');a.href='/media/'+c.file;a.download='saffronclipper-'+c.file+'.mp4';a.textContent='Download MP4';const rs=document.createElement('small');rs.textContent=c.reason||'';const vb=document.createElement('div');vb.className='viral';const ax=c.axes||{};const fmt=v=>v==null?'–':v;const p=c.parts||{};const pSum=(p.hook!=null&&p.engagement!=null&&p.value!=null&&p.shareability!=null)?(p.hook+p.engagement+p.value+p.shareability):null;vb.title='Viral score breakdown: Hook, Engagement, Value, Shareability';vb.innerHTML='<b>Viral '+(pSum??c.viral??'–')+'</b>'+(pSum!=null?`<span>Hook ${p.hook}</span><span>Eng ${p.engagement}</span><span>Val ${p.value}</span><span>Share ${p.shareability}</span>`:`<span>Energy ${fmt(ax.energy)}</span><span>Action ${fmt(ax.action)}</span><span>Words ${fmt(ax.words)}</span><span>AI ${fmt(ax.ai)}</span>`)+(c.flags&&c.flags.length?'<span class="flag-warn">Check before posting</span>':(c.review_reason?'<span class="flag-review">Review first</span>':'<span class="flag-ready">Ready to post</span>'));const stars=document.createElement('div');stars.className='stars';stars.title='Rate this clip: it teaches SaffronClipper what a good clip is';
    for(let n=1;n<=5;n++){const sb=document.createElement('button');sb.textContent='★';sb.setAttribute('aria-label','Rate '+n+' star'+(n===1?'':'s'));sb.onclick=async()=>{try{const r=await request('/feedback',{file:c.file,rating:n});[...stars.children].forEach((x,i)=>x.classList.toggle('on',i<n));fb.textContent=ratingMessage(r);}catch(e){fb.textContent=e.message;}};stars.append(sb);}
    const fb=document.createElement('small');fb.className='fb';fb.textContent='Rate this clip ↑';const edit=document.createElement('button');edit.textContent='Edit clip';edit.onclick=()=>openSavedClip(d.dataset.file).catch(e=>status(e.message));d.append(vid,t,vb,m,rs,a,edit,stars,fb);}
    appendVisualReview(d,c.visual_review);$('make-grid').append(d);});
   if(s.status==='error')throw Error(s.error);if(s.status==='done'){if(!(s.clips||[]).length){$('make-status').textContent=s.stage||'No moments matched. Broaden your filters and try again.';break;}$('make-status').textContent='Done · '+(s.clips||[]).length+' clips in '+s.elapsed_seconds+'s · also in My clips ('+(s.engine||'')+')';if(!$('make-results').querySelector('.star-ask')){const q=document.createElement('div');q.className='star-ask';q.innerHTML='Free and open-source. If these clips saved you time, <a href="#" target="_blank" rel="noopener">★ star Saffron Clipper</a>. Built by <strong>Krish</strong>.';$('make-results').append(q);}break;}
   await sleep(1000);}}catch(e){
    if(e.message&&e.message.includes('This stream is live right now')){
      $('make-status').innerHTML=e.message+'<br><button type="button" class="primary switch-live-make-btn" style="margin-top:10px;padding:7px 16px;font-size:12px;border-radius:20px;cursor:pointer">⚡ Switch to Live clipping panel with this stream ↗</button>';
      const btn=document.querySelector('.switch-live-make-btn');
      if(btn)btn.onclick=()=>{if($('live-url'))$('live-url').value=url;switchSpaView('live-panel');status('Switched to Live clipping panel. Click "Start live clipping" to begin.');};
    }else{$('make-status').textContent=e.message;}
  }finally{b.disabled=false;}};

const PRESETS={tl:{cam:{x:0,y:0,w:.24,h:.32},game:{x:.24,y:0,w:.76,h:1}},tr:{cam:{x:.76,y:0,w:.24,h:.32},game:{x:0,y:0,w:.76,h:1}},
 bl:{cam:{x:0,y:.68,w:.24,h:.32},game:{x:.24,y:0,w:.76,h:1}},br:{cam:{x:.76,y:.68,w:.24,h:.32},game:{x:0,y:0,w:.76,h:1}},bc:{cam:{x:.37,y:.68,w:.26,h:.32},game:{x:0,y:0,w:1,h:.68}}};
let preset=null;
function applyPreset(k,save=true){preset=k;document.querySelectorAll('[data-preset]').forEach(b=>b.classList.toggle('on',b.dataset.preset===k));
 if(k==='none'){$('preset-note').textContent='Blurred full frame, no separate facecam.';document.querySelector('[data-layout=blur]')?.click();}
 else{rectEdited=true;rect={cam:{...PRESETS[k].cam},game:{...PRESETS[k].game}};$('preset-note').textContent='Preset set. Fine-tune by drawing in step 03 if your cam sits a bit differently.';document.querySelector('[data-layout=stack]')?.click();}
 if(save)try{localStorage.setItem('saffronclipper-preset',k);}catch(e){}}
document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>applyPreset(b.dataset.preset));
try{const k=localStorage.getItem('saffronclipper-preset');if(k)applyPreset(k,false);}catch(e){}

// Make clips uses what the user set up: preset or drawn boxes -> that layout; else the layout they clicked; else blurred full frame.
function makeLayout(){return (layoutClicked||rectEdited)?layout:'blur';}

async function loadNativeLayouts(){
 const serial=++layoutLoadSerial;const entries=await request('/layouts?top='+Number($('top').value)/100+'&aspect='+$('aspect').value+'&resolution='+$('resolution').value);if(serial!==layoutLoadSerial)return;pc.canvas.width=540;pc.canvas.height=Math.round(540*entries[0].height/entries[0].width);
 layoutSpecs=Object.fromEntries(entries.map(x=>[x.id,x]));
 for(const host of [$('layouts'),$('edit-layouts')].filter(Boolean)){host.replaceChildren();
 for(const entry of entries){const button=document.createElement('button');button.className='choice';button.dataset.layout=entry.id;
 const icon=document.createElement('span');icon.className='mini native-layout-mini';icon.style.width=(52*entry.width/entry.height)+'px';icon.setAttribute('aria-hidden','true');
 if(entry.mode==='blur'){const backdrop=document.createElement('i');backdrop.className='layout-backdrop';const inset=document.createElement('i');inset.className='layout-inset';icon.append(backdrop,inset);}
 else for(const layer of entry.layers){const shape=document.createElement('i');shape.className='layout-'+layer.source+(layer.circle?' layout-circle':'');Object.assign(shape.style,{left:(layer.x/entry.width*100)+'%',top:(layer.y/entry.height*100)+'%',width:(layer.w/entry.width*100)+'%',height:(layer.h/entry.height*100)+'%'});icon.append(shape);}
 const name=document.createElement('b');name.textContent=entry.name;const desc=document.createElement('small');desc.textContent=entry.description;
 button.append(icon,name,desc);button.onclick=()=>{layoutClicked=true;setLayout(entry.id);};host.append(button);}}
 setLayout(layout);
}
function previewCamBox(spec){
 if(!spec||spec.mode==='blur')return null;
 if(layout!=='circle'&&!layout.startsWith('pip_'))return null;
 if(camBox){const w=Math.max(.08,Math.min(.95,camBox.w))*spec.width,h=layout==='circle'?w:Math.max(.08,Math.min(.95,camBox.h))*spec.height;return {x:Math.max(0,Math.min(spec.width-w,camBox.x*spec.width)),y:Math.max(0,Math.min(spec.height-h,camBox.y*spec.height)),w,h};}
 const cl=spec.layers.find(l=>l.source==='cam');return cl?{x:cl.x,y:cl.y,w:cl.w,h:cl.h}:null;
}
function drawCamFrameBorder(ctx2,frameName,x,y,w,h,isCircle){
 if(!frameName||frameName==='none')return;
 const t=performance.now()/1000,bw=Math.max(4,Math.round(Math.min(w,h)*0.035));
 ctx2.save();ctx2.lineWidth=bw;
 if(frameName==='saffron'){ctx2.strokeStyle='#ff6f00';ctx2.shadowColor='#ff6f00';ctx2.shadowBlur=10;}
 else if(frameName==='royal'){ctx2.strokeStyle='#ffd000';ctx2.shadowColor='#ffd000';ctx2.shadowBlur=10;}
 else if(frameName==='cyber'){ctx2.strokeStyle='#1e90ff';ctx2.shadowColor='#1e90ff';ctx2.shadowBlur=12;}
 else if(frameName==='pulse_saffron'){const p=0.5+0.5*Math.sin(t*4);ctx2.strokeStyle=`rgb(255,${Math.round(111+97*p)},${Math.round(20*p)})`;ctx2.shadowColor='#ff6f00';ctx2.shadowBlur=8+12*p;}
 else if(frameName==='neon_flow'){const r=Math.round(142+113*Math.sin(t*3)),g=Math.round(150+70*Math.sin(t*3+2.1)),b=Math.round(128+127*Math.sin(t*3+4.2));ctx2.strokeStyle=`rgb(${r},${g},${b})`;ctx2.shadowColor=ctx2.strokeStyle;ctx2.shadowBlur=12;}
 else if(frameName==='cyber_scan'){ctx2.strokeStyle='#1e60ff';}
 if(isCircle){ctx2.beginPath();ctx2.arc(x+w/2,y+h/2,Math.min(w,h)/2-bw/2,0,Math.PI*2);ctx2.stroke();if(frameName==='cyber_scan'){ctx2.strokeStyle='#58e8f7';ctx2.lineWidth=bw+1;const a=(t*3.5)%(Math.PI*2);ctx2.beginPath();ctx2.arc(x+w/2,y+h/2,Math.min(w,h)/2-bw/2,a,a+1.2);ctx2.stroke();}}
 else{ctx2.strokeRect(x+bw/2,y+bw/2,w-bw,h-bw);if(frameName==='cyber_scan'){ctx2.strokeStyle='#58e8f7';const p=(t*0.7)%1,sx=x+w*p;ctx2.beginPath();ctx2.moveTo(sx,y+bw/2);ctx2.lineTo(Math.min(x+w,sx+w*0.25),y+bw/2);ctx2.stroke();}}
 ctx2.restore();
}
window.drawCamFrameBorder=drawCamFrameBorder;
function drawNativeLayout(source){
 const spec=layoutSpecs[layout];if(!spec)return;const pw=pc.canvas.width,ph=pc.canvas.height,sx=pw/spec.width,sy=ph/spec.height,cb=previewCamBox(spec),cf=$('cam-frame')?.value||'none';
 if(spec.mode==='blur'){pc.save();pc.filter='blur(16px)';cover(source,{x:0,y:0,w:1,h:1},-15,-15,pw+30,ph+30);pc.restore();const ratio=Math.min(pw/sourceW,ph/sourceH),w=sourceW*ratio,h=sourceH*ratio;pc.drawImage(source,0,0,sourceW,sourceH,(pw-w)/2,(ph-h)/2,w,h);}
 else{pc.fillStyle='#000';pc.fillRect(0,0,pw,ph);for(const layer of spec.layers){const L=(layer.source==='cam'&&cb)?{...layer,...cb}:layer;pc.save();if(L.circle){pc.beginPath();pc.arc((L.x+L.w/2)*sx,(L.y+L.h/2)*sy,Math.min(L.w*sx,L.h*sy)/2,0,Math.PI*2);pc.clip();}pc.filter=L.source==='cam'?camFilter():'none';cover(source,L.source==='full'?{x:0,y:0,w:1,h:1}:rect[L.source],L.x*sx,L.y*sy,L.w*sx,L.h*sy);pc.filter='none';pc.restore();if(layer.source==='cam'&&cf!=='none')drawCamFrameBorder(pc,cf,L.x*sx,L.y*sy,L.w*sx,L.h*sy,!!L.circle);}}
 if(cb){const rx=cb.x*sx,ry=cb.y*sy,rw=cb.w*sx,rh=cb.h*sy;pc.save();pc.strokeStyle='#ff6f00';pc.lineWidth=2;if(layout==='circle'){pc.beginPath();pc.arc(rx+rw/2,ry+rh/2,Math.min(rw,rh)/2,0,Math.PI*2);pc.stroke();}else{pc.strokeRect(rx,ry,rw,rh);}[[rx,ry],[rx+rw,ry],[rx,ry+rh],[rx+rw,ry+rh]].forEach(([hx,hy])=>{pc.fillStyle='#060a16';pc.fillRect(hx-5,hy-5,10,10);pc.strokeStyle='#ffd000';pc.lineWidth=2;pc.strokeRect(hx-5,hy-5,10,10);});pc.restore();}
 if($('safe-zones')?.checked){pc.save();pc.fillStyle='#ff4ba52b';pc.fillRect(0,0,pw,ph*.05);pc.fillRect(0,ph*.875,pw,ph*.125);pc.fillRect(pw*.87,ph*.26,pw*.13,ph*.615);pc.restore();}
}
$('preview').onpointerdown=e=>{const spec=layoutSpecs[layout],cb=previewCamBox(spec);if(!cb)return;const b=$('preview').getBoundingClientRect(),px=(e.clientX-b.left)/b.width,py=(e.clientY-b.top)/b.height;const r0={x:cb.x/spec.width,y:cb.y/spec.height,w:cb.w/spec.width,h:cb.h/spec.height},tolX=16/Math.max(1,b.width),tolY=16/Math.max(1,b.height);const left=Math.abs(px-r0.x)<tolX,right=Math.abs(px-(r0.x+r0.w))<tolX,top=Math.abs(py-r0.y)<tolY,bottom=Math.abs(py-(r0.y+r0.h))<tolY,corner=(left||right)&&(top||bottom);const inside=px>=r0.x&&px<=r0.x+r0.w&&py>=r0.y&&py<=r0.y+r0.h;if(corner||inside){previewDrag={corner:corner?{left,right,top,bottom}:null,px,py,r0};$('preview').setPointerCapture(e.pointerId);}};
$('preview').onpointermove=e=>{if(!previewDrag)return;const spec=layoutSpecs[layout];if(!spec)return;const b=$('preview').getBoundingClientRect(),px=Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),py=Math.max(0,Math.min(1,(e.clientY-b.top)/b.height)),r0=previewDrag.r0;let nx=r0.x,ny=r0.y,nw=r0.w,nh=r0.h;if(previewDrag.corner){if(previewDrag.corner.left){nx=Math.min(px,r0.x+r0.w-.08);nw=r0.x+r0.w-nx;}if(previewDrag.corner.right){nw=Math.max(.08,Math.min(1-r0.x,px-r0.x));}if(previewDrag.corner.top){ny=Math.min(py,r0.y+r0.h-.08);nh=r0.y+r0.h-ny;}if(previewDrag.corner.bottom){nh=Math.max(.08,Math.min(1-r0.y,py-r0.y));}if(layout==='circle'){nh=nw*(spec.width/spec.height);if(ny+nh>1){nh=1-ny;nw=nh*(spec.height/spec.width);}}}else{nx=Math.max(0,Math.min(1-r0.w,r0.x+px-previewDrag.px));ny=Math.max(0,Math.min(1-r0.h,r0.y+py-previewDrag.py));}camBox={x:Number(nx.toFixed(4)),y:Number(ny.toFixed(4)),w:Number(nw.toFixed(4)),h:Number(nh.toFixed(4))};};
$('preview').onpointerup=()=>previewDrag=null;$('preview').onpointercancel=()=>previewDrag=null;
$('top').addEventListener('input',()=>loadNativeLayouts().catch(e=>status(e.message)));
loadNativeLayouts().catch(e=>status(e.message));

async function openSavedClip(file){
 const saved=await request('/clips/'+file+'/edit'),s=saved.settings;
 if(saved.file&&saved.file!==file){swapEditedCards([{previous:file,file:saved.file}]);file=saved.file;}
 switchSpaView('saved-edit');
 setSource(saved.source,Number(s.start));setRange(s.start,s.end);savedRange={start:Number(s.start),end:Number(s.end)};rect={cam:{...s.cam},game:{...s.game}};rectEdited=true;layoutClicked=true;
 $('aspect').value=s.aspect||'vertical';$('resolution').value=s.resolution||1080;$('fps').value=s.fps||0;$('top').value=Math.round((s.top||.32)*100);$('edit-top').value=$('top').value;await loadNativeLayouts();setLayout(s.layout||'stack');
 style=s.caption_style||'gta';document.querySelectorAll('[data-style]').forEach(b=>b.classList.toggle('active',b.dataset.style===style));
 $('language').value=s.language||'';if($('language-manual'))$('language-manual').value=s.language||'';$('captions').checked=s.captions!==false;$('caption-y').value=s.caption_y||1450;
 $('hook').value=s.hook||'';$('clip-title').value=s.title||'';$('post-caption').value=s.post_caption||'';
 words=s.words||[];wordRange=signature();renderWords();editingClip=file;$('saved-edit').hidden=false;const n=Number(saved.video_clips)||1;$('apply-video').textContent=n>1?'Apply to all '+n+' clips of this video':'Apply to this clip';$('apply-one').hidden=n<=1;
 status(n>1?'Saved clip loaded. Your change will apply to all '+n+' clips of this video (each keeps its own words and title).':'Saved clip loaded. Change framing or captions; saved source and words are reused.');
}
function swapEditedCards(edited){
 for(const e of edited||[]){const olds=[e.previous,...(e.was||[])];const card=[...document.querySelectorAll('.mk')].find(x=>olds.includes(x.dataset.file));if(!card)continue;
  card.dataset.file=e.file;const v=card.querySelector('video');if(v){v.src='/media/'+e.file;v.load();}
  const dl=card.querySelector('a[download]');if(dl){dl.href='/media/'+e.file;dl.download='saffronclipper-'+e.file+'.mp4';}
  const t=card.querySelector('b');if(t&&e.title&&!t.parentElement.classList.contains('viral'))t.textContent=e.title;}
}
async function applySavedEdit(scope){
 if(!editingClip)throw Error('Open Edit clip from My clips first.');
 const settings=exportSettings(id,Number($('start').value),Number($('end').value));
 const changes={};for(const k of ['layout','aspect','resolution','fps','top','cam','game','caption_style','caption_y','captions','language','hook','title','post_caption'])changes[k]=settings[k];
 const body={file:editingClip,scope,changes};const edited=collectWords();if(edited!==null)body.words=edited;
 const tStart=Number($('start').value),tEnd=Number($('end').value);
 if(savedRange&&(Math.abs(tStart-savedRange.start)>.01||Math.abs(tEnd-savedRange.end)>.01)){
  if(scope!=='one')throw Error('Trimming works on one clip at a time. Press "Only this clip".');
  if(!(tEnd-tStart>=3))throw Error('A clip must be at least 3 seconds long.');
  body.trim={start:tStart,end:tEnd};}
 $('apply-one').disabled=true;$('apply-video').disabled=true;
 try{const {job,clips}=await request('/clips/reedit',body);status('Updating '+clips+' saved clip(s) — no download, AI picking or transcription.');
 for(;;){const result=await request('/status/'+job);status(result.stage||result.status);if(result.status==='error')throw Error(result.error);if(result.status==='done'){swapEditedCards(result.clips);if(result.clips?.length){const changed=result.clips.find(c=>c.previous===editingClip)||result.clips[0];editingClip=changed.file;savedRange={start:Number($('start').value),end:Number($('end').value)};showDownload({file:changed.file,srt:changed.srt});}await refreshLibrary();status(clips+' clip(s) updated in '+result.elapsed_seconds+'s. Source, moments and subtitles reused.');break;}await sleep(500);}}
 finally{$('apply-one').disabled=false;$('apply-video').disabled=false;}
}
$('apply-one').onclick=()=>applySavedEdit('one').catch(e=>status(e.message));
$('apply-video').onclick=()=>applySavedEdit('video').catch(e=>status(e.message));

$('edit-top').addEventListener('input',()=>{$('top').value=$('edit-top').value;loadNativeLayouts().catch(e=>status(e.message));});

// Optional donate button: only shown when donate.json (or env vars) has https links.
(async()=>{try{const d=await request('/donate');if(!d.razorpay&&!d.buymeacoffee&&!d.paypal)return;
 if(d.razorpay){$('don-rzp').href=d.razorpay;$('don-rzp').hidden=false;}
 if(d.buymeacoffee){$('don-bmc').href=d.buymeacoffee;$('don-bmc').hidden=false;}
 if(d.paypal){$('don-pp').href=d.paypal;$('don-pp').hidden=false;}
 $('donate').hidden=false;$('support-bar').hidden=false;$('donate').onclick=$('donate-bar').onclick=()=>$('donate-dialog').showModal();$('don-close').onclick=()=>$('donate-dialog').close();}catch(e){}})();

// ---- Live clipping (record + chat spikes + backdated clips)
let liveId=null,liveTimer=null;const liveShown=new Set();
function liveStars(d,file){const stars=document.createElement('div');stars.className='stars';const fb=document.createElement('small');fb.className='fb';fb.textContent='Rate this clip';
 for(let n=1;n<=5;n++){const sb=document.createElement('button');sb.className='star-btn';sb.type='button';sb.textContent='★';sb.setAttribute('aria-label','Rate '+n+' star'+(n===1?'':'s'));sb.onclick=async()=>{try{const r=await request('/feedback',{file,rating:n});[...stars.children].forEach((x,i)=>x.classList.toggle('on',i<n));fb.textContent=ratingMessage(r);}catch(e){fb.textContent=e.message;}};stars.append(sb);}
 const wrap=document.createElement('div');wrap.className='card-rating-wrap';wrap.append(stars,fb);d.append(wrap);}
function liveCard(c){const d=document.createElement('div');d.className='mk';d.dataset.file=c.file;
 if(c.error){d.textContent='Clip failed: '+c.error;return d;}
 const vid=document.createElement('video');vid.src='/media/'+c.file;vid.controls=true;vid.setAttribute('controlsList','nodownload');vid.preload='metadata';
 const t=document.createElement('b');t.textContent=c.title;
 const ax=c.axes||{},f=v=>v==null?'–':v;const vb=document.createElement('div');vb.className='viral';vb.innerHTML='<b>🔥 Viral '+(c.viral??'–')+'</b><span>Chat '+f(ax.chat)+'</span><span>Energy '+f(ax.energy)+'</span><span>Words '+f(ax.words)+'</span><span>AI '+f(ax.ai)+'</span>';
 const m=document.createElement('small');m.textContent=(c.why||'')+(c.hook?' · "'+c.hook+'"':'');
 const links=document.createElement('div');links.className='card-links';
 const a=document.createElement('a');a.className='card-btn btn-mp4';a.href='/media/'+c.file;a.download='saffronclipper-live-'+c.file+'.mp4';a.textContent='↓ MP4';
 const edit=document.createElement('button');edit.className='card-btn btn-edit';edit.type='button';edit.textContent='✏ Edit clip';edit.onclick=()=>openSavedClip(d.dataset.file).catch(e=>status(e.message));
 links.append(a,edit);
 d.append(vid,t,vb,m,links);liveStars(d,c.file);return d;}
function liveStatus(s){const mm=String(Math.floor((s.elapsed||0)/60)).padStart(2,'0')+':'+String((s.elapsed||0)%60).padStart(2,'0');
 if(s.status==='error')return '⚠ '+(s.error||'Could not start');
 if(s.status==='starting')return s.stage;
 if(s.status==='recording')return '● Recording '+mm+' · chat '+s.chat_now+' msgs/10 s (normal '+s.baseline+') · chat '+s.chat+' · spikes '+s.spikes+' · clips '+s.clips.length+(s.pending?' · cutting '+s.pending+'…':'');
 return s.stage+' · clips '+s.clips.length;}
async function livePoll(){if(!liveId)return;try{const s=await request('/live/'+liveId);$('live-stats').textContent=liveStatus(s);
 s.clips.forEach((c,i)=>{if(liveShown.has(i))return;liveShown.add(i);$('live-grid').prepend(liveCard(c));});
 if(['stopped','ended','error'].includes(s.status)){clearInterval(liveTimer);liveTimer=null;$('live-start').disabled=false;}}catch(e){$('live-stats').textContent=e.message;clearInterval(liveTimer);$('live-start').disabled=false;}}
if($('live-preview-btn'))$('live-preview-btn').onclick=async()=>{
 const url=$('live-url').value.trim();if(!url){$('live-stats').textContent='Paste a Twitch or YouTube Live link first.';$('live-box').hidden=false;return;}
 const btn=$('live-preview-btn');btn.disabled=true;btn.textContent='Loading preview…';
 try{
  const r=await request('/live/preview',{url});
  const img=new Image();
  img.onload=()=>{liveStill=img;liveW=r.w||img.naturalWidth;liveH=r.h||img.naturalHeight;const ls=$('live-source');if(ls){const lw=Math.max(960,liveW);ls.width=lw;ls.height=Math.round(lw*liveH/Math.max(1,liveW));}if($('live-format-badge'))$('live-format-badge').textContent='LIVE · '+formatRatioLabel(liveW,liveH);if($('live-crop-box'))$('live-crop-box').hidden=false;};
  img.src=r.url;
 }catch(e){$('live-stats').textContent='⚠ '+e.message;$('live-box').hidden=false;}
 finally{btn.disabled=false;btn.textContent='Get live preview';}
};
$('live-start').onclick=async()=>{const url=$('live-url').value.trim();if(!url){$('live-stats').textContent='Paste a Twitch or YouTube Live link first.';$('live-box').hidden=false;return;}
 $('live-start').disabled=true;$('live-box').hidden=false;$('live-grid').replaceChildren();liveShown.clear();$('live-stats').textContent='Starting the recorder…';
 try{const r=await request('/live/start',{url,layout:makeLayout(),aspect:$('aspect').value,resolution:Number($('resolution').value),fps:Number($('fps').value),cam:rect.cam,game:rect.game,top:Number($('top').value)/100,caption_style:style,language:''});liveId=r.live;liveTimer=setInterval(livePoll,2000);livePoll();}
 catch(e){$('live-stats').textContent='⚠ '+e.message;$('live-start').disabled=false;if(/already running/.test(e.message)){try{const r=await request('/live-active');if(r.live){liveId=r.live;$('live-start').disabled=true;liveTimer=setInterval(livePoll,2000);livePoll();}}catch(_){}}}};
$('live-now').onclick=async()=>{if(!liveId)return;try{await request('/live/'+liveId+'/clip-now',{});$('live-stats').textContent='Cutting the last 30 s…';}catch(e){$('live-stats').textContent='⚠ '+e.message;}};
$('live-stop').onclick=async()=>{if(!liveId)return;try{await request('/live/'+liveId+'/stop',{});}catch(e){}livePoll();};

// Re-attach to a live session that is already running (after a page reload) so Stop always works.
(async()=>{try{const r=await request('/live-active');if(r.live){liveId=r.live;$('live-box').hidden=false;$('live-start').disabled=true;liveTimer=setInterval(livePoll,2000);livePoll();}}catch(e){}})();

// ---- Creators: a list of streamers that SaffronClipper watches and clips automatically when they go live.
const creatorOpts=()=>({layout:makeLayout(),aspect:$('aspect').value,resolution:Number($('resolution').value),fps:Number($('fps').value),cam:rect.cam,game:rect.game,top:Number($('top').value)/100,caption_style:style,language:$('language').value});
let creatorSig='';const creatorFeedOpen=new Set();
function attachLive(id){if(liveId===id)return;liveId=id;liveShown.clear();$('live-grid').replaceChildren();$('live-box').hidden=false;$('live-start').disabled=true;clearInterval(liveTimer);liveTimer=setInterval(livePoll,2000);livePoll();}
function agoText(t){if(!t)return 'never';const m=Math.round((Date.now()/1000-t)/60);return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' h ago';}
function miniCard(clip){const d=document.createElement('div');d.className='mk';d.dataset.file=clip.id;
 const v=document.createElement('video');v.src='/media/'+clip.id;v.controls=true;v.setAttribute('controlsList','nodownload');lazyVideo(v);
 const t=document.createElement('b');t.textContent=clip.title;const m=document.createElement('small');m.textContent=(clip.meta.duration||0).toFixed(0)+' s · '+new Date(clip.created*1000).toLocaleString();
 const a=document.createElement('a');a.href='/media/'+clip.id;a.download='saffronclipper-'+clip.id+'.mp4';a.textContent='Download MP4';
 const e=document.createElement('button');e.textContent='Edit clip';e.onclick=()=>openSavedClip(d.dataset.file).catch(x=>status(x.message));
 d.append(v,t,m,a,e);return d;}
async function fillCreatorFeed(id,grid){const lib=await request('/library');grid.replaceChildren();const mine=lib.filter(c=>(c.settings||{}).creator===id);
 if(!mine.length){const p=document.createElement('small');p.textContent='No clips yet. They appear here by themselves while this creator is live.';grid.append(p);return;}
 mine.forEach(c=>grid.append(miniCard(c)));}
function chipFor(c){const s=document.createElement('span');s.className='chip';
 if(c.status==='recording'){s.classList.add('recording');s.textContent='● Recording & clipping';}
 else if(c.status==='live'&&c.paused_until){s.classList.add('wait');s.textContent='LIVE · paused for '+Math.max(1,Math.round((c.paused_until-Date.now()/1000)/60))+' min (switch Auto off and on to resume now)';}
 else if(c.status==='live'&&c.waiting){s.classList.add('live');s.textContent='LIVE · waiting for the current stream to finish';}
 else if(c.status==='live'){s.classList.add('live');s.textContent=c.auto?'LIVE · starting…':'LIVE now (auto is off)';}
 else if(c.status==='unknown'){s.textContent='Checking…';}
 else{s.textContent='Offline · checked '+agoText(c.checked);}
 return s;}
async function loadCreators(force){
 const r=await request('/creators');
 const sig=JSON.stringify(r.creators.map(c=>[c.id,c.status,c.auto,c.clips,c.waiting,c.session,!!c.paused_until,Math.floor((c.checked||0)/30)]));
 const act=await request('/live-active').catch(()=>({}));if(act.live&&!liveId)attachLive(act.live);
 if(!force&&sig===creatorSig)return;creatorSig=sig;
 const host=$('creator-list');host.replaceChildren();
 if(!r.creators.length){const p=document.createElement('p');p.className='muted';p.textContent='No creators yet. Add a streamer above and SaffronClipper will clip them whenever they go live.';host.append(p);return;}
 for(const c of r.creators){
  const row=document.createElement('div');row.className='creator-row';
  const top=document.createElement('div');top.className='creator-top';
  const nm=document.createElement('b');nm.textContent=c.name;const pl=document.createElement('span');pl.className='plat';pl.textContent=c.platform;
  const lab=document.createElement('label');const cb=document.createElement('input');cb.type='checkbox';cb.checked=!!c.auto;
  cb.onchange=()=>request('/creators/'+c.id+'/auto',{auto:cb.checked}).then(()=>loadCreators(true)).catch(e=>status(e.message));
  lab.append(cb,document.createTextNode('Auto-clip when live'));top.append(nm,pl,chipFor(c),lab);
  const acts=document.createElement('div');acts.className='creator-actions';
  const mk=(txt,fn)=>{const b=document.createElement('button');b.className='secondary';b.textContent=txt;b.onclick=()=>fn(b).catch(e=>{$('creator-note').textContent='⚠ '+e.message;});acts.append(b);return b;};
  mk('Check now',async b=>{b.disabled=true;$('creator-note').textContent='Checking '+c.name+'…';const x=await request('/creators/'+c.id+'/check',{});$('creator-note').textContent=c.name+(x.live?' is live right now.':' is not live right now.');await loadCreators(true);});
  mk('Use my current layout',async()=>{await request('/creators/'+c.id+'/layout',creatorOpts());$('creator-note').textContent='Saved your current layout, facecam boxes and caption style for '+c.name+'.';});
  if(c.session)mk('Open live view',async()=>{attachLive(c.session);switchSpaView('live-panel');});
  mk('Remove',async()=>{if(!confirm('Remove '+c.name+' from your list? Their clips stay in My clips.'))return;await request('/creators/'+c.id+'/remove',{});await loadCreators(true);});
  const det=document.createElement('details');det.className='creator-feed';const sm=document.createElement('summary');sm.textContent='Clips from '+c.name+' ('+c.clips+')';const grid=document.createElement('div');grid.className='make-grid';
  det.append(sm,grid);det.open=creatorFeedOpen.has(c.id);if(det.open)fillCreatorFeed(c.id,grid).catch(()=>{});
  det.ontoggle=()=>{if(det.open){creatorFeedOpen.add(c.id);fillCreatorFeed(c.id,grid).catch(()=>{});}else creatorFeedOpen.delete(c.id);};
  row.append(top,acts,det);host.append(row);}
}
$('creator-add').onclick=async()=>{const url=$('creator-url').value.trim();if(!url){$('creator-note').textContent='Type a Twitch name or paste a channel link first.';return;}
 try{await request('/creators',{url,...creatorOpts()});$('creator-url').value='';$('creator-note').textContent='Added. Checking if they are live…';await loadCreators(true);}catch(e){$('creator-note').textContent='⚠ '+e.message;}};
loadCreators(true).catch(()=>{});setInterval(()=>{if(!document.hidden)loadCreators().catch(()=>{});},8000);

$('download-bundle').onclick=async()=>{try{if(!editingClip)throw Error('Open a saved clip first.');status('Preparing this video’s saved clips — no rendering.');const result=await request('/bundles',{file:editingClip,scope:'video'});const link=$('bundle-link');link.href=result.download;link.hidden=false;link.textContent='Download '+result.clips+' clips + subtitles ZIP';status('Bundle ready. Original MP4s, subtitles and post copy are included.');}catch(e){status(e.message);}};

let queuePaused=false;
async function refreshQueue(){const result=await request('/queue');queuePaused=result.paused;$('queue-pause').textContent=queuePaused?'Resume queue':'Pause queue';const host=$('queue-list');host.replaceChildren();for(const row of result.jobs){const card=document.createElement('div');card.className='queue-item';const title=document.createElement('b');title.textContent=row.kind+' · '+(row.payload.url||row.payload.id||'Saved clip');const detail=document.createElement('small');detail.textContent=row.status+(row.result.stage?' · '+row.result.stage:'')+(row.result.error?' · '+row.result.error:'');card.append(title,detail);if(['error','interrupted','canceled'].includes(row.status)){const button=document.createElement('button');button.textContent='Retry';button.onclick=async()=>{await request('/queue/'+row.id+'/retry',{});refreshQueue();};card.append(button);}if(row.status==='queued'){const button=document.createElement('button');button.textContent='Cancel waiting job';button.onclick=async()=>{await request('/queue/'+row.id+'/cancel',{});refreshQueue();};card.append(button);}host.append(card);}}
$('queue-add').onclick=async()=>{try{const urls=$('queue-urls').value.split(/\n/).map(x=>x.trim()).filter(Boolean);if(!urls.length)throw Error('Paste at least one video link.');for(const url of urls){await request('/queue',{kind:'make',not_before:$('queue-time').value?new Date($('queue-time').value).getTime()/1000:0,payload:{url,count:Number($('count').value),mode:$('mode').value,source_height:Number(($('srcq')||{}).value)||1080,accurate:$('accurate').value,min_len:Number($('minlen').value),max_len:Number($('length').value),...creatorOpts()}});}status(urls.length+' video(s) saved to the local processing queue.');await refreshQueue();}catch(e){status(e.message);}};
$('queue-pause').onclick=async()=>{try{await request('/queue/pause',{paused:!queuePaused});await refreshQueue();}catch(e){status(e.message);}};
$('queue-refresh').onclick=()=>refreshQueue().catch(e=>status(e.message));
$('queue-panel').addEventListener('toggle',()=>{if($('queue-panel').open)refreshQueue().catch(e=>status(e.message));});
setInterval(()=>{if($('queue-panel').open)refreshQueue().catch(()=>{});},2000);

for(const key of ['aspect','resolution'])$(key).addEventListener('change',()=>loadNativeLayouts().catch(e=>status(e.message)));

$('timing-editor').onchange=renderWords;
$('shift-captions').onclick=()=>{try{const current=collectWords();if(!current?.length)throw Error('Generate or import subtitles first.');const offset=Number($('caption-shift').value);if(!Number.isFinite(offset))throw Error('Choose a valid shift.');const shifted=current.map(w=>({...w,start:w.start+offset,end:w.end+offset}));const duration=Number($('end').value)-Number($('start').value);if(shifted.some(w=>w.start<0||w.end>duration+.1))throw Error('That shift places words outside the clip. Choose a smaller shift.');words=shifted;renderWords();status('Subtitle times shifted by '+offset+' seconds. Apply or export to update the video.');}catch(e){status(e.message);}};

fetch('/healthz').then(r=>r.json()).then(h=>{if(h&&h.ffmpeg===false){const m='FFmpeg is not installed on this computer, so clips cannot be made. Re-run SaffronClipper-Setup.bat (it installs FFmpeg), or install it with: winget install Gyan.FFmpeg';status(m);const n=document.getElementById("link-status");if(n)n.textContent=m;}}).catch(()=>{});

['report-side'].forEach(i=>{const b=document.getElementById(i);if(b)b.onclick=()=>{const r=document.getElementById('rp-btn');if(r)r.click();else status('Report tool is still loading, try again in a moment.');};});

(async()=>{try{const d=await request('/supporters');const list=(d&&d.supporters)||[];if(!list.length)return;const box=$('supporters-list');list.forEach(s=>{const chip=document.createElement('span');chip.className='supporter';const n=document.createElement('span');n.textContent=s.name;chip.append(n);if(s.amount){const a=document.createElement('em');a.textContent=s.amount;chip.append(a);}box.append(chip);});$('supporters').hidden=false;}catch(e){}})();

// In-app update: checks GitHub once, offers one click, and can update by itself when nothing is running.
(async()=>{
 const bar=$('update-bar');if(!bar)return;
 let timer=null;
 const waitBack=async()=>{for(let i=0;i<120;i++){await new Promise(r=>setTimeout(r,2500));try{const h=await fetch('/healthz');if(h.ok){location.reload();return;}}catch(e){}}$('update-text').textContent='The app did not come back. Start SaffronClipper again from the desktop shortcut.';};
 const run=async()=>{clearInterval(timer);$('update-now').disabled=true;$('update-cancel').hidden=true;$('update-text').textContent='Updating... keep this window open. The page reloads by itself.';
  try{await request('/update/apply',{});}catch(e){$('update-text').textContent=e.message;$('update-now').disabled=false;return;}
  for(let i=0;i<400;i++){await new Promise(r=>setTimeout(r,1500));try{const s=await (await fetch('/update/status')).json();if(s.error){$('update-text').textContent='Update failed: '+s.error;$('update-now').disabled=false;return;}if(s.stage)$('update-text').textContent=s.stage;}catch(e){break;}}
  waitBack();};
 try{
  const s=await request('/update/status');
  if(!s.available)return;
  bar.hidden=false;
  $('update-text').innerHTML='<b>A new version of SaffronClipper is ready.</b> It has the latest fixes and features.';
  $('update-now').onclick=run;
  $('update-auto').checked=localStorage.getItem('nc_auto_update')!=='0';
  $('update-auto').onchange=()=>localStorage.setItem('nc_auto_update',$('update-auto').checked?'1':'0');
  if($('update-auto').checked&&!s.busy){let n=8;$('update-cancel').hidden=false;
   $('update-cancel').onclick=()=>{clearInterval(timer);$('update-cancel').hidden=true;$('update-auto').checked=false;localStorage.setItem('nc_auto_update','0');$('update-text').innerHTML='<b>A new version of SaffronClipper is ready.</b> Press Update now when you are ready.';};
   timer=setInterval(()=>{n--;$('update-text').innerHTML='<b>Updating SaffronClipper in '+n+' s</b> (new fixes and features).';if(n<=0)run();},1000);}
 }catch(e){}
})();

function camFilter(){const g=k=>Number(document.getElementById('cam-'+k)?.value);const c=g('contrast')||1,b=g('brightness')||0,s=isNaN(g('saturation'))?1:g('saturation'),k=g('clarity')||0;return `contrast(${c}) brightness(${1+b}) saturate(${s})`+(k>0.05?` contrast(${1+k*0.12})`:'');}
['contrast','brightness','saturation','clarity'].forEach(k=>{const el=document.getElementById('cam-'+k);if(!el)return;const out=document.getElementById('cam-'+k+'-o');const show=()=>{if(out)out.textContent=Number(el.value).toFixed(2);};el.addEventListener('input',()=>{show();if(typeof paint==='function')paint();});show();});
const camReset=document.getElementById('cam-reset');if(camReset)camReset.onclick=()=>{const d={contrast:1,brightness:0,saturation:1,clarity:0};for(const k in d){const el=document.getElementById('cam-'+k);if(el){el.value=d[k];el.dispatchEvent(new Event('input'));}}};

// --- V2 Advanced Feature Handlers (Timeline Exporter, Smart Tracker, Hook Analyzer) ---
const exportTimelineBtn = $('export-timeline');
if (exportTimelineBtn) {
  exportTimelineBtn.onclick = async () => {
    try {
      if (!id) throw Error('Add or open a video source first.');
      status('Generating multi-track DaVinci Resolve / Premiere Pro XML...');
      const clipList = (typeof highlights !== 'undefined' && highlights && highlights.length)
        ? highlights.map((h, i) => ({ start: Number(h.start), end: Number(h.end), title: h.title || ('Clip ' + (i + 1)) }))
        : [{
            start: Number($('start').value || 0),
            end: Number($('end').value || 30),
            title: ($('clip-title') ? $('clip-title').value.trim() : '') || 'Saffron Highlight'
          }];
      const res = await request('/api/v2/export-timeline', {
        id: id,
        format: 'fcpxml',
        clips: clipList
      });
      if (res && res.download_url) {
        const a = document.createElement('a');
        a.href = res.download_url;
        a.download = res.file || 'saffron_timeline.fcpxml';
        document.body.appendChild(a);
        a.click();
        a.remove();
        status('DaVinci Resolve / Premiere Pro XML downloaded (' + (res.file || 'fcpxml') + ').');
      }
    } catch (e) {
      status(e.message);
    }
  };
}

const smartTrackBtn = $('smart-track-btn');
if (smartTrackBtn) {
  smartTrackBtn.onclick = async () => {
    try {
      if (!id) throw Error('Add or open a video source first.');
      status('Running OpenCV YuNet continuous face tracking...');
      smartTrackBtn.disabled = true;
      const res = await request('/api/v2/smart-track', { id: id, smoothing: 0.15, sample_fps: 4 });
      if (res && res.ok) {
        status('Smart face tracking active (' + (res.summary?.frames_tracked || 0) + ' frames analyzed).');
      }
    } catch (e) {
      status(e.message);
    } finally {
      smartTrackBtn.disabled = false;
    }
  };
}

const hookBtn = $('analyze-hook-btn');
if (hookBtn) {
  hookBtn.onclick = async () => {
    try {
      const currentWords = (typeof collectWords === 'function' ? collectWords() : null) || words || [];
      if (!currentWords.length) throw Error('Generate subtitles first to analyze the hook retention.');
      status('Evaluating first 3.5s hook drop-off & prosody metrics...');
      hookBtn.disabled = true;
      const res = await request('/api/v2/analyze-hook', {
        words: currentWords,
        start: Number($('start').value || 0),
        duration: Math.max(1, Number($('end').value || 30) - Number($('start').value || 0))
      });
      const badge = $('hook-analysis-results');
      if (badge && res && res.score !== undefined) {
        badge.style.display = 'inline-block';
        badge.textContent = 'Retention Score: ' + res.score + '/100 (' + (res.tier || 'Good') + ')';
        status('Hook score: ' + res.score + '/100. ' + (res.recommendation || ''));
      }
    } catch (e) {
      status(e.message);
    } finally {
      hookBtn.disabled = false;
    }
  };
}

// --- Interactive Brand Tagline: Find. Clip. Go Viral. ---
function highlightPanel(el) {
  if (!el) return;
  const p = el.closest('.panel') || el;
  p.classList.remove('highlight-pulse');
  void p.offsetWidth;
  p.classList.add('highlight-pulse');
  setTimeout(() => p.classList.remove('highlight-pulse'), 1400);
}

document.querySelectorAll('#brand-tagline .badge-step').forEach(step => {
  step.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const target = step.dataset.target;
    if (target === 'url') {
      switchSpaView('step-import');
      status('Step 1: Paste video link or choose upload.');
    } else if (target === 'layouts') {
      switchSpaView('step-format');
      status('Step 2: Choose layout & frame your viral moment.');
    } else if (target === 'make') {
      switchSpaView('step-import');
      const el = $('make');
      if (el) {
        el.focus();
        if (typeof highlightPanel === 'function') highlightPanel(el);
        status('Step 3: Click Make Clips to render viral captioned shorts!');
      }
    }
  });
});

// Synchronize clip count preset selector with exact count input & language selectors
(()=>{
  const countEl = $('count'), presetEl = $('count-preset');
  if (countEl && presetEl) {
    presetEl.onchange = () => {
      if (presetEl.value !== 'custom') {
        countEl.value = presetEl.value;
      } else {
        countEl.focus();
        countEl.select();
      }
    };
    countEl.oninput = () => {
      const v = String(countEl.value);
      if (['5', '10', '15', '20'].includes(v)) {
        presetEl.value = v;
      } else {
        presetEl.value = 'custom';
      }
    };
  }

  const langMain = $('language'), langManual = $('language-manual');
  if (langMain && langManual) {
    langMain.onchange = () => { langManual.value = langMain.value; };
    langManual.onchange = async () => {
      langMain.value = langManual.value;
      clearWords();
      if (id && !$('transcribe').disabled) {
        $('transcribe').disabled = true; langManual.disabled = true;
        try { await generateSubtitles(); } catch (e) { status(e.message); } finally { $('transcribe').disabled = false; langManual.disabled = false; }
      }
    };
  }
})();

// ==========================================================================
// SAAS MULTI-VIEW SPA CONTROLLER
// ==========================================================================

const SPA_WIZARD_STEPS = ['step-import', 'step-format', 'step-crop', 'step-captions', 'style-panel'];
const SPA_ALL_PANELS = ['step-import', 'queue-panel', 'ai-panel', 'creators-panel', 'live-panel', 'settings-panel', 'step-format', 'step-crop', 'step-captions', 'style-panel', 'saved-edit'];
window.showLiveControls = () => switchSpaView('live-panel');

// Canvas redraw helpers (aliased to paint() RAF engine)
const drawSource = () => { if (typeof paint === 'function') paint(); };
const drawPreview = () => { if (typeof paint === 'function') paint(); };

let activeSpaViewId = 'step-import';
let activeSpaWizardStep = 'step-import';

function switchSpaView(targetId) {
  if (!targetId) return;

  const editorView = document.getElementById('editor-view');
  const libraryView = document.getElementById('library-view');
  const youtubeView = document.getElementById('youtube-feed-view');
  const clipEditorView = document.getElementById('clip-editor-view');
  const editorNav = document.querySelector('[data-view="editor"]');
  const libraryNav = document.querySelector('[data-view="library"]');
  const youtubeNav = document.querySelector('[data-view="youtube"]');
  const clipEditorNav = document.getElementById('nav-clip-editor');
  if (clipEditorView) clipEditorView.hidden = true;
  if (clipEditorNav) clipEditorNav.classList.remove('active');

  // Handle action triggers
  if (targetId === 'make') {
    switchSpaView('step-import');
    const makeBtn = document.getElementById('make');
    if (makeBtn) {
      makeBtn.focus();
      if (typeof highlightPanel === 'function') highlightPanel(makeBtn);
    }
    return;
  }
  if (targetId === 'export-timeline') {
    if (editorView && editorView.hidden) {
      editorView.hidden = false;
      if (libraryView) libraryView.hidden = true;
      if (youtubeView) youtubeView.hidden = true;
      if (editorNav) editorNav.classList.add('active');
      if (libraryNav) libraryNav.classList.remove('active');
      if (youtubeNav) youtubeNav.classList.remove('active');
    }
    const tlBtn = document.getElementById('export-timeline');
    if (tlBtn) {
      tlBtn.focus();
      if (typeof highlightPanel === 'function') highlightPanel(tlBtn);
    }
    return;
  }
  if (targetId === 'export-bar') {
    if (editorView && editorView.hidden) {
      editorView.hidden = false;
      if (libraryView) libraryView.hidden = true;
      if (youtubeView) youtubeView.hidden = true;
      if (editorNav) editorNav.classList.add('active');
      if (libraryNav) libraryNav.classList.remove('active');
      if (youtubeNav) youtubeNav.classList.remove('active');
    }
    const expBar = document.getElementById('export-bar');
    if (expBar) {
      expBar.hidden = false;
      expBar.scrollIntoView({ behavior: 'smooth', block: 'end' });
      if (typeof highlightPanel === 'function') highlightPanel(expBar);
    }
    if (typeof status === 'function') status('Ready to export — click "Export clip" or "Export highlights"!');
    const expBtn = document.getElementById('export');
    if (expBtn) expBtn.focus({ preventScroll: true });
    return;
  }

  // Handle YouTube Gaming Feed View
  if (targetId === 'youtube' || targetId === 'youtube-feed-view') {
    if (editorView) editorView.hidden = true;
    if (libraryView) libraryView.hidden = true;
    if (youtubeView) youtubeView.hidden = false;
    if (editorNav) editorNav.classList.remove('active');
    if (libraryNav) libraryNav.classList.remove('active');
    if (youtubeNav) youtubeNav.classList.add('active');
    document.querySelectorAll('[data-jump]').forEach(b => b.classList.remove('active'));
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }

  // Handle Library View
  if (targetId === 'library' || targetId === 'library-view') {
    if (editorView) editorView.hidden = true;
    if (libraryView) libraryView.hidden = false;
    if (youtubeView) youtubeView.hidden = true;
    if (editorNav) editorNav.classList.remove('active');
    if (libraryNav) libraryNav.classList.add('active');
    if (youtubeNav) youtubeNav.classList.remove('active');
    document.querySelectorAll('[data-jump]').forEach(b => b.classList.remove('active'));
    if (typeof refreshLibrary === 'function') refreshLibrary().catch(e => { if (typeof status === 'function') status(e.message); });
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }

  // Handle Editor View
  if (editorView) editorView.hidden = false;
  if (libraryView) libraryView.hidden = true;
  if (youtubeView) youtubeView.hidden = true;
  if (editorNav) editorNav.classList.add('active');
  if (libraryNav) libraryNav.classList.remove('active');
  if (youtubeNav) youtubeNav.classList.remove('active');

  const targetEl = document.getElementById(targetId);
  if (!targetEl) return;

  activeSpaViewId = targetId;
  if (SPA_WIZARD_STEPS.includes(targetId)) {
    activeSpaWizardStep = targetId;
  }

  // Toggle active-spa-view on panels
  SPA_ALL_PANELS.forEach(pid => {
    const p = document.getElementById(pid);
    if (p) {
      p.classList.toggle('active-spa-view', pid === targetId);
    }
  });

  // Handle companion panels from plugins
  const visionPanel = document.getElementById('vision-results') ? document.getElementById('vision-results').closest('.panel') : null;
  if (visionPanel) {
    visionPanel.classList.toggle('active-spa-view', targetId === 'step-crop');
  }
  const trHost = document.getElementById('tr-results') ? document.getElementById('tr-results').closest('.panel') : null;
  if (trHost) {
    trHost.classList.toggle('active-spa-view', targetId === 'step-captions');
  }

  // If target is <details>, open it
  const details = targetEl.tagName === 'DETAILS' ? targetEl : targetEl.closest('details');
  if (details) {
    details.open = true;
  }

  // Update Stepper Bar tabs
  const stepper = document.getElementById('wizard-stepper');
  if (stepper) {
    const isWizardStep = SPA_WIZARD_STEPS.includes(targetId);
    stepper.classList.toggle('power-tool-mode', !isWizardStep);
    document.querySelectorAll('.stepper-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.step === targetId);
    });
  }

  // Update Sidebar buttons
  document.querySelectorAll('[data-jump]').forEach(b => {
    b.classList.toggle('active', b.dataset.jump === targetId);
  });

  // Pulse highlight on target panel
  if (typeof highlightPanel === 'function') {
    highlightPanel(targetEl);
  }

  // Action-specific focus and canvas refresh
  if (targetId === 'step-crop') {
    requestAnimationFrame(() => {
      drawSource();
      drawPreview();
    });
  } else if (targetId === 'step-import') {
    const urlInput = document.getElementById('url');
    if (urlInput) urlInput.focus();
  }

  // Scroll to top of viewport instantly for clean view presentation
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function handleJump(targetId) {
  // Direct proxy preserving scrollIntoView and highlightPanel contract
  const targetEl = document.getElementById(targetId);
  if (targetEl && typeof targetEl.scrollIntoView === 'function') {
    targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  switchSpaView(targetId);
}

// Global click event dispatcher for SaaS navigation
document.addEventListener('click', (e) => {
  const jumpBtn = e.target.closest('[data-jump]');
  if (jumpBtn) {
    e.preventDefault();
    switchSpaView(jumpBtn.dataset.jump);
    return;
  }
  const nextBtn = e.target.closest('.wizard-next-btn');
  if (nextBtn && nextBtn.dataset.next) {
    e.preventDefault();
    switchSpaView(nextBtn.dataset.next);
    return;
  }
  const prevBtn = e.target.closest('.wizard-prev-btn');
  if (prevBtn && prevBtn.dataset.prev) {
    e.preventDefault();
    switchSpaView(prevBtn.dataset.prev);
    return;
  }
  const backBtn = e.target.closest('.tool-back-btn');
  if (backBtn && backBtn.dataset.back) {
    e.preventDefault();
    switchSpaView(backBtn.dataset.back);
    return;
  }
  const stepTab = e.target.closest('.stepper-tab');
  if (stepTab && stepTab.dataset.step) {
    e.preventDefault();
    switchSpaView(stepTab.dataset.step);
    return;
  }
});



// --- Cloud AI, Automation, System Readiness & Your Words Glossary ---
(function initProSettings() {
  async function loadReadiness() {
    const host = $('readiness-list');
    if (!host) return;
    try {
      const r = await request('/readiness');
      host.replaceChildren();
      (r.items || []).forEach(it => {
        const chip = document.createElement('div');
        chip.className = 'readiness-item ' + (it.ok ? 'ok' : 'warn');
        chip.innerHTML = `<strong>${it.label}</strong><span>${it.detail || ''}</span>`;
        if (!it.ok && it.key === 'ffmpeg') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'secondary';
          btn.textContent = 'Install FFmpeg';
          btn.onclick = async () => {
            btn.disabled = true;
            btn.textContent = 'Installing...';
            try { await request('/readiness/fix', { key: 'ffmpeg' }); await loadReadiness(); }
            catch (e) { status(e.message); btn.disabled = false; btn.textContent = 'Install FFmpeg'; }
          };
          chip.append(btn);
        }
        host.append(chip);
      });
    } catch (e) {}
  }

  async function loadLlmSettings() {
    if (!$('llm-enabled')) return;
    try {
      const s = await request('/llm/settings');
      $('llm-enabled').checked = !!s.enabled;
      if ($('llm-url')) $('llm-url').value = s.base_url || '';
      if ($('llm-model')) $('llm-model').value = s.model || '';
      if ($('llm-status')) $('llm-status').textContent = s.has_key ? 'API key saved' : 'No API key saved';
    } catch (e) {}
  }

  if ($('llm-save')) {
    $('llm-save').onclick = async () => {
      try {
        await request('/llm/settings', {
          enabled: $('llm-enabled').checked,
          base_url: $('llm-url').value.trim(),
          model: $('llm-model').value.trim(),
          api_key: $('llm-key').value.trim()
        });
        $('llm-key').value = '';
        if ($('llm-status')) $('llm-status').textContent = 'Saved';
        loadReadiness();
      } catch (e) { if ($('llm-status')) $('llm-status').textContent = e.message; }
    };
  }
  if ($('llm-test')) {
    $('llm-test').onclick = async () => {
      if ($('llm-status')) $('llm-status').textContent = 'Testing...';
      try {
        const r = await request('/llm/test', {});
        if ($('llm-status')) $('llm-status').textContent = r.ok ? ('Connected: ' + (r.model || 'OK')) : (r.error || 'Failed');
      } catch (e) { if ($('llm-status')) $('llm-status').textContent = e.message; }
    };
  }
  if ($('llm-forget')) {
    $('llm-forget').onclick = async () => {
      try { await request('/llm/forget-key', {}); loadLlmSettings(); } catch (e) {}
    };
  }

  async function loadAutomation() {
    if (!$('auto-watch-folder')) return;
    try {
      const s = await request('/automation');
      if ($('auto-watch-on')) $('auto-watch-on').checked = !!s.watch_on;
      $('auto-watch-folder').value = s.watch_folder || '';
      if ($('auto-webhook')) $('auto-webhook').value = s.webhook_url || '';
      if ($('auto-banned')) $('auto-banned').value = (s.banned || []).join(', ');
    } catch (e) { if ($('auto-status')) $('auto-status').textContent = e.message; }
  }
  if ($('auto-save')) {
    $('auto-save').onclick = async () => {
      try {
        await request('/automation', {
          watch_on: $('auto-watch-on') ? $('auto-watch-on').checked : false,
          watch_folder: $('auto-watch-folder').value.trim(),
          webhook_url: $('auto-webhook').value.trim(),
          banned: $('auto-banned').value.split(',').map(x => x.trim()).filter(Boolean)
        });
        if ($('auto-status')) $('auto-status').textContent = 'Automation settings saved';
      } catch (e) { if ($('auto-status')) $('auto-status').textContent = e.message; }
    };
  }

  async function loadGlossary() {
    const list = $('glossary-list');
    if (!list) return;
    try {
      const d = await request('/glossary');
      list.replaceChildren();
      (d.words || []).forEach(entry => {
        const wrong = entry.from, right = entry.to;
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = wrong + ' -> ' + right + ' ×';
        chip.title = 'Click to remove';
        chip.onclick = async () => {
          await request('/glossary/remove', { from: wrong });
          loadGlossary();
        };
        list.append(chip);
      });
    } catch (e) { status(e.message); }
  }
  if ($('glossary-add')) {
    $('glossary-add').onclick = async () => {
      const w = $('glossary-wrong').value.trim(), r = $('glossary-right').value.trim();
      if (!w || !r) return;
      try {
        await request('/glossary', { from: w, to: r });
        $('glossary-wrong').value = '';
        $('glossary-right').value = '';
        loadGlossary();
      } catch (e) { status(e.message); }
    };
  }

  loadReadiness();
  loadLlmSettings();
  loadAutomation();
  loadGlossary();
})();

(()=>{
  let pop=null,anchor=null;
  const hide=()=>{if(pop){pop.remove();pop=null;}if(anchor){anchor.setAttribute('aria-expanded','false');anchor=null;}};
  const show=btn=>{
    const text=btn?.dataset?.tip;if(!text)return;
    if(anchor===btn&&pop){hide();return;}
    hide();anchor=btn;btn.setAttribute('aria-expanded','true');
    pop=document.createElement('div');pop.className='info-popover';pop.setAttribute('role','tooltip');pop.textContent=text;
    document.body.append(pop);
    const r=btn.getBoundingClientRect(),pr=pop.getBoundingClientRect();
    const top=Math.min(window.innerHeight-pr.height-12,Math.max(12,r.bottom+8));
    const left=Math.min(window.innerWidth-pr.width-12,Math.max(12,r.left-pr.width/2+r.width/2));
    pop.style.top=top+'px';pop.style.left=left+'px';
  };
  document.addEventListener('click',e=>{
    const btn=e.target.closest('.info-tip');
    if(btn){e.preventDefault();e.stopPropagation();show(btn);return;}
    if(pop&&!e.target.closest('.info-popover'))hide();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
})();
