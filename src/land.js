import * as T from 'three'
import { Rng } from './core.js'
import { ground, road, length } from './route.js'
const loader = new T.TextureLoader()
export const sunDir = new T.Vector3(0.707, 0.236, 0.707).normalize()
export const tex = {}
export const rigs = [new T.Vector4(), new T.Vector4()]
export async function loadMaps() {
  await Promise.all(
    Object.entries({
      twig: 'fir_tree_01_twig_diff',
      alpha: 'fir_tree_01_twig_alpha',
      snow: 'snow_02_Diffuse',
      powder: 'snow_02_nor_gl',
      grit: 'asphalt_snow_Diffuse',
      ice: 'asphalt_snow_nor_gl',
      rut: 'snow_04_Diffuse',
      rock: 'cliff_side_Diffuse',
      stone: 'rock_face_03_Diffuse',
      crack: 'cliff_side_nor_gl',
    }).map(async ([key, name]) => {
      const m = (tex[key] = await loader.loadAsync(import.meta.env.BASE_URL + name + '.jpg'))
      m.wrapS = m.wrapT = T.RepeatWrapping
      m.anisotropy = key === 'rut' || key === 'powder' ? 8 : 4
    }),
  )
  const rng = new Rng(191)
  const bytes = new Uint8Array(256 * 256 * 4).map(() => rng.next() * 256)
  const n = (tex.grain = new T.DataTexture(bytes, 256, 256))
  n.wrapS = n.wrapT = T.RepeatWrapping
  n.generateMipmaps = true
  n.minFilter = T.LinearMipMapLinearFilter
  n.magFilter = T.LinearFilter
  n.needsUpdate = true
}
const uniforms = () =>
  Object.fromEntries(Object.entries({ ...tex, sunDir, rigs }).map(([k, value]) => [k, { value }]))
const common = `
uniform sampler2D snow, powder, grit, ice, rut, rock, stone, crack, grain;
uniform vec3 sunDir; uniform vec4 rigs[2];
float noiseAt(vec2 p){return texture2D(grain,p/256.).r;}
float fb(vec2 p){
  return noiseAt(p)*.47+noiseAt(p*2.17)*.26+noiseAt(p*4.7)*.16+noiseAt(p*10.2)*.11;
}
`
export function grid(scene, mat, w, h, point, reverse = false) {
  const pos = [],
    uv = [],
    idx = []
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const k = j * (w + 1) + i,
        p = point(i, j)
      pos.push(p.x, p.y, p.z)
      uv.push(p.u ?? i / w, p.v ?? j / h)
      if (i < w && j < h) {
        const b = k + w + 1
        if (reverse) idx.push(k, k + 1, b, b, k + 1, b + 1)
        else idx.push(k, b, k + 1, b, b + 1, k + 1)
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, mat)
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}
export async function alps(scene) {
  const h = new Uint16Array(await (await fetch(import.meta.env.BASE_URL + 'alps.bin')).arrayBuffer())
  const relief = await loader.loadAsync(import.meta.env.BASE_URL + 'relief.png')
  relief.flipY = false
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms(), relief: { value: relief } },
    vertexShader: `varying vec3 wp;varying vec2 st;
    void main(){wp=position;st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:
      common +
      `
    varying vec3 wp;varying vec2 st;uniform sampler2D relief;
    void main(){
      vec3 d=wp-cameraPosition;float dist=length(d);d/=dist;
      vec3 data=texture2D(relief,st).rgb;
      vec2 tilt=2.*data.xy-1.;
      vec3 n=vec3(tilt.x,sqrt(max(.001,1.-dot(tilt,tilt))),tilt.y);
      vec2 uv=vec2(wp.x+wp.z*.61,wp.y*.83+wp.z*.18);
      vec2 xy=vec2(wp.x-wp.z*.8,wp.y*.78+wp.z*.36);
      float crags=texture2D(stone,xy/119.).g*texture2D(rock,uv/49.).g;
      vec2 minor=texture2D(crack,xy/176.).xy-.5;
      n=normalize(n+vec3(minor.x,minor.y,minor.x*.5)*.39);
      float r=fb(uv*.019);
      float cover=smoothstep(.48,.797,n.y+.39*(r-.5)+.82*(crags-.19)+.166*smoothstep(-120.,440.,wp.y)+.12*(fb(uv/115.)-.44));
      vec3 base=mix(vec3(.055,.052,.057)*(.28+crags*3.7),vec3(.92,.94,.99)*(.82+r*.32),cover);
      float direct=clamp(dot(n,sunDir)*1.52+.145,0.,1.)*data.z;
      float rim=smoothstep(310.,970.,wp.y)*smoothstep(-.54,.22,dot(n,sunDir));
      direct=max(direct,rim*.54);
      vec3 col=base*(vec3(.154,.245,.465)*(.34+.64*n.y+.25*minor.y)+vec3(3.93,1.42,.39)*direct);
      float a=pow(max(0.,dot(d,sunDir)),5.);
      vec3 mist=mix(vec3(.32,.47,.74),vec3(1.15,.66,.39),a);
      float amount=1.-exp(-dist*.000061*(.5+3.2*exp(-max(-120.,wp.y)*.004)));
      col=mix(col,mist,amount);
      col+=vec3(1.,.6,.25)*.54*pow(max(0.,dot(d,sunDir)),52.);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  for (let b = 0; b < 8; b++)
    for (let a = 0; a < 8; a++) {
      const step = Math.hypot(a - 3.5, b - 3.5) > 3.5 ? 2 : 1
      grid(scene, mat, 128 / step, 128 / step, (i, j) => {
        const x = a * 128 + i * step,
          z = b * 128 + j * step
        return {
          x: (x - 512) * 14.4,
          z: (z - 512) * 14.4,
          y: (h[x + z * 1025] - 32768) / 16 - 89,
          u: x / 1024,
          v: z / 1024,
        }
      }).receiveShadow = false
    }
}
export function atmosphere(scene, renderer) {
  const mat = new T.ShaderMaterial({
    uniforms: uniforms(),
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 dir;
    void main(){dir=position; gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
    fragmentShader:
      common +
      `
    varying vec3 dir;
    void main(){
      vec3 d=normalize(dir);
      float h=max(.001,d.y),mu=max(dot(d,sunDir),0.);
      float halo=pow(mu,6.);
      vec3 horizon=mix(vec3(1.36,1.26,1.43),vec3(3.,1.45,.52),.78*halo+.17);
      vec3 col=mix(vec3(.048,.169,.405),horizon,exp(-h*6.6));
      vec2 p=d.xz/(h+.035)*vec2(3.5,9.);
      float w=fb(p*.52+fb(p*.5)*.72);
      float clouds=smoothstep(.53,.72,w*.65+fb(p*vec2(1.5,2.))*.35);
      col=mix(col,vec3(1.4,1.19,1.16)+halo*vec3(1.,.33,.04),clouds*smoothstep(.0,.15,h)*.43);
      col+=vec3(1.,.63,.25)*(.72*halo+1.6*pow(mu,70.)+2.2*pow(mu,560.)+8.*pow(mu,5300.));
      col+=vec3(50.,40.,23.)*(1.-smoothstep(.005,.0065,length(d-sunDir)));
      if(d.y<0.)col=mix(col,vec3(.23,.27,.35),smoothstep(.0,.15,-d.y));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const sky = new T.Mesh(new T.SphereGeometry(12000, 48, 32), mat)
  sky.frustumCulled = false
  sky.renderOrder = 10
  scene.add(sky)
  const sun = new T.DirectionalLight(0xffc27d, 5.1)
  sun.castShadow = true
  sun.shadow.mapSize.set(3072, 3072)
  Object.assign(sun.shadow.camera, { left: -47, right: 47, top: 30, bottom: -30, near: 1, far: 320 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.000065
  sun.shadow.normalBias = 0.024
  sun.shadow.radius = 1.8
  scene.add(sun, sun.target, new T.HemisphereLight(0x93bafa, 0xb8c0da, 0.87))
  scene.fog = new T.FogExp2(0xc2d1e4, 0.00125)
  const env = new T.Scene()
  env.add(sky.clone())
  const pm = new T.PMREMGenerator(renderer)
  scene.environment = pm.fromScene(env, 0, 0.1, 15000).texture
  scene.environmentIntensity = 0.36
  pm.dispose()
  const u = new T.Vector3().crossVectors(sunDir, new T.Vector3(0, 1, 0)).normalize(),
    v = new T.Vector3().crossVectors(u, sunDir)
  return (p) => {
    const c = sun.target.position.copy(p)
    for (const [axis, pitch] of [
      [u, 94 / 3072],
      [v, 60 / 3072],
    ]) {
      const val = c.dot(axis)
      c.addScaledVector(axis, Math.round(val / pitch) * pitch - val)
    }
    sun.position.copy(c).addScaledVector(sunDir, 145)
  }
}
// Extend the physical material so the local shadows and sky reflections remain shared.
export function surface(code, id = 'terrain') {
  const mat = new T.MeshStandardMaterial({ roughness: 0.92 })
  mat.customProgramCacheKey = () => id
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms())
    const vary = 'varying vec3 wp; varying vec2 st;\n'
    shader.vertexShader =
      vary +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec4 worldP=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        worldP=instanceMatrix*worldP;
      #endif
      wp=(modelMatrix*worldP).xyz;st=uv;
      #include <project_vertex>`,
      )
    shader.fragmentShader =
      vary +
      common +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec3 wn=inverseTransformDirection(normal,viewMatrix);
      ${code}
      normal=normalize(mat3(viewMatrix)*wn);`,
      )
  }
  return mat
}
export const stoneCode = `
  vec2 p=wp.xz;
  vec3 blend=pow(abs(wn),vec3(4.));blend/=dot(blend,vec3(1.));
  vec2 a=wp.zy*.155,b=wp.xy*.155;
  a.y+=a.x*.22;b.y-=b.x*.15;
  float l=texture2D(rock,a).g*blend.x+texture2D(rock,b).g*blend.z+texture2D(stone,p*.25).g*blend.y;
  vec2 cr=(texture2D(crack,a).xy-.5)*blend.x+(texture2D(crack,b).xy-.5)*blend.z;
  float patches=fb(p*.73+wp.y*.35);
  float fractures=fb(vec2(dot(p,vec2(.7,.32)),wp.y*.68)+cr*.19);
  float rip=fb(vec2(dot(p,vec2(.17,.14)),wp.y*1.7+wp.z*.27+wp.x*.14));
  float mass=fb(p*.072);
  float r=smoothstep(.26,.79,wn.y+.53*(patches-.5)+.44*(l-.45)+cr.y*.68+.57*(fractures-.5)+.55*(rip-.46)+.82*(mass-.47));
  vec3 dirt=vec3(.41,.399,.39)*l*l*(fractures+.47);
  vec2 flakes=texture2D(powder,p*.65).xy-.5;
  vec3 base=vec3(.81,.855,.925)*(.85+patches*.25);
  diffuseColor.rgb*=mix(dirt,base,r);
  wn=normalize(wn+mix(vec3(cr.x*blend.z,cr.y,cr.x*blend.x)*2.25,vec3(flakes.x,0.,flakes.y)*.44,r));
`
export function land(scene) {
  const mat = surface(stoneCode)
  // Warped lattice, dense in the driving corridor and sparse below the treeline.
  function warp(t, w) {
    return t + Math.sign(t) * Math.max(0, Math.abs(t) - w) ** 2 * 0.034
  }
  for (let a = -6; a < 6; a++)
    for (let b = -6; b < 6; b++) {
      grid(scene, mat, 80, 80, (i, j) => {
        const x = warp((a * 80 + i) * 0.83, 225),
          z = warp((b * 80 + j) * 0.83, 215) - 175
        return { x, y: ground(x, z), z }
      })
    }
  const asphalt = surface(
    `
    vec2 p=st;
    float f=fb(p*vec2(3.,.85)),c=fb(p*vec2(13.,6.));
    float slow=fb(p*vec2(.53,.13));
    float x=p.x+(f-.5)*.24+(slow-.5)*.42+(c-.5)*.072+.14*sin(p.y*.102+p.x*.82)+.1*sin(p.y*.23-p.x);
    float d=min(abs(abs(x)-.82),abs(abs(x)-2.41));
    float track=1.-smoothstep(.125,.44,d+(c-.5)*.26+(slow-.5)*.23);
    float middle=1.-smoothstep(.1,.53,abs(abs(x)-1.54));
    vec2 uv0=p/3.9;
    float sand=texture2D(grit,uv0).r;
    float chunks=texture2D(rut,uv0*.82+vec2(.12,.0)).r;
    float w=track*(.232+sand*.57+1.42*(slow-.5)+.21*sin(p.y*.21+p.x))+.11*f+(.73-chunks)*.32;
    float edge=smoothstep(2.7,3.9,abs(p.x)+.32*(f-.5));
    float tread=(1.-smoothstep(.11,.16,d))*smoothstep(.49,.77,fract(p.y*7.3+d*4.))*smoothstep(.5,.65,slow);
    float cover=clamp(w+.15*tread-.062*middle,0.,.88)*(1.-edge);
    vec3 col=vec3(.81,.87,.95)*(.61+.26*c+.18*f+.12*chunks+.08*slow);
    diffuseColor.rgb=mix(col,vec3(.12,.13,.145)*(.52+sand),cover);
    roughnessFactor=mix(.9,.44,cover);
    // Soft occlusion of the sky beneath the chassis and individual tyre patches.
    for(int k=0;k<2;k++){
      vec4 pos=rigs[k];
      vec2 dir=pos.zw;
      vec2 q=wp.xz-pos.xy;
      vec2 local=vec2(dot(q,dir),dot(q,vec2(-dir.y,dir.x)));
      vec2 dims=k==0?vec2(1.65,.65):vec2(1.18,.72);
      float body=length(max(abs(local)-dims,vec2(0.)));
      vec2 wheel=k==0?abs(local)-vec2(1.15,.837):vec2(local.x+.1,abs(local.y)-.993);
      float tire=length(wheel*vec2(.87,1.42));
      float mask=(1.-.69*exp(-body*body*4.46))*(1.-.995*exp(-tire*tire*8.8));
      diffuseColor.rgb*=mix(1.,mask,step(.5,length(dir)));
    }
    vec2 n=texture2D(powder,uv0*1.7).rg-.5;
    n+= (texture2D(ice,uv0*1.35).rg-.5)*(.55+track);
    wn=normalize(wn+vec3(n.y,.0,n.x)*.68);`,
    'road',
  )
  for (let a = 0; a < 38; a++) {
    grid(
      scene,
      asphalt,
      44,
      128,
      (i, j) => {
        const r = i * 0.25 - 5.5,
          s = ((a + j / 128) * length) / 38,
          p = road(s, r)
        return { ...p, y: p.y - Math.max(0, Math.abs(r) - 4.65) * 1.45, u: r, v: s }
      },
      true,
    )
  }
}
