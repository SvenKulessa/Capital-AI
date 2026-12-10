import { useEffect, useRef, useState } from 'react';
import type { BufferGeometry, Material } from 'three';
import { Scene } from 'three/src/scenes/Scene.js';
import { PerspectiveCamera } from 'three/src/cameras/PerspectiveCamera.js';
import { WebGLRenderer } from 'three/src/renderers/WebGLRenderer.js';
import { Raycaster } from 'three/src/core/Raycaster.js';
import { Vector2 } from 'three/src/math/Vector2.js';
import { GridHelper } from 'three/src/helpers/GridHelper.js';
import { BoxGeometry } from 'three/src/geometries/BoxGeometry.js';
import { MeshStandardMaterial } from 'three/src/materials/MeshStandardMaterial.js';
import { Mesh } from 'three/src/objects/Mesh.js';
import { AmbientLight } from 'three/src/lights/AmbientLight.js';
import { DirectionalLight } from 'three/src/lights/DirectionalLight.js';
import type { groupWorkRows } from './ownerWorkPackageAnalyticsModel';
type Groups=ReturnType<typeof groupWorkRows>;
export default function OwnerWorkPackageChart3D({groups,onSelect,onFailure}:{groups:Groups;onSelect:(id:string)=>void;onFailure:()=>void}){
  const host=useRef<HTMLDivElement>(null);
  const view=useRef({angle:0.65,zoom:1});
  const redraw=useRef<()=>void>(()=>{});
  const [angle,setAngle]=useState(37);
  const [zoom,setZoom]=useState(100);
  useEffect(()=>{
    let stopped=false;let cleanup=()=>{};
    void Promise.resolve().then(()=>{
      const element=host.current;if(stopped||!element)return;
      const scene=new Scene();const camera=new PerspectiveCamera(42,1,0.1,100);
      const renderer=new WebGLRenderer({antialias:true,alpha:true});
      const geometries:BufferGeometry[]=[];const materials:Material[]=[];
      const meshes:Mesh[]=[];
      const canvas=renderer.domElement;
      const fail=()=>onFailure();
      let observer:ResizeObserver|undefined;
      const pick=(event:PointerEvent)=>{
        const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
        const ray=new Raycaster();ray.setFromCamera(new Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),camera);
        const hit=ray.intersectObjects(meshes,false)[0];if(hit)onSelect(String(hit.object.userData.id));
      };
      cleanup=()=>{redraw.current=()=>{};observer?.disconnect();canvas.removeEventListener('webglcontextlost',fail);canvas.removeEventListener('pointerup',pick);geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());renderer.dispose();canvas.remove();};
      try{
        renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));element.appendChild(canvas);
        canvas.addEventListener('webglcontextlost',fail);canvas.addEventListener('pointerup',pick);
        const max=Math.max(1,...groups.flatMap(g=>[g.open,g.closed]));
        const floor=new GridHelper(12,12,0x64748b,0x334155);scene.add(floor);geometries.push(floor.geometry);materials.push(...(Array.isArray(floor.material)?floor.material:[floor.material]));
        groups.forEach((g,i)=>{(['open','closed'] as const).forEach((key,j)=>{
          if(!g[key])return;
          const h=4*g[key]/max;const geo=new BoxGeometry(.8,h,.8);const mat=new MeshStandardMaterial({color:key==='open'?0xf9bf21:0x67e8f9,roughness:.65});
          const mesh=new Mesh(geo,mat);mesh.position.set((i-(groups.length-1)/2)*1.8,h/2,(j-.5)*1.1);mesh.userData.id=g.id;scene.add(mesh);meshes.push(mesh);geometries.push(geo);materials.push(mat);
        });});
        scene.add(new AmbientLight(0xffffff,1.8));const light=new DirectionalLight(0xffffff,2.4);light.position.set(5,9,7);scene.add(light);
        const render=()=>{if(stopped)return;const w=Math.max(1,element.clientWidth),h=270;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();const {angle:a,zoom:z}=view.current;camera.position.set(Math.sin(a)*14/z,8/z,Math.cos(a)*14/z);camera.lookAt(0,1.5,0);renderer.render(scene,camera);};
        redraw.current=render;observer=new ResizeObserver(render);observer.observe(element);render();
      }catch{cleanup();onFailure();}
    }).catch(()=>{if(!stopped)onFailure();});
    return()=>{stopped=true;cleanup();};
  },[groups,onSelect,onFailure]);
  useEffect(()=>{view.current={angle:angle*Math.PI/180,zoom:zoom/100};redraw.current();},[angle,zoom]);
  return <div><div ref={host} aria-label="Interaktive 3D-Säulen, Auswahl alternativ über Tabelle" className="w-full overflow-hidden"/>
    <div className="flex flex-wrap gap-4 text-xs"><label>Rotation <input type="range" min="-180" max="180" value={angle} onChange={e=>setAngle(Number(e.target.value))}/></label>
    <label>Zoom <input type="range" min="70" max="150" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label></div></div>;
}
