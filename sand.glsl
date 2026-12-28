in vec3 vP,vN;
in float vA;
out vec4 o;
uniform float uTone,uDamp;
uniform vec4 uRing;
uniform sampler2D uContact;
void main(){
  vec2 q=vP.xz+vP.y*vec2(.31,.17);
  vec3 normal=normalize(vN);
  vec4 grit=texture(uGrain,q*.138)-.5;
  vec4 sand=texture(uGrain,q*.057)-.5;
  vec2 patches=texture(uGrain,q*.005).rg-.5;
  vec2 slope=grit.rg*.54+sand.ba*.23;
  vec3 n=normalize(normal+vec3(slope.x,0.,slope.y));
  float s=shade(vP,normal);
  vec3 v=normalize(uEye-vP);
  vec3 c=vec3(.828,.621,.368)+patches.r*vec3(.057,.075,.08);
  if(uTone>1.5)c=mix(c,vec3(.96,.91,.79),.53);
  else if(uTone>.5)c*=vec3(.74,.59,.49);
  c*=1.+grit.b*.32+sand.g*.135+patches.y*.05;
  c*=1.-smoothstep(.29,.48,grit.a)*.36;
  c*=mix(vec3(1.),vec3(.58,.5,.44),uDamp);
  vec2 gap=vec2(15.,10.)-abs(vP.xz);
  float wall=min(gap.x,gap.y);
  float occlusion=texture(uContact,vP.xz/vec2(30.,20.)+.5).r;
  float ambient=(1.-occlusion)*(1.-.46*exp(-max(0.,wall)*2.2))*(1.-vA);
  vec3 k=c*light(n,s);
  float sparkle=pow(max(dot(reflect(-uSun,n),v),0.),6.);
  k+=smoothstep(.31,.47,grit.r)*sparkle*.72*s;
  float w=1.-smoothstep(.09,.225,vP.y+sand.r*.105);
  if(w>0.){
    vec2 ripple=sin(vP.xz*vec2(3.1,4.7)+sin(vP.zx*2.4)*1.5);
    vec3 waterNormal=normalize(vec3(ripple.x*.09,1.,ripple.y*.06));
    vec3 blue=mix(vec3(.024,.29,.425),vec3(.115,.57,.64),vP.y*3.+patches.r*.28);
    blue*=light(waterNormal,s);
    blue+=vec3(.32,.56,.61)*pow(max(0.,1.-dot(waterNormal,v)),3.);
    blue+=.15*s*smoothstep(1.24,1.83,ripple.x+ripple.y);
    k=mix(k,blue,w);
  }
  k*=ambient;
  if(uRing.w>0.){
    float d=abs(length(vP.xz-uRing.xy)-uRing.z);
    k=mix(k,vec3(1.,.98,.9),.75*(1.-smoothstep(.05,.08+length(fwidth(vP.xz))*1.6,d)));
  }
  o=vec4(tone(k),1.);
}
