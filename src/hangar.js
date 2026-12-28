import {makePodium} from './podium21.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {clone as cloneSkinned} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {getTonyTemplate, getArcReactorTemplate, getWarMachinePartsTemplate, loadSuitAsset, preloadAllHangarSuits} from './mark85.js'
import {buildSuitAssemblyRig} from './suit-assembly.js'
import {buildWarMachineAssemblyRig} from './warmachine-assembly.js'
import {buildTonyAnimationClips} from './tony-anims.js'
import {detectDeviceProfile} from './device-tier.js'

const PI=Math.PI, TAU=2*PI, {clamp,lerp,smoothstep}=T.MathUtils
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)

// The preview library shares rig geometry with the live pilot. Bake transforms
// once per distinct pose, never duplicate the full control rig or particle pools.
function statues(hero,suits){
  const cache=new Map()
  const result=suits.map((kit,pos)=>{
    const i=kit.slot
    if(i>=27){
      // Always reserve a lazy slot for custom GLB suits so they NEVER fall back to procedural Titan mannequins!
      const lazy=new T.Group()
      lazy.name=kit.title
      lazy.userData.lazySuit=i
      return lazy
    }
    const mannequin=new T.Group()
    hero.setSuit(i)
    hero.update(1,{time:0,showcase:true,statue:true,inspection:0,fly:0,suit:i})
    hero.root.updateWorldMatrix(true,true)
    const inverse=hero.root.matrixWorld.clone().invert()
    const armor=hero.armorMaterial(i),parts=new Map()
    hero.root.traverseVisible(o=>{
      if(!o.isMesh||o.material.transparent||o.material.isShaderMaterial)return
      const m=o.material===hero.material||o.geometry.attributes.plateIndex?armor:o.material
      if(!parts.has(m))parts.set(m,[])
      parts.get(m).push([o.geometry,inverse.clone().multiply(o.matrixWorld)])
    })
    for(const [m,meshes] of parts){
      const key=meshes.map(([g,u])=>g.id+':'+u.elements.map(f=>Math.round(f*2000)).join(',')).join('/')
      let g=cache.get(key)
      if(!g){
        const pieces=meshes.map(([original,matrix])=>original.clone().applyMatrix4(matrix))
        g=pieces.length===1?pieces[0]:mergeGeometries(pieces)
        if(pieces.length>1)pieces.forEach(p=>p.dispose())
        g.computeBoundingSphere()
        cache.set(key,g)
      }
      mannequin.add(new T.Mesh(g,m))
    }
    mannequin.name=kit.title
    return mannequin
  })
  hero.setSuit(0)
  return result
}

// Sweep the bronze stripes and service rails into a small set of static meshes.
function workshop(){
  const groups=new Map()
  function add(m,g,x,y,z,rx=0,ry=0,rz=0){
    if(!groups.has(m))groups.set(m,[])
    if(rx)g.rotateX(rx)
    if(ry)g.rotateY(ry)
    if(rz)g.rotateZ(rz)
    g.translate(x,y,z)
    // These fixtures are all indexed, untextured primitives. Preserve the
    // vertex sharing of the hoops and rails when merging them by finish.
    g.deleteAttribute('uv')
    groups.get(m).push(g)
  }
  function box(m,x,y,z,w,h,d,ry=0,rz=0){add(m,new T.BoxGeometry(w,h,d),x,y,z,0,ry,rz)}
  function drum(m,y,r,h){add(m,new T.CylinderGeometry(r,r,h,52),0,y,0)}
  function ring(m,y,r,s){add(m,new T.TorusGeometry(r,s,5,72),0,y,0,PI/2)}
  function bake(){
    const root=new T.Group()
    for(const [m,pieces] of groups){
      const g=mergeGeometries(pieces)
      root.add(new T.Mesh(g,m))
      pieces.forEach(p=>p.dispose())
    }
    groups.clear()
    return root
  }
  return {add,box,drum,ring,bake}
}

function plaque(i,name,color,plate){
  const hw=detectDeviceProfile()
  const hiRes=!hw.isMobile&&hw.tier!=='low'
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=208
  const g=canvas.getContext('2d',{alpha:false})
  g.scale(2,2)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=hiRes?8:4
  const mesh=new T.Mesh(plate,new T.MeshBasicMaterial({map,fog:false,side:T.DoubleSide}))
  let selected,condensed
  const line=new T.Color(color).getStyle()
  mesh.name='Bay '+String(i+1).padStart(2,'0')
  mesh.paint=(on,compact)=>{
    if(on===selected&&compact===condensed)return
    selected=on;condensed=compact
    g.fillStyle=on?'#f7b84b':'#06101f';g.fillRect(0,0,512,104)
    g.strokeStyle=on?'#fff0bd':'#62c6ff';g.lineWidth=4;g.strokeRect(2,2,508,100)
    g.fillStyle=line;g.fillRect(0,0,14,104)
    if(!compact){
      g.fillStyle=on?'#4f2b09':'#7fd8ff';g.font='700 42px Oxanium, "Barlow Condensed", sans-serif';g.fillText(String(i+1).padStart(2,'0'),28,68)
      g.fillStyle=on?'#a96416':'#3c6c94';g.fillRect(96,18,3,68)
    }
    g.fillStyle=on?'#170b02':'#ffffff'
    if(compact){
      g.font='700 62px Oxanium, "Barlow Condensed", sans-serif';g.textAlign='center'
      g.fillText(name.toUpperCase(),262,74,460)
      g.textAlign='left'
    }else{
      g.font='700 48px Oxanium, "Barlow Condensed", sans-serif'
      g.fillText(name.toUpperCase(),116,69,374)
    }
    map.needsUpdate=true
  }
  mesh.position.set(0,.09,1.04)
  return mesh
}
// A rough, panelled deck. Reflections only refresh when the camera or platforms
// move and a few times per second while idle. The close-up never sees the deck.
function deck(){
  const hw=detectDeviceProfile()
  const skipMirror=hw.tier==='low'||hw.isMobile
  if(skipMirror){
    // Low-end / mobile: crisp metallic dark deck without expensive 2x full-scene Reflector pass!
    const m=new T.Mesh(new T.PlaneGeometry(46,37),new T.MeshStandardMaterial({color:0x0c1624,metalness:.68,roughness:.38}))
    m.rotation.x=-PI/2;m.position.set(0,-.348,0)
    m.tick=(_t,_m,visible)=>{m.visible=visible}
    return m
  }
  const refW=hw.tier==='high'?1536:1024
  const refH=hw.tier==='high'?864:576
  const refSamples=hw.tier==='high'?4:2
  const floor=new Reflector(new T.PlaneGeometry(46,37),{textureWidth:refW,textureHeight:refH,multisample:refSamples,clipBias:.001})
  floor.rotation.x=-PI/2
  floor.position.set(0,-.348,0)
  floor.material.vertexShader='varying vec2 tile;\n'+floor.material.vertexShader.replace('vUv =','tile=position.xy; vUv =')
  floor.material.fragmentShader=`varying vec2 tile;
    varying vec4 vUv;
    uniform sampler2D tDiffuse;
    float hash(vec2 p){return fract(sin(dot(p,vec2(57.981,20.981)))*1042.3);}
    void main(){
      vec2 p=tile*vec2(.65,.47);
      vec2 panel=abs(fract(p+.5)-.5);
      float seam=smoothstep(.488,.498,max(panel.x,panel.y));
      float n=hash(floor(tile*vec2(860.,90.)));
      vec2 src=vUv.xy/vUv.w+vec2(.001,.005)*(n-.5);
      vec3 mirror=vec3(0.);
      for(int i=-2;i<=2;i++){
        mirror+=min(vec3(2.),texture2D(tDiffuse,src+vec2(.0006,.0029)*float(i)).rgb)*.2;
      }
      vec3 paint=vec3(.018,.029,.045)*(.84+.16*hash(floor(p+.5))+.16*n);
      gl_FragColor=vec4((paint+mirror*(.13+.055*n))*(1.-seam*.82),1.);
    }`
  const draw=floor.onBeforeRender
  let dirty=true,stamp=0,last=-1
  floor.onBeforeRender=function(...args){
    // Throttle mirror redraws to at most ~4 Hz so Hangar entry/exit transitions NEVER double-render every frame!
    if((dirty&&stamp-last>.22)||stamp-last>.35){draw.apply(this,args);last=stamp;dirty=false}
  }
  floor.tick=(time,motion,visible)=>{dirty=dirty||motion;stamp=time;floor.visible=visible}
  return floor
}

// Softbox and ceiling strip reflections in the hangar. Generate radiance
// once in linear colour. The environment is prefiltered by Three at load.
export function hangarLights(){
  const w=256,h=128,data=new Float32Array(w*h*4)
  const strip=(x,y,z,halfWidth,halfHeight,power,r,g,b)=>{
    const normal=vec(x,y,z).normalize()
    const right=vec(normal.z,0,-normal.x).normalize()
    return {normal,right,up:normal.clone().cross(right),halfWidth,halfHeight,power,r,g,b}
  }
  const sources=[
    strip(-.74,.44,.88,.196,.45,8.1,1,.80,.62),
    strip(-1,-.03,.22,.11,.73,2.7,1,.51,.24),
    strip(-.63,1,-.45,.31,.16,10.6,.68,.83,1),
    strip(.75,.35,.32,.115,.61,4.6,.7,.87,1),
    strip(1,.2,-.68,.17,.61,7.3,.74,.91,1),
    strip(-.85,.25,-.67,.15,.59,8.2,.71,.87,1),
    strip(.02,1,.11,1.08,.105,9.8,.74,.88,1),
    strip(-.19,.13,1,.62,.045,2.4,.78,.96,1),
    strip(.22,-.65,.91,.72,.045,1.7,.58,.7,1)
  ]
  const dir=vec()
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const u=((i+.5)/w-.5)*TAU,v=((j+.5)/h-.5)*PI
    dir.set(Math.cos(v)*Math.cos(u),Math.sin(v),Math.sin(u)*Math.cos(v))
    let l=.045+.037*(dir.y+1)
    let r=l*.78,g=l*.87,b=l*1.25
    for(const s of sources){
      const f=dir.dot(s.normal)
      if(f<=0)continue
      const x=Math.abs(dir.dot(s.right)/f),y=Math.abs(dir.dot(s.up)/f)
      const k=(1-smoothstep(x,s.halfWidth*.91,s.halfWidth*1.09))*(1-smoothstep(y,s.halfHeight*.93,s.halfHeight*1.07))*s.power
      r+=k*s.r;g+=k*s.g;b+=k*s.b
    }
    const p=(j*w+i)*4
    data[p]=r;data[p+1]=g;data[p+2]=b;data[p+3]=1
  }
  const hdr=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
  hdr.mapping=T.EquirectangularReflectionMapping;hdr.needsUpdate=true
  return hdr
}

export function hangar(world,hero,suits){
  const hall=new T.Scene(),rail=new T.Group(),n=suits.length
  hall.background=new T.Color(0x0b121d)
  hall.fog=new T.FogExp2(0x233d57,.048)
  hall.environment=world.userData.hangarLight||hangarLights()
  hall.environmentIntensity=.82
  hall.add(rail)
  const standard=(color,metalness=.7,roughness=.38)=>new T.MeshStandardMaterial({color,metalness,roughness})
  const lamp=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b)})
  const black=standard(0x0b1118,.5),gun=standard(0x303b49),alloy=standard(0x606f82),tile=standard(0x1a2331,.35),bronze=standard(0xbc5623,.52)
  const light=lamp(3,4.2,5.6),hot=lamp(5,1.08,.14),cold=lamp(.17,.34,.52),steel=lamp(.028,.052,.082)
  const {box,drum,ring,add,bake}=workshop()
  const floor=deck()
  rail.add(floor)
  // The recessed service wall has a deep middle aisle, catwalks and
  // overhead rails. Dark stanchions separate each set of soft lights.
  box(black,0,10,-12,40,22,.4)
  box(black,0,19.65,-1,42,.35,22)
  for(let i=-12;i<=12;i++){
    const x=i*1.48
    box(tile,x,9.34,-11.2,1.43,20.1,.79)
    box(black,x,9.34,-10.65,1.26,20.1,.32)
    box(gun,x,2.4,-10.45,1.19,5.1,.21)
    box(black,x,2.6,-10.32,.93,4.28,.13)
    for(let k=0;k<8;k++)box(tile,x,1.2+.22*k,-10.21,.78,.197,.16)
    box(alloy,x-.66,4,-10.17,.063,10,.38)
    box(steel,x,6.65,-10.38,.995,2.32,.19)
    for(let k=0;k<4;k++)box(gun,x,5.64+k*.54,-10.23,1,.057,.12)
    box(i%3?cold:light,x+.57,3.76,-10.24,.021,1.84,.045)
    box(i%3?steel:hot,x,4.53,-10.05,.48,.032,.06)
    box(gun,x,19.15,-2,.35,.47,17)
    box(cold,x,12.64,-10.31,.03,7.96,.12)
    if(i%2===0)box(cold,x,18.89,-3,.108,.073,13)
    if(i%3===0){
      box(black,x+.73,4.4,-9.6,.38,10,.9)
      box(gun,x+.73,4.4,-9.13,.25,10,.1)
      box(cold,x+.73,4.7,-9.06,.023,7,.035)
      box(light,x+.73,6.81,-9.04,.04,.68,.028)
    }
    box(gun,x,5.43,-8.81,.049,.85,.047)
  }
  for(const height of [.33,5,8.35]){
    box(gun,0,height,-9.45,40,.28,1.8)
    box(black,0,height,-8.48,40,.16,.17)
    box(height===5?cold:steel,0,height-.051,-8.38,40,.022,.03)
  }
  for(let i=0;i<3;i++)box(alloy,0,5.34+i*.243,-8.82,40,.025,.022)
  for(const s of [-1,1]){
    for(let i=0;i<8;i++){
      const x=s*(.38+i*.63)
      box(tile,x,3.33,-7.78,.57,7.36,.21)
      box(gun,x-.23*s,3.35,-7.59,.073,7.5,.18)
      if(i===1||i===5)box(cold,x,2.88,-7.63,.023,4.94,.04)
      if(i===2||i===7)box(hot,x,4.17,-7.62,.038,.52,.06)
    }
    box(black,3.69*s,3,-7.38,.33,7.63,.33)
    box(light,3.61*s,3.13,-7.16,.031,5.2,.03)
    for(let j=0;j<20;j++)box(j%5===0?bronze:gun,3.78*s,.13+j*.25,-7.14,.097,.199,.04)
    box(black,6.2*s,5.9,-6.8,.58,9,.79,0,.47*s)
    box(gun,6.2*s,5.9,-6.31,.43,9,.22,0,.47*s)
    box(cold,6.09*s,5.85,-6.18,.023,8.83,.05,0,.47*s)
    for(let j=0;j<4;j++){
      const x=s*(1.9+j*2.35)
      box(black,x,-.336,-1,.21,.019,13)
      box(j===0?hot:cold,x,-.321,-1,.018,.01,12.85)
      box(alloy,x+s*.101,-.323,-1,.013,.011,12.95)
    }
  }
  rail.add(bake())
  // Common hardware for each service cradle.
  drum(black,-.194,.875,.3)
  drum(tile,-.059,.827,.103)
  drum(gun,-.028,.585,.052)
  ring(alloy,-.008,.804,.009)
  ring(cold,-.004,.755,.006)
  ring(cold,-.178,.875,.012)
  for(let i=0;i<36;i++){
    const a=TAU*i/36
    box(i%3===0?light:alloy,.702*Math.sin(a),-.004,.702*Math.cos(a),.017,.008,i%3?.037:.067,a)
  }
  for(const s of [-1,1]){
    box(black,.69*s,1.08,-.459,.137,2.4,.15)
    box(alloy,.687*s,1.21,-.37,.069,2.28,.034)
    box(light,.68*s,1.19,-.348,.023,1.97,.016)
    box(gun,.714*s,.245,-.373,.142,.602,.16)
    box(gun,.714*s,2.16,-.394,.133,.244,.16)
    box(hot,.69*s,.524,-.284,.073,.02,.025)
    box(gun,.539*s,2.364,-.431,.115,.396,.13,0,s*.899)
    box(steel,.42*s,1.03,-.795,.051,2,.032)
  }
  box(black,0,1.05,-.804,1.02,2.34,.097)
  box(tile,0,1.152,-.722,.703,2.38,.074)
  box(gun,0,2.48,-.398,.838,.109,.281)
  box(cold,0,2.436,-.249,.728,.023,.049)
  const base=bake()
  // Light cones are local dust scatter, layered between the pilot and his
  // neighbours. Each bay has one instanced decal beneath its boots.
  const wash=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;void main(){v=uv;
      vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader:`varying vec2 v;void main(){
      vec2 p=v-.5;
      float radial=max(0.,1.-length(p*vec2(2.35,2.)));
      float cols=pow(max(0.,1.-abs(abs(p.x)-.326)*12.),4.)*max(0.,1.-p.y*p.y*4.);
      gl_FragColor=vec4(.25,.58,1.,.142*cols+.29*radial*radial);
    }`})
  const halo=new T.Mesh(new T.PlaneGeometry(2.12,2.82),wash)
  halo.position.set(0,1.21,-.27);base.add(halo)
  const shadow=new T.Mesh(new T.PlaneGeometry(1.37,1.07),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv;
      vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader:`varying vec2 v;void main(){gl_FragColor=vec4(0.,0.,0.,.94*(1.-smoothstep(.085,.49,length(v-.5))));}`
  }))
  shadow.rotation.x=-PI/2;shadow.position.y=.003;base.add(shadow)
  ring(hot,-.066,.843,.011)
  ring(hot,-.002,.644,.006)
  for(const s of [-1,1]){
    box(bronze,s*.741,1.24,-.361,.042,2,.032)
    box(hot,s*.715,1.19,-.331,.035,1.97,.018)
  }
  const active=bake()
  // Two stacked wings and one front row unfold into five shelves on
  // a narrow screen. Each shelf uses the same rail geometry.
  box(black,0,-.268,-.18,1,.166,1.3)
  box(gun,0,-.266,.486,1,.139,.058)
  box(steel,0,-.195,.524,1,.018,.036)
  const truss=bake()
  const balconies=Array.from({length:5},()=>truss.clone())
  for(const b of balconies)b.visible=false
  const stands=[],pilots=statues(hero,suits),plate=new T.PlaneGeometry(1.37,.278)
  const cases=new T.Group()
  cases.add(...balconies)
  hall.add(cases)

  // ---- Iron Man Malibu Workshop & Hall of Armor ----
  const labRoom=new T.Group()
  labRoom.name='HallOfArmorCircularRoom'
  cases.add(labRoom)

  // Procedural Stark Workshop ribbed titanium wall texture (zero external downloads, crisp architectural detail)
  function workshopWallTex(){
    const c=document.createElement('canvas');c.width=512;c.height=512
    const g=c.getContext('2d')
    g.fillStyle='#161d28';g.fillRect(0,0,512,512)
    for(let x=0;x<512;x+=64){
      const grad=g.createLinearGradient(x,0,x+64,0)
      grad.addColorStop(0,'#0e141d');grad.addColorStop(.15,'#232d3d');grad.addColorStop(.5,'#1a2230');grad.addColorStop(.85,'#232d3d');grad.addColorStop(1,'#0e141d')
      g.fillStyle=grad;g.fillRect(x,0,64,512)
      g.fillStyle='rgba(120,210,255,0.08)';g.fillRect(x+30,0,4,512)
    }
    for(let y=0;y<512;y+=128){
      g.fillStyle='rgba(8,12,18,0.65)';g.fillRect(0,y,512,4)
      g.fillStyle='rgba(255,180,100,0.10)';g.fillRect(0,y+4,512,2)
    }
    const tx=new T.CanvasTexture(c);tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.repeat.set(6,2);tx.colorSpace=T.SRGBColorSpace
    return tx
  }

  const wallMat=new T.MeshStandardMaterial({map:workshopWallTex(),color:0xc8d6e8,metalness:.72,roughness:.36,side:T.BackSide})
  const ceilMat=new T.MeshStandardMaterial({color:0x101620,metalness:.75,roughness:.45})
  const platformMat=new T.MeshStandardMaterial({color:0x222d3d,metalness:.88,roughness:.24})
  const trimSteelMat=new T.MeshStandardMaterial({color:0x526074,metalness:.86,roughness:.28})
  const warmAccentMat=new T.MeshBasicMaterial({color:0xffb86b,toneMapped:false})
  const segGlowMat=new T.MeshBasicMaterial({color:0x78e8ff,toneMapped:false})

  const wallCyl=new T.Mesh(new T.CylinderGeometry(10.5,10.5,8.0,48,1,true),wallMat)
  wallCyl.position.y=3.7
  labRoom.add(wallCyl)
  const ceilDisc=new T.Mesh(new T.CircleGeometry(10.5,48).rotateX(PI/2),ceilMat)
  ceilDisc.position.y=7.6
  labRoom.add(ceilDisc)
  const labFloorMat=new T.MeshStandardMaterial({color:0x141c28,metalness:.82,roughness:.28})
  const labFloor=new T.Mesh(new T.CircleGeometry(10.5,48).rotateX(-PI/2),labFloorMat)
  labFloor.position.y=-.002
  labRoom.add(labFloor)

  // Overhead Stark Workshop structural ring & warm/cool studio cove lighting
  const ceilRing=new T.Mesh(new T.TorusGeometry(5.6,.12,10,64).rotateX(PI/2),trimSteelMat)
  ceilRing.position.y=4.4
  labRoom.add(ceilRing)
  const ceilGlow=new T.Mesh(new T.TorusGeometry(5.48,.025,8,64).rotateX(PI/2),segGlowMat)
  ceilGlow.position.y=4.32
  labRoom.add(ceilGlow)

  // Recessed Stark Workshop architectural ribs & warm tungsten wall sconces around the perimeter
  for(let k=-5;k<=5;k++){
    const a=k*(PI*.105)
    const rx=Math.sin(a)*6.8,rz=-Math.cos(a)*6.8
    const rib=new T.Mesh(new T.BoxGeometry(.26,5.2,.32),trimSteelMat)
    rib.position.set(rx,2.5,rz);rib.rotation.y=-a
    const sconce=new T.Mesh(new T.BoxGeometry(.05,1.6,.06),warmAccentMat)
    sconce.position.set(rx-Math.sin(a)*.17,2.4,rz+Math.cos(a)*.17);sconce.rotation.y=-a
    labRoom.add(rib,sconce)
  }

  // Center Tony Stark illuminated platform (x = 0, slightly forward so suits & nameplates stay clear above/behind)
  const TONY_X=0,TONY_Z=1.55
  const centerPlat=new T.Mesh(new T.CylinderGeometry(1.24,1.44,.14,36),platformMat)
  centerPlat.position.set(TONY_X,.07,TONY_Z)
  labRoom.add(centerPlat)
  const centerInnerRing=new T.Mesh(new T.TorusGeometry(1.04,.024,8,48).rotateX(PI/2),segGlowMat)
  centerInnerRing.position.set(TONY_X,.145,TONY_Z)
  labRoom.add(centerInnerRing)
  for(let k=0;k<12;k++){
    const a=(k/12)*TAU
    const seg=new T.Mesh(new T.BoxGeometry(.28,.02,.14),segGlowMat)
    seg.position.set(TONY_X+Math.sin(a)*1.14,.148,TONY_Z+Math.cos(a)*1.14)
    seg.rotation.y=a
    labRoom.add(seg)
  }

  // Large illuminated "TONY STARK" architectural wall sign on the back wall
  const signCanvas=document.createElement('canvas');signCanvas.width=2048;signCanvas.height=384
  const sg=signCanvas.getContext('2d')
  sg.fillStyle='rgba(10, 18, 30, 0.88)';sg.fillRect(0,0,2048,384)
  sg.strokeStyle='rgba(120, 232, 255, 0.65)';sg.lineWidth=6;sg.strokeRect(8,8,2032,368)
  sg.fillStyle='rgba(255, 184, 96, 0.9)';sg.fillRect(48,44,1952,6);sg.fillRect(48,334,1952,6)
  sg.textAlign='center';sg.textBaseline='middle'
  sg.shadowColor='rgba(100, 225, 255, 0.75)';sg.shadowBlur=22
  sg.fillStyle='#eef9ff'
  sg.font='700 176px Oxanium, "Barlow Condensed", sans-serif'
  sg.fillText('TONY STARK',1024,174)
  sg.shadowBlur=0
  sg.fillStyle='#78e8ff'
  sg.font='600 46px Oxanium, "Barlow Condensed", sans-serif'
  sg.fillText('STARK INDUSTRIES  ·  HALL OF ARMOR',1024,292)
  const signTex=new T.CanvasTexture(signCanvas);signTex.colorSpace=T.SRGBColorSpace;signTex.anisotropy=8
  const signMesh=new T.Mesh(new T.PlaneGeometry(5.6,1.05),new T.MeshBasicMaterial({map:signTex,transparent:true,fog:false}))
  signMesh.position.set(0,3.88,-6.35)
  labRoom.add(signMesh)

  // Dedicated studio fill & warm workshop rim lighting (balanced so Tony's face is NEVER blown out)
  const studioHemi=new T.HemisphereLight(0xe4f1ff,0x3b2c20,1.05)
  const bayFill=new T.PointLight(0xd8eeff,3.0,15)
  bayFill.position.set(0,3.2,-1.6)
  const warmBounce=new T.PointLight(0xffaa55,2.0,12)
  warmBounce.position.set(3.2,2.1,1.2)
  const centerLight=new T.PointLight(0x8beeff,1.1,6.5)
  centerLight.position.set(TONY_X,1.05,TONY_Z+.35)
  labRoom.add(studioHemi,bayFill,warmBounce,centerLight)

  // Central Tony Stark character standing upright cleanly in the center of the workshop
  const tonyHolder=new T.Group()
  tonyHolder.name='HangarTonyCenter'
  tonyHolder.position.set(TONY_X,.15,TONY_Z)
  tonyHolder.rotation.y=0
  labRoom.add(tonyHolder)
  let tonyAvatar=null,tonyBones=null,tonyRest=null,tonyHangarMixer=null,tonyArcMat=null,tonyArcHalo=null,tonyArcHit=null,tonyArcGrp=null,tonyArcModelMounted=false,tonyArcEmits=[],tonyArcPulse=0
  function attachHangarArcModel(){
    if(tonyArcModelMounted||!tonyArcGrp)return
    const tpl=getArcReactorTemplate()
    if(!tpl){loadSuitAsset('arcReactor');return}
    const m=tpl.clone(true)
    m.name='HangarSuppliedArcReactor3D'
    m.position.set(0,0,-.008)
    tonyArcEmits=[]
    m.traverse(o=>{if(o.isMesh)for(const mt of [].concat(o.material||[]))if(mt?.userData?.isArcEmit)tonyArcEmits.push(mt)})
    for(const ch of tonyArcGrp.children)if(ch.userData?.arcFallback)ch.visible=false
    tonyArcGrp.add(m)
    tonyArcModelMounted=true
  }
  function mountHangarArcReactor(){
    if(tonyArcHit){attachHangarArcModel();return}
    if(!tonyBones)return
    const chest=tonyBones.Spine2||tonyBones.Spine1||tonyBones.Hips
    if(!chest)return
    const grp=new T.Group()
    grp.name='HangarChestArcReactor'
    grp.position.set(0,.03,.132)
    tonyArcGrp=grp
    const bezel=new T.Mesh(
      new T.TorusGeometry(.048,.008,10,28),
      new T.MeshStandardMaterial({color:0x3b4858,metalness:.9,roughness:.25})
    )
    bezel.userData.arcFallback=true
    tonyArcMat=new T.MeshStandardMaterial({
      color:0xd8faff,emissive:new T.Color(0x5aefff),emissiveIntensity:2.3,roughness:.15,metalness:.2,toneMapped:false
    })
    const core=new T.Mesh(new T.CylinderGeometry(.042,.042,.014,24).rotateX(PI/2),tonyArcMat)
    core.userData.arcFallback=true
    tonyArcHalo=new T.Mesh(
      new T.RingGeometry(.042,.088,28),
      new T.MeshBasicMaterial({color:0x5aefff,transparent:true,opacity:.26,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
    )
    tonyArcHalo.position.z=.012
    tonyArcHit=new T.Mesh(new T.SphereGeometry(.22,10,10),new T.MeshBasicMaterial({visible:false}))
    tonyArcHit.name='HangarArcReactorHitTarget'
    grp.add(bezel,core,tonyArcHalo,tonyArcHit)
    chest.add(grp)
    attachHangarArcModel()
  }
  function ensureTonyCenter(){
    if(tonyAvatar){mountHangarArcReactor();return}
    const tpl=getTonyTemplate()
    if(!tpl){loadSuitAsset('tony');return}
    tonyAvatar=cloneSkinned(tpl)
    tonyAvatar.name='TonyStarkHangarCenter'
    // Calibrated rest pose for tony-stark.glb: arms hang naturally alongside hips (zero forward extension!)
    const qL=new T.Quaternion().setFromEuler(new T.Euler(0.16,0,0.46,'YXZ'))
    const qR=new T.Quaternion().setFromEuler(new T.Euler(0.16,0,-0.46,'YXZ'))
    const qFore=new T.Quaternion().setFromEuler(new T.Euler(0.12,0,0,'YXZ'))
    tonyBones={};tonyRest={}
    tonyAvatar.traverse(o=>{
      if(/StarkWristDevice|WristHoloScreen/i.test(o.name))o.visible=false
      if(o.isBone){
        if(o.name==='LeftArm')o.quaternion.multiply(qL)
        if(o.name==='RightArm')o.quaternion.multiply(qR)
        if(o.name==='LeftForeArm'||o.name==='RightForeArm')o.quaternion.multiply(qFore)
        tonyBones[o.name]=o
        tonyRest[o.name]=o.quaternion.clone()
      }
    })
    mountHangarArcReactor()
    const hipsRest=tonyBones.Hips?tonyBones.Hips.position.clone():new T.Vector3(0,1,0)
    const hangarClips=buildTonyAnimationClips(hipsRest)
    tonyHangarMixer=new T.AnimationMixer(tonyAvatar)
    const idleAct=tonyHangarMixer.clipAction(hangarClips.idle)
    idleAct.setLoop(T.LoopRepeat,Infinity)
    idleAct.play()
    tonyHolder.add(tonyAvatar)
    tonyAvatar.updateMatrixWorld(true)
  }

  // Reusable Real-GLB Suit-Up & Removal Animation around central Tony Stark (ZERO placeholder cubes!)
  const equipFx=new T.Group()
  equipFx.name='HangarEquipFX'
  equipFx.position.set(TONY_X,.15,TONY_Z)
  labRoom.add(equipFx)
  const assemblyCache=new Map()
  let activeAssembly=null,activeOriginOffset=new T.Vector3()
  let equipAnim=0,equipDur=1.65,equipOnDone=null
  let hangarArmorState='unarmored' // 'unarmored' | 'equipping' | 'equipped' | 'removing'
  let equippedPodIdx=-1
  const qTapA=new T.Quaternion(),qTapB=new T.Quaternion(),eTap=new T.Euler()

  function applyTonyArcTap(tapAmount){
    if(!tonyBones||!tonyRest)return
    for(const k of ['LeftArm','LeftForeArm','RightArm','RightForeArm']){
      if(tonyBones[k]&&tonyRest[k])tonyBones[k].quaternion.copy(tonyRest[k])
    }
    if(tapAmount<=0.001)return
    // Right hand reaches smoothly across to tap the glowing Arc Reactor in the center of Tony's chest
    if(tonyBones.RightArm&&tonyRest.RightArm){
      qTapB.setFromEuler(eTap.set(0.85*tapAmount,-0.52*tapAmount,0.34*tapAmount,'YXZ'))
      tonyBones.RightArm.quaternion.copy(tonyRest.RightArm).multiply(qTapB)
    }
    if(tonyBones.RightForeArm&&tonyRest.RightForeArm){
      qTapB.setFromEuler(eTap.set(1.12*tapAmount,-0.35*tapAmount,-0.22*tapAmount,'YXZ'))
      tonyBones.RightForeArm.quaternion.copy(tonyRest.RightForeArm).multiply(qTapB)
    }
  }

  function getOrBuildAssembly(podIdx){
    const slot=suits[podIdx]?.slot
    if(assemblyCache.has(slot))return assemblyCache.get(slot)
    // Use the dedicated 32-part War Machine assembly system when available!
    const wmParts=slot===34?getWarMachinePartsTemplate():null
    const podPilot=stands[podIdx]?.pilot
    const src=wmParts||((podPilot&&podPilot.children.length>0)?podPilot:(slot>=27?hero.mark85?.statue?.(slot):null))
    if(!src)return null
    const rig=wmParts
      ?buildWarMachineAssemblyRig(wmParts,{glowColor:suits[podIdx]?.color??0xff3b30})
      :buildSuitAssemblyRig(src,{glowColor:suits[podIdx]?.color??0x7ef4ff})
    if(slot===28&&src!==podPilot)rig.group.scale.setScalar(.86)
    equipFx.add(rig.group)
    assemblyCache.set(slot,rig)
    return rig
  }

  function restoreEquippedPod(){
    equipRequestId++
    equipAnim=0
    equipOnDone=null
    centerLight.intensity=1.1
    if(equippedPodIdx>=0&&stands[equippedPodIdx]){
      stands[equippedPodIdx].pilot.visible=true
    }
    if(activeAssembly)activeAssembly.group.visible=false
    if(tonyAvatar)tonyAvatar.visible=true
    equippedPodIdx=-1
    hangarArmorState='unarmored'
  }

  const SUIT_TPL_BY_SLOT={27:'mark85',28:'hulkbuster',29:'mark7',31:'mark85',33:'mark1',34:'warmachineParts'}
  let equipRequestId=0
  function triggerHangarEquip(podIdx,onDone=null){
    if(!cases.visible||!stands[podIdx]){onDone?.();return}
    // If this exact suit is already equipped on Tony and EQUIP SUIT was clicked, finish cleanly
    if(hangarArmorState==='equipped'&&equippedPodIdx===podIdx&&onDone){
      onDone();return
    }
    if(equippedPodIdx>=0&&stands[equippedPodIdx]){
      stands[equippedPodIdx].pilot.visible=true
    }
    if(activeAssembly)activeAssembly.group.visible=false
    const reqId=++equipRequestId
    const slot=suits[podIdx]?.slot
    const tplKey=SUIT_TPL_BY_SLOT[slot]
    let rig=getOrBuildAssembly(podIdx)
    if((!rig||!rig.parts.length||(slot===34&&!getWarMachinePartsTemplate()))&&tplKey){
      // Prioritize loading ONLY the requested suit immediately, then begin animation
      loadSuitAsset(tplKey).then(()=>{
        if(reqId!==equipRequestId||!cases.visible)return
        if(slot===34)assemblyCache.delete(34)
        const built=hero.mark85?.statue?.(slot)
        if(built&&stands[podIdx]?.pilot&&stands[podIdx].pilot.children.length===0){
          if(slot===28)built.scale.setScalar(.78)
          stands[podIdx].pilot.add(built)
          delete stands[podIdx].pilot.userData.lazySuit
        }
        const retryRig=getOrBuildAssembly(podIdx)
        if(!retryRig||!retryRig.parts.length){onDone?.();return}
        beginEquipAnim(podIdx,retryRig,onDone)
      }).catch(()=>{if(reqId===equipRequestId)onDone?.()})
      return
    }
    if(!rig||!rig.parts.length){onDone?.();return}
    beginEquipAnim(podIdx,rig,onDone)
  }
  function beginEquipAnim(podIdx,rig,onDone){
    activeAssembly=rig
    equippedPodIdx=podIdx
    const podPos=stands[podIdx].stand.position
    activeOriginOffset.set(podPos.x-TONY_X,podPos.y-(labRoom.position.y+.15),podPos.z-TONY_Z)
    centerLight.color.setHex(suits[podIdx]?.color??0x6ef2ff)
    equipAnim=0
    equipDur=suits[podIdx]?.slot===34?5.20:1.65
    hangarArmorState='equipping'
    equipOnDone=onDone
    if(tonyAvatar)tonyAvatar.visible=true
    activeAssembly.group.visible=false
  }

  function toggleHangarArmor(){
    if(!cases.visible)return false
    if(hangarArmorState==='equipping'||hangarArmorState==='removing')return false
    if(hangarArmorState==='equipped'&&activeAssembly&&equippedPodIdx>=0){
      hangarArmorState='removing'
      equipAnim=0
      equipDur=1.50
      equipOnDone=null
      if(tonyAvatar)tonyAvatar.visible=true
      return true
    }
    triggerHangarEquip(chosen,null)
    return true
  }
  // Cradles use the same metal, cutouts, contact shadows and light wash.
  // Batch by finish and update transforms only during rack travel or resize.
  const instance=(g,m)=>{
    const mesh=new T.InstancedMesh(g,m,n)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    cases.add(mesh)
    return mesh
  }
  const cradles=base.children.map(m=>{
    m.updateMatrix()
    return instance(m.geometry.clone().applyMatrix4(m.matrix),m.material)
  })
  const post=instance(new T.BoxGeometry(.172,1,.341),gun)
  const pose=new T.Matrix4(),scaleRack=new T.Matrix4().makeScale(1,.922,1)
  active.scale.y=.922
  const SUIT_NAME_BY_SLOT={
    0:'Titan',
    27:'Mark 85',
    28:'Hulkbuster',
    29:'Mark 46',
    31:'Mark 85 Stormbreaker',
    33:'Mark 1',
    34:'War Machine'
  }
  for(let i=0;i<n;i++){
    const stand=new T.Group(),rack=new T.Group()
    const slotId=suits[i].slot
    const displayName=SUIT_NAME_BY_SLOT[slotId]||suits[i].title
    const badge=plaque(i,displayName,suits[i].color,plate)
    stand.add(rack,pilots[i],badge)
    cases.add(stand)
    pilots[i].position.y=.006
    stands.push({stand,pilot:pilots[i],rack,badge,slot:slotId,name:displayName})
  }
  const station=makePodium(hall,suits,{box,ring,drum,add,bake},
    {black,gun,tile,alloy,light,cold},shadow)
  const key=new T.DirectionalLight(0xfff4ea,3.88)
  key.position.set(-3.64,2.94,2.44)
  const edge=new T.DirectionalLight(0xbdddff,7.3)
  edge.position.set(1.3,1.65,-2.31)
  const rim=new T.PointLight(0xff8448,5.4,3.7)
  rim.position.set(-1.6,1.36,-1.1)
  const under=new T.PointLight(0x69caff,1.05,1.9)
  under.position.set(.03,.27,.39)
  hall.add(key,edge,rim,under,new T.HemisphereLight(0xd5e9ff,0xa9d6ff,.51))
  const dots=new T.BufferGeometry(),pts=[]
  for(let j=0;j<990;j++)pts.push(Math.random()*17-8.5,Math.random()*9-.7,Math.random()*10-8)
  dots.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  const sparks=new T.Points(dots,new T.PointsMaterial({color:0xb6d2fb,size:.008,transparent:true,opacity:.43,depthWrite:false}))
  rail.add(sparks)
  let chosen=0,expanded=false,pull=0,priorZoom=0,oldWidth=0,oldHeight=0
  const screenPoint=vec(),pointer=new T.Vector2(),ray=new T.Raycaster(),destination=vec()
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  function select(index,init=false){
    index=(index+n)%n
    if(index===chosen&&!init)return
    stands[chosen].badge.paint(false,innerWidth<880)
    chosen=index
    stands[chosen].badge.paint(true,innerWidth<880)
    station.select(index,init)
    stands[chosen].rack.add(active)
    if(!init&&expanded&&hangarArmorState==='equipped')triggerHangarEquip(index)
  }
  select(0,true)
  const hwHangar=detectDeviceProfile()
  const isMobHangar=hwHangar.isMobile
  let bgQueueStarted=false
  let loadedSuitCount=0,failedSuits=[]
  function startProgressiveSuitQueue(){
    if(bgQueueStarted)return
    bgQueueStarted=true
    const keys=['tony','mark85','mark7','mark1','warmachine','warmachineParts','hulkbuster','stormbreaker']
    let k=0
    const batch=isMobHangar?2:3
    const gap=isMobHangar?180:40
    function stepNext(){
      if(k>=keys.length)return
      // Pause background loading only during active suit-up/removal animation or gameplay
      if(!expanded||hangarArmorState==='equipping'||hangarArmorState==='removing'){
        setTimeout(stepNext,250)
        return
      }
      const slice=keys.slice(k,k+batch)
      k+=batch
      Promise.all(slice.map(id=>loadSuitAsset(id).then(r=>{if(r)loadedSuitCount++;else failedSuits.push(id);return r}).catch(()=>{failedSuits.push(id);return null}))).finally(()=>setTimeout(stepNext,gap))
    }
    setTimeout(stepNext,40)
  }
  function ensureCustomStatues(){
    ensureTonyCenter()
    const curSlot=suits[chosen]?.slot
    if(SUIT_TPL_BY_SLOT[curSlot])loadSuitAsset(SUIT_TPL_BY_SLOT[curSlot])
    if(curSlot===31)loadSuitAsset('stormbreaker')
    startProgressiveSuitQueue()
    // Mount at most 1 ready statue per frame so ALL 7 suits appear without freezing!
    for(let i=0;i<stands.length;i++){
      const s=stands[i]
      if(!s)continue
      const idx=s.pilot.userData?.lazySuit
      if(idx!==undefined){
        const built=hero.mark85?.statue?.(idx)
        if(built){
          if(idx===28)built.scale.setScalar(.78)
          built.traverse(o=>{
            if(!o.isMesh)return
            for(const m of [].concat(o.material||[])){
              if(!m)continue
              if('envMapIntensity' in m)m.envMapIntensity=Math.max(m.envMapIntensity||1,1.25)
              for(const k of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap']){
                if(m[k])m[k].anisotropy=isMobHangar?2:(hwHangar.tier==='low'?2:8)
              }
            }
          })
          s.pilot.add(built)
          delete s.pilot.userData.lazySuit
          break
        }
      }
    }
  }
  function update(camera,t,close,dt=1/60){
    if(expanded||pull>0)ensureCustomStatues()
    const w=innerWidth,h=innerHeight,ratio=w/h,mobile=ratio<=.86,portrait=ratio<=1.075
    const layout=Math.abs(+expanded-pull)>0||w!==oldWidth||h!==oldHeight
    const motion=station.switching||layout||Math.abs(close-priorZoom)>.0005
    floor.tick(t,motion,close<.45)
    oldWidth=w;oldHeight=h;priorZoom=close
    pull=reduced?.matches?+expanded:clamp(pull+(expanded?1:-1)*dt/.20,0,1)
    const overview=smoothstep(pull,0,1)
    hall.fog.density=lerp(.036,.0035,overview)
    hall.environmentIntensity=1.08+.12*overview-.10*close*(1-overview)
    const zoom=close*(1-overview)
    key.position.set(-3.64,2.94-1.75*zoom,2.44+.56*zoom)
    key.intensity=lerp(3.88-1.14*zoom,3.15,overview)
    edge.intensity=lerp(7.3-1.85*zoom,5.15,overview)

    const narrowPad=!portrait&&ratio<1.65?(1.65-ratio)*2.1:0
    const widePad=!portrait&&ratio>1.85?(ratio-1.85)*.65:0
    const portraitPad=portrait?Math.max(0,(0.58-ratio)*9.5):0
    const yEye=portrait?2.85:2.14,zEye=portrait?(7.35+portraitPad):(5.98+narrowPad+widePad)
    const depression=portrait?.12:.125,shift=portrait?.02:.025
    const isHb=suits[chosen]?.slot===28
    const z=lerp((mobile?8.72:4.65)+(isHb?.95:0),(mobile?2.42:1.55)+(isHb?.65:0),zoom)
    camera.fov=lerp(34,portrait?49:(ratio>1.85?50:48),overview)
    camera.position.set(0,lerp(1.13+(isHb?.12:0)+.534*zoom,yEye,overview),lerp(z,zEye,overview))
    camera.rotation.set(-lerp(.002,depression,overview),0,0,'YXZ')
    const cx=mobile?0:-.12*(1-overview)
    const cy=lerp(mobile?.185:.045-.097*zoom,shift,overview)
    camera.setViewOffset(w,h,cx*w,cy*h,w,h)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const deckY=lerp(-.348,-.348,overview)
    rail.position.y=deckY+.348
    station.update(dt,overview,zoom,ratio,portrait,deckY,under,rim,hero)
    // Hide the single-suit showcase podium ring & hero during circular Hall of Armor overview so Tony stands cleanly on the glowing circular platform!
    if(station.root)station.root.visible=overview<.25
    rail.visible=overview<.25
    sparks.visible=overview<.25
    sparks.rotation.y=.026*t;sparks.position.y=.117*Math.sin(t*.51)
    cases.visible=overview>.018
    if(hero?.root)hero.root.visible=overview<.25
    if(!cases.visible)return

    // Animate Tony Stark subtle idle breathing/look & Hangar wrist-tap + stay-equipped suit-up/removal sequence
    labRoom.position.y=deckY
    const idleY=.008*Math.sin(t*2.1)
    const idleRot=.08*Math.sin(t*.65)
    if(tonyAvatar){
      tonyAvatar.position.y=idleY
      tonyAvatar.rotation.y=idleRot
    }
    tonyArcPulse=Math.max(0,tonyArcPulse-dt*2.4)
    if(hangarArmorState==='equipped'&&activeAssembly){
      // Equipped suit STAYS ON Tony Stark and follows his subtle breathing/idle movement!
      activeAssembly.group.visible=true
      activeAssembly.group.position.y=idleY
      activeAssembly.group.rotation.y=idleRot+PI
      if(tonyAvatar)tonyAvatar.visible=false
      applyTonyArcTap(0)
    }else if((hangarArmorState==='equipping'||hangarArmorState==='removing')&&activeAssembly){
      equipAnim+=dt
      const rawP=Math.min(1,equipAnim/equipDur)
      const isRemoving=hangarArmorState==='removing'
      // Phase 1 (0..0.26): Tony taps his Chest Arc Reactor + bright cyan flare
      const tapPhase=rawP<0.26?Math.sin((rawP/0.26)*PI):0
      applyTonyArcTap(tapPhase)
      const activeEmit=2.3+5.5*tapPhase
      if(tonyArcMat)tonyArcMat.emissiveIntensity=activeEmit
      for(const em of tonyArcEmits)em.emissiveIntensity=activeEmit
      if(tonyArcHalo){
        tonyArcHalo.visible=true
        tonyArcHalo.material.opacity=.35+.62*tapPhase
        tonyArcHalo.scale.setScalar(1+.95*tapPhase)
        tonyArcHalo.rotation.z=t*6
      }

      // Phase 2 (0.26..1.00): Tony opens arms while mechanical armor pieces fly from/to pod
      if(rawP>=0.26){
        const armP=Math.min(1,(rawP-0.26)/0.74)
        const tPose=Math.min(1,armP/.16)*Math.min(1,(1-armP)/.12)
        if(tonyBones?.LeftArm&&tonyRest?.LeftArm&&tPose>0.001){
          qTapA.setFromEuler(eTap.set(0,0,-0.45*tPose,'YXZ'))
          tonyBones.LeftArm.quaternion.copy(tonyRest.LeftArm).multiply(qTapA)
        }
        if(tonyBones?.RightArm&&tonyRest?.RightArm&&tPose>0.001){
          qTapB.setFromEuler(eTap.set(0,0,0.45*tPose,'YXZ'))
          tonyBones.RightArm.quaternion.copy(tonyRest.RightArm).multiply(qTapB)
        }
        if(!isRemoving&&equippedPodIdx>=0&&stands[equippedPodIdx]){
          stands[equippedPodIdx].pilot.visible=false
        }
        activeAssembly.group.position.y=idleY
        activeAssembly.group.rotation.y=activeAssembly.isWarMachine?idleRot:(idleRot+PI)
        activeAssembly.apply(armP,{originOffset:activeOriginOffset,reverse:isRemoving,stayEquipped:true})
        centerLight.intensity=1.25+3.5*Math.sin(armP*PI)
        if(!isRemoving&&tonyAvatar)tonyAvatar.visible=armP<0.78
      }else if(isRemoving){
        activeAssembly.group.visible=true
        activeAssembly.group.position.y=idleY
        activeAssembly.group.rotation.y=activeAssembly.isWarMachine?idleRot:(idleRot+PI)
      }

      if(rawP>=1){
        applyTonyArcTap(0)
        centerLight.intensity=1.25
        if(isRemoving){
          restoreEquippedPod()
        }else{
          hangarArmorState='equipped'
          activeAssembly.apply(1,{originOffset:activeOriginOffset,reverse:false,stayEquipped:true})
          if(tonyAvatar)tonyAvatar.visible=false
          const cb=equipOnDone;equipOnDone=null;cb?.()
        }
      }
    }else{
      if(tonyHangarMixer&&tonyAvatar?.visible)tonyHangarMixer.update(dt)
      else applyTonyArcTap(0)
      const idleEmit=2.0+.35*Math.sin(t*3.2)+4.2*tonyArcPulse
      if(tonyArcMat)tonyArcMat.emissiveIntensity=idleEmit
      for(const em of tonyArcEmits)em.emissiveIntensity=idleEmit
      if(tonyArcHalo){
        tonyArcHalo.visible=true
        tonyArcHalo.material.opacity=.30+.10*Math.sin(t*3.2)+.55*tonyArcPulse
        tonyArcHalo.scale.setScalar(1+.08*Math.sin(t*3.2)+.6*tonyArcPulse)
      }
    }

    if(!layout)return

    // Responsive Hall of Armor Layout:
    // - Desktop / Laptop / Mobile Landscape: Classic single-row circular semicircle around Tony Stark
    // - Mobile Portrait (narrow vertical screen): 2-tier curved Stark Armory Gallery (4 upper + 3 lower)
    //   so ALL 7 suits + nameplates + central Tony Stark fit 100% inside the viewport with zero clipping!
    const radius=5.15
    const arcSpan=PI*.86
    post.count=0
    for(let i=0;i<n;i++){
      const column=stands[i]
      let x,yPos,zPos,turn,podScale
      if(portrait&&n>4){
        const topCount=Math.ceil(n/2) // 4 upper slim suits (Titan, Mark 85, Mark 46, Stormbreaker)
        const botCount=n-topCount     // 3 lower heavy suits (Mark 1, War Machine, Hulkbuster)
        if(i<topCount){
          const col=i-(topCount-1)/2
          x=col*1.32
          zPos=-4.55+Math.abs(col)*.22
          yPos=deckY+4.05
          turn=-col*.14
          podScale=.78
        }else{
          const col=(i-topCount)-(botCount-1)/2
          x=col*1.82
          zPos=-4.15+Math.abs(col)*.28
          yPos=deckY+1.55
          turn=-col*.18
          podScale=.80
        }
      }else{
        const frac=n>1?(i/(n-1)-.5):0
        const ang=frac*arcSpan // -arcSpan/2 (left) .. +arcSpan/2 (right) in front of Tony (-Z)
        x=Math.sin(ang)*radius
        zPos=-Math.cos(ang)*radius
        yPos=deckY+.08
        turn=-ang // Face radially inward toward Tony Stark at (0,0,0)!
        podScale=.94
      }

      column.stand.position.set(x,yPos,zPos)
      column.stand.scale.setScalar(podScale)
      column.rack.rotation.y=turn
      column.pilot.rotation.y=turn+PI // Suit faces inward toward Tony Stark (chests & Arc Reactors visible!)
      column.badge.paint(i===chosen,w<760)
    const bScale=portrait?.92:.94
    column.badge.scale.set(bScale,bScale,1)
    column.badge.rotation.set(-.26,turn,0,'YXZ')
    column.badge.position.set(Math.sin(turn)*.98,.09,Math.cos(turn)*.98)

      column.stand.updateMatrix()
      column.rack.updateMatrix()
      pose.multiplyMatrices(column.stand.matrix,column.rack.matrix).multiply(scaleRack)
      for(const fixture of cradles)fixture.setMatrixAt(i,pose)
    }
    post.instanceMatrix.needsUpdate=true
    for(const fixture of cradles)fixture.instanceMatrix.needsUpdate=true
    cases.updateMatrixWorld(true)
  }
  function screen(i,camera){
    const p=screenPoint.set(0,1.02,0)
    if(cases.visible)p.applyMatrix4(stands[i].stand.matrixWorld)
    else p.y+=.597*priorZoom
    p.project(camera)
    return {x:(1+p.x)*innerWidth*.5,y:(1-p.y)*innerHeight*.5}
  }
  const pickBox=new T.Box3(),badges=stands.map(s=>s.badge),hits=[]
  function pick(clientX,clientY,camera){
    if(!cases.visible)return -1
    pointer.set(clientX/innerWidth*2-1,1-clientY/innerHeight*2)
    ray.setFromCamera(pointer,camera)
    // An angled view can put the edge of a visible nameplate inside the
    // generous hit box of a different suit below it. Test the actual
    // nameplate triangles before falling back to those touch targets.
    hits.length=0
    ray.intersectObjects(badges,false,hits)
    if(hits.length)return badges.indexOf(hits[0].object)
    let winner=-1,near=Infinity
    for(let i=0;i<n;i++){
      const {stand,badge}=stands[i]
      const p=stand.getWorldPosition(screenPoint)
      const scale=stand.scale.x
      const w=.85*scale
      pickBox.min.set(p.x-w,p.y-.29*scale,p.z-.47*scale)
      pickBox.max.set(p.x+w,p.y+2.36*scale,p.z+.48*scale)
      let hit=ray.ray.intersectBox(pickBox,destination)
      if(!hit){
        badge.getWorldPosition(screenPoint)
        const r=.688*badge.scale.x*scale
        pickBox.min.set(p.x-r,p.y-.18*scale,p.z-.21*scale)
        pickBox.max.set(p.x+r,p.y+.18*scale,p.z+.21*scale)
        hit=ray.ray.intersectBox(pickBox,destination)
      }
      if(hit&&ray.ray.origin.distanceToSquared(hit)<near){near=ray.ray.origin.distanceToSquared(hit);winner=i}
    }
    return winner
  }
  const arcBox=new T.Box3()
  function pickArcReactor(clientX,clientY,camera){
    if(!cases.visible)return false
    pointer.set(clientX/innerWidth*2-1,1-clientY/innerHeight*2)
    ray.setFromCamera(pointer,camera)
    if(tonyArcHit&&tonyAvatar?.visible){
      hits.length=0
      ray.intersectObject(tonyArcHit,false,hits)
      if(hits.length){tonyArcPulse=1;return true}
    }
    // Also allow clicking/tapping anywhere on central Tony Stark (or equipped armor on center platform)
    const baseY=labRoom.position.y+.15
    arcBox.min.set(TONY_X-.36,baseY+.10,TONY_Z-.36)
    arcBox.max.set(TONY_X+.36,baseY+1.82,TONY_Z+.36)
    if(ray.ray.intersectBox(arcBox,destination)){tonyArcPulse=1;return true}
    return false
  }
  function suitUpComponent(podIdx, key, opts={}){
    const rig=getOrBuildAssembly(podIdx)
    if(!rig?.controller)return null
    activeAssembly=rig
    return rig.controller.playComponent(key, opts)
  }
  return {scene:hall,update,select,pick,pickArcReactor,screen,triggerHangarEquip,toggleHangarArmor,restoreEquippedPod,suitUpComponent,getAssemblyRig:getOrBuildAssembly,
    get visibleCount(){return cases.visible?n:1},
    get hasTonyCenter(){return !!tonyAvatar},
    get equipActive(){return hangarArmorState==='equipping'||hangarArmorState==='removing'},
    get hangarArmorState(){return hangarArmorState},
    get equippedPodIdx(){return equippedPodIdx},
    get loadProgress(){return {loaded:loadedSuitCount,total:7,failed:failedSuits.slice()}},
    overview(value){expanded=!!value},get isOverview(){return expanded}}
}
