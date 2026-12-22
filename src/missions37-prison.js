import * as T from 'three'
import {plain,hasModel} from './missions37-assets.js'
const V=T.Vector3
// Places the supplied prison compound as the Mission 1 camp. The model's own
// terrain is replaced by the mission's desert ground; its buildings, walls and
// towers become collision solids, so the pilot and the monsters cannot pass them.
const HIDE=/^(Ground_(1|2|3)(_|$)|Tree|Gatehouse)/
const SOLID=/^(Prison_Wall|Guard_Tower|Cell_Block|Admin_Block|Kitchen_Laundry|Kitchen_Chimney|Water_Tower|Guard_Booth|Transport_Van)/
export function buildPrison(w,hideBox){
 if(!hasModel('prison'))return null
 const g=plain('prison')
 g.position.set(w.origin.x,w.floor-4,w.origin.z)
 w.root.add(g);g.updateMatrixWorld(true)
 const box=new T.Box3(),size=new V(),solids=[]
 g.traverse(o=>{
  if(!o.isMesh)return
  const n=o.name
  if(HIDE.test(n)){o.visible=false;return}
  // The middle cell block is replaced by the hollow detention block the pilot starts in.
  box.setFromObject(o)
  if(hideBox&&/^Cell_Block/.test(n)){
   const cx=(box.min.x+box.max.x)/2-w.origin.x,cz=(box.min.z+box.max.z)/2-w.origin.z
   if(Math.abs(cx)<8&&cz>38){o.visible=false;return}
  }
  // Retint lawns and foliage towards dry ground so the compound sits in the desert.
  for(const m of [].concat(o.material)){
   const c=m.color;if(c&&c.g>c.r*1.15&&c.g>c.b*1.25&&!m.userData.dry){m.userData.dry=1;c.setRGB(c.r*1.9+.14,c.g*1.15+.1,c.b*1.5+.03)}
  }
  if(!SOLID.test(n))return
  box.getSize(size)
  if(box.max.y-w.floor<1.4||size.y<.8)return
  const s=w.addSolid(box.min.x,Math.min(box.min.y,w.floor),box.min.z,box.max.x,box.max.y,box.max.z,{walk:true,mesh:o})
  solids.push(s)
 })
 return {group:g,solids}
}
