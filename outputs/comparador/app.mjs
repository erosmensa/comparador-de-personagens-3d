import './ink.mjs';
import {mountKenji as mountModel} from '../kenji/viewer.mjs';

const el = id => document.getElementById(id);
const character = el('character'), leftSelect = el('left-version'), rightSelect = el('right-version');
const url = new URL(location.href), params = url.searchParams;
const frame = {view:0,free:false,yaw:0,pitch:0,zoom:1,mode:'pbr',light:'portrait'};
let catalog, subject, versions, left=null, right=null, generation=0;
let showTrio=params.get('trio')==='1';
const pending = () => {
  el('ink-open').disabled=true;
  window.kenjiReady = window.comparatorReady = false;
  leftSelect.disabled = rightSelect.disabled = character.disabled = true;
  el('status').textContent = 'Carregando modelo…';
};
const json = async path => {
  const res = await fetch(path,{cache:'no-store'});
  if (!res.ok) throw Error('Arquivo indisponível: '+path);
  return res.json();
};
const viewButtons=[...document.querySelectorAll('[data-view]')];

function readCameraLink(value) {
  if (!value) return null;
  const fields=value.split(',');
  if(fields.length!==4 || fields.some(field=>field.trim()===''))return null;
  const [view,yaw,pitch,zoom]=fields.map(Number);
  if(![0,1,2].includes(view)||![yaw,pitch,zoom].every(Number.isFinite)||
     Math.abs(yaw)>180||Math.abs(pitch)>75||zoom<.65||zoom>3)return null;
  return {view,yaw,pitch,zoom,free:true};
}

function updateReference() {
  const selected = versions.find(version => version.id === rightSelect.value);
  const references = selected?.references || subject.references;
  const caption = selected?.subjectLabel || subject.subjectLabel;
  const mirrored=frame.view===3;
  const tag = ['frente','três quartos','perfil','perfil esquerdo espelhado'][frame.view];
  leftSelect.options[0].text = mirrored ? caption+' · '+tag : caption;
  for(const id of ['reference','third-reference']){
    const img=el(id);
    img.src=references[mirrored?2:frame.view];
    img.style.transform=mirrored?'scaleX(-1)':'';
    img.alt=subject.name+' · '+caption+' · '+tag;
  }
  el('reference-title').textContent=caption+' · '+tag;
}
function arrangePanels() {
  const active=showTrio && leftSelect.value!=='reference';
  el('trio').hidden=versions.length<2;
  el('trio').setAttribute('aria-pressed',String(active));
  el('reference-panel').hidden=!active;
  el('panels').classList.toggle('three-columns',active);
}
function sync(next) {
  Object.assign(frame,next);
  if(frame.free && params.has('vista')){
    params.delete('vista');history.replaceState(null,'',url);
  }
  left?.set(frame);right?.set(frame);
  el('yaw').value=frame.yaw;el('pitch').value=frame.pitch;
  el('mode').value=frame.mode;el('light').value=frame.light;
  for (const [v,button] of viewButtons.entries())button.setAttribute('aria-pressed',String(!frame.free&&frame.view===v));
  el('rear').setAttribute('aria-pressed',String(frame.free&&frame.yaw===180));
  el('free').setAttribute('aria-pressed',String(frame.free&&frame.yaw!==180));
}
function setLink(id,href) {
  const a=el(id);a.hidden=!href;
  if(href)a.href=href;else a.removeAttribute('href');
}
function report(error) {
  el('status').textContent='Falha ao carregar. '+error.message;
  leftSelect.disabled=rightSelect.disabled=character.disabled=false;
  console.error(error);
}
function storeURL() {
  params.set('personagem',subject.id);params.set('cycle',rightSelect.value);
  if(leftSelect.value==='reference')params.delete('compare');else params.set('compare',leftSelect.value);
  if(showTrio && leftSelect.value!=='reference')params.set('trio','1');else params.delete('trio');
  if(frame.view===3 && !frame.free)params.set('vista','perfil-direito');
  else if(frame.free || frame.view!==2 || params.get('vista')!=='perfil')params.delete('vista');
  history.replaceState(null,'',url);
}
function modelSettings(version){
  const settings={name:subject.name,background:subject.background,...version};
  const profile = version.rightProfile || subject.rightProfile;
  if(profile)settings.cameras=[...settings.cameras,profile.camera];
  return settings;
}
function viewYaw(version,view){
  return view===3 ? (version.rightProfile || subject.rightProfile).yaw : (version.angles||subject.angles)[view];
}
async function load() {
  const stamp=++generation;pending();
  left?.dispose();right?.dispose();left=right=null;
  try{
    const a=versions.find(v=>v.id===leftSelect.value), b=versions.find(v=>v.id===rightSelect.value);
    if(!versions.length){
      el('reference').hidden=false;el('left-model').hidden=true;
      el('right-model').replaceChildren();arrangePanels();updateReference();sync({});
      for(const id of ['download','audit','lessons','annotate','legacy'])setLink(id,null);
      params.set('personagem',subject.id);for(const id of ['cycle','compare','trio'])params.delete(id);
      history.replaceState(null,'',url);el('status').textContent='Referência oficial disponível.';
      character.disabled=false;window.kenjiReady=window.comparatorReady=true;return;
    }
    if(!b)throw Error('Versão não encontrada.');
    el('reference').hidden=!!a;el('left-model').hidden=!a;
    arrangePanels();
    const newRight=await mountModel(el('right-model'),b.glb,modelSettings(b),sync);
    if(stamp!==generation){newRight.dispose();return;}
    right=newRight;
    if(a)left=await mountModel(el('left-model'),a.glb,modelSettings(a),sync);
    setLink('download',subject.downloads?.[b.id]||b.glb);
    el('download').download=subject.downloadName||subject.name+'-'+b.label+'.glb';
    setLink('audit',b.audit);setLink('lessons',subject.lessons);setLink('annotate',b.annotation);setLink('legacy',b.legacy);
    if(!frame.free)frame.yaw=viewYaw(b,frame.view);
    updateReference();sync({});storeURL();el('ink-open').disabled=false;
    el('status').textContent=(b.summary||'Arraste o modelo para girar. Use a roda para aproximar.');
    leftSelect.disabled=rightSelect.disabled=character.disabled=false;
    window.kenjiReady=window.comparatorReady=true;
  }catch(e){report(e);}
}
async function selectSubject(id, selected, compare, camera=null, initialView=null){
  pending();
  subject=await json(catalog.find(c=>c.id===id).config);
  if(subject.manifest){
    const manifest=await json(subject.manifest);
    const last=manifest.recommended||manifest.cycles.at(-1)?.id;
    if(last!==subject.latest&&manifest.cycles.some(v=>v.id===last)){
      const found=manifest.cycles.findIndex(v=>v.id===last);
      subject.latest=last;subject.baseline=manifest.cycles[found-1]?.id;
    }
    versions=manifest.cycles.map(v=>Object.fromEntries(Object.entries(v).map(([k,value])=>[k,['glb','audit'].includes(k)&&value?new URL(value,new URL(subject.manifest,location.href)).href:value])));
  }else versions=subject.cycles;
  viewButtons[2].textContent=subject.rightProfile?'Perfil esquerdo':'Perfil';
  viewButtons[3].hidden=!subject.rightProfile;
  el('mode').options[0].text=versions.every(v=>v.photographic)?'Textura fotográfica':'Com textura';
  rightSelect.replaceChildren(...versions.map(v=>new Option(v.label,v.id)));
  leftSelect.replaceChildren(new Option(subject.subjectLabel,'reference'),...versions.map(v=>new Option(v.label,v.id)));
  rightSelect.value=versions.some(v=>v.id===selected)?selected:subject.latest;
  leftSelect.value=versions.length>1 && versions.some(v=>v.id===compare)?compare:'reference';
  if(versions.length<2)showTrio=false;
  if(showTrio && leftSelect.value==='reference')leftSelect.value=subject.baseline||'reference';
  el('previous').hidden=!subject.baseline;
  if(subject.baseline){
    const shortName=id=>versions.find(v=>v.id===id)?.shortLabel||id.toUpperCase();
    el('previous').textContent='Comparar '+shortName(subject.baseline)+' × '+shortName(subject.latest);
  }
  el('compare-k3').hidden=!versions.some(v=>v.id==='k3');
  document.title=subject.name+' · Comparador de personagens';character.value=id;
  Object.assign(frame,{view:0,free:false,yaw:0,pitch:0,zoom:1,light:'portrait',mode:'pbr'},camera);
  if(!camera && initialView==='perfil')frame.view=2;
  if(!camera && initialView==='perfil-direito' && subject.rightProfile)frame.view=3;
  if(!camera)params.delete('camera');
  await load();
}
viewButtons.forEach((b,i)=>b.onclick=()=>{updateReferenceOnView(i);});
function updateReferenceOnView(i){
  const selected=versions.find(version=>version.id===rightSelect.value);
  if(!selected){sync({view:i,free:false,pitch:0,zoom:1});updateReference();return;}
  sync({view:i,free:false,yaw:viewYaw(selected,i),pitch:0,zoom:1});
  updateReference();
  params.delete('camera');storeURL();
}
el('rear').onclick=()=>sync({free:true,yaw:180,pitch:0,zoom:1});
el('free').onclick=()=>sync({free:true,yaw:30,pitch:0,zoom:1});
for (const id of ['yaw','pitch'])el(id).oninput=e=>sync({free:true,[id]:Number(e.target.value)});
for (const id of ['mode','light'])el(id).onchange=e=>sync({[id]:e.target.value});
leftSelect.onchange=()=>{
  if(leftSelect.value==='reference')showTrio=false;
  load();
};
rightSelect.onchange=load;
el('trio').onclick=()=>{
  if(character.disabled)return;
  showTrio=!showTrio;
  if(showTrio && leftSelect.value==='reference'){
    leftSelect.value=(versions.find(v=>v.id===subject.baseline && v.id!==rightSelect.value)||versions.find(v=>v.id!==rightSelect.value)).id;
    load();
  }else{
    arrangePanels();storeURL();
  }
};
function compareWith(id){if(character.disabled)return;leftSelect.value=id;rightSelect.value=subject.latest;load();}
el('previous').onclick=()=>compareWith(subject.baseline);el('compare-k3').onclick=()=>compareWith('k3');
character.onchange=()=>{showTrio=false;selectSubject(character.value).catch(report);};
window.kenji=window.comparator={get left(){return left},get right(){return right},get pose(){return {...frame}},get subject(){return subject},sync};
try{
  catalog=await json('catalog.json');
  character.replaceChildren(...catalog.map(c=>new Option(c.name,c.id)));
  let requested=params.get('personagem');
  if(requested==='maria' && /^m(n)?[0-9]+$/.test(params.get('cycle')||params.get('compare')||''))requested='helena';
  const alias=catalog.find(c=>c.aliases?.includes(requested));
  const legacyCycle=params.get('cycle')||params.get('compare');
  const entry=(alias?.cycles?.includes(legacyCycle)?alias:null)||catalog.find(c=>c.id===requested)||alias||catalog[0];
  await selectSubject(entry.id,params.get('cycle'),params.get('compare'),readCameraLink(params.get('camera')),params.get('vista'));
}catch(e){report(e);}
