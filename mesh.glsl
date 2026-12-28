in vec3 vP,vN,vC,vL;
out vec4 o;
uniform float uSel,uWood,uMat;
uniform vec3 uTab;
void main(){
  vec2 edge=abs(vP.xz)-vec2(16.12,11.12);
  if(uWood>1.5){
    // Soft pooled shadow under the tray with a wider falloff away from the light.
    float contact=length(max(edge+.12,0.));
    float umbra=length(max(abs(vP.xz-vec2(.46,-.32))-vec2(15.85,10.9),0.));
    float shadow=.29*exp(-contact*2.6)+.25*exp(-umbra*.88);
    o=vec4(uTab-shadow*vec3(.9,1.,1.08),1.);
    return;
  }
  vec3 n=normalize(vN),v=normalize(uEye-vP),c=vC;
  float s=shade(vP,n);
  vec3 h=normalize(v+uSun);
  if(uWood>.5){
    if(c.r>c.b){
      // The end of each rail meets the next at a 45-degree seam.
      vec2 p=edge.x>edge.y?vP.zx:vP.xz;
      float crossGrain=max(edge.x,edge.y)+vP.y-3.1;
      float wave=sin(p.x*.61+crossGrain*1.4)*.024+sin(p.x*.17)*.067;
      vec2 uv=vec2(p.x*.007,(crossGrain+wave)*.126);
      vec3 fiber=texture(uGrain,uv).rgb;
      float band=sin(uv.y*222.+fiber.y*.9+sin(uv.x*45.)*.42);
      c*=.94+band*.088+(fiber.r-.5)*.22+(fiber.b-.5)*.07;
      c*=1.-.32*(1.-smoothstep(0.,.055,abs(edge.x-edge.y)));
      c*=1.-.22*(1.-smoothstep(.0,.035,abs(max(edge.x,edge.y)+.77)))*max(n.y,0.);
    }else c*=.66+.34*smoothstep(.9,2.85,vP.y);
    vec3 k=c*light(n,s)+vec3(.38,.31,.22)*pow(max(dot(n,h),0.),24.)*s;
    o=vec4(tone(k),1.);
    return;
  }
  vec3 grain=texture(uGrain,(vL.xz+vL.y*vec2(.47,.83))*.17).rgb-.5;
  float rough=uMat<.5?.11:uMat<1.5?.46:uMat<2.5?.19:.02;
  n=normalize(n+grain*rough);
  c*=1.+grain.r*rough;
  float rim=1.-max(0.,dot(n,v));
  float spec=max(dot(n,h),0.);
  vec3 k=c*light(n,s);
  if(uMat<.5){
    // Matte clay, warm bounce from below and broad grazing highlights.
    k+=c*(vec3(.15,.095,.055)*(1.-n.y)*.5+.04+.24*rim*rim);
    k+=vec3(.115,.102,.091)*pow(spec,11.)*s;
  }else{
    k+=vec3(uMat<1.5?.03:uMat<2.5?.13:.72)*pow(spec,uMat>2.5?90.:22.)*s;
    if(uMat>2.5)k+=vec3(.18,.23,.28)*rim*rim;
  }
  o=vec4(tone(k*(1.+uSel*.18)),1.);
}
