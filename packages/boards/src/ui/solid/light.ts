/** What every board in 3D is lit by. */
export const LIGHT = `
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

/** The dark a piece leaves where it touches the board. */
export const blobVertex = `#version 300 es
layout(location=0) in vec2 aAt;uniform mat4 uView;uniform vec4 uSpot;out vec2 vAt;
void main(){vAt=aAt;gl_Position=uView*vec4(uSpot.x+aAt.x*uSpot.z,.004,uSpot.y+aAt.y*uSpot.z,1.);}`;
export const blobFragment = `#version 300 es
precision highp float;in vec2 vAt;uniform vec4 uSpot;out vec4 o;
void main(){float d=length(vAt);o=vec4(0.,0.,0.,uSpot.w*smoothstep(1.,.45,d));}`;

const hex = (s: string) =>
  [1, 3, 5].map((i) => (parseInt(s.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];
export type Hall = Record<string, [number, number, number] | number>;
/** Colors as hex, kept as the light they are; the rest as given. */
export const hall = (h: Record<string, string | number>, over: Hall): Hall => ({
  ...Object.fromEntries(Object.entries(h).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v])),
  ...over,
});
