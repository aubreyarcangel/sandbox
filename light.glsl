precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow uSh;
uniform sampler2D uGrain;
uniform mat4 uL;
uniform vec3 uSun,uEye;
uniform float uUseSh;

// Four rotated bilinear depth comparisons soften the light without a blur pass.
float shade(vec3 p, vec3 n) {
  if(uUseSh<.5) return 1.;
  vec3 c=(uL*vec4(p+n*.052,1.)).xyz*.5+.5;
  c.z-=.00085;
  vec2 d=vec2(.00048,.00104);
  return .25*(texture(uSh,c+vec3(d,0.))+texture(uSh,c-vec3(d,0.))
             +texture(uSh,c+vec3(d.y,-d.x,0.))+texture(uSh,c-vec3(d.y,-d.x,0.)));
}
vec3 light(vec3 n,float s){
  vec3 indirect=mix(vec3(.26,.171,.115),vec3(.32,.392,.50),n.y*.5+.5);
  return indirect+vec3(1.09,1.,.836)*max(0.,dot(n,uSun))*s;
}
vec3 tone(vec3 c){return pow(c/(1.+c*.18),vec3(1./2.2));}
