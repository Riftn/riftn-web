import type { YearSlide } from './year';

/**
 * The world behind each page, as GLSL. A scene answers one question, how bright is this spot, and is
 * asked once per character rather than once per pixel, so even the deep ones are cheap.
 * `u` is 0 in the middle, 1 across a phone, y up. `T` runs on, one unit every eight seconds.
 */
const COMMON = /* glsl */ `
#define P 6.2831853
uniform float T;
// A scene with colours of its own says here which one this spot has.
vec3 hue=vec3(0);
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float fb(vec2 p,int o){float a=.5,s=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*n2(p);p=r2(.6)*p*2.03+7.1;a*=.5;}return s;}
vec2 L(float r){return r*vec2(cos(P*T),sin(P*T));}
float line(float d,float w){return smoothstep(w,0.,abs(d));}
`;

/** Falling down a square tunnel. */
const TUNNEL = /* glsl */ `
float scene(vec2 u){
  float c=0.,go=fract(T);
  for(int i=0;i<26;i++){
    float z=max((float(i)+1.-go*2.)/3.2,.02);
    vec2 o=vec2(.10*sin(z*.7),.16+.05*cos(z*.6));
    vec2 q=r2(z*.25)*((u-o)*z);
    vec2 b=abs(q)-.40;
    float d=abs(length(max(b,0.))+min(max(b.x,b.y),0.)-.22);
    float g=line(d,.010)*1.5+.006*exp(-d*5.)/(d+.015);
    c+=g*smoothstep(.12,.7,z)*exp(-z*.26)*(.55+.45*sin(atan(q.y,q.x)+z*2.));
  }
  return c*.62;
}`;

/** A striped sun going down over an endless grid. */
const SUNSET = /* glsl */ `
float scene(vec2 u){
  float hz=.06,c=0.;
  vec2 s=u-vec2(0,hz+.27);
  float r=length(s);
  if(u.y>hz){
    float bars=s.y<.07?step(mix(.62,.12,smoothstep(-.25,.07,s.y)),fract(s.y*18.-T*2.)):1.;
    c+=smoothstep(.262,.258,r)*bars*.75;
    c+=.06*exp(-max(r-.26,0.)*7.);
    c+=step(.994,h1(floor(u*vec2(110.,70.))))*smoothstep(.26,.4,r)*(.35+.35*sin(P*(T*2.+h1(floor(u*vec2(110.,70.))+3.))));
    return c+exp(-(u.y-hz)*14.)*.16;
  }
  float z=.22/(hz-u.y+.004),X=u.x*z*3.2,Z=z*2.4+T*4.,w=.018*z+.03;
  float a=smoothstep(w,0.,abs(fract(X)-.5)),b=smoothstep(w,0.,abs(fract(Z)-.5));
  c+=max(a,b)*.62*exp(-z*.13);
  c+=(exp(-abs(fract(X)-.5)*14.)+exp(-abs(fract(Z)-.5)*14.))*.08*exp(-z*.13);
  return c+.12*exp(-abs(u.x)*7.)*exp((u.y-hz)*3.);
}`;

/** The moon in front of the sun. The clock is drawn round it. */
const ECLIPSE = /* glsl */ `
float scene(vec2 u){
  vec2 q=u-vec2(0.,.17);
  float r=length(q),R0=.30,o=max(r-R0,0.);
  vec2 dir=q/max(r,.001);
  float ray=fb(dir*2.4+L(.16)+r*.35,5),fine=fb(dir*9.+r*.9-L(.12),4);
  float c=(exp(-o*5.2)*(.25+2.5*pow(ray,2.2))+exp(-o*16.)*1.6*fine)*.9+exp(-o*60.)*1.5;
  c*=smoothstep(R0-.003,R0+.004,r);
  float g=length(q-R0*vec2(.62,.78));
  c+=exp(-g*22.)*2.5+.010/(g+.02)*smoothstep(R0-.02,R0+.02,r);
  float s=h1(floor(u*vec2(120.,76.)));
  return c+step(.994,s)*(.3+.3*sin(P*(T*2.+s*50.)))*smoothstep(R0,R0+.12,r);
}`;

/** A fire that never goes out. */
const FIRE = /* glsl */ `
float scene(vec2 u){
  float y=u.y+.62;
  vec2 p=vec2(u.x*2.7,y*1.5-T*8.);
  p.x+=(fb(vec2(u.x*2.,y*2.-T*5.),3)-.5)*2.2*max(y,0.);
  float n=fb(p,5),tall=1.05+.75*fb(vec2(u.x*2.3+4.,T*2.4),3);
  float f=n*1.55+.34-max(y,0.)/tall*1.02;
  float c=smoothstep(.18,.95,f)*1.15+smoothstep(.7,1.1,f)*.6;
  vec2 g=vec2(u.x*22.+sin(u.y*7.+T*9.)*.8,u.y*13.-T*22.);
  float s=h1(floor(g));
  return c+step(.965,s)*smoothstep(.5,.1,length(fract(g)-.5))*smoothstep(1.7,.4,y)*.9;
}`;

/** A turning planet with everyone's lights on. */
const PLANET = /* glsl */ `
float scene(vec2 u){
  vec2 q=(u-vec2(0.,.10))/.47;
  float r=length(q),c=.22*exp(-max(r-1.,0.)*4.5)*step(1.,r);
  if(r<1.){
    vec3 n=vec3(q,sqrt(1.-r*r));
    n.xy=r2(.35)*n.xy;
    float lon=atan(n.x,n.z)+T*P*.35,lat=asin(clamp(n.y,-1.,1.));
    vec2 m=vec2(cos(lon),sin(lon))*cos(lat);
    float land=fb(m*1.7+vec2(lat*1.9,lat)+3.,5);
    float on=smoothstep(.47,.53,land);
    float lamps=step(.80,h1(floor(vec2(lon,lat)*22.)))*on;
    float web=max(line(fract(lon*24./P)-.5,.09),line(fract(lat*24./P)-.5,.09));
    float sun=.25+.75*smoothstep(-.7,.9,dot(n,normalize(vec3(-.6,.5,.6))));
    c=(on*.36+lamps*1.1+web*.10+.03)*sun+pow(1.-n.z,3.)*.5;
  }
  for(int i=0;i<3;i++){
    float f=float(i);
    vec2 e=r2(.5-f*.55)*q*vec2(1.,3.1-f*.5);
    float a=atan(e.y,e.x),back=step(0.,e.y)*step(r,1.);
    c+=line(length(e)-1.32-f*.12,.035)*(.12+.9*pow(.5+.5*cos(a-T*P*(1.+f*.5)-f*2.),14.))*(1.-back);
  }
  float s=h1(floor(u*vec2(120.,76.)));
  return c+step(.995,s)*step(1.1,r)*.5;
}`;

/** Sound leaving the middle in rings. */
const SONAR = /* glsl */ `
float scene(vec2 u){
  vec2 q=u-vec2(0.,.19);
  float r=length(q),a=atan(q.y,q.x),c=0.;
  for(int i=0;i<9;i++){
    float f=float(i),k=fract(T*1.5+f/9.),R0=.16+k*k*1.35;
    float wob=.030*k*(sin(a*7.+T*P*3.+f)+.7*sin(a*13.-T*P*4.+f*2.)+.5*sin(a*23.+f*5.));
    float d=r-R0-wob;
    c+=(line(d,.012+.016*k)*1.1+.0045/(abs(d)+.012))*(1.-k)*smoothstep(0.,.1,k);
  }
  float bars=floor(a/P*72.),v=.05+.17*pow(n2(vec2(bars*1.7,T*26.)),2.);
  c+=step(.24,r)*step(r,.24+v)*step(.3,fract(a/P*72.))*.42;
  return c;
}`;

/** Lights over a crowd with its hands up. */
const STAGE = /* glsl */ `
float scene(vec2 u){
  float c=0.,hz=fb(u*vec2(2.,2.6)+L(.3),5);
  for(int i=0;i<9;i++){
    float f=float(i)-4.;
    vec2 o=vec2(f*.155,.98),q=r2(f*.17+.24*sin(P*(T*1.5+f*.13)))*(u-o);
    float y=-q.y,w=.012+.085*y;
    c+=smoothstep(w,0.,abs(q.x))*smoothstep(0.,.04,y)*exp(-y*.85)*(.12+2.1*hz*hz)*(.6+.4*sin(P*(T*4.+f*.31)));
    c+=.0035/(length(u-o)+.012);
  }
  for(int j=0;j<4;j++){
    float f=float(j),n=7.+2.*f,X=u.x*n+f*3.7,s=h1(vec2(floor(X),f+20.));
    vec2 q=vec2((fract(X)-.5)/n,u.y+.30+.085*f-.05*s-.016*abs(sin(P*(T*4.+s))));
    float head=length(q*vec2(1.,.86))-.026,sh=max(abs(q.x)-.052,q.y+.03+q.x*q.x*9.);
    float arm=s>.55?max(abs(q.x-.045*sign(s-.78))-.009,abs(q.y-.02)-.085):1.;
    float d=min(min(head,sh),arm);
    c=mix(c,0.,smoothstep(.003,-.003,d));
    c+=.34*line(d,.010)*(1.-f*.18);
  }
  return c;
}`;

/** Ranges of numbers, rising. */
const PEAKS = /* glsl */ `
float scene(vec2 u){
  float c=0.;
  for(int i=0;i<44;i++){
    float f=float(i)/43.,y=mix(.62,-.86,pow(f,1.35)),sc=mix(.35,1.5,f),x=u.x/sc;
    float h=pow(fb(vec2(x*3.2+T*.5,f*7.)+L(.35),4),2.4)*2.6*exp(-x*x*5.)*sc*.42,d=u.y-(y+h);
    c=mix(c,0.,smoothstep(0.,-.004,d));
    c+=(line(d,.0034*sc)*1.1+.0011*exp(-abs(d)*40.)/(abs(d)+.004))*(.35+.9*f)*(.6+smoothstep(.03,.4,h/sc));
  }
  return c*.8;
}`;

/** A sea of dots, breathing. */
const FIELD = /* glsl */ `
float scene(vec2 u){
  float c=0.;
  for(int i=0;i<46;i++){
    float f=float(i)/45.,z=mix(5.2,.85,pow(f,.8)),y0=.20-.62/z*1.15,X=u.x*z*6.;
    for(int k=-1;k<=1;k++){
      float id=floor(X)+float(k),wx=id/6.;
      float h=.34*sin(wx*1.7+z*1.5+P*T)+.26*sin(wx*.9-z*2.1-P*T)+.2*fb(vec2(wx,z)+L(.2),2);
      vec2 o=vec2((id+.5)/(z*6.),y0+h*.525/z);
      float r=.0125/z*(1.15+h*.9),d=length(u-o),k1=exp(-(z-.85)*.16);
      c=mix(c,(.5+.7*smoothstep(-.2,.6,h))*k1,smoothstep(r,r*.7,d));
      c+=.0006*exp(-d*30.)/(d+.01)*k1;
    }
  }
  return c;
}`;

/** Hearts going up. */
const HEARTS = /* glsl */ `
float heart(vec2 p){p.x=abs(p.x);p.y+=.5;if(p.y+p.x>1.)return length(p-vec2(.25,.75))-.3535;vec2 a=p-vec2(0.,1.),b=p-.5*max(p.x+p.y,0.);return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y);}
float scene(vec2 u){
  float c=0.;
  for(int j=0;j<4;j++){
    float f=float(j),n=1.15+f*.95;
    vec2 g=u*n+vec2(f*3.1,-T*(2.6-f*.4)*1.3);
    for(int k=0;k<2;k++){
      vec2 h=g+float(k)*vec2(.5,.5),id=floor(h);
      float s=h1(id+f*17.+float(k)*5.);
      if(s<.62)continue;
      vec2 q=fract(h)-.5+vec2(.16*sin(P*(T*1.5+s*7.)),.1*(s-.7));
      float beat=1.+.13*pow(.5+.5*sin(P*(T*6.+s*4.)),6.),z=(.24+.18*s)*beat;
      float d=heart(r2(.35*sin(P*(T+s*9.)))*q/z)*z;
      c=mix(c,(.95-f*.22)*(.55+.45*smoothstep(.0,-.12,d)),smoothstep(.03,-.01,d)*step(f,s*6.));
      c+=.10*exp(-max(d,0.)*16.)*(1.-f*.2);
    }
  }
  return c*(.45+.55*smoothstep(-.9,.5,u.y));
}`;

/** Two strands that never leave each other. */
const HELIX = /* glsl */ `
float scene(vec2 u){
  vec2 q=r2(-.30)*(u-vec2(.0,.1));
  float c=0.,k=q.y*5.2-T*P;
  float best=-2.;
  for(int s=0;s<2;s++){
    float a=k+float(s)*P*.5,x=.33*sin(a),z=cos(a);
    float w=.036+.022*z,d=abs(q.x-x)/sqrt(1.+pow(.33*5.2*cos(a),2.)*.35);
    float body=smoothstep(w,w*.55,d)*(.40+.42*z);
    if(z>best){c=mix(c,body,smoothstep(w,w*.8,d));best=z;}else c=max(c,body);
    c+=.010*(1.2+z)/(d+.03);
  }
  float rung=fract(k/P*7.)-.5,at=(floor(k/P*7.)+.5)/7.*P,edge=abs(.33*sin(at));
  c+=line(rung,.16)*step(abs(q.x),edge)*(.26+.2*cos(at)*sign(q.x));
  float s=h1(floor(u*vec2(90.,56.)+vec2(0.,-floor(T*9.))));
  return c+step(.992,s)*.35;
}`;

/** The sea at night, the moon lying on it. */
const SEA = /* glsl */ `
float scene(vec2 u){
  float hz=.18,c=0.;
  vec2 m=u-vec2(.0,.52);
  if(u.y>hz){
    float r=length(m);
    c=smoothstep(.172,.166,r)*(.62+.5*fb(m*9.+2.,4))+.09*exp(-max(r-.17,0.)*5.);
    float cloud=fb(vec2(u.x*1.6+T*.5,u.y*6.),4);
    c=mix(c,c*.25+.10,smoothstep(.52,.75,cloud));
    return c+step(.995,h1(floor(u*vec2(120.,76.))))*.45*step(.2,r);
  }
  float z=.25/(hz-u.y+.012);
  vec2 p=vec2(u.x*z*2.2,z*2.6);
  float a=fb(p*vec2(1.,1.7)+vec2(T*.8,T*3.4),4),b=fb(p*vec2(1.6,3.)-vec2(T*1.1,-T*2.2)+9.,4);
  float w=1.-abs(a+b-1.)*2.6;
  float glint=pow(max(w,0.),3.),road=exp(-pow(u.x/(.10+.34*(hz-u.y)),2.));
  c=glint*(.17+1.15*road)*exp(-z*.05)+.05*road;
  return c+smoothstep(.80,.98,w)*.24*smoothstep(.2,-.5,u.y);
}`;

/** Code coming down like rain. */
const RAIN = /* glsl */ `
float scene(vec2 u){
  float c=0.;
  for(int j=0;j<3;j++){
    float f=float(j),n=34.+f*22.,id=floor(u.x*n),s=h1(vec2(id,f*9.+2.)),s2=h1(vec2(id,f*5.+31.));
    if(s<.28)continue;
    float head=fract(T*(1.2+2.2*s2)*(1.-f*.22)+s*7.);
    float d=fract(head-(.5-u.y*.42)+1.);
    c=max(c,(pow(1.-d,5.)*.62+smoothstep(.022,.0,d)*1.1)*(1.-f*.28));
  }
  return c;
}`;

/** A beam from above and dust in it. */
const SPOT = /* glsl */ `
float scene(vec2 u){
  float c=0.,hz=fb(u*vec2(3.,2.)+L(.3),5);
  for(int i=0;i<5;i++){
    float f=float(i)-2.;
    vec2 q=r2(f*.27+.05*sin(P*(T*1.5+f*.3)))*(u-vec2(f*.34,1.0));
    float y=-q.y,w=.02+.20*y;
    c+=pow(smoothstep(w,0.,abs(q.x)),1.5)*smoothstep(0.,.1,y)*exp(-y*.95)*(.25+1.6*hz*hz)*smoothstep(-.34,-.18,u.y+u.x*u.x*.6);
  }
  float r=length((u-vec2(0.,-.14))*vec2(1.,3.4));
  for(int i=0;i<5;i++)c+=.0040/(abs(r-.20-.13*float(i)-.02*sin(P*T+float(i)))+.006)*(1.-.17*float(i));
  c+=.55*exp(-r*r*9.)*(.6+.5*hz);
  vec2 g=u*vec2(26.,17.)+vec2(sin(u.y*5.+T*3.),-T*5.);
  return c+step(.93,h1(floor(g)))*smoothstep(.3,.0,length(fract(g)-.5))*.7*exp(-u.x*u.x*7.);
}`;

/** An arcade screen nobody is standing at. */
const ARCADE = /* glsl */ `
int bug(int k,int y){
  if(k==0)return int[8](0x104,0x088,0x1FC,0x376,0x7FF,0x5FD,0x505,0x0D8)[y];
  if(k==1)return int[8](0x070,0x1FC,0x3FE,0x6DB,0x7FF,0x124,0x2AA,0x505)[y];
  return int[8](0x020,0x0F8,0x1FC,0x3AE,0x7FF,0x2FA,0x401,0x28A)[y];
}
float sprite(vec2 p,int k){ivec2 c=ivec2(floor(p));if(c.x<0||c.y<0||c.x>10||c.y>7)return 0.;return float((bug(k,7-c.y)>>c.x)&1);}
float scene(vec2 u){
  float c=0.,beat=floor(T*12.),side=abs(mod(beat,16.)-8.)/8.-.5;
  vec2 q=vec2(u.x+side*.16,u.y-.86);
  for(int y=0;y<5;y++){
    vec2 g=vec2(q.x*3.3+.5,(q.y+float(y)*.262)/.215);
    float col=floor(g.x),s=h1(vec2(col,float(y)+3.));
    if(abs(col)>7.||g.y<0.||g.y>1.)continue;
    vec2 p=vec2(fract(g.x)*14.-1.5,g.y*10.-1.);
    p.x+=mod(beat+float(y),2.)<1.?0.:.5;
    float gone=step(.90,h1(vec2(col+floor(T*2.),float(y))));
    c=max(c,sprite(p,(y+1)/2)*(1.-gone)*(.95-.09*float(y)));
    c=max(c,gone*step(.62,h1(floor(p)+beat))*step(length(p-vec2(5.5,4.)),4.5)*.9);
  }
  float me=.42*sin(P*T*.75)+.2*sin(P*T*1.9);
  vec2 s=vec2(u.x-me,u.y+.60)*42.;
  c=max(c,(step(abs(s.x),4.)*step(abs(s.y),1.2)+step(abs(s.x),1.4)*step(abs(s.y-1.8),.9)+step(abs(s.x),.45)*step(abs(s.y-3.),1.))*.9);
  float shot=fract(T*5.);
  c=max(c,step(abs(u.x-me*.96),.008)*step(abs(u.y+.5-shot*1.4),.035));
  for(int i=0;i<3;i++){float f=float(i),k=fract(T*2.2+f*.37),x=(h1(vec2(f,floor(T*2.2+f*.37)))-.5)*.9;c=max(c,step(abs(u.x-x+.014*sign(sin(u.y*90.))),.008)*step(abs(u.y-.3+k*1.),.03)*.7);}
  return c+step(.994,h1(floor((u+vec2(0.,T*.25))*vec2(90.,56.))))*.35;
}`;

/** Coins, turning as they fall. */
const COINS = /* glsl */ `
float scene(vec2 u){
  float c=0.;
  for(int i=0;i<48;i++){
    float f=float(i),s=h1(vec2(f,3.)),q=h1(vec2(f,8.)),z=h1(vec2(f,15.));
    float R0=mix(.045,.17,z*z),fall=fract(q*5.-T*(.5+.9*z)*.8);
    vec2 p=u-vec2((s-.5)*1.7,fall*2.6-1.3);
    p=r2((s-.5)*1.2)*p;
    float turn=cos(P*(T*(1.+q)+s*3.)),w=max(abs(turn),.10);
    vec2 e=vec2(p.x/w,p.y);
    float r=length(e)/R0;
    if(r>1.35)continue;
    float side=length(vec2((p.x+sign(turn)*.012*(1.-w))/w,p.y))/R0;
    float face=smoothstep(1.,.94,r)*(.30+.35*w+.25*smoothstep(.12,.0,abs(p.x/R0+p.y/R0-turn*1.6)));
    face=mix(face,face*.38,smoothstep(.80,.76,r));
    vec2 b=abs(e/R0);
    face+=smoothstep(.03,.0,max(b.x+b.y,0.)-.44)*(1.-smoothstep(.0,.05,.22-(b.x+b.y)))*.5;
    c=mix(c,max(face,.20*step(side,1.)),smoothstep(1.02,.98,min(r,side))*(.4+.6*z+.2));
  }
  return c;
}`;

/** A ring turning over and over in the light. */
const RING = /* glsl */ `
vec3 turn(vec3 p){p.yz=r2(1.05+.42*sin(T*P*.5))*p.yz;p.xy=r2(.35*sin(T*P*.31))*p.xy;return p;}
float map(vec3 p){p=turn(p);float a=atan(p.x,p.z);vec2 q=vec2(length(p.xz)-1.05,p.y);q=r2(a*1.5+T*P)*q;vec2 b=abs(q)-.24;return (length(max(b,0.))+min(max(b.x,b.y),0.)-.16)*.7;}
float scene(vec2 u){
  vec3 o=vec3(0.,-.42,-5.4),d=normalize(vec3(u,1.55));
  float t=3.;
  for(int i=0;i<48;i++){
    float h=map(o+d*t);
    if(h<.004){
      vec3 p=o+d*t;vec2 e=vec2(.006,0.);
      vec3 n=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));
      vec3 l=normalize(vec3(-.5,.8,-.6));
      return .04+.55*max(dot(n,l),0.)+.9*pow(max(dot(reflect(d,n),l),0.),16.)+.3*pow(1.-max(dot(n,-d),0.),3.);
    }
    t+=h;
    if(t>8.)break;
  }
  float r=length(u-vec2(0.,.1));
  return .10*exp(-r*2.2)+step(.994,h1(floor(u*vec2(120.,76.))))*.45;
}`;

/** Everything at once, going out in all directions. */
const LIGHTSPEED = /* glsl */ `
float scene(vec2 u){
  u-=vec2(0.,.16);
  float r=length(u),a=atan(u.y,u.x)/P,c=0.;
  for(int i=0;i<4;i++){
    float fi=float(i),N=90.+70.*fi,x=a*N+fi*.3,s=h1(vec2(floor(x),fi*7.+3.));
    if(s<.38)continue;
    float z=fract(s*7.+T*(1.+floor(s*2.))),q=z*z*1.5,len=.10+.5*z;
    c+=smoothstep(.5,0.,abs(fract(x)-.5)*(1.6+3.*s))*smoothstep(q+len,q+len*.6,r)*smoothstep(q,q+len*.5,r)*(.3+1.2*z);
  }
  return c*(smoothstep(0.,.16,r)+.25)+.012*exp(-r*5.)/(r+.04);
}`;

/** Fireworks over a snowy wood by a lake, under the northern lights. The one scene with colours of its own. */
const WISHES = /* glsl */ `
const float SHORE=-.30;
vec3 paint(float k){k=floor(k*6.);return k<1.?vec3(1.,.74,.22):k<2.?vec3(1.,.22,.42):k<3.?vec3(.25,.85,1.):k<4.?vec3(.72,.42,1.):k<5.?vec3(.30,1.,.55):vec3(1.,.45,.85);}
vec3 rocket(vec2 u,float slot,float wide){
  float t=T*2.3+slot*.381,n=floor(t),k=fract(t),a=h1(vec2(n,slot*7.+1.)),b=h1(vec2(n+3.,slot*5.+2.)),e=h1(vec2(n+9.,slot*3.+4.));
  vec2 o=vec2(((mod(slot*2.+floor(slot/3.),6.)+.2+.6*a)/6.-.5)*wide,.26+.50*b);
  vec3 one=paint(e),two=paint(fract(e+.37));
  if(k<.2){
    float f=k/.2,y=mix(SHORE,o.y,1.-(1.-f)*(1.-f)),d=y-u.y;
    float x=u.x-o.x-.012*sin(u.y*30.+slot);
    return vec3(1.,.8,.5)*step(0.,d)*smoothstep(.007,.0,abs(x))*exp(-d*9.)*1.3;
  }
  float g=(k-.2)/.8,R0=(.30+.20*e)*(1.-exp(-4.6*g)),fade=pow(1.-g,1.4);
  vec2 q=u-o;q.y+=.17*g*g;
  float r=length(q),an=atan(q.y,q.x)/P+.5;
  vec3 c=one*(.0016*exp(-g*9.)/(r*r+.0016)+.012*exp(-r*7.)*fade);
  if(r>R0*1.25+.02)return c;
  for(int s=0;s<3;s++){
    float f=float(s),N=30.-8.*f,x=an*N+f*.37+e*5.,id=mod(floor(x),N),h=h1(vec2(id,n+f*13.+slot)),far=R0*(1.-.30*f)*(.80+.26*h);
    float side=abs(fract(x)-.5-(h-.5)*.4)*P*r/N,tail=pow(smoothstep(far*(.05+.60*g),far,r),1.1)*step(r,far);
    float glow=smoothstep(.0085,.001,side)*tail*(.35+.65*fade)+smoothstep(.018,.004,length(vec2(side,r-far)))*1.7;
    float spark=g>.45?.35+1.3*step(.55,h1(vec2(id+f*40.,floor(T*90.)))):1.;
    c+=mix(s==1?two:one,vec3(1),.35*exp(-g*5.)+.25*step(.8,h))*glow*fade*spark*1.5;
  }
  return c;
}
float tree(vec2 q,float tall){
  float y=q.y/tall;
  if(y<0.||y>1.)return 0.;
  float tier=fract(y*5.),w=tall*.36*(1.-y)*(.55+.6*(1.-tier));
  return step(abs(q.x),max(w,.003));
}
float scene(vec2 u){
  float wide=max(size.x/min(size.x,size.y*.62),1.05),wet=0.;
  if(u.y<SHORE){
    wet=1.;
    float d=SHORE-u.y;
    u.x+=(n2(vec2(u.x*7.,d*60./(1.+d*4.)-T*7.))-.5)*(.02+.12*d);
    u.y=SHORE+d*1.05;
  }
  vec3 c=vec3(0);
  // The night itself: stars in three sizes, thickest along the milky way.
  vec2 w=r2(.55)*(u-vec2(.05,.42));
  float dust=fb(w*vec2(2.2,5.)+3.,5),way=exp(-w.y*w.y*13.)*smoothstep(.30,.75,dust);
  c+=mix(vec3(.20,.30,.85),vec3(.62,.36,.95),n2(w*2.+5.))*(way*.16+.030*smoothstep(1.2,-.3,u.y));
  c+=vec3(.16,.34,.95)*.13*exp(-max(u.y-SHORE,0.)*2.6);
  for(int i=0;i<3;i++){
    float f=float(i);vec2 g=floor(u*(74.+f*34.)+f*19.);float s=h1(g+f*3.);
    c+=mix(vec3(.75,.85,1.),vec3(1.,.86,.66),h1(g+7.))*step(.9945-.016*way,s)*(.42-.09*f)*(.55+.45*sin(P*(T*3.+s*60.)));
  }
  // Northern lights hang in folds.
  for(int i=0;i<2;i++){
    float f=float(i),low=.02+.17*f+.10*sin(u.x*2.6+T*2.+f*2.)+.05*sin(u.x*6.-T*3.);
    float up=u.y-low,fold=.25+.75*pow(n2(vec2(u.x*13.+sin(T*2.+u.x*3.)*2.,T*1.5+f*9.)),1.6);
    c+=mix(vec3(.15,1.,.62),vec3(.55,.30,1.),smoothstep(.0,.42,up))*smoothstep(-.03,.03,up)*exp(-max(up,0.)*7.)*fold*(.34-.10*f);
  }
  float falling=fract(T*.55),sx=h1(vec2(floor(T*.55),4.));
  if(falling<.12){vec2 q=r2(.42)*(u-vec2((sx-.3)*wide*.6-falling*5.*.5+.3,.86-falling*1.1));c+=vec3(.9,.95,1.)*smoothstep(.006,.0,abs(q.y))*step(0.,q.x)*exp(-q.x*9.)*1.2;}
  for(int i=0;i<6;i++)c+=rocket(u,float(i),wide*.92);
  // The far shore: snow on the hills, then the wood.
  float hill=SHORE+.055+.09*fb(vec2(u.x*1.9+8.,1.),4);
  if(u.y<hill)c=vec3(.42,.55,.95)*(.11+.30*smoothstep(.020,.0,hill-u.y)+.05*n2(u*vec2(30.,60.)));
  for(int j=0;j<2;j++){
    float f=float(j),n=9.+7.*(1.-f),x=u.x*n+f*3.3,id=floor(x),s=h1(vec2(id,f+3.));
    float tall=(.10+.12*s)*(.75+.45*f);
    vec2 q=vec2((fract(x)-.5+(s-.5)*.4)/n,u.y-SHORE-.045+.03*f);
    if(tree(q,tall)>0.){
      float snow=smoothstep(.55,.95,fract(q.y/tall*5.+.25*sin(q.x*300.)));
      c=mix(vec3(.0,.012,.012),vec3(.40,.56,.95),snow*.55)*(.35+.65*f);
    }
  }
  // Snow down to the water.
  float bank=SHORE+.018+.012*sin(u.x*9.);
  if(u.y<bank)c=vec3(.66,.78,1.)*(.15+.20*smoothstep(.012,.0,bank-u.y));
  // One tree is dressed for Christmas.
  vec2 q=vec2(u.x-max(.32,wide*.30),u.y-SHORE-.035);
  if(abs(q.x)<.014&&q.y<=0.&&q.y>-.03)c=vec3(.5,.26,.10)*.35;
  float tall=.40;
  if(tree(q,tall)>0.){
    vec2 g=floor(vec2(q.x*62.,q.y*46.));float s=h1(g+2.);
    c=vec3(.02,.24,.10)*(.35+.9*fract(q.y/tall*5.));
    c+=step(.70,s)*paint(fract(s*17.))*(.55+.75*step(.4,fract(s*9.+T*4.)));
    c+=vec3(1.,.8,.35)*line(fract(q.y/tall*4.-q.x*3.2)-.5,.10)*.8;
  }
  vec2 st=q-vec2(0.,tall+.012);
  float ray=length(st);
  c+=vec3(1.,.86,.42)*(smoothstep(.030,.012,ray*(1.+.5*cos(atan(st.x,st.y)*5.)))*1.6+.0004/(ray*ray+.0012)*(.8+.2*sin(P*T*4.)));
  if(wet>.5)c*=.85*(.55+.7*n2(vec2(u.x*16.,u.y*90.-T*9.)));
  else for(int i=0;i<3;i++){
    float f=float(i),n=13.+f*8.;vec2 g=u*n+vec2(sin(T*3.+f+u.y*4.)*.6,T*(9.+4.*f));float s=h1(floor(g)+f*11.);
    c+=vec3(.8,.9,1.)*step(.93,s)*smoothstep(.16,.02,length(fract(g)-.5-(vec2(s,fract(s*7.))-.5)*.5))*(.7-.15*f);
  }
  float l=max(c.r,max(c.g,c.b));
  hue=c/max(l,1e-4);
  return l;
}`;

export interface World {
  scene: string;
  /** Dark, middle and bright, as hex. The middle one is the page's own colour. */
  tones: [string, string, string];
  /** How far the scene is pushed. */
  gain: number;
  /** Characters picked at random instead of by weight. */
  wild?: boolean;
}

export const WORLDS: Record<YearSlide['type'], World> = {
  cover: { scene: TUNNEL, tones: ['#04240f', '#35f07a', '#eafff0'], gain: 1.6 },
  hours: { scene: SUNSET, tones: ['#2b1200', '#ff8a1f', '#fff0d6'], gain: 1.25 },
  clock: { scene: ECLIPSE, tones: ['#081433', '#4d8dff', '#f2f7ff'], gain: 1.1 },
  streak: { scene: FIRE, tones: ['#300600', '#ff4a1f', '#ffe9a8'], gain: 0.8 },
  people: { scene: PLANET, tones: ['#02232b', '#22d3ee', '#eafcff'], gain: 1.35 },
  stayed: { scene: SONAR, tones: ['#10103a', '#8183ff', '#f3f3ff'], gain: 1.3 },
  hosted: { scene: STAGE, tones: ['#2b1c00', '#ffc02e', '#fff7dc'], gain: 1.3 },
  reach: { scene: PEAKS, tones: ['#2b0420', '#ff3d9a', '#ffe9f4'], gain: 1.7 },
  fan: { scene: FIELD, tones: ['#170a2b', '#b06bff', '#ffffff'], gain: 1.5 },
  likers: { scene: HEARTS, tones: ['#33030c', '#ff4d6d', '#ffe6ea'], gain: 1.05 },
  friends: { scene: HELIX, tones: ['#012a20', '#2ee6b0', '#e8fff8'], gain: 1.15 },
  post: { scene: SEA, tones: ['#04203a', '#4cc2ff', '#f0faff'], gain: 1.25 },
  builds: { scene: RAIN, tones: ['#062b08', '#5dff6e', '#f0fff1'], gain: 1.15, wild: true },
  badge: { scene: SPOT, tones: ['#1a1433', '#b9a6ff', '#ffffff'], gain: 1.25 },
  games: { scene: ARCADE, tones: ['#1c2a00', '#c6ff3d', '#fbffe8'], gain: 1.1 },
  tips: { scene: COINS, tones: ['#2c1e00', '#ffd23f', '#fffbe6'], gain: 0.85 },
  kind: { scene: RING, tones: ['#2d0828', '#ff8bea', '#fff0fc'], gain: 1.15 },
  card: { scene: LIGHTSPEED, tones: ['#04240f', '#35f07a', '#eafff0'], gain: 1.9 },
  wishes: { scene: WISHES, tones: ['#2b1c00', '#ffcf5c', '#fffaf0'], gain: 1.2 },
};

/** Asks the scene a few times inside each character, so thin things do not flicker. */
export const sceneShader = (scene: string) => `#version 300 es
precision highp float;
out vec4 O;
uniform vec2 grid,size;
uniform vec3 lean;
uniform float gain;
${COMMON}
${scene}
void main(){
  float c=0.;vec3 own=vec3(0);
  for(int k=0;k<6;k++){
    vec2 j=vec2(fract(float(k)/6.+.08),fract(float(k)*.618+.3))-.5;
    float s=min(scene(((gl_FragCoord.xy+j)/grid-.5)*size/min(size.x,size.y*.62)*lean.z+lean.xy),4.);
    c+=s;own+=hue*(s+1e-3);
  }
  c=max(c/6.-.012,0.)*1.1;
  c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  O=vec4(pow(c,1./1.95)*gain,own/max(max(own.r,max(own.g,own.b)),1e-5)*step(1e-5,own.r+own.g+own.b));
}`;

/**
 * How one page becomes the next. `turn` is how far along it is (1 when it is over), which way it goes
 * (1 on, -1 back) and how high up the hand is that pulls it. What is marked on the old page leaves cell
 * by cell in the first half and lands on the new one in the second.
 */
const TURNING = /* glsl */ `
uniform vec3 turn;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float along(vec2 px){float s=turn.y>0.?1.-px.x/size.x:px.x/size.x;return clamp((s+.35*abs(px.y-turn.z)/size.y)/1.35,0.,1.);}
float leaves(vec2 px){return .01+.40*along(px)+.07*h1(floor(px/cell)+3.);}
float lands(vec2 px){return .52+.38*along(px)+.07*h1(floor(px/cell)+9.);}
vec2 curl(vec2 p){return vec2(n2(p*3.1+T*2.),n2(p*3.1+vec2(19.,7.)-T*2.))*2.-1.;}
`;

/** What was marked on the old page, in flight: every character flies from its old place to one on the new page. */
export const FLY_VERTEX = `#version 300 es
precision highp float;
in vec4 a;
out vec2 spot;
out vec4 tint;
flat out float seed;
out float lift;
uniform sampler2D marks,marks0;
uniform vec2 cell,size,finger;
uniform vec3 mid,high,mid0,high0;
#define P 6.2831853
uniform float T,late;
${TURNING}
// In the air they take the page's own colour, lighter ones as sparks.
vec3 colour(vec4 m,vec2 px,vec3 mi,vec3 hi,float calm){return m.a<.9&&m.a>.3?m.rgb/m.a:mix(mi,hi,(.12+.62*(.5+.5*sin(px.x/size.y*9.-px.y/size.y*7.+T*12.566)))*calm);}
void main(){
  vec2 from=(a.xy+.5)*cell,to=(a.zw+.5)*cell;
  float s=h1(a.xy+a.zw*1.7),go=leaves(from),t=(turn.x-late*.045-go)/(lands(to)-go);
  lift=0.;seed=s;spot=vec2(gl_VertexID&1,gl_VertexID>>1);
  if(t<=0.||t>=1.){gl_Position=vec4(2.,2.,2.,1.);tint=vec4(0);return;}
  float k=min(size.x,size.y*.62),air=sin(3.14159*t),e=t*t*(3.-2.*t);
  lift=air;
  vec2 at=mix(from,to,e);
  // They travel as a flock: neighbours take nearly the same bend, and part round the hand.
  at+=(curl(mix(from,to,.5)/k)*.30+vec2(s-.5,fract(s*7.)-.5)*.10)*k*air;
  at+=vec2(cos(T*P*2.+s*6.3),sin(T*P*2.+s*6.3))*.012*k*air;
  vec2 off=at-finger;float near=length(off)/k;
  at+=off/max(length(off),1.)*exp(-near*near*26.)*.16*k*air;
  float calm=mix(1.,step(.86,s)*1.6,air);
  float big=1.+air*(.15+1.1*s*s)-late*.18*air;
  vec2 px=at+(spot-.5)*cell*big;
  gl_Position=vec4(px.x/size.x*2.-1.,1.-px.y/size.y*2.,0.,1.);
  tint=vec4(mix(colour(textureLod(marks0,from/size,0.),from,mid0,high0,calm),colour(textureLod(marks,to/size,0.),to,mid,high,calm),smoothstep(.25,.8,t))*mix(1.,.45+.75*s,air),(1.-late*.36));
}`;

export const FLY_SHADER = `#version 300 es
precision highp float;
in vec2 spot;
in vec4 tint;
flat in float seed;
in float lift;
out vec4 O;
uniform sampler2D atlas;
uniform vec2 cell,glyphs;
uniform float T,late;
void main(){
  float n=fract(seed*57.+floor(T*40.+seed*9.)*.381);
  vec2 at=vec2(floor(n*glyphs.y),2.)*cell+min(spot*cell,cell-1.);
  float g=texelFetch(atlas,ivec2(at),0).a;
  O=vec4(tint.rgb*mix(.62,1.12,g),tint.a*max(g,mix(.9,.12,min(lift*3.,1.))));
}`;

/** How much of the scene is left at each character, on this page and on the one it turns from. Drawn once per page: it never moves. */
export const CALM_SHADER = `#version 300 es
precision highp float;
out vec4 O;
uniform vec2 cell,size;
uniform vec4 shade,shade0,quiet[8],quiet0[8];
// Words need quiet behind them: the scene sinks at the foot, and where a page starts with its title.
float hush(vec2 p,vec4 sh,vec4 q[8]){
  float up=1.-p.y/size.y,dim=smoothstep(sh.x,sh.y,up)*(1.-.88*smoothstep(sh.z,sh.w,up)),k=min(size.x,size.y*.62);
  for(int i=0;i<8;i++)if(q[i].z>0.){vec2 o=max(max(q[i].xy-p,p-q[i].zw),0.);dim*=1.-.86*smoothstep(.20,.0,length(o)/k);}
  return dim;
}
void main(){vec2 p=(floor(gl_FragCoord.xy)+.5)*cell;O=vec4(hush(p,shade,quiet),hush(p,shade0,quiet0),0,1);}`;

/** Turns each brightness into a character, and lays whatever the page marks over the scene in solid ones. */
export const TYPE_SHADER = `#version 300 es
precision highp float;
precision highp int;
out vec4 O;
uniform sampler2D world,marks,atlas,world0,marks0,calm;
uniform vec2 cell,grid,size,glyphs;
uniform vec3 low,mid,high,low0,mid0,high0,tap;
uniform vec2 finger;
uniform float T,reveal,foot,foot0;
uniform bool wild,wild0;
${TURNING}
float glyph(float i,float row,vec2 at){return texelFetch(atlas,ivec2(vec2(min(i,glyphs[row>1.5?1:0]-1.),row)*cell+at),0).a;}
vec3 tone(float l,vec3 lo,vec3 mi,vec3 hi){return l<.55?mix(lo,mi,l/.55):mix(mi,hi,(l-.55)/.45);}
bool owns(vec4 s){return max(s.g,max(s.b,s.a))>.5;}
vec4 spotAt(sampler2D w,vec2 p){ivec2 i=clamp(ivec2(p/cell),ivec2(0),ivec2(grid)-1);return texelFetch(w,ivec2(i.x,int(grid.y)-1-i.y),0);}
void main(){
  vec2 px=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y),c=floor(px/cell),at=floor(px-c*cell),mid2=(c+.5)*cell;
  ivec2 id=ivec2(c);
  float z=h1(c+.5),n=h1(vec2(c.x*3.1+c.y,floor(T*15.+z*7.)+.5));
  if(z>reveal){O=vec4(0,0,0,1);return;}
  bool fresh=reveal<1.&&z>reveal-.12;
  vec4 m=texture(marks,px/size);
  vec3 mi=mid,hi=high;float ends=foot;
  bool turning=turn.x<1.,old=false;
  if(turning){
    if(turn.x<lands(mid2))m=vec4(0);
    if(turn.x<leaves(mid2)){vec4 b=texture(marks0,px/size);if(b.a>.5){m=b;old=true;mi=mid0;hi=high0;ends=foot0;}}
  }
  float k=min(size.x,size.y*.62);
  vec3 back,ink;float g;
  if(m.a>.5){
    float turn=fract(T*1.5);
    if(m.a<.9){
      // A face as wide as the page crumbles at its foot.
      if(ends>0.&&z>(ends-mid2.y)/(size.y*.09)){O=vec4(0,0,0,1);return;}
      vec4 b=old?texture(marks0,mid2/size):texture(marks,mid2/size);
      vec3 q=m.rgb/m.a,far=b.a>.5&&b.a<.9?b.rgb/b.a:q;
      q=clamp((q-.5)*1.08+.5,0.,1.);
      float l=dot(far,vec3(.35,.5,.15));
      g=glyph(l<.06?1.:5.+floor(l*(glyphs.x-5.)),1.,at);
      // Every few seconds the picture falls back into characters, one line of it at a time.
      float scan=exp(-pow((c.y/grid.y-turn*1.5+.25)*11.,2.));
      back=mix(q*.74,far*.12,scan);ink=min(mix(q*1.14+.05,far*1.3+.10+mi*.18,scan),1.);
    }else{
      // Black round a mark, and the soft edge of the mark itself.
      float edge=min(m.r/.55,1.);
      if(edge<.02){O=vec4(0,0,0,1);return;}
      float sh=.5+.5*sin(px.x/size.y*9.-px.y/size.y*7.+T*12.566);
      float glint=exp(-pow((px.x+px.y*.5)/(size.x+size.y*.5)*3.-turn*5.+.6,2.)*9.);
      vec3 full=mix(mi,hi,.12+.62*sh);
      ink=m.r>.8?full:mi*.66;
      ink=mix(ink,vec3(1),glint*.55);
      g=glyph(floor(n*glyphs.y),2.,at);
      back=ink*.70*edge;ink=min(ink*1.12,1.)*edge;
    }
  }else{
    vec3 lo=low;bool loose=wild;
    vec2 left=texelFetch(calm,id,0).rg;
    float dim=left.x,l,haze,boil=0.;
    vec4 spot,near;
    if(turning){
      // The two scenes push through each other. What is bright in the old one holds on longest, what is
      // bright in the new one breaks through first, and both are swept along with the hand.
      float both=4.*turn.x*(1.-turn.x),dim0=left.y;
      vec2 sweep=(vec2(-turn.y*.34,0.)+curl(mid2/k)*.22)*k;
      float q=clamp((turn.x-.03-.55*along(mid2)+(spotAt(world,mid2).r*dim-spotAt(world0,mid2).r*dim0)*.20*both+(z-.5)*.12*both)/.34,0.,1.);
      vec4 was=spotAt(world0,mid2-sweep*q*q),now=spotAt(world,mid2+sweep*(1.-q)*(1.-q));
      float l0=was.r*dim0,l1=now.r*dim;
      boil=4.*q*(1.-q);
      l=mix(l0,l1,q)+boil*(.10+.34*n*n)*max(dim,dim0);
      lo=mix(low0,low,q);mi=mix(mid0,mid,q);hi=mix(high0,high,q);
      loose=(q<.5?wild0:wild)||n<boil*.6;
      vec3 c0=owns(was)?was.gba:mid0,c1=owns(now)?now.gba:mid;
      bool own=owns(was)||owns(now);
      spot=own?vec4(l,mix(c0,c1,q)):vec4(l,0,0,0);
      near=vec4(mix(l0,l1,q),spot.gba);haze=near.r;
    }else{
      spot=spotAt(world,mid2);l=spot.r*dim;
      near=texture(world,vec2(px.x,size.y-px.y)/size);haze=near.r*dim;
    }
    float hd=length(mid2-finger)/k,td=length(mid2-tap.xy)/k;
    l+=.30*exp(-hd*hd*34.)*(.4+n)+exp(-pow((td-tap.z*1.7)*11.,2.))*max(1.-tap.z,0.)*step(.001,tap.z)*.8;
    l=clamp(l,0.,1.);
    bool own=owns(spot);
    vec3 col=own?mix(spot.gba*min(l/.5,1.),vec3(1),smoothstep(.8,1.05,l)*.6):tone(l,lo,mi,hi);
    back=(own?near.gba*.26:mi*.13)*haze*haze+col*.07*l;
    if(l<.03){g=n>.988?glyph(1.,0.,at):0.;ink=mi*.5;}
    else{ink=col*.92;g=loose?glyph(floor(h1(vec2(c.x*7.+c.y,floor(T*9.+z*13.)))*glyphs.y),2.,at):glyph(floor(l*glyphs.x+n*1.5-.5),l>.5?1.:0.,at);}
  }
  if(fresh){g=glyph(floor(n*glyphs.y),2.,at);ink=high;}
  O=vec4(mix(back,ink,g),1);
}`;
