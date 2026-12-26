/** The shaders of the stone board, and what they're made of. */

const LIGHT = `
uniform vec3 uSun, uSunColor, uSky, uFloorGlow, uEye;
uniform vec4 uPool;
uniform highp sampler2DShadow uShade;
uniform float uSoft;
// Shadow, softened over a few texels.
float shade(vec4 at){
  vec3 p=at.xyz*.5+.5;
  if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) return 1.;
  float s=0.;
  s+=texture(uShade,p+vec3(-.9,-.4,0.)*uSoft);s+=texture(uShade,p+vec3(.4,-.9,0.)*uSoft);
  s+=texture(uShade,p+vec3(.9,.4,0.)*uSoft);s+=texture(uShade,p+vec3(-.4,.9,0.)*uSoft);
  return s*.25;
}
// At mate the hall darkens but for a pool of light round the king.
float pool(vec2 p){ return mix(1.,mix(.16,1.12,smoothstep(3.6,.5,distance(p,uPool.xy))),uPool.z); }
vec3 develop(vec3 c){
  c=max(c,0.);
  c=c*(1.+c*.1)/(1.+c*.62);
  return pow(c,vec3(1./2.2));
}`;

export const pieceVertex = `#version 300 es
layout(location=0) in vec3 aAt;layout(location=1) in float aOpen;layout(location=2) in vec3 aNormal;
uniform mat4 uView,uModel,uSunView;uniform float uMirror;
out vec3 vAt,vNormal,vOwn;out float vOpen;out vec4 vShade;
void main(){
  vec3 own=aAt*2.7305833;vOwn=own;vOpen=aOpen;
  vec4 at=uModel*vec4(own,1.);vNormal=mat3(uModel)*aNormal;vAt=at.xyz;
  vShade=uSunView*vec4(at.xyz+normalize(vNormal)*.03,1.);
  at.y*=uMirror;gl_Position=uView*at;
}`;

export const pieceFragment = `#version 300 es
precision highp float;
in vec3 vAt,vNormal,vOwn;in float vOpen;in vec4 vShade;out vec4 o;
uniform sampler2D uGrain;uniform vec3 uBody,uVein,uRim;uniform float uGloss,uSunlit,uEdge,uFade,uGlow,uSeed,uMirror;
${LIGHT}
void main(){
  if(vAt.y<-.02&&uMirror<0.) discard;
  vec3 n=normalize(vNormal),v=normalize(uEye*vec3(1.,uMirror,1.)-vAt);
  v=normalize(uEye-vAt);
  vec4 g=texture(uGrain,vOwn.xy*.33+vOwn.z*.21+uSeed);
  float vein=smoothstep(.045,.0,abs(g.r-.5))*.7+g.g*.3;
  vec3 body=mix(uBody,uVein,vein*.55);
  float lit=max(dot(n,uSun),0.)*shade(vShade),open=vOpen*vOpen;
  vec3 c=body*(uSunColor*lit*uSunlit+mix(uFloorGlow,uSky,n.y*.5+.5)*open);
  // Polished stone: the sun's glint, tall windows, and a pale edge where it turns away.
  vec3 r=reflect(-v,n),h=normalize(v+uSun);
  float f=pow(1.-max(dot(n,v),0.),4.);
  float glint=pow(max(dot(n,h),0.),48.)*.8*lit;
  float window=smoothstep(.10,.14,r.y)*smoothstep(.86,.78,r.y)*smoothstep(.02,.05,abs(fract(atan(r.x,r.z)*1.9099+.12)-.5)-.17)*step(0.,dot(r,vec3(uSun.x,0.,uSun.z))+.25);
  c+=(uSunColor*glint+uSky*(window*(.07+f*.5)+.02)*open)*uGloss;
  c+=uRim*f*open;
  // A drawn edge, so a pale piece never melts into a pale square or its neighbor.
  c*=1.-uEdge*smoothstep(.45,.95,1.-max(dot(n,v),0.));
  c+=uSunColor*uGlow*(.12+f*.7);
  o=vec4(develop(c*pool(vAt.xz)),uFade);
}`;

export const floorVertex = `#version 300 es
layout(location=0) in vec2 aAt;uniform mat4 uView,uSunView;out vec2 vAt;out vec4 vShade;
void main(){vAt=aAt;vShade=uSunView*vec4(aAt.x,0.,aAt.y,1.);gl_Position=uView*vec4(aAt.x,0.,aAt.y,1.);}`;

export const floorFragment = `#version 300 es
precision highp float;precision highp usampler2D;
in vec2 vAt;in vec4 vShade;out vec4 o;
uniform sampler2D uGrain,uNames;uniform usampler2D uMarks;
uniform vec3 uPale,uDeep,uPaleVein,uDeepVein,uInlay,uLine,uTile,uTile2,uGrout,uWent,uCame,uHeld,uDot,uAlarm,uGlassA,uGlassB;
uniform float uTurn,uBeat,uGlass,uCalm,uMirrorOn,uRimWide;
${LIGHT}
float edge(float d,float w){return clamp(.5-d/w,0.,1.);}
// Light through three tall windows, lying across the floor.
vec4 window(vec2 p){
  p*=uTurn;
  vec2 q=vec2(p.x*.94+p.y*.34,p.y*.94-p.x*.34);
  q.x+=1.2;
  float id=floor(q.x/5.2+.5);q.x-=id*5.2;
  float top=3.9+q.y*.16-1.;
  float arch=length(vec2(max(abs(q.x)+1.4,0.),max(-q.y-6.5,0.)))-3.2;
  float inside=smoothstep(.22,-.22,max(abs(q.x)-1.75,arch));
  vec2 pane=vec2(q.x*1.15,q.y*.8);
  float bars=smoothstep(.02,.13,abs(fract(pane.x+.5)-.5))*smoothstep(.02,.1,abs(fract(pane.y)-.5));
  float pick=fract(sin(dot(floor(vec2(pane.x+.5,pane.y+.5)),vec2(12.99,78.2))+id)*437.5);
  return vec4(mix(vec3(1.),pick<.3?uGlassA:pick<.55?uGlassB:vec3(1.),.75),inside*mix(.55,1.,bars));
}
float name(float id,vec2 z){return z.x>0.&&z.y>0.&&z.x<1.&&z.y<1.?textureLod(uNames,vec2((id+z.x)/16.,z.y),0.).a:0.;}
void main(){
  vec2 p=vAt;vec2 w=fwidth(p)*1.1;float ww=max(w.x,w.y);
  vec2 a=abs(p);float m=max(a.x,a.y);
  vec4 g=texture(uGrain,p*.043),g2=texture(uGrain,p*.21+.37);
  vec3 c;float mirror=0.,gloss=0.;
  if(m<4.){
    vec2 q=p+4.;ivec2 s=ivec2(floor(q));vec2 f=fract(q);
    bool dark=((s.x+s.y)&1)==1;
    // Every slab is cut from another part of the block.
    vec2 cut=vec2(float(s.x)*.37+float(s.y)*.11,float(s.y)*.53);
    vec4 v=texture(uGrain,p*.11+cut),v2=texture(uGrain,p*.31+cut);
    float vein=smoothstep(.05,.0,abs(v.r-.5))*.6+smoothstep(.04,0.,abs(v2.r-.5))*.22+v.g*.3;
    c=dark?mix(uDeep,uDeepVein,vein*.6):mix(uPale,uPaleVein,vein*.55);
    uvec4 k=texelFetch(uMarks,s,0);
    if(k.r==1u)c=mix(c,uWent,.72);if(k.r==2u)c=mix(c,uCame,.8);if(k.r==3u)c=mix(c,uHeld,.85);
    vec2 e=min(f,1.-f);float rim=min(e.x,e.y);
    if(k.r==3u||k.a>0u)c=mix(c,uDot,edge(rim-.055,ww)*.85);
    float d=distance(f,vec2(.5));
    if(k.g==1u)c=mix(c,uDot,edge(d-.15,ww)*.8);
    if(k.g==2u)c=mix(c,uDot,edge(abs(d-.43)-.035,ww)*.95);
    if(k.b>0u)c=mix(c,uAlarm,(.62+.38*uBeat)*smoothstep(.95,.25,d));
    c*=mix(1.,.55,edge(rim-.008,ww));
    if(uRimWide<.3){
      // Letters and numbers in the near corners, the right way up for whoever is looking.
      vec2 u=uTurn>0.?q:8.-q;ivec2 t=ivec2(floor(u));vec2 i=fract(u);float ink=0.;
      if(t.x==0)ink=name(float(uTurn>0.?7-t.y:t.y),(i-vec2(.02,.7))/.28);
      if(t.y==7)ink=max(ink,name(8.+float(uTurn>0.?t.x:7-t.x),(i-vec2(.71,.7))/.28));
      c=mix(c,(dark&&k.r==0u)?uPale*1.1:uInlay,ink*.92);
    }
    mirror=dark?.2:.13;gloss=1.;
  }else if(m<4.+uRimWide){
    c=mix(uInlay,uInlay*1.9,g2.g*.35);
    c=mix(c,uLine,edge(abs(m-4.-uRimWide*(uRimWide>.3?.1:.5))-uRimWide*(uRimWide>.3?.035:.09),ww));
    if(uRimWide>.3){
      vec2 u=p*uTurn+4.;float ink=0.;
      if(u.x<0.&&u.y>0.&&u.y<8.)ink=name(uTurn>0.?7.-floor(u.y):floor(u.y),vec2((u.x+.37)/.3,(fract(u.y)-.35)/.3));
      if(u.y>8.&&u.x>0.&&u.x<8.)ink=name(8.+(uTurn>0.?floor(u.x):7.-floor(u.x)),vec2((fract(u.x)-.35)/.3,(u.y-8.08)/.3));
      c=mix(c,uLine*1.5,ink);
    }
    mirror=.16;gloss=1.;
  }else{
    // Clay tiles, each fired a little differently.
    vec2 q=p/1.6+.5;vec2 s=floor(q),f=fract(q);
    float pick=fract(sin(dot(s,vec2(41.3,289.1)))*4337.5);
    bool odd=mod(s.x+s.y,2.)>.5;
    c=(odd?uTile2:uTile)*(.86+pick*.22)*(.82+g.g*.36);
    c=mix(c,c*.72,smoothstep(.05,0.,abs(g2.r-.5))*.35);
    vec2 e=min(f,1.-f)*1.6;
    c=mix(c,uGrout,edge(min(e.x,e.y)-.022,ww*1.2)*.85);
  }
  float lit=shade(vShade);
  // The slab's own shadow line against the tiles.
  if(m>=4.+uRimWide)c*=mix(.5,1.,smoothstep(0.,.3,m-4.-uRimWide));
  vec4 pane=window(p);float on=m<4.+uRimWide?uCalm:1.;
  vec3 sun=uSunColor*uSun.y*lit;
  sun*=mix(vec3(1.),mix(vec3(.62),pane.rgb*1.32,pane.a),uGlass*on);
  c*=sun+uSky*.92;
  c+=uSky*gloss*.015;
  o=vec4(develop(c*pool(p)),1.-mirror*uMirrorOn);
}`;

/** The dark a piece leaves where it touches the board. */
export const blobVertex = `#version 300 es
layout(location=0) in vec2 aAt;uniform mat4 uView;uniform vec4 uSpot;out vec2 vAt;
void main(){vAt=aAt;gl_Position=uView*vec4(uSpot.x+aAt.x*uSpot.z,.004,uSpot.y+aAt.y*uSpot.z,1.);}`;
export const blobFragment = `#version 300 es
precision highp float;in vec2 vAt;uniform vec4 uSpot;out vec4 o;
void main(){float d=length(vAt);o=vec4(0.,0.,0.,uSpot.w*smoothstep(1.,.45,d));}`;

export const shadeVertex = `#version 300 es
layout(location=0) in vec3 aAt;uniform mat4 uView,uModel;
void main(){gl_Position=uView*uModel*vec4(aAt*2.7305833,1.);}`;
export const shadeFragment = `#version 300 es
precision mediump float;void main(){}`;

const hex = (s: string) =>
  [1, 3, 5].map((i) => (parseInt(s.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];
export type Hall = Record<string, [number, number, number] | number>;
const hall = (h: Record<string, string | number>, over: Hall): Hall => ({
  ...Object.fromEntries(Object.entries(h).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v])),
  ...over,
});

/** Limestone and clay under stained glass by day, by candle and moon at night. */
export const halls: Record<'light' | 'dark', Hall> = {
  light: hall(
    {
      uPale: '#938d80',
      uPaleVein: '#787265',
      uDeep: '#8c4636',
      uDeepVein: '#b0745e',
      uInlay: '#231719',
      uLine: '#b8944e',
      uTile: '#5e2a26',
      uTile2: '#481f20',
      uGrout: '#241012',
      uWent: '#c2a548',
      uCame: '#b8871e',
      uHeld: '#6a927c',
      uDot: '#1c1415',
      uAlarm: '#d8140c',
      uGlassA: '#ffb860',
      uGlassB: '#7f9fe0',
      uGlass: 1,
      uCalm: 0.1,
      uSunlit1: 0.62,
      uSunlit2: 1,
      uEdge1: 0.75,
      uEdge2: 0,
      uBody1: '#f0dcb4',
      uVein1: '#a98450',
      uBody2: '#1d1b1b',
      uVein2: '#45403c',
    },
    {
      uSunColor: [2.1, 1.92, 1.6],
      uSky: [0.42, 0.45, 0.52],
      uFloorGlow: [0.24, 0.16, 0.13],
      uRim1: [0.08, 0.06, 0.04],
      uRim2: [0.95, 0.92, 0.9],
    },
  ),
  dark: hall(
    {
      uPale: '#6f6f70',
      uPaleVein: '#595b61',
      uDeep: '#34445e',
      uDeepVein: '#5c6c86',
      uInlay: '#0a0c12',
      uLine: '#a5834a',
      uTile: '#1f2739',
      uTile2: '#171e2e',
      uGrout: '#090c14',
      uWent: '#a8914a',
      uCame: '#a87c22',
      uHeld: '#5f8f6c',
      uDot: '#0b0c10',
      uAlarm: '#d8140c',
      uGlassA: '#ffc070',
      uGlassB: '#c86a5c',
      uGlass: 0.7,
      uCalm: 0.1,
      uSunlit1: 0.7,
      uSunlit2: 1,
      uEdge1: 0.75,
      uEdge2: 0,
      uBody1: '#f0dcb4',
      uVein1: '#b08a58',
      uBody2: '#1a1a1d',
      uVein2: '#403e42',
    },
    {
      uSunColor: [2.0, 1.62, 1.15],
      uSky: [0.32, 0.37, 0.52],
      uFloorGlow: [0.17, 0.17, 0.22],
      uRim1: [0.06, 0.06, 0.08],
      uRim2: [1.1, 1.15, 1.3],
    },
  ),
};
