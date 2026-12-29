import * as T from 'three'
import {plain,hasModel} from './missions37-assets.js'
const V=T.Vector3

// Exact measured world-Y base offsets so every handcrafted 3D compound sits
// flush on w.floor (y = 0) with ZERO floating buildings, fences, props or trees!
export const COMPOUND_OFFSETS={
 desert:-5.0,
 army:-4.0,
 jungle:-5.5,
 airfield:-1.0,
 snow:-3.0,
 dockyard:-12.0,
 urban:-1.2,
 oilrig:-13.0,
 lab:-4.0
}

// Keep real sculpted terrains & ground surfaces visible; skip huge joined
// perimeter/prop meshes from becoming giant invisible box colliders.
const SKIP_SOLID=/^(Ground|Water|River|Road|Trench|Walkway|Boardwalk|Steps|Runway|Taxiway|Apron|Tree|Spruce|Bush|Foliage|Grass|Lamp|Wire|Fence|Sign|Parapet|Sandbag|Crate|Barrel|Drum|Bollard|Fender|Tooth|Trap|Rubble|Barrier|Rock|Floodlight|Yard_Light|Deck_Lamp)/i

export function buildCompound(w,key,{
 scale=1,offsetX=0,offsetZ=0,offsetY=null,yaw=0,
 hideGround=false,hidePattern=/^$/,maxSolidSpan=95
}={}){
 if(!hasModel(key))return null
 const g=plain(key)
 if(!g)return null
 const baseOff=offsetY!==null?offsetY:(COMPOUND_OFFSETS[key]??0)
 g.scale.setScalar(scale)
 g.rotation.y=yaw
 g.position.set(w.origin.x+offsetX,w.floor+baseOff*scale,w.origin.z+offsetZ)
 w.root.add(g)
 g.updateMatrixWorld(true)

 const box=new T.Box3(),size=new V(),solids=[]
 g.traverse(o=>{
  if(!o.isMesh)return
  const n=o.name||''
  // Hide flat bottom skirt slab below terrain when it's strictly under the playable surface
  if(hidePattern.test(n)||(hideGround&&/^Ground(_1)?$/i.test(n))){o.visible=false;return}
  const skipSolid=SKIP_SOLID.test(n)
  o.castShadow=!skipSolid;o.receiveShadow=true
  if(skipSolid)return
  box.setFromObject(o);box.getSize(size)
  if(size.y<1.4||box.max.y-w.floor<1.4)return
  if(size.x>maxSolidSpan||size.z>maxSolidSpan)return
  const s=w.addSolid(box.min.x,Math.min(box.min.y,w.floor),box.min.z,box.max.x,box.max.y,box.max.z,{walk:true,mesh:o})
  solids.push(s)
 })
 return {group:g,solids}
}
