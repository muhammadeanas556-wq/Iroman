import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
// On-demand asset loader for mission monsters, dragons, bosses and 3D compounds.
// Loading only the assets required by the active mission keeps startup instant
// and GPU memory low on both mobile phones and laptops.
export const models={}
const pending=new Map(),settled=new Set()
let urlMap=null,loader=null
const CORE=['demon','cyclops','gargoyle','lurker','brute']

async function getUrls(){
 if(!urlMap)urlMap=(await import('./assets37-urls.js')).default
 if(!loader)loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 return urlMap
}
export function loadOne(k){
 if(typeof document==='undefined'||models[k])return Promise.resolve(models[k]||null)
 if(pending.has(k))return pending.get(k)
 const p=(async()=>{
  try{
   const urls=await getUrls()
   const u=urls[k];if(!u)return null
   const g=await loader.loadAsync(u)
   g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=!o.isSkinnedMesh}})
   models[k]=g
   settled.add(k)
   return g
  }catch(e){console.warn('mission asset failed',k,e);settled.add(k);return null}
 })()
 pending.set(k,p)
 return p
}
export function loadMissionAssets(keys=CORE){
 if(typeof document==='undefined')return Promise.resolve(models)
 const list=[...new Set([...CORE,...(keys||[])])]
 return Promise.all(list.map(loadOne)).then(()=>models)
}
export const hasModel=k=>!!models[k]
export const isSettled=k=>settled.has(k)||!!models[k]
// A skinned clone with its own materials, so hit flashes stay per unit.
export function instance(k){
 const src=models[k];if(!src)return null
 const scene=clone(src.scene),mats=[]
 scene.traverse(o=>{
  if(o.isMesh){
   o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone()
   for(const m of [].concat(o.material)){if('emissive' in m){m.emissive=new T.Color(0xff7a3a);m.emissiveIntensity=0}mats.push(m)}
  }
 })
 return {scene,mats,clips:src.animations}
}
export const plain=k=>models[k]?clone(models[k].scene):null
