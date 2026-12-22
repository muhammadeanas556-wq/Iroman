import * as T from 'three'
import {plain,hasModel} from './missions37-assets.js'
const V=T.Vector3

// Places any handcrafted 3D compound environment (desert, army, jungle, airfield,
// snow, dockyard, urban, oilrig, lab) directly on w.floor and turns all structural
// meshes into real collision solids.
const SKIP_SOLID=/^(Ground|Water|River|Road|Trench|Walkway|Boardwalk|Steps|Runway|Taxiway|Apron|Tree|Spruce|Bush|Foliage|Grass|Lamp|Wire|Fence_Post|Sign|Parapet)/i

export function buildCompound(w,key,{
 scale=1,offsetX=0,offsetZ=0,offsetY=0,yaw=0,
 hideGround=false,hidePattern=/^$/,maxSolidSpan=140
}={}){
 if(!hasModel(key))return null
 const g=plain(key)
 if(!g)return null
 g.scale.setScalar(scale)
 g.rotation.y=yaw
 g.position.set(w.origin.x+offsetX,w.floor+offsetY,w.origin.z+offsetZ)
 w.root.add(g)
 g.updateMatrixWorld(true)

 const box=new T.Box3(),size=new V(),solids=[]
 g.traverse(o=>{
  if(!o.isMesh)return
  const n=o.name||''
  if((hideGround&&/^Ground/i.test(n))||hidePattern.test(n)){o.visible=false;return}
  o.castShadow=true;o.receiveShadow=true
  if(SKIP_SOLID.test(n))return
  box.setFromObject(o);box.getSize(size)
  if(size.y<1.2||box.max.y-w.floor<1.2)return
  if(size.x>maxSolidSpan||size.z>maxSolidSpan)return
  const s=w.addSolid(box.min.x,Math.min(box.min.y,w.floor),box.min.z,box.max.x,box.max.y,box.max.z,{walk:true,mesh:o})
  solids.push(s)
 })
 return {group:g,solids}
}
