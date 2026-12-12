// Freeze the camera once so annotation coordinates stay tied to this exact view.
const by=id=>document.getElementById(id);
const panel=document.createElement('dialog');
panel.id='ink';panel.setAttribute('aria-labelledby','ink-title');
panel.innerHTML=`<header><strong id="ink-title"></strong><button id="done">Voltar ao 3D</button></header>
<div class="paper"><canvas id="still"></canvas><canvas id="strokes" aria-label="Desenhe no modelo com a caneta ou mouse"></canvas></div>
<div class="tools"><button id="pen" aria-pressed="true">Caneta</button><button id="erase" aria-pressed="false">Borracha</button>
<input type="color" aria-label="Cor" id="color" value="#00edff"><input type="range" aria-label="Espessura" id="weight" min="1" max="22" value="5">
<button id="undo">Desfazer</button><button id="redo">Refazer</button></div>
<textarea id="note" placeholder="O que precisa mudar?" aria-label="Comentário" rows="2"></textarea>
<div class="tools"><button id="copy">Copiar imagem</button><button id="save">Salvar PNG</button><span role="status" id="notice"></span></div>`;
document.body.append(panel);
const canvas=by('strokes'),base=by('still'),ctx=canvas.getContext('2d');
const drafts=new Map(),notice=t=>by('notice').textContent=t;
let draft,pointer=null,erase=false,title,filename;
function tool(e){
  erase=e; by('pen').setAttribute('aria-pressed',String(!e)); by('erase').setAttribute('aria-pressed',String(e));
}
by('erase').onclick=()=>tool(true);by('pen').onclick=()=>tool(false);
function draw(stroke,i){
  const a=stroke.points[Math.max(0,i-1)],b=stroke.points[i];
  ctx.globalCompositeOperation=stroke.erase?'destination-out':'source-over';
  ctx.strokeStyle=ctx.fillStyle=stroke.color;ctx.lineCap='round';
  ctx.lineWidth=(a[2]+b[2])/2;
  ctx.beginPath();
  if(!i){ctx.arc(a[0],a[1],a[2]/2,0,2*Math.PI);ctx.fill()}
  else{ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()}
}
function buttons(){
  by('undo').disabled=!draft.lines.length;by('redo').disabled=!draft.redo.length;
}
function redraw(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  for(const s of draft.lines)s.points.forEach((_,i)=>draw(s,i)); buttons();
}
by('undo').onclick=()=>{if(pointer===null && draft.lines.length){draft.redo.push(draft.lines.pop());redraw()}};
by('redo').onclick=()=>{if(pointer===null && draft.redo.length){draft.lines.push(draft.redo.pop());redraw()}};
function add(e){
  const box=canvas.getBoundingClientRect(),scale=canvas.width/box.width;
  const line=draft.lines.at(-1);
  const events=e.getCoalescedEvents?.()||[];
  for(const v of events.length?events:[e]){
    const pressure=v.pointerType==='pen'?.22+.78*(v.pressure||.25):1;
    line.points.push([(v.clientX-box.left)*scale,(v.clientY-box.top)*scale,scale*line.width*pressure]);
    draw(line,line.points.length-1);
  }
}
canvas.onpointerdown=e=>{
  if(pointer!==null || e.pointerType==='touch'|| (e.button!==0 && e.button!==5))return;
  e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture(pointer);
  const rub=erase||e.button===5||!!(e.buttons&32);
  draft.lines.push({points:[],erase:rub,width:Number(by('weight').value)*(rub?4:1),color:by('color').value});
  draft.redo=[];add(e);buttons();
};
canvas.onpointermove=e=>{if(pointer===e.pointerId)add(e)};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(pointer===e.pointerId)pointer=null};
by('note').oninput=e=>draft.note=e.target.value;
by('done').onclick=()=>panel.close();
panel.onclose=()=>pointer=null;
by('ink-open').onclick=()=>{
  const {right,subject,pose}=window.comparator;
  if(!window.comparatorReady||!right)return;
  const src=right.renderer.domElement;
  const version=by('right-version').value;
  filename=subject.id+'-'+version+'-revisao.png';
  const key=JSON.stringify([filename,pose]);
  if(!drafts.has(key))drafts.set(key,{lines:[],redo:[],note:''});
  draft=drafts.get(key);by('note').value=draft.note;
  for(const c of [base,canvas])c.width=c.height=1600;
  base.getContext('2d').drawImage(src,0,0,1600,1600);
  title=[subject.name,version.toUpperCase(),pose.free?'360°':['Frente','Três quartos','Perfil','Perfil direito'][pose.view],
    Math.round(pose.yaw)+'° / '+Math.round(pose.pitch)+'°',pose.zoom.toFixed(2)+'×',
    by('light').selectedOptions[0].text,by('mode').selectedOptions[0].text].join(' · ');
  by('ink-title').textContent=title;tool(false);redraw();
  notice('Copie e cole no chat ou anexe o PNG. Rascunho só nesta aba.');
  panel.showModal();
};
function exportImage(){
 const c=document.createElement('canvas'),x=c.getContext('2d'),rows=[];
 x.font='34px system-ui';
 for(const line of draft.note.trim().split('\n')){
   let row='';for(const char of line){if(x.measureText(row+char).width>1510){rows.push(row);row=''}row+=char}rows.push(row);
 }
 c.width=1600;c.height=1700+rows.length*48;
 x.fillStyle='#fafaf7';x.fillRect(0,0,c.width,c.height);x.drawImage(base,0,0);x.drawImage(canvas,0,0);
 x.fillStyle='#1a3c31';x.font='bold 32px system-ui';x.fillText(title,40,1655,1510);
 x.font='34px system-ui';rows.forEach((r,i)=>x.fillText(r,40,1710+i*48));
 return new Promise(resolve=>c.toBlob(resolve,'image/png'));
}
by('save').onclick=async()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(await exportImage());a.download=filename;
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);notice('Anexe o PNG à conversa.');
};
by('copy').onclick=async()=>{
 try{await navigator.clipboard.write([new ClipboardItem({'image/png':exportImage()})]);notice('Imagem copiada. Cole no chat com ⌘V.')}
 catch{notice('Cópia indisponível. Use Salvar PNG e anexe ao chat.')}
};
