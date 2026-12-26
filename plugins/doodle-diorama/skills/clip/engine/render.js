'use strict';
/* Doodle Diorama, part 2: the renderer. WebGL2, no libraries.
   One finished picture is the average of env.samples passes (default 4) with a slightly moved camera and time: that gives clean edges, soft shadows and motion blur.
   Each pass: shadow map -> normals, distance and ids -> contact shading -> light with albedo, normal and roughness maps, ink lines -> see-through things.
   After the average: depth blur, light shafts in the air, bloom, ACES tone mapping, colour grade.
   Flat drawn figures go through the inverse of ACES first, so white stays white, and they do not glow. */
const GLSL = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(7.1,3.7); a*=.5; } return s; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 oct(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); return n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); }
vec3 deoct(vec2 e){ vec3 n=vec3(e,1.-abs(e.x)-abs(e.y)); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); return normalize(n); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 unaces(vec3 y){ y=clamp(y,0.,.965); vec3 a=2.43*y-2.51,b=.59*y-.03,c=.14*y; return (-b-sqrt(max(b*b-4.*a*c,0.)))/(2.*a); }
vec3 tolin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
vec3 sq(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 usq(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.03); } // squeezed brightness for averaging and blurring: white does not eat the dark line beside it
vec3 tosrgb(vec3 c){ return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); }
`;
const VS_MESH = GLSL + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in uvec4 aM; layout(location=5) in uvec4 aX;
layout(location=6) in vec4 iA; layout(location=7) in vec4 iB; layout(location=8) in vec4 iC; layout(location=9) in vec4 iT;
uniform mat4 uVP,uV; uniform float uT,uWind; invariant gl_Position;
out vec3 vW,vN; out vec2 vU; out vec4 vC; out float vZ; flat out uvec4 vM,vX; flat out vec4 vT;
void main(){
  vec4 p=vec4(aP,1.); vec3 w=vec3(dot(iA,p),dot(iB,p),dot(iC,p)); float s=float(aX.y)/255.;
  if(s>0.){ float a=uT*1.7+dot(w,vec3(.9,.4,.7)); w+=vec3(sin(a)+.4*sin(a*2.3+1.),.25*sin(a*1.3),.6*cos(a*.8))*s*uWind*.12; }
  vW=w; vN=vec3(dot(iA.xyz,aN.xyz),dot(iB.xyz,aN.xyz),dot(iC.xyz,aN.xyz)); vU=aU; vC=aC; vM=aM; vX=aX; vT=iT; vZ=-(uV*vec4(w,1.)).z; gl_Position=uVP*vec4(w,1.);
}`;
const VS_QUAD = GLSL + `out vec2 u; void main(){ u=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(u*2.-1.,0.,1.); }`;
const FS_SHADOW = GLSL + `
in vec3 vW,vN; in vec2 vU; in vec4 vC; in float vZ; flat in uvec4 vM,vX; flat in vec4 vT; uniform sampler2DArray uArt;
void main(){ if((vX.w&8u)!=0u) discard; if((vX.w&1u)!=0u && vX.z>0u && texture(uArt,vec3(vU,float(vX.z)-1.)).a<.5) discard; }`;
const FS_PRE = GLSL + `
in vec3 vW,vN; in vec2 vU; in vec4 vC; in float vZ; flat in uvec4 vM,vX; flat in vec4 vT; uniform mat4 uV; uniform sampler2DArray uArt; out vec4 o;
void main(){ if((vX.w&1u)!=0u && vX.z>0u && texture(uArt,vec3(vU,float(vX.z)-1.)).a<.5) discard; vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; o=vec4(oct(mat3(uV)*n),1./vZ,(vX.w&16u)!=0u?0.:(float(vX.x)+1.)/256.); }`;
const FS_AO = GLSL + `
in vec2 u; uniform sampler2D uG; uniform vec2 uTan; uniform float uRad,uStr,uSeed; out vec4 o;
vec3 pos(vec2 q){ float d=1./max(textureLod(uG,q,0.).z,1e-4); return vec3((q*2.-1.)*uTan*d,-d); }
void main(){ vec4 g=textureLod(uG,u,0.); if(g.z<=0.){ o=vec4(1.); return; } vec3 P=pos(u),N=deoct(g.xy); float a0=6.2831853*(ign(gl_FragCoord.xy)+uSeed),pr=min(uRad*g.z/uTan.y*.5,.2),s=0.;
  for(int i=0;i<14;i++){ float t=(float(i)+.5)/14.,a=a0+t*18.85; vec2 q=u+vec2(cos(a)*uTan.y/uTan.x,sin(a))*pr*t; vec3 v=pos(q)-P; float vv=dot(v,v); s+=max(0.,dot(v,N)-.004/g.z-.005)/(vv+.02*uRad)*uRad*smoothstep(uRad*uRad*1.5,uRad*uRad*.2,vv); }
  o=vec4(clamp(1.-s*uStr/14.,0.,1.)); }`;
const FS_AOBLUR = GLSL + `
in vec2 u; uniform sampler2D uA,uG; uniform vec2 uPx; out vec4 o;
void main(){ float d=textureLod(uG,u,0.).z,s=0.,w=0.; for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){ vec2 q=u+(vec2(float(x),float(y))+.5)*uPx; float k=exp(-abs(textureLod(uG,q,0.).z-d)/max(d,1e-4)*24.); s+=textureLod(uA,q,0.).r*k; w+=k; } o=vec4(s/max(w,1e-4)); }`;
// the sky: three colours, sun with rays, stars, moon, soft painted streaks
const SKY = `
uniform vec3 uTop,uMid,uHor,uSunDir,uSunC,uCloud; uniform vec4 uSkyP,uSkyQ; uniform float uT; // P: sun size, rays, stars, cloud amount   Q: horizon height, cloud scale, glow, cloud height
vec3 sky(vec3 d){
  float y=d.y-uSkyQ.x; vec3 c=mix(uHor,uMid,smoothstep(0.,.22,y)); c=mix(c,uTop,smoothstep(.12,.75,y)); float m=max(dot(d,uSunDir),0.);
  c+=uSunC*(pow(m,6.)*.12+pow(m,40.)*.35)*uSkyQ.z;
  if(uSkyP.y>0.){ vec3 a=normalize(cross(uSunDir,vec3(0,1,.001))),b=cross(a,uSunDir); float g=atan(dot(d,a),dot(d,b)); float r=smoothstep(.42,.58,vn(vec2(g*4.3,3.))*.6+vn(vec2(g*9.,uT*.05+8.))*.4); c+=uSunC*r*uSkyP.y*smoothstep(-.1,1.,m)*.28; }
  if(uSkyP.w>0.&&d.y>.01){ vec2 q=d.xz/(d.y+.12)*uSkyQ.y; float k=fb(q*vec2(1.,2.6)+vec2(uT*.01,0.)); float e=smoothstep(.62-uSkyP.w*.3,.70-uSkyP.w*.24,k)*smoothstep(.0,.12,d.y); c=mix(c,mix(uCloud,uCloud*vec3(.82,.84,.95),smoothstep(.72,.5,fb(q*vec2(1.,2.6)+vec2(.05,.18)))),e*.92); }
  if(uSkyP.z>0.&&d.y>0.){ vec3 g=d*90.,i=floor(g); float k=h1(i.xy+i.z*17.3); if(k>.982) c+=uSkyP.z*(k-.982)*70.*smoothstep(.2,.03,length(fract(g)-.5))*(.75+.25*sin(uT*2.+k*900.)); }
  if(uSkyP.x>0.){ float s=cos(uSkyP.x); c=mix(c,uSunC*2.4,smoothstep(s-.0009,s+.0009,dot(d,uSunDir))); }
  return c; }`;
const FS_SKY = GLSL + `in vec2 u; uniform vec3 uF,uR,uU; uniform vec2 uTan,uJit; out vec4 o; ${SKY}
void main(){ vec2 q=u*2.-1.+uJit; o=vec4(sky(normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y)),1.); }`;
const LIGHTS = `
uniform vec3 uEye,uKeyDir,uKey,uAmbT,uAmbB,uFogC,uRim; uniform vec4 uFog; uniform vec2 uRes; uniform float uSub,uInk,uSoft,uBias,uInkGlow; uniform vec3 uInkC; // Fog: density, start, height falloff, sun mix
uniform mat4 uLVP; uniform sampler2DShadow uShC; uniform sampler2D uShD; uniform vec4 uShP; // P: search radius, softness, smallest, largest (all in map units)
uniform int uNL; uniform vec4 uLP[16],uLC[16],uLD[16]; // place and range, colour and floor light, direction and cone (cone 0 = lamp in all directions)
vec2 vog(int i,float n,float a){ float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996+a; return vec2(cos(t),sin(t))*r; }
float shadow(vec3 p,vec3 n){
  vec4 q=uLVP*vec4(p+n*uBias,1.); vec3 s=q.xyz*.5+.5; if(any(lessThan(s,vec3(.002)))||any(greaterThan(s,vec3(.998)))) return 1.;
  float a=6.2831853*fract(ign(gl_FragCoord.xy)+uSub*.61803),zb=0.,nb=0.,k=0.; for(int i=0;i<7;i++){ float z=textureLod(uShD,s.xy+vog(i,7.,a)*uShP.x,0.).r; if(z<s.z-.0007){ zb+=z; nb+=1.; } }
  if(nb<.5) return 1.; float r=clamp((s.z-zb/nb)*uShP.y,uShP.z,uShP.w); for(int i=0;i<11;i++) k+=texture(uShC,vec3(s.xy+vog(i,11.,a+1.)*r,s.z-.0006)); return k/11.; }
vec3 fogged(vec3 c,vec3 w,float z,float keep){ float d=max(z-uFog.y,0.)*uFog.x; float h=uFog.z>0.?mix(1.,exp(-max(w.y,0.)*uFog.z),.85):1.; float f=(1.-exp(-d*sqrt(d+.02)))*h*keep; float m=pow(max(dot(normalize(w-uEye),uKeyDir),0.),8.); return mix(c,uFogC+uKey*m*uFog.w*.25,f); }`;
const FS_MAIN = GLSL + `
in vec3 vW,vN; in vec2 vU; in vec4 vC; in float vZ; flat in uvec4 vM,vX; flat in vec4 vT; out vec4 o; ${LIGHTS}
uniform sampler2DArray uAlb,uNrm,uArt; uniform sampler2D uG,uAO; uniform mat4 uV; uniform float uT,uNK,uCel,uEdge,uRM;
vec3 envi(vec3 r,float g){ float y=r.y; vec3 c=mix(uAmbB*1.1,uAmbT*1.5,smoothstep(-.35-g,.35+g,y)); float w=.05+g*.5; c+=uKey*.55*exp(-pow((y-.42)/w,2.))*(.55+.45*sin(r.x*3.+r.z*2.)); c+=uKey*.9*smoothstep(1.-g*.6-.06,1.,dot(r,uKeyDir)); c*=mix(.35,1.,smoothstep(.0,.16+g,abs(y+.06))); return c; }
void main(){
  bool art=vX.z>0u; vec4 at=vec4(0.); if(art){ at=texture(uArt,vec3(vU,float(vX.z)-1.)); if((vX.w&1u)!=0u&&at.a<.5) discard; }
  vec3 G=normalize(vN); if(!gl_FrontFacing) G=-G; vec3 tint=tolin(vC.rgb)*vT.rgb; float em=vC.a*8.+max(vT.a,0.);
  if((vX.w&2u)!=0u){ // flat drawn thing: shown exactly as drawn, only tinted by the place
    vec3 c=art?at.rgb/max(at.a,.003):vec3(1.); c=unaces(tolin(c)*tint); o=vec4(fogged(c,vW,vZ,.7),em>0.?1.:0.); if(em>0.) o.rgb*=1.+em; return; }
  float ly=float(vM.x),rk=float(vM.y)/127.5,mt=float(vM.z)/255.,ik=float(vM.w)/255.; vec3 alb=texture(uAlb,vec3(vU,ly)).rgb*tint; vec4 nr=texture(uNrm,vec3(vU,ly));
  if(art){ alb=mix(alb,tolin(at.rgb/max(at.a,.003))*tint,at.a); }
  vec3 a1=dFdx(vW),a2=dFdy(vW); vec2 b1=dFdx(vU),b2=dFdy(vU); vec3 c2=cross(a2,G),c1=cross(G,a1),T=c2*b1.x+c1*b2.x,B=c2*b1.y+c1*b2.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));
  vec2 nx=(nr.xy*2.-1.)*uNK; if((vX.w&4u)!=0u){ vec2 q=vW.xz; nx=vec2(vn(q*1.3+uT*vec2(.5,.3))-vn(q*1.3+vec2(.3,0)+uT*vec2(.5,.3)),vn(q*1.7-uT*.4)-vn(q*1.7+vec2(0,.3)-uT*.4))*2.2; nx+=vec2(vn(q*5.+uT)-.5,vn(q*5.-uT+9.)-.5)*.5; }
  vec3 N=normalize(T*im*nx.x+B*im*nx.y+G); float rough=clamp(mix(.7,nr.z,uRM)*rk,.05,1.),cav=nr.w;
  vec3 V=normalize(uEye-vW),L=uKeyDir; float nl=dot(N,L),gl=dot(G,L),df=mix(max(nl,0.),smoothstep(-.06,.5,nl)*.94,uCel),sh=gl>-.12?shadow(vW,G)*smoothstep(-.12,.08,gl):0.; float ao=min(textureLod(uAO,gl_FragCoord.xy/uRes,0.).r,1.);
  vec3 aob=max(vec3(ao),((ao*(2.0404*alb-.3324)-4.7951*alb+.6417)*ao+2.7552*alb+.6903)*ao); vec3 amb=mix(uAmbB,uAmbT,N.y*.5+.5)*aob*mix(.72,1.,cav);
  vec3 lit=uKey*df*sh+amb,H=normalize(L+V); float a=max(rough*rough,.012),nv=max(dot(N,V),.001),nh=max(dot(N,H),0.),dd=nh*nh*(a*a-1.)+1.; vec3 F0=mix(vec3(.045),alb,mt),F=F0+(1.-F0)*pow(1.-max(dot(H,V),0.),5.); vec3 sp=uKey*min(a*a/(3.14159*dd*dd)*.3,6.)*F*max(nl,0.)*sh;
  for(int i=0;i<uNL;i++){ vec3 d=uLP[i].xyz-vW; float r=length(d); vec3 l=d/max(r,1e-3); float x=r/uLP[i].w,at2=pow(clamp(1.-x*x*x*x,0.,1.),2.)/(1.+r*r*.35); if(uLD[i].w>0.) at2*=smoothstep(uLD[i].w,mix(uLD[i].w,1.,.55),dot(-l,uLD[i].xyz)); if(at2<.002) continue;
    float k=dot(N,l); lit+=uLC[i].rgb*at2*(mix(max(k,0.),smoothstep(-.15,.6,k),uCel)*.9+uLC[i].w)*mix(1.,ao,.5); vec3 h=normalize(l+V); float n2=max(dot(N,h),0.),d2=n2*n2*(a*a-1.)+1.; sp+=uLC[i].rgb*at2*min(a*a/(3.14159*d2*d2)*.3,5.)*F0*max(k,0.); }
  if(art){ float mxl=max(lit.r,max(lit.g,lit.b)); lit=mix(lit,lit*min(1.,1.05/max(mxl,.001)),at.a*.85); sp*=1.-at.a*.6; }
  float fr=pow(1.-nv,4.); vec3 R=reflect(-V,N),en=envi(R,rough); vec3 c=alb*lit*(1.-mt*.88)+sp+en*mix(F0,max(F0,vec3(1.-rough)),fr)*mix(1.-rough*.85,1.,mt)*mix(ao,1.,.3);
  c+=uRim*fr*(.35+.65*max(N.y,0.))*ao*(1.-mt*.5);
  if((vX.w&4u)!=0u){ c=mix(alb*(amb+uKey*.35*sh),en*1.1,.25+.6*fr); c+=uKey*smoothstep(.86,.97,vn(vW.xz*2.1+uT*.35)*.6+vn(vW.xz*6.3-uT*.5)*.4+fr*.12)*.5*sh; }
  // ink: dark line where distance, direction or object changes; the thin light line beside it on edges that look to the light
  if(uInk>0.&&(vX.w&16u)==0u){ float px=uRes.y/1920.,th=uInk*px*clamp(3.2*inversesqrt(max(vZ,.35)),.55,1.9); ivec2 mx=ivec2(uRes)-1,ip=ivec2(gl_FragCoord.xy); vec4 c0=texelFetch(uG,ip,0); vec3 n0=deoct(c0.xy); float e=0.,hl=0.; vec2 f=fract(gl_FragCoord.xy*0.+vec2(uSub*.5,uSub*.25));
    for(int k=0;k<4;k++){ float an=float(k)*.7854+.39; vec2 dv=vec2(cos(an),sin(an))*th; vec4 p=texelFetch(uG,clamp(ivec2(gl_FragCoord.xy+dv+f-.25),ivec2(0),mx),0),m=texelFetch(uG,clamp(ivec2(gl_FragCoord.xy-dv+f-.25),ivec2(0),mx),0);
      float lap=abs(p.z+m.z-2.*c0.z)/max(c0.z,1e-5); e=max(e,smoothstep(.03,.075,lap)); vec3 np=deoct(p.xy),nm=deoct(m.xy); e=max(e,smoothstep(.32,.62,1.-dot(np,nm))); if((p.w!=c0.w&&p.w>0.)||(m.w!=c0.w&&m.w>0.)) e=max(e,.95); }
    // light line: two and a half line widths away the surface bends outward, and it belongs to the same thing
    if(uEdge>0.&&e<.5) for(int k=0;k<4;k++){ float an=float(k)*.7854+.39; vec2 q=vec2(cos(an),sin(an)),dv=q*th*2.5; vec4 p=texelFetch(uG,clamp(ivec2(gl_FragCoord.xy+dv),ivec2(0),mx),0),m=texelFetch(uG,clamp(ivec2(gl_FragCoord.xy-dv),ivec2(0),mx),0); if(p.w!=c0.w||m.w!=c0.w) continue; float cx=dot(deoct(p.xy).xy-deoct(m.xy).xy,q); hl=max(hl,smoothstep(.35,.8,cx)*step(abs(p.z+m.z-2.*c0.z)/max(c0.z,1e-5),.25)); }
    c+=(alb*.55+.10)*hl*(1.-e)*uEdge*(uKey*(.25+.75*sh)*max(.15,dot(G,L)*.5+.5)+uAmbT*.5)*clamp(12./max(vZ,1.),0.,1.);
    float fade=clamp(30./max(vZ,1.),.25,1.); vec3 ic=mix(uInkC,alb*.16,.45); c=mix(c,ic,e*ik*fade*(em>0.?uInkGlow:1.)); }
  c+=alb*em*(1.+.6*em); o=vec4(fogged(c,vW,vZ,1.-.75*clamp(em,0.,1.)),1.);
}`;
// thin glass (FL.glassy): colour c, e = how milky (0 = clear). Reflections grow towards the edge, a dark line at the very edge
const FS_GLASS = GLSL + `
in vec3 vW,vN; in vec2 vU; in vec4 vC; in float vZ; flat in uvec4 vM,vX; flat in vec4 vT; out vec4 o; ${LIGHTS}
vec3 envi(vec3 r,float g){ float y=r.y; vec3 c=mix(uAmbB*1.1,uAmbT*1.5,smoothstep(-.35-g,.35+g,y)); c+=uKey*.55*exp(-pow((y-.42)/(.05+g*.5),2.))*(.55+.45*sin(r.x*3.+r.z*2.)); c+=uKey*.9*smoothstep(1.-g*.6-.06,1.,dot(r,uKeyDir)); return c; }
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vW); if(dot(N,V)<0.) N=-N; vec3 tint=tolin(vC.rgb)*vT.rgb; float nv=max(dot(N,V),0.),fr=pow(1.-nv,3.),sh=shadow(vW,N),milk=min(vC.a*8.,.9); vec3 R=reflect(-V,N),H=normalize(uKeyDir+V); vec3 rv=normalize(cross(vec3(0.,1.,0.),V)); float sx=dot(N,rv),rnd=smoothstep(.0,.004,fwidth(sx)); vec3 c=envi(R,.12)*(mix(.03,.10,rnd)+.75*fr)+uKey*sh*pow(max(dot(N,H),0.),220.)*2.2;
  for(int i=0;i<uNL;i++){ vec3 d=uLP[i].xyz-vW; float r=length(d),x=r/uLP[i].w,k=pow(clamp(1.-x*x*x*x,0.,1.),2.)/(1.+r*r*.35); if(k<.002) continue; c+=uLC[i].rgb*k*(pow(max(dot(N,normalize(normalize(d)+V)),0.),160.)*2.5+milk*.35); }
  // round glass gets two upright streaks of light, like drawn ones
  c+=(uAmbT*.9+uKey*.5+.15)*rnd*(smoothstep(.10,.04,abs(sx+.62))*.75+smoothstep(.045,.015,abs(sx-.74))*.5);
  vec3 body=tint*(uAmbT*.5+uAmbB*.25+uKey*sh*.22); float a=clamp(mix(.04,.17,rnd)+milk+.6*fr,0.,.95),e=uInk>0.?smoothstep(.70,.86,1.-nv)*float(vM.w)/255.:0.; c=c+body*a; c=mix(c,uInkC,e*.85); a=max(a,e*.9); float f=1.; o=vec4(fogged(c,vW,vZ,1.),a); }`;
// drawn figures: cards that look at the camera. Layer of the picture array, tint, light from one side
const VS_FIG = GLSL + `
layout(location=0) in vec2 aQ; uniform mat4 uVP,uV; uniform vec4 uBox; uniform vec3 uAt,uRi,uUp; uniform vec2 uFlip; invariant gl_Position; out vec2 vU; out vec3 vW; out float vZ;
void main(){ vec2 q=mix(uBox.xy,uBox.zw,aQ); vW=uAt+uRi*q.x+uUp*q.y; vU=vec2(uFlip.x>0.?aQ.x:1.-aQ.x,1.-aQ.y); vZ=-(uV*vec4(vW,1.)).z; gl_Position=uVP*vec4(vW,1.); }`;
const FS_FIGPRE = GLSL + `in vec2 vU; in vec3 vW; in float vZ; uniform sampler2DArray uFig; uniform float uLay,uId,uSub,uAlpha; uniform vec3 uNv; out vec4 o; void main(){ if(texture(uFig,vec3(vU,uLay)).a<.5||fract(ign(gl_FragCoord.xy)+uSub*.61803)>uAlpha) discard; o=vec4(oct(uNv),1./vZ,uId); }`;
const FS_FIG = GLSL + `in vec2 vU; in vec3 vW; in float vZ; uniform sampler2DArray uFig; uniform float uLay,uGlow,uAlpha; uniform vec3 uTint,uShade,uLiftF; uniform vec2 uSide; out vec4 o; ${LIGHTS}
void main(){ vec4 t=texture(uFig,vec3(vU,uLay)); if(t.a<.5||fract(ign(gl_FragCoord.xy)+uSub*.61803)>uAlpha) discard; vec3 c=tolin(t.rgb/t.a); float s=smoothstep(-.1,1.1,dot(vU-.5,uSide)+.5); c*=mix(uShade,uTint,s); vec3 add=vec3(0.); for(int i=0;i<uNL;i++){ vec3 d=uLP[i].xyz-vW; float r=length(d),x=r/uLP[i].w,k=pow(clamp(1.-x*x*x*x,0.,1.),2.)/(1.+r*r*.6); if(uLD[i].w>0.) k*=smoothstep(uLD[i].w,mix(uLD[i].w,1.,.55),dot(-normalize(d),uLD[i].xyz)); add+=uLC[i].rgb*k; } c*=1.+add/(1.+max(add.r,max(add.g,add.b)))*.22; c+=uLiftF*(1.-clamp(c,0.,1.)); o=vec4(fogged(unaces(min(c,vec3(1.)))*(1.+uGlow),vW,vZ,.75),uGlow>0.?1.:0.); }`;
// see-through things: glow, flame, smoke, dust, ring, picture, light cone, streak, splash
const VS_SPR = GLSL + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 sA; layout(location=2) in vec4 sB; layout(location=3) in vec4 sC; layout(location=4) in vec4 sD;
uniform mat4 uVP,uV; uniform vec3 uCR,uCU,uEye; out vec2 q; out vec3 vW; out float vZ; flat out vec4 fB,fC,fD;
void main(){ q=aQ*2.-1.; int k=int(sD.x+.5); vec3 r=uCR,t=uCU; float c=cos(sB.z),s=sin(sB.z); if(k==1||k==7){ t=vec3(0,1,0); r=normalize(cross(t,uEye-sA.xyz+vec3(1e-4))); } if(k==9){ vec3 a=normalize(sD.yzw); t=a; r=normalize(cross(a,uEye-sA.xyz)); }
  vW=sA.xyz+(r*c+t*s)*q.x*sB.x+(t*c-r*s)*q.y*sB.y; vZ=-(uV*vec4(vW,1.)).z; fB=sB; fC=sC; fD=sD; gl_Position=uVP*vec4(vW,1.); }`;
const FS_SPR = GLSL + `in vec2 q; in vec3 vW; in float vZ; flat in vec4 fB,fC,fD; uniform sampler2D uG; uniform sampler2DArray uArt; uniform float uT; out vec4 o; ${LIGHTS}
void main(){ int k=int(fD.x+.5); float r=length(q),a=0.; vec3 c=fC.rgb; float sd=fB.w; float zz=1./max(texelFetch(uG,ivec2(gl_FragCoord.xy),0).z,1e-4); float soft=clamp((zz-vZ)*4.,0.,1.); float addv=0.;
  if(k==0){ a=pow(max(1.-r,0.),2.2)*fC.a; addv=1.; }                                                      // glow
  else if(k==1){ vec2 p=vec2(q.x,q.y*.5+.5); float t=uT*2.6+sd*17.; p.x+=(vn(vec2(p.y*2.6-t,sd*7.))-.5)*.75*p.y; float w=mix(.62,.02,pow(p.y,.8))*smoothstep(-.02,.16,p.y); float d=abs(p.x)-w; a=smoothstep(.05,-.03,d)*step(0.,p.y); float in1=smoothstep(.02,-.22,d+p.y*.2); c=mix(fC.rgb,vec3(1.,.93,.55)*2.6,in1); a*=min(fC.a,1.); addv=.35; } // flame
  else if(k==2){ float n=fb(q*1.7+sd*9.+vec2(0,-uT*.15)); a=smoothstep(1.,.35,r+n*.5-.2)*fC.a; c*=mix(.72,1.12,smoothstep(-.6,.6,q.y+n-.4)); a*=soft; }    // smoke
  else if(k==3){ a=smoothstep(1.,.2,r)*fC.a; addv=1.; }                                                   // dust, spark
  else if(k==4){ float w=fD.y; a=smoothstep(w,w*.4,abs(r-1.+w))*fC.a; addv=.6; }                          // ring
  else if(k==6){ vec4 t=texture(uArt,vec3(q*vec2(.5,-.5)+.5,fD.y)); a=t.a*fC.a; c=unaces(tolin(t.rgb/max(t.a,.003))*min(fC.rgb,vec3(1.)))*max(1.,max(c.r,max(c.g,c.b))); } // picture
  else if(k==7){ float y=q.y*.5+.5,w=mix(1.,fD.y,y); a=smoothstep(w,w*.35,abs(q.x))*smoothstep(0.,.25,y)*fC.a*(.75+.25*vn(vec2(q.x*3.+uT*.1,y*2.))); addv=1.; a*=soft; } // light cone
  else if(k==9){ a=smoothstep(1.,0.,abs(q.x))*smoothstep(1.,.6,abs(q.y))*fC.a; addv=1.; }                 // streak
  if(a<.003) discard; if(vZ>zz+.02) discard; c=fogged(c,vW,vZ,.8*(1.-addv)); o=vec4(c*a,a*(1.-addv)); }`;
const FS_ADD = GLSL + `in vec2 u; uniform sampler2D uT0; uniform float uK; out vec4 o; void main(){ vec4 t=texelFetch(uT0,ivec2(gl_FragCoord.xy),0); o=vec4(sq(max(t.rgb,0.)),t.a)*uK; }`;
// depth blur: half size, circle of 40 points, near things may spread over far ones, sharp figures do not bleed into the background
const FS_COC = GLSL + `in vec2 u; uniform sampler2D uT0,uG; uniform vec4 uFocus; uniform vec2 uPx; out vec4 o; // Focus: distance, clear zone, strength, largest radius
float coc(float z){ float d=z-uFocus.x,a=max(abs(d)-uFocus.y,0.)/max(z,.05)*uFocus.z; return clamp(sign(d)*a,-1.,1.); }
void main(){ vec3 s=vec3(0.); float m=0.,w=0.; for(int i=0;i<4;i++){ vec2 q=u+(vec2(float(i&1),float(i>>1))-.5)*uPx; float z=1./max(textureLod(uG,q,0.).z,1e-3),c=coc(z); vec3 t=textureLod(uT0,q,0.).rgb; s+=t; m+=c; w+=1.; } o=vec4(s/w,m/w); }`;
const FS_DOF = GLSL + `in vec2 u; uniform sampler2D uT0; uniform vec4 uFocus; uniform vec2 uPx; out vec4 o;
void main(){ vec4 c=textureLod(uT0,u,0.); float R=uFocus.w; vec3 s=c.rgb; float w=1.,mx=abs(c.a); float a0=6.2831853*ign(gl_FragCoord.xy); for(int i=0;i<40;i++){ float t=(float(i)+.5)/40.,r=sqrt(t)*R,a=float(i)*2.39996+a0; vec4 t0=textureLod(uT0,u+vec2(cos(a),sin(a))*r*uPx,0.); float cs=abs(t0.a)*R; float k=t0.a>c.a+.02?smoothstep(r-1.,r+1.,min(cs,abs(c.a)*R+.5)):smoothstep(r-1.,r+1.,cs); s+=t0.rgb*k; w+=k; mx=max(mx,t0.a<0.?abs(t0.a)*k:0.); } o=vec4(s/w,mx); }`;
const FS_TENT = GLSL + `in vec2 u; uniform sampler2D uT0; uniform vec2 uPx; out vec4 o; void main(){ vec4 s=vec4(0.); for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++) s+=textureLod(uT0,u+vec2(float(x),float(y))*uPx,0.)*float((3-abs(x))*(3-abs(y))); o=s/81.; }`; // smooths the pattern of the 40 points
const FS_VOL = GLSL + `in vec2 u; uniform sampler2D uG; uniform vec3 uF,uR,uU; uniform vec2 uTan; uniform vec4 uAir; out vec4 o; ${LIGHTS} // Air: strength, reach, lamp glow, direction
void main(){ vec2 q=u*2.-1.; vec3 d=uF+uR*q.x*uTan.x+uU*q.y*uTan.y; float ln=length(d); d/=ln; float z=1./max(textureLod(uG,u,0.).z,1e-3),far=min(z*ln,uAir.y),st=far/22.,j=ign(gl_FragCoord.xy); vec3 s=vec3(0.); float ph=.25+.75*pow(max(dot(d,uKeyDir),0.),uAir.w);
  if(uAir.x>0.) for(int i=0;i<22;i++){ vec3 p=uEye+d*st*(float(i)+j); vec4 c=uLVP*vec4(p,1.); vec3 e=c.xyz*.5+.5; float v=any(lessThan(e,vec3(0.)))||any(greaterThan(e,vec3(1.)))?0.:texture(uShC,vec3(e.xy,e.z-.001)); s+=uKey*v*ph*st*(.6+.8*vn(p.xz*.7+p.y*.9)); }
  s*=uAir.x; if(uAir.z>0.) for(int i=0;i<uNL;i++){ vec3 l=uLP[i].xyz-uEye; float b=dot(l,d),h=sqrt(max(dot(l,l)-b*b,1e-4)),t0=atan(-b/h),t1=atan((far-b)/h); float k=(t1-t0)/h; if(uLD[i].w>0.) k*=.25; s+=uLC[i].rgb*k*uAir.z*.02*smoothstep(uLP[i].w,0.,h); } o=vec4(s,1.); }`;
const FS_BLUR9 = GLSL + `in vec2 u; uniform sampler2D uT0; uniform vec2 uPx; out vec4 o; void main(){ vec4 s=textureLod(uT0,u,0.)*.227; const float w[4]=float[4](.1945,.1216,.054,.0162); for(int i=0;i<4;i++){ vec2 d=uPx*(float(i)+1.); s+=(textureLod(uT0,u+d,0.)+textureLod(uT0,u-d,0.))*w[i]; } o=s; }`;
const FS_BRIGHT = GLSL + `in vec2 u; uniform sampler2D uT0; uniform vec2 uPx; uniform float uTh; out vec4 o; void main(){ vec3 s=vec3(0.); for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec4 t=textureLod(uT0,u+(vec2(float(x),float(y))-.5)*uPx*2.,0.); vec3 c=min(usq(t.rgb),vec3(18.))*clamp(t.a,0.,1.); float m=max(c.r,max(c.g,c.b)); s+=c*max(m-uTh,0.)/max(m,1e-3); } o=vec4(s*.25,1.); }`;
const FS_DOWN = GLSL + `in vec2 u; uniform sampler2D uT0; uniform vec2 uPx; out vec4 o; void main(){ vec4 s=textureLod(uT0,u,0.)*4.; for(int i=0;i<4;i++) s+=textureLod(uT0,u+(vec2(float(i&1),float(i>>1))*2.-1.)*uPx,0.); o=s/8.; }`;
const FS_UP = GLSL + `in vec2 u; uniform sampler2D uT0; uniform vec2 uPx; uniform float uK; out vec4 o; void main(){ vec4 s=vec4(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) s+=textureLod(uT0,u+vec2(float(x),float(y))*uPx,0.)*float((2-abs(x))*(2-abs(y))); o=s/16.*uK; }`;
const FS_FINAL = GLSL + `in vec2 u; uniform sampler2D uT0,uD,uB,uVo; uniform vec4 uGr,uGs; uniform vec3 uLift,uGain; uniform float uDof; out vec4 o; // Gr: exposure, bloom, saturation, contrast   Gs: vignette, seed, -, -
void main(){ vec4 h=textureLod(uT0,u,0.); vec3 c=h.rgb; if(uDof>0.){ vec4 d=texture(uD,u); c=mix(c,d.rgb,smoothstep(.04,.16,d.a)); } c=usq(c); c+=texture(uVo,u).rgb; c=c*uGr.x+texture(uB,u).rgb*uGr.y; c=mix(aces(c),clamp(c,0.,1.),uGs.z);
  c=tosrgb(c); float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,uGr.z); c=mix(c,c*c*(3.-2.*c),uGr.w); c=c*uGain+uLift*pow(1.-l,3.); vec2 d=(u-.5)*vec2(.9,1.); c*=1.-uGs.x*smoothstep(.18,.85,dot(d,d)*2.2); c+=(h1(gl_FragCoord.xy+uGs.y)-.5)/200.; o=vec4(c,1.); }`;

// how little a lamp matters for this view: far from the point we look at, outside the picture, behind the camera, weak
const lampFar = (l, cam, f, ty) => { const v = sub(l.p, cam.eye), z = dot(v, f), R = l.range || 7, side = len(sub(v, mul(f, z))); return len(sub(l.p, cam.at)) * .6 + Math.max(0, side - Math.max(0, z) * ty - R * .5) * 2 + Math.max(0, -z - R * .4) * 3 - Math.min(2, (l.power ?? 1) * 1.5); };
class Engine {
  constructor(o = {}) {
    this.k = o.scale || 1; this.w = Math.round(W * this.k); this.h = Math.round(H * this.k); this.canvas = document.createElement('canvas'); this.canvas.width = this.w; this.canvas.height = this.h;
    const gl = this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('WebGL2 is not available');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float pictures'); gl.getExtension('EXT_float_blend'); this.an = gl.getExtension('EXT_texture_filter_anisotropic');
    this.SH = o.shadow || 2048; this.fw = o.figW || 768; this.fh = o.figH || 1152; this.nf = o.figs || 10; this.as = o.artSize || 1024; this.na = o.arts || 8; this.P = {};
    for (const [n, v, f] of [['sh', VS_MESH, FS_SHADOW], ['pre', VS_MESH, FS_PRE], ['main', VS_MESH, FS_MAIN], ['glass', VS_MESH, FS_GLASS], ['sky', VS_QUAD, FS_SKY], ['ao', VS_QUAD, FS_AO], ['aob', VS_QUAD, FS_AOBLUR], ['figp', VS_FIG, FS_FIGPRE], ['fig', VS_FIG, FS_FIG], ['spr', VS_SPR, FS_SPR], ['add', VS_QUAD, FS_ADD], ['coc', VS_QUAD, FS_COC], ['dof', VS_QUAD, FS_DOF], ['tent', VS_QUAD, FS_TENT], ['vol', VS_QUAD, FS_VOL], ['bl', VS_QUAD, FS_BLUR9], ['br', VS_QUAD, FS_BRIGHT], ['dn', VS_QUAD, FS_DOWN], ['up', VS_QUAD, FS_UP], ['fin', VS_QUAD, FS_FINAL]]) try { this.P[n] = this.prog(v, f, n); } catch (e) { (this.bad = this.bad || []).push(e.message.replace(/\0/g, '')); }
    if (this.bad) throw new Error(this.bad.join('\n'));
    const w = this.w, h = this.h, F = gl.RGBA16F, hw = w >> 1, hh = h >> 1;
    this.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    this.tG = this.target(w, h, F, gl.NEAREST, this.depth); this.tC = this.target(w, h, F, gl.LINEAR, this.depth); this.tA = this.target(w, h, F, gl.LINEAR); this.ao1 = this.target(hw, hh, gl.R8); this.ao2 = this.target(hw, hh, gl.R8);
    this.c1 = this.target(hw, hh, F); this.c2 = this.target(hw, hh, F); this.v1 = this.target(w >> 2, h >> 2, F); this.v2 = this.target(w >> 2, h >> 2, F); this.B = []; for (let i = 0, a = hw, b = hh; i < 6; i++) { this.B.push(this.target(Math.max(4, a), Math.max(4, b), F)); a >>= 1; b >>= 1; }
    this.shT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.SH, this.SH); this.shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shT, 0); gl.drawBuffers([gl.NONE]);
    const smp = c => { const s = gl.createSampler(); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, c ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, c ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, c ? gl.COMPARE_REF_TO_TEXTURE : gl.NONE]]) gl.samplerParameteri(s, k, v); if (c) gl.samplerParameteri(s, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); return s; }; this.sC = smp(true); this.sD = smp(false);
    this.quadB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quadB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); this.vaoN = gl.createVertexArray(); this.vaoF = gl.createVertexArray(); gl.bindVertexArray(this.vaoF); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.sprN = 1500; this.sprA = new Float32Array(this.sprN * 16); this.sprB = gl.createBuffer(); this.vaoS = gl.createVertexArray(); gl.bindVertexArray(this.vaoS); gl.bindBuffer(gl.ARRAY_BUFFER, this.quadB); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.sprB); gl.bufferData(gl.ARRAY_BUFFER, this.sprA.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(1 + i, 1); } gl.bindVertexArray(null);
    this.figT = this.array(this.fw, this.fh, this.nf, gl.RGBA8, 4, false); this.artT = this.array(this.as, this.as, this.na, gl.RGBA8, 6, false); this.figKey = []; this.artKey = [];
    this.one = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.one); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...M_ID, 1, 1, 1, 0]), gl.STATIC_DRAW);
  }
  prog(v, f, name) {
    const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { const e = gl.getShaderInfoLog(o), n = +(/ERROR: \d+:(\d+)/.exec(e) || [])[1], L = s.split('\n'); throw new Error('shader ' + name + ': ' + e.slice(0, 500) + (n ? '\n> ' + (L[n - 1] || '').slice(0, 400) : '')); } gl.attachShader(p, o); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader ' + name + ': ' + gl.getProgramInfoLog(p)); const loc = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const u = gl.getActiveUniform(p, i), k = u.name.replace('[0]', ''); loc[k] = [gl.getUniformLocation(p, u.name), u.type, u.size]; } return { p, loc };
  }
  target(w, h, fmt, fl, depth) {
    const gl = this.gl, tex = gl.createTexture(), fb = gl.createFramebuffer(); fl = fl || gl.LINEAR; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, fl], [gl.TEXTURE_MAG_FILTER, fl], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer ' + s); return { fb, tex, w, h };
  }
  array(w, h, n, fmt, levels, rep) {
    const gl = this.gl, t = gl.createTexture(), A = gl.TEXTURE_2D_ARRAY, r = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.bindTexture(A, t); gl.texStorage3D(A, levels, fmt, w, h, n); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, r], [gl.TEXTURE_WRAP_T, r]]) gl.texParameteri(A, k, v); if (this.an) gl.texParameterf(A, this.an.TEXTURE_MAX_ANISOTROPY_EXT, 6); return { t, w, h, n, levels };
  }
  // materials: list of Uint8Array made by chain() in mats.js, in the order of Mesh.names; size = width of the largest copy
  // from: number of the first one in the list (the ones before stay). cap: room for so many
  materials(list, size = 512, from = 0, cap = list.length <= 24 ? 24 : Math.min(48, list.length + 6)) {
    const gl = this.gl, A = gl.TEXTURE_2D_ARRAY, lv = Math.log2(size) + 1 | 0; if (!from) { for (const T of [this.albT, this.nrmT]) if (T) gl.deleteTexture(T.t); this.matCap = cap; this.albT = this.array(size, size, cap, gl.SRGB8_ALPHA8, lv, true); this.nrmT = this.array(size, size, cap, gl.RGBA8, lv, true); } gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    list.forEach((d, k) => { const i = k + from; let p = 0; for (const T of [this.albT, this.nrmT]) { gl.bindTexture(A, T.t); for (let l = 0, n = size; l < lv; l++, n >>= 1) { gl.texSubImage3D(A, l, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, d.subarray(p, p + n * n * 4)); p += n * n * 4; } } }); // the smaller copies come ready made: this driver leaves generated ones of picture arrays empty
  }
  paint(T, keys, i, key, draw) { // redraws a picture layer only when its key changes
    if (i >= T.n) throw new Error('only ' + T.n + ' own pictures (art) at once, all places of the film together: paint several things into one picture, or use P.pic, which shares sheets'); if (key != null && keys[i] === key) return i; keys[i] = key; const gl = this.gl, A = gl.TEXTURE_2D_ARRAY;
    if (!T.cv) T.cv = Array.from({ length: T.levels }, (_, l) => { const c = document.createElement('canvas'); c.width = T.w >> l; c.height = T.h >> l; const x = c.getContext('2d', { willReadFrequently: false }); x.imageSmoothingQuality = 'high'; return { c, x }; });
    const x = T.cv[0].x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, T.w, T.h); x.save(); draw(x, T.w, T.h); x.restore(); gl.bindTexture(A, T.t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (let l = 0; l < T.levels; l++) { const k = T.cv[l]; if (l) { k.x.clearRect(0, 0, T.w >> l, T.h >> l); k.x.drawImage(T.cv[l - 1].c, 0, 0, T.w >> l, T.h >> l); } gl.texSubImage3D(A, l, 0, 0, i, T.w >> l, T.h >> l, 1, gl.RGBA, gl.UNSIGNED_BYTE, k.c); } gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); return i;
  }
  art(i, key, draw) { return this.paint(this.artT, this.artKey, i, key, draw); }
  figure(i, key, draw) { return this.paint(this.figT, this.figKey, i, key, draw); }
  // turns a Mesh into something that can be drawn. Copies: list of { m: matrix, tint: [r, g, b], glow }
  load(mesh) {
    const ix = mesh.idx.subarray(0, mesh.ni); let ns = mesh.ni; if (mesh.glass) { const by = new Uint8Array(mesh.buf), G = new ix.constructor(ix.length); let a = 0, b = 0; for (let i = 0; i < ix.length; i += 3) { const p = ix[i], q = ix[i + 1], r = ix[i + 2]; if (by[p * STRIDE + 35] & FL.glassy) { G[b] = p; G[b + 1] = q; G[b + 2] = r; b += 3; } else { ix[a] = p; ix[a + 1] = q; ix[a + 2] = r; a += 3; } } ix.set(G.subarray(0, b), a); ns = a; }
    const gl = this.gl, g = { n: ns, glass: mesh.ni - ns, lo: mesh.lo, hi: mesh.hi, vb: gl.createBuffer(), ib: gl.createBuffer(), inst: gl.createBuffer(), cap: 0, vao: gl.createVertexArray(), vao1: gl.createVertexArray() };
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mesh.buf, 0, mesh.n * STRIDE), gl.STATIC_DRAW);
    for (const [vao, ib] of [[g.vao, g.inst], [g.vao1, this.one]]) { gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); if (vao === g.vao) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx.subarray(0, mesh.ni), gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0); gl.vertexAttribPointer(1, 4, gl.INT_2_10_10_10_REV, true, STRIDE, 12); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, STRIDE, 16); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, STRIDE, 24); gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, STRIDE, 28); gl.vertexAttribIPointer(5, 4, gl.UNSIGNED_BYTE, STRIDE, 32);
      gl.bindBuffer(gl.ARRAY_BUFFER, ib); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(6 + i); gl.vertexAttribPointer(6 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(6 + i, 1); } } gl.bindVertexArray(null); return g;
  }
  free(g) { const gl = this.gl; for (const b of [g.vb, g.ib, g.inst]) gl.deleteBuffer(b); gl.deleteVertexArray(g.vao); gl.deleteVertexArray(g.vao1); }
  use(p, u) { const gl = this.gl; gl.useProgram(p.p); for (const k in u) { const l = p.loc[k], v = u[k]; if (!l || v == null) continue; const [L, t] = l; if (t === gl.FLOAT) typeof v === 'number' ? gl.uniform1f(L, v) : gl.uniform1fv(L, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(L, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(L, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(L, v); else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(L, false, v); else gl.uniform1i(L, v); } }
  tex(p, name, unit, t, arr, smp) { const gl = this.gl, l = p.loc[name]; if (!l) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(arr ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t); gl.bindSampler(unit, smp || null); gl.uniform1i(l[0], unit); }
  into(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.w, t ? t.h : this.h); }
  tri() { const gl = this.gl; gl.bindVertexArray(this.vaoN); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  post(p, dst, u, tx) { this.into(dst); this.use(this.P[p], u); let i = 0; for (const k in tx) this.tex(this.P[p], k, i++, tx[k].tex || tx[k]); this.tri(); }

  /* scene = { statics: [loaded meshes], movers: [{ g: loaded mesh, copies: [{ m, tint, glow }] }], figs: [{ layer, at, box: [x0, y0, x1, y1] in metres, flip, lean, tint, shade, side, glow, shadow }], sprites: [...] , lamps: [...] }
     view(s) gives { cam: { eye, at, fov, roll }, scene } for the pass s (0 .. n-1), so that everything may move during one picture */
  render(view, env, t, n = env.samples || 4) {
    const gl = this.gl, w = this.w, h = this.h; let last, zc;
    for (let s = 0; s < n; s++) {
      const { cam, scene } = last = view(s, n), jx = ((s + .5) / n - .5) * 2 / w, jy = ((n > 1 ? [.125, .625, .375, .875, .0625, .5625, .3125, .8125][s % 8] : .5) - .5) * 2 / h; this.pass(cam, scene, env, t, s, n, jx, jy);
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); if (!s) { this.into(this.tA); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } this.post('add', this.tA, { uK: 1 / n }, { uT0: this.tC }); gl.disable(gl.BLEND);
    }
    const C = this.cam, fo = env.focus || {}, z = fo.z ?? last.cam.focus ?? Math.max(.3, len(sub(last.cam.at, last.cam.eye))), dof = fo.blur ?? .5, F = [z, fo.clear ?? last.cam.clear ?? z * .12, dof * 2.2, 26 * this.k], hx = [2 / w, 2 / h];
    if (dof > 0) { this.post('coc', this.c1, { uFocus: F, uPx: [1 / w, 1 / h] }, { uT0: this.tA, uG: this.tG }); this.post('dof', this.c2, { uFocus: F, uPx: hx }, { uT0: this.c1 }); this.post('tent', this.c1, { uPx: hx }, { uT0: this.c2 }); }
    const air = env.air || {}; { const p = this.P.vol; this.into(this.v1); this.use(p, { ...this.L, uF: C.f, uR: C.r, uU: C.u, uTan: C.tan, uAir: [air.shafts ?? 0, air.reach ?? 30, air.lamps ?? .6, air.focus ?? 3] }); this.lampsTo(p); this.tex(p, 'uG', 0, this.tG.tex); this.tex(p, 'uShC', 1, this.shT, false, this.sC); this.tri(); const q = [1 / this.v1.w, 1 / this.v1.h]; for (let i = 0; i < 2; i++) { this.post('bl', this.v2, { uPx: [q[0] * 1.3, 0] }, { uT0: this.v1 }); this.post('bl', this.v1, { uPx: [0, q[1] * 1.3] }, { uT0: this.v2 }); } }
    const B = this.B; this.post('br', B[0], { uPx: [1 / w, 1 / h], uTh: env.bloomFrom ?? 1.05 }, { uT0: this.tA }); for (let i = 1; i < B.length; i++) this.post('dn', B[i], { uPx: [1 / B[i - 1].w, 1 / B[i - 1].h] }, { uT0: B[i - 1] }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = B.length - 1; i > 0; i--) this.post('up', B[i - 1], { uPx: [1 / B[i].w, 1 / B[i].h], uK: i > 3 ? .8 : .95 }, { uT0: B[i] }); gl.disable(gl.BLEND);
    this.post('fin', null, { uGr: [env.exposure ?? 1, env.bloom ?? .22, env.sat ?? 1.12, env.contrast ?? .12], uGs: [env.vignette ?? .35, t % 7, env.tone === 'none' ? 1 : 0, 0], uLift: env.lift ? lin(env.lift).map(v => v * .35) : [.012, .006, .03], uGain: env.gain || [1, 1, 1], uDof: dof }, { uT0: this.tA, uD: this.c1, uB: B[0], uVo: this.v1 });
    const e = gl.getError(); if (e) throw new Error('GL error ' + e); return this.canvas;
  }
  // only distances, no light: four numbers for each pixel, rows from below, the third is 1 / metres from the lens (0 = sky). make.py check asks it what hides a face
  depths(cam, scene, env, t) { const gl = this.gl; this.bare = true; try { this.pass(cam, scene, env, t, 0, 1, 0, 0); } finally { this.bare = false; } const a = this.dist || (this.dist = new Float32Array(this.w * this.h * 4)); gl.bindFramebuffer(gl.FRAMEBUFFER, this.tG.fb); gl.readPixels(0, 0, this.w, this.h, gl.RGBA, gl.FLOAT, a); const e = gl.getError(); if (e) throw new Error('GL error ' + e); return a; }
  lampsTo(p) { const gl = this.gl, S = this.lamps; if (p.loc.uNL) gl.uniform1i(p.loc.uNL[0], S.length); if (!S.length) return; const f = k => S.flatMap(k); for (const [n, v] of [['uLP', f(l => [...l.p, l.range])], ['uLC', f(l => [...l.col, l.wrap ?? .12])], ['uLD', f(l => l.dir ? [...norm(l.dir), Math.cos((l.cone || 35) * DEG)] : [0, 0, 0, 0])]]) if (p.loc[n]) gl.uniform4fv(p.loc[n][0], v); }
  pass(cam, scene, env, t, s, n, jx, jy) {
    const gl = this.gl, w = this.w, h = this.h, P = this.P, ty = Math.tan((cam.fov || 40) * DEG / 2), tan = [ty * w / h, ty], nr = cam.near || .06, fr = 400, f = norm(sub(cam.at, cam.eye)), ro = (cam.roll || 0) * DEG, r0 = norm(cross(f, Math.abs(f[1]) > .999 ? [0, 0, -1] : [0, 1, 0])), u0 = cross(r0, f), r = add(mul(r0, Math.cos(ro)), mul(u0, Math.sin(ro))), u = cross(r, f), e = cam.eye;
    const V = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1]), a = 1 / tan[0], b = 1 / tan[1], c = -(fr + nr) / (fr - nr), d = -2 * fr * nr / (fr - nr), VP = new Float32Array(16); for (let i = 0; i < 4; i++) { const x = V[i * 4], y = V[i * 4 + 1], z = V[i * 4 + 2], q = V[i * 4 + 3]; VP[i * 4] = a * x + jx * z * -1; VP[i * 4 + 1] = b * y + jy * z * -1; VP[i * 4 + 2] = c * z + d * q; VP[i * 4 + 3] = -z; }
    this.cam = { f, r, u, tan, eye: e, V, VP };
    // light: sun direction comes FROM the light
    const kd = norm(env.keyDir || [.4, .8, .5]), hs = (env.shadowSize || 14) / 2, dp = env.shadowDepth || 60, lr = norm(cross([0, 1, .001], kd)), lu = cross(kd, lr), px = 2 * hs / this.SH, fc = env.shadowAt || cam.at, cx = Math.round(dot(fc, lr) / px) * px, cy = Math.round(dot(fc, lu) / px) * px, cz = dot(fc, kd) + dp * .55;
    const LVP = new Float32Array([lr[0] / hs, lu[0] / hs, -kd[0] * 2 / dp, 0, lr[1] / hs, lu[1] / hs, -kd[1] * 2 / dp, 0, lr[2] / hs, lu[2] / hs, -kd[2] * 2 / dp, 0, -cx / hs, -cy / hs, cz * 2 / dp - 1, 1]), kc = mul(lin(env.key || '#fff2dd'), env.keyPower ?? 2.6), so = env.softness ?? 1;
    this.lamps = (scene.lamps || []).map(l => { const pw = (l.power ?? 1) * (l.flicker ? 1 + l.flicker * (vnoise(t * 9 + l.p[0] * 7, l.p[2] * 3) - .5) : 1); return { ...l, range: l.range || 7, col: mul(lin(l.c || '#ffb45c'), pw * 3), d: lampFar(l, cam, f, ty) }; }).sort((p, q) => p.d - q.d).slice(0, 16);
    const L = this.L = { uEye: e, uKeyDir: kd, uKey: kc, uAmbT: mul(lin(env.ambTop || '#8fa4d8'), env.ambPower ?? .9), uAmbB: mul(lin(env.ambBottom || '#6a4a5c'), env.ambPower ?? .9), uFogC: mul(lin(env.fog || env.skyHor || '#c9d6ea'), env.fogPower ?? 1), uFog: [env.fogDensity ?? .01, env.fogStart ?? 6, env.fogHeight ?? 0, env.fogSun ?? .5], uRim: mul(lin(env.rim || env.ambTop || '#8fa4d8'), env.rimPower ?? .35), uRes: [w, h], uSub: s, uInk: env.ink ?? 1.5, uInkC: lin(env.inkColor || '#1a1020'), uInkGlow: .25, uSoft: so, uBias: px * 1.6 + .004, uLVP: LVP, uShP: [clamp(.05 * so * 7 / hs, .001, .05), 1.1 * so * dp / hs * .045, .8 / this.SH, .035 * so * 7 / hs], uT: t };
    const mv = (scene.movers || []).filter(m => m.g && m.copies && m.copies.length); for (const m of mv) { const k = m.copies.length, A = m.arr && m.arr.length >= k * 16 ? m.arr : (m.arr = new Float32Array(k * 16)); m.copies.forEach((c, i) => { A.set(c.m || M_ID, i * 16); const q = c.tint ? lin(c.tint) : [1, 1, 1]; A[i * 16 + 12] = q[0]; A[i * 16 + 13] = q[1]; A[i * 16 + 14] = q[2]; A[i * 16 + 15] = c.glow || 0; }); gl.bindBuffer(gl.ARRAY_BUFFER, m.g.inst); gl.bufferData(gl.ARRAY_BUFFER, A.subarray(0, k * 16), gl.DYNAMIC_DRAW); }
    const solids = () => { for (const g of scene.statics || []) { gl.bindVertexArray(g.vao1); gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0, 1); } for (const m of mv) { gl.bindVertexArray(m.g.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.g.n, gl.UNSIGNED_INT, 0, m.copies.length); } };
    const figs = scene.figs || [], F = (p, g, ri, up) => { this.use(p, { uAt: g.at, uRi: ri, uUp: up, uBox: g.box, uFlip: [g.flip ? -1 : 1, 0], uLay: g.layer }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }, tilt = (ri, up, a) => { const q = (a || 0) * DEG; return [add(mul(ri, Math.cos(q)), mul(up, -Math.sin(q))), add(mul(up, Math.cos(q)), mul(ri, Math.sin(q)))]; };
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    // shadow map (once for every picture is enough, unless something moves fast)
    if ((!s || env.shadowEvery) && !this.bare) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF); gl.viewport(0, 0, this.SH, this.SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.4, 2.5); this.use(P.sh, { uVP: LVP, uV: V, uT: t, uWind: env.wind ?? 1 }); this.tex(P.sh, 'uArt', 0, this.artT.t, true); solids(); const hd = norm([kd[0], 0, kd[2]]), sr = norm(cross([0, 1, 0], hd)); gl.bindVertexArray(this.vaoF); for (const g of figs) if (g.shadow !== false) { this.use(P.figp, { uVP: LVP, uV: V, uId: 1, uNv: [0, 0, 1], uSub: 0, uAlpha: g.a ?? 2 }); this.tex(P.figp, 'uFig', 0, this.figT.t, true); const fl = dot(sr, r) < 0 ? -1 : 1, [a1, a2] = Math.abs(f[1]) > .8 ? tilt(g.right || r, g.up || u, g.lean) : tilt(mul(sr, fl), [0, 1, 0], g.lean); /* seen from above a figure lies flat */ F(P.figp, g, a1, a2); } gl.disable(gl.POLYGON_OFFSET_FILL); }
    // directions, distances, ids
    this.into(this.tG); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.use(P.pre, { uVP: VP, uV: V, uT: t, uWind: env.wind ?? 1 }); this.tex(P.pre, 'uArt', 0, this.artT.t, true); solids(); gl.bindVertexArray(this.vaoF);
    const fr2 = norm(cross([0, 1, 0], mul(f, -1))), fu = env.figsLean ? u : [0, 1, 0]; const place2 = g => { const ri = g.right || (Math.abs(f[1]) > .8 ? r : fr2), up = g.up || (Math.abs(f[1]) > .8 ? u : fu); return tilt(ri, up, g.lean); };
    figs.forEach((g, i) => { const [a1, a2] = place2(g); this.use(P.figp, { uVP: VP, uV: V, uId: 0, uNv: [0, 0, 1], uSub: s, uAlpha: g.a ?? 2 }); this.tex(P.figp, 'uFig', 0, this.figT.t, true); F(P.figp, g, a1, a2); }); if (this.bare) return;
    gl.disable(gl.DEPTH_TEST); if (!s) { this.post('ao', this.ao1, { uTan: tan, uRad: env.aoRadius ?? .55, uStr: env.ao ?? 1.5, uSeed: 0 }, { uG: this.tG }); this.post('aob', this.ao2, { uPx: [1 / this.ao1.w, 1 / this.ao1.h] }, { uA: this.ao1, uG: this.tG }); }
    // picture
    this.into(this.tC); const sk = env.sky || {}; this.use(P.sky, { uF: f, uR: r, uU: u, uTan: tan, uJit: [-jx, -jy], uTop: lin(sk.top || '#3f7fd0'), uMid: lin(sk.mid || '#7fb2ea'), uHor: lin(sk.hor || '#cfe3f7'), uSunDir: norm(sk.sunDir || env.keyDir || [.4, .8, .5]), uSunC: mul(lin(sk.sun || env.key || '#fff2dd'), sk.sunPower ?? 1), uCloud: lin(sk.cloud || '#ffffff'), uSkyP: [(sk.sunSize ?? 0) * DEG, sk.rays ?? 0, sk.stars ?? 0, sk.clouds ?? 0], uSkyQ: [sk.horizon ?? 0, sk.cloudScale ?? 1, sk.glow ?? 1, 0], uT: t }); this.tri();
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); const m = P.main; this.use(m, { ...L, uVP: VP, uV: V, uWind: env.wind ?? 1, uNK: env.bumps ?? 1, uCel: env.cel ?? .65, uEdge: env.edge ?? .5, uRM: env.roughMap ?? 1 }); this.lampsTo(m); this.tex(m, 'uAlb', 0, this.albT.t, true); this.tex(m, 'uNrm', 1, this.nrmT.t, true); this.tex(m, 'uArt', 2, this.artT.t, true); this.tex(m, 'uG', 3, this.tG.tex); this.tex(m, 'uAO', 4, this.ao2.tex); this.tex(m, 'uShC', 5, this.shT, false, this.sC); this.tex(m, 'uShD', 6, this.shT, false, this.sD); solids();
    const fp = P.fig; if (figs.length) { const lf = lin(env.fog || '#c9d6ea'), lm = Math.max(lf[0], lf[1], lf[2], .001), lk = (env.figLift ?? clamp(((env.fogDensity ?? .01) - .004) / .008)) * .045 / lm; this.use(fp, { ...L, uVP: VP, uV: V, uLiftF: mul(lf, lk) }); this.lampsTo(fp); this.tex(fp, 'uFig', 0, this.figT.t, true); gl.bindVertexArray(this.vaoF); const ft = env.figTint || '#ffffff', fs = env.figShade || ft, sd = env.figSide || [Math.sign(dot(kd, r)) || 1, -.6]; for (const g of figs) { const [a1, a2] = place2(g); this.use(fp, { uTint: lin(g.tint || ft), uShade: lin(g.shade || g.tint || fs), uSide: g.side || (g.flip ? [-sd[0], sd[1]] : sd), uGlow: g.glow || 0, uAlpha: g.a ?? 2 }); F(fp, g, a1, a2); } }
    // glass: thin, see-through, with the light of the place in it and a dark line where it turns away
    const GS = (scene.statics || []).filter(g => g.glass), GM = mv.filter(q => q.g.glass); if (GS.length || GM.length) { const p = P.glass; this.use(p, { ...L, uVP: VP, uV: V, uWind: env.wind ?? 1 }); this.lampsTo(p); this.tex(p, 'uShC', 0, this.shT, false, this.sC); this.tex(p, 'uShD', 1, this.shT, false, this.sD); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); for (const g of GS) { gl.bindVertexArray(g.vao1); gl.drawElementsInstanced(gl.TRIANGLES, g.glass, gl.UNSIGNED_INT, g.n * 4, 1); } for (const q of GM) { gl.bindVertexArray(q.g.vao); gl.drawElementsInstanced(gl.TRIANGLES, q.g.glass, gl.UNSIGNED_INT, q.g.n * 4, q.copies.length); } gl.disable(gl.BLEND); }
    // see-through things, far ones first
    const S = (scene.sprites || []).filter(q => (q.a ?? 1) > .003); if (S.length) { const Z = q => dot(sub(q.p, e), f); S.sort((x, y) => Z(y) - Z(x)); const N = Math.min(S.length, this.sprN), A = this.sprA, K = { glow: 0, flame: 1, smoke: 2, dust: 3, ring: 4, art: 6, cone: 7, streak: 9 }; for (let i = 0; i < N; i++) { const q = S[i], o = i * 16, cl = mul(lin(q.c || '#ffffff'), q.power ?? 1), sz = Array.isArray(q.s) ? q.s : [q.s, q.s]; A[o] = q.p[0]; A[o + 1] = q.p[1]; A[o + 2] = q.p[2]; A[o + 3] = 0; A[o + 4] = sz[0]; A[o + 5] = sz[1]; A[o + 6] = (q.turn || 0) * DEG; A[o + 7] = q.seed ?? i; A[o + 8] = cl[0]; A[o + 9] = cl[1]; A[o + 10] = cl[2]; A[o + 11] = q.a ?? 1; const kk = K[q.k] ?? 0; A[o + 12] = kk; if (kk === 9) { const dr = q.dir || [0, 1, 0]; A[o + 13] = dr[0]; A[o + 14] = dr[1]; A[o + 15] = dr[2]; } else { A[o + 13] = q.art ?? q.width ?? .15; A[o + 14] = 0; A[o + 15] = 0; } }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sprB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, A.subarray(0, N * 16)); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); const p = P.spr; this.use(p, { ...L, uVP: VP, uV: V, uCR: r, uCU: u }); this.lampsTo(p); this.tex(p, 'uG', 0, this.tG.tex); this.tex(p, 'uArt', 1, this.artT.t, true); gl.bindVertexArray(this.vaoS); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N); gl.disable(gl.BLEND); }
    gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
  }
}
