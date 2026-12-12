import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
export async function mountKenji(container,url,config,onPose){
 const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(2);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.85;container.replaceChildren(renderer.domElement);renderer.domElement.setAttribute('aria-label',(config.name||'Kenji')+' em 3D');renderer.domElement.style.touchAction='none';
 const scene=new THREE.Scene();scene.background=new THREE.Color(config.background||0x828181);const camera=new THREE.OrthographicCamera(-1,1,1,-1,.001,20),pm=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment(),env=pm.fromScene(room,.04).texture;scene.environment=env;scene.environmentIntensity=.65;room.dispose();pm.dispose();
 const hemi=new THREE.HemisphereLight(0xffffff,0xa8b5c2,.15);scene.add(hemi);const key=new THREE.DirectionalLight(0xffffff,.9),fill=new THREE.DirectionalLight(0xffffff,.35);scene.add(key,key.target,fill,fill.target);
 const gltf=await new GLTFLoader().loadAsync(url);scene.add(gltf.scene);const box=new THREE.Box3().setFromObject(gltf.scene),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());key.target.position.copy(center);fill.target.position.copy(center);const parts=[],lineParts=[];gltf.scene.traverse(o=>{if(o.isLine)lineParts.push(o);if(o.isMesh){o.frustumCulled=false;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m.alphaTest>0)m.alphaToCoverage=false;parts.push({mesh:o,mat:o.material})}});
 const clay=new THREE.MeshStandardMaterial({color:0xb8b2a8,roughness:.8}),wire=new THREE.MeshBasicMaterial({color:0xd3dce2,wireframe:true});let state={view:0,free:false,yaw:0,pitch:0,zoom:1,mode:'pbr',light:'studio'};

 // Debug materials retain the groom's opacity texture so hidden boundary
 // polygons do not masquerade as solid scalp in the volume inspection.
 for(const part of parts){
   const source=part.mat;
   if((!source.transparent && !(source.alphaTest>0)) || !source.map?.image)continue;
   const bitmap=source.map.image;
   const surface=document.createElement('canvas');
   surface.width=bitmap.width;surface.height=bitmap.height;
   const ctx=surface.getContext('2d');ctx.drawImage(bitmap,0,0);
   const pixels=ctx.getImageData(0,0,surface.width,surface.height);
   for(let k=0;k<pixels.data.length;k+=4){
     const alpha=pixels.data[k+3];
     pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=alpha;pixels.data[k+3]=255;
   }
   ctx.putImageData(pixels,0,0);
   const mask=new THREE.CanvasTexture(surface);mask.flipY=source.map.flipY;
   part.clay=clay.clone();part.clay.alphaMap=mask;part.clay.alphaTest=.4;
   part.clay.side=source.side;
 }
 function update(){const r=container.getBoundingClientRect(),w=Math.max(100,r.width),h=Math.max(100,r.height);renderer.setSize(w,h,false);const aspect=w/h,pitch=state.pitch*Math.PI/180,yaw=state.yaw*Math.PI/180,span=Math.hypot(size.x,size.z),half=.56*Math.max(Math.abs(Math.cos(pitch))*size.y+Math.abs(Math.sin(pitch))*span,span/aspect)/state.zoom;camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.position.copy(center).add(new THREE.Vector3(Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw)).multiplyScalar(2));camera.up.set(0,1,0);camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 if(!state.free){const m=config.cameras[state.view],r=new THREE.Vector3(...m[0].slice(0,3)),u=new THREE.Vector3(...m[1].slice(0,3)).negate(),d=r.clone().cross(u).normalize(),sh=new THREE.Vector3(...config.shift),scale=config.scale;camera.position.copy(sh).addScaledVector(d,8);camera.up.copy(u.clone().normalize());camera.lookAt(sh);camera.updateMatrixWorld();const clip=new THREE.Matrix4().set(...m[0].slice(0,3).map(x=>x*2/724),m[0][3]*2/724-1,...m[1].slice(0,3).map(x=>-x*2/724),1-m[1][3]*2/724,-d.x/5,-d.y/5,-d.z/5,0,0,0,0,1),inv=new THREE.Matrix4().set(1/scale,0,0,-sh.x/scale,0,1/scale,0,-sh.y/scale,0,0,1/scale,-sh.z/scale,0,0,0,1);camera.projectionMatrix.copy(clip.multiply(inv).multiply(camera.matrixWorld));camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();}
 const l=state.light;const portrait=l==='portrait';renderer.toneMappingExposure=portrait?1:.85;scene.environment=l==='none'||l==='left'||l==='right'||l==='symmetric'?null:env;scene.environmentIntensity=portrait?.65:l==='flat'?.8:.60;hemi.intensity=l==='none'?0:portrait?1.12:l==='symmetric'?.65:.15;key.intensity=l==='none'||l==='flat'?0:portrait?.50:l==='studio'?.25:l==='symmetric'?.5:2.;fill.intensity=portrait?.35:l==='studio'?.15:l==='symmetric'?.5:0;key.position.copy(center).add(new THREE.Vector3(l==='right'?.6:-.6,.6,1));fill.position.copy(center).add(new THREE.Vector3(l==='symmetric'?.6:.7,l==='symmetric'?.6:.2,l==='symmetric'?1:.8));for(const p of parts)p.mesh.material=state.mode==='clay'?(p.clay||clay):state.mode==='wire'?wire:p.mat;if(config.photographic && state.mode==='pbr' && l==='portrait'){
   renderer.toneMapping=THREE.NoToneMapping;scene.environmentIntensity=0;
   hemi.intensity=0;key.intensity=0;fill.intensity=0;
 }else{renderer.toneMapping=THREE.ACESFilmicToneMapping;}
 renderer.render(scene,camera);}
 function set(s){state={...state,...s};update()}
 let drag=null;const canvas=renderer.domElement;canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY,state.yaw,state.pitch];canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(drag){const pose={free:true,yaw:drag[2]+(e.clientX-drag[0])*.35,pitch:Math.max(-75,Math.min(75,drag[3]+(e.clientY-drag[1])*.25))};set(pose);onPose?.(pose)}});canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('wheel',e=>{e.preventDefault();const pose={free:true,zoom:Math.max(.65,Math.min(3,state.zoom*Math.exp(-e.deltaY*.001)))};set(pose);onPose?.(pose)},{passive:false});const ro=new ResizeObserver(update);ro.observe(container);update();
 return {scene,camera,renderer,gltf,set,update,parts,get state(){return {...state}},dispose(){ro.disconnect();const materials=new Set();for(const line of lineParts){line.geometry.dispose();for(const m of Array.isArray(line.material)?line.material:[line.material])materials.add(m)}for(const p of parts){p.mesh.geometry.dispose();if(p.clay){p.clay.alphaMap.dispose();p.clay.dispose();}for(const m of Array.isArray(p.mat)?p.mat:[p.mat])materials.add(m)}for(const m of materials){for(const value of Object.values(m))if(value?.isTexture)value.dispose();m.dispose()}clay.dispose();wire.dispose();env.dispose();renderer.dispose();renderer.forceContextLoss();container.replaceChildren()}};
}
