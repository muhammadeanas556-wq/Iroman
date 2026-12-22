import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
// Loads the supplied monster and prison models once. In Node (tests) nothing is
// loaded and `ready` resolves at once; missions then use procedural fallbacks.
export const models={}
let promise=null
export function loadMissionAssets(){
 if(promise)return promise
 if(typeof document==='undefined')return promise=Promise.resolve(models)
 promise=(async()=>{
  const urls=(await import('./assets37-urls.js')).default
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  await Promise.all(Object.entries(urls).map(async([k,u])=>{
   try{
    const g=await loader.loadAsync(u)
    g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=!o.isSkinnedMesh}})
    models[k]=g
   }catch(e){console.warn('mission asset failed',k,e)}
  }))
  return models
 })()
 return promise
}
export const hasModel=k=>!!models[k]
// A skinned clone with its own materials, so hit flashes stay per monster.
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
