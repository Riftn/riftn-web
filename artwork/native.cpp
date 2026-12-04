#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
using namespace std;
constexpr int W=1820,H=240;
constexpr float tau=6.28318530718f;
struct Color {
  float r,g,b;
  Color operator+(Color q)const{return {r+q.r,g+q.g,b+q.b};}
  Color operator*(float s)const{return {r*s,g*s,b*s};}
};
unsigned char pixels[H][W][3];
Color scene[H][W];
float sq(float v){return v*v;}
float sat(float v){return clamp(v,0.f,1.f);}
float bell(float u){return expf(-u*u);}
float fract(float u){return u-floorf(u);}
float ease(float lo,float hi,float x){float f=sat((x-lo)/(hi-lo));return f*f*(3-2*f);}
Color mix(Color a,Color b,float t){return a*(1-t)+b*t;}
float hash2(int x,int y){
  uint32_t a=uint32_t(x)*0x9e3779b1u+uint32_t(y)*0x9e3779b9u;
  a^=a>>16;a*=0x7feb352d;a^=a>>15;a*=0x846ca68b;a^=a>>16;
  return (a>>8)*(1.f/16777216.f);
}
float noise(float x,float y){
  int i=floorf(x),j=floorf(y);
  float a=ease(0,1,x-i),b=ease(0,1,y-j);
  return (hash2(i,j)*(1-a)+hash2(i+1,j)*a)*(1-b)+(hash2(i,j+1)*(1-a)+hash2(i+1,j+1)*a)*b;
}
float fbm(float x,float y){
  float s=0,a=.51f;
  for(int k=0;k<7;k++){
    s+=a*noise(x,y);
    float u=1.72f*x+1.1f*y+2.17f;
    y=-1.1f*x+1.72f*y+3.81f;x=u;a*=.49f;
  }
  return s;
}
Color ribbon(float u,float v,float t){
  float a=.37f+.13f*sinf(t),b=.64f+.09f*cosf(t);
  float d=v-(.07f+.92f*cosf((u-a)*7.15f)+.22f*sinf(12*u-t));
  float e=v-(.74f-.68f*cosf((u-b)*8.8f)+.13f*sinf(10*u+t));
  float l=v-(.75f-.58f*sinf(9*u+.95f*cosf(t))+.17f*cosf(5*u+t));
  float p=.18f+.68f*bell((u-.55f-.1f*sinf(t))/.24f)+.28f*bell((u-.02f)/.16f);
  Color c=mix({9,27,110},{10,74,246},.40f+.40f*cosf(9*u-1.4f*v+1.5f*sinf(t)));
  c=c+Color{6,28,60}*bell((v-.2f)/.52f);
  c=c+Color{3,81,94}*(bell(d/.33f)*p)+Color{47,89,94}*(bell(d/.10f)*p);
  c=mix(c,{9,43,180},.65f*ease(-.05f,.12f,d));
  c=c+Color{4,54,110}*(bell(e/.37f)*p)+Color{32,107,106}*(bell(e/.085f)*p);
  c=c+Color{76,93,96}*(bell(e/.016f)*p*.55f);
  c=mix(c,{10,28,132},(.6f-.25f*sinf(15*u+t))*ease(.00f,.1f,e));
  c=c+Color{6,44,92}*bell(l/.27f)+Color{15,48,62}*bell(l/.046f);
  c=c+Color{44,74,50}*(bell((v-1.08f)/.19f)*bell((u-.26f-.14f*sinf(t))/.18f));
  c=c+Color{44,90,90}*(bell((v+.07f)/.24f)*bell((u-.84f-.08f*sinf(t))/.14f));
  c=c*(1-.23f*bell((v-.5f)/.31f));
  c=c+Color{58,81,93}*(.75f*bell(e/.009f)+.45f*bell(l/.009f));
  c=c*(.67f+.33f*ease(-.009f,.009f,d)) + Color{0,21,70}*(1-ease(-.013f,.004f,d));
  return Color{min(c.r,255.f),min(c.g,255.f),min(c.b,255.f)}*.65f+Color{20,36,44}*((p+.5f)*bell(d/.006f));
}
Color sky(float u,float v,float t){
  float x=7.583f*u+.24f*cosf(t),y=v+.042f*sinf(t);
  Color c=mix({10,78,188},{56,172,244},.1f+.75f*v+.11f*sinf(1.8f*x+t));
  float m=fbm(x*1.55f+3.f,y*1.74f+.061f*cosf(t));
  float n=fbm(x*2.3f+m*.85f+1.5f,y*2.65f+m*.35f+1.2f+.095f*sinf(t));
  float h=.31f+.49f*bell((x-4.5f)/.76f)+.50f*bell((x-7.8f)/.72f)+.32f*bell((x-.18f)/.81f)+.12f*sinf(x*3.14f);
  float w=fbm(x*5.f+.7f*m,y*5.5f+n-.065f*cosf(t));
  float d=v-1.29f-.145f*(1.f-bell((u-.57f)/.11f))+h+m*.42f+(n-.5f)*.65f+.17f*(w-.5f);
  float br=.24f+.59f*n+.21f*w+.38f*bell((d-.03f)/.052f)-.43f*d;
  c=mix(c,mix({62,131,209},{237,251,255},sat(br)),ease(-.008f,.014f,d)*.95f);
  float haze=(.4f+fbm(x*.8f+31,y*3.7f))*bell((v-.75f+.14f*sinf(2.f*x))/.145f);
  c=c+Color{16,17,14}*haze;
  return (mix(c,{0,46,126},bell((v-.50f)/.40f)*(.35f-.26f*bell((u-.579f)/.092f)))+Color{38,56,69}*bell((d-.017f)/.015f))*.71f;
}
void spot(float x,float y,float rx,float ry,float skew,Color ink){
  for(int j=max(0,int(y-2*ry));j<=min(H-1,int(y+2*ry+1));j++){
    float px=x+skew*(j-y);
    for(int i=max(0,int(px-2*rx));i<=min(W-1,int(px+2*rx+1));i++){
      float lum=expf(-sq((i-px)/rx)-sq((j-y)/ry));
      scene[j][i]=scene[j][i]+ink*lum;
    }
  }
}


constexpr float ratio=float(W)/H, center=ratio*.565f;
constexpr float aa=1.f/H;
float line(float d,float width){return 1-ease(width-aa,width+aa,abs(d));}
float below(float d){return ease(-aa,aa,d);}
float dist(float x,float y){return sqrtf(x*x+y*y);}
float pulse(float s){return .5f+.5f*cosf(s);}
Color rgb(int hex){return {float(hex>>16),float((hex>>8)&255),float(hex&255)};}
Color blend(int a,int b,float f){return mix(rgb(a),rgb(b),sat(f));}
float ridge(int n,float x){
  float freq=1.f+.31f*n;
  float f=x*freq+8.17f*n;
  return .155f*sinf(f*1.63f)+.085f*sinf(f*3.06f+8)+.045f*sinf(f*7.24f)
       +.024f*sinf(16*f)+.068f*(fbm(f*5,2.55f*n)-.5f);
}
float terrain[8][W],forest[3][W];
void prepare(){
  for(int i=0;i<W;i++){
    float x=(i+.5f)/H;
    for(int k=0;k<8;k++)terrain[k][i]=ridge(k,x);
    for(int layer=0;layer<3;layer++){
      float h=.68f+.12f*layer+.45f*terrain[layer+3][i];
      float f=x*(22-layer*5);
      int b=floorf(f);
      float z=1-abs(fract(f)-.5f)*2;
      float top=(.05f+.047f*layer)*(.5f+hash2(layer,b));
      forest[layer][i]=h-top*sat(z+.11f*sinf(29*z)+.12f*hash2(i,layer));
    }
  }
}
Color horizon(int i,float x,float v,float t,bool night){
  float dx=x-center;
  float h=.635f,sy=(night?.315f:.47f)+(night?.014f:.052f)*cosf(t);
  float r=night?.159f:.22f;
  float d=dist(dx,v-sy);
  Color c=night ? blend(0x020c2a,0x266496,v/h):blend(0x35154c,0xaf3641,v/h);
  c=c+(night?rgb(0x1b3651):rgb(0x412117))*bell(dx/1.25f);
  c=c+(night?rgb(0x133762):rgb(0x752809))*(bell(d/.54f)*.74f);
  float cloud=noise(x*2.5f+.21f*sinf(t),v*45)+.38f*noise(6*x,v*108+.21f*cosf(t));
  if(!night)c=mix(c,blend(0x561640,0xf79063,v*2),.66f*ease(.86f,.98f,cloud)*(1-bell(dx/.4f)));
  c=c*(night?.68f:.63f);
  c=mix(c,night?rgb(0xd0f7ff):blend(0xffae44,0xff7c28,v),below(r-d));
  if(night)c=mix(c,rgb(0x102c53),below(r*.88f-dist(dx-.072f,v-sy+.029f)));
  if(v>h){
    float z=(v-h)/(1-h);
    float f=noise((10-6*z)*dx+.85f*sinf(t+70*z),z*69+.85f*cosf(t));
    float beam=bell(dx/(.14f+.25f*z));
    c=night?blend(0x0a3e62,0x040e29,z):blend(0xd24932,0x692251,z);
    c=c*(.65f+.45f*f);
    c=c+(night?rgb(0x92d9fa):rgb(0xffd073))*(beam*(.2f+1.2f*ease(.38f,.55f,f)));
    c=c+rgb(0x403433)*(ease(.71f,.82f,f)*(.5f+.5f*cosf(51*z)));
  }
  for(int k=0;k<4;k++){
    float edge=.355f+.116f*k+.63f*terrain[k][i]+.35f*bell(dx/(1.18f-.17f*k));
    if(k<3&&v>h+.018f*k)continue;
    Color land=night?blend(0x184562,0x03091a,k*.34f):blend(0xb63e53,0x210e30,k*.33f);
    c=mix(c,land,below(v-edge));
  }
  return c;
}
Color northern(int i,float x,float y,float t){
  Color c=blend(0x020d2e,0x064849,y);
  for(int k=0;k<3;k++){
    float h=.32f+.14f*k+.15f*sinf(2.4f*x+t+k*.72f)+.064f*cosf(5*x-t+k);
    float d=y-h;
    float light=.6f+.4f*noise(19*x-3*y+1.34f*sinf(t),k);
    float ray=.64f+.36f*noise(149*x-28*y+2*cosf(t),k+2);
    float glow=(.96f*expf(-abs(d)*(d>0?40:6))+.22f*bell(d/.008f))*light*ray;
    c=c+(k==0?rgb(0x534dce):k==1?rgb(0x0dffc5):rgb(0x64fa96))*glow;
  }
  c=mix(c,rgb(0x102941),below(y-.67f-.64f*terrain[1][i]));
  for(int k=0;k<3;k++)c=mix(c,blend(0x0e2a38,0x04091c,k*.5f),below(y-forest[k][i]));
  return c;
}
Color winter(int i,float x,float y){
  Color c=blend(0x142b57,0xb4d8ee,y+.1f);
  for(int k=0;k<3;k++){
    float m=.2f+.18f*k+terrain[k+3][i];
    float ridgeDist=y-m;
    float shade=terrain[k+3][min(i+5,W-1)]-terrain[k+3][max(0,i-5)];
    Color stone=blend(0x3c5778,0x1c314d,.5f*k);
    Color light=blend(0x7696b3,0xd8eeff,ease(-.024f,.024f,shade));
    float cap=below(.135f+.04f*sinf(x*24)+.051f*noise(45*x,32*y)-ridgeDist);
    c=mix(c,mix(stone,light,cap),below(ridgeDist));
  }
  for(int k=1;k<3;k++) c=mix(c,blend(0x182d47,0x081427,.5f*k),below(y-forest[k][i]+.11f));
  return c;
}
Color dunes(float x,float y,float t){
  Color c=blend(0x51213f,0xff9657,1.9f*y);
  c=mix(c,rgb(0xffcc82),below(.145f-dist(x-center,y-.28f-.02f*sinf(t))));
  for(int k=0;k<5;k++){
    float p=(1.9f+.35f*k)*x+1.7f*k+.07f*cosf(t);
    float d=y-.31f-.136f*k-.114f*sinf(p)-.037f*cosf(p*2);
    float shade=ease(-.2f,.05f,cosf(p)+1.7f*d);
    Color sand=mix(blend(0x9e402d,0x251027,k*.24f),blend(0xffaa4c,0x8a2321,k*.24f),shade);
    float ripples=cosf(178*d+11*x+.75f*sinf(t+x));
    sand=sand*(.91f+.068f*ripples*shade)+rgb(0x66341f)*line(d,.004f);
    c=mix(c,sand,below(d));
  }
  return c;
}
Color synth(int i,float x,float y,float t){
  float dx=x-center;
  Color c=blend(0x1b0744,0xcb2875,y*1.5f);
  float disc=dist(dx,y-.383f);
  float stripe=y<.345f?1:ease(.1f+.72f*(y-.345f),.17f+.72f*(y-.345f),fract(y*21+.07f*cosf(t)));
  c=c+rgb(0x6f1730)*bell(disc/.6f);
  c=mix(c,blend(0xffce51,0xfb2f6b,y*1.7f),below(.302f-disc)*stripe);
  for(int k=0;k<3;k++){
    float d=y-.46f-.065f*k-.58f*terrain[2+k][i]-.17f*bell(dx/.71f);
    c=mix(c,blend(0x551553,0x0c0a30,.45f*k)+rgb(0x7f2b76)*line(d,.004f),below(d));
  }
  if(y>.67f){
    float z=y-.67f;
    float vp=z+.065f;
    float a=abs(fract(dx/vp*.52f+.5f)-.5f)*vp;
    float b=abs(fract(.69f/vp+2*t/tau)-.5f)*vp*vp;
    c=blend(0x321453,0x0b082b,2.7f*z);
    c=c+rgb(0x8a33e0)*(max(line(a,.002f),line(b,.0016f))*ease(0,.032f,z));
    c=c+rgb(0x811248)*bell(dx/.44f);
  }
  return c;
}

Color fluid(int k,float x,float y,float t){
  float f=1.82f*x+1.52f*y+.63f*sinf(t);
  float g=5.2f*y+1.27f*sinf(f*1.41f)+.52f*cosf(3.2f*x-t)+.46f*sinf(2.5f*y+t);
  float wave=sinf(g)+.43f*sinf(f*2.68f-y*3+t)+.15f*cosf(f-y*9);
  if(k==6){
    float l=12+21*pulse(3*g)+41*bell((wave+.56f)*4)+138*bell((wave-.44f)*4)+81*bell((wave-1.03f)*6);
    l+=98*line(wave-.36f,.026f)+74*line(wave+.63f,.016f);
    l*=.45f+.55f*ease(-.66f,-.635f,wave);
    l*=.54f+.46f*ease(.415f,.434f,wave);
    l+=54*line(wave-.428f,.008f)+43*line(wave+.81f,.011f);
    return {l*.92f,l*.98f,l*1.07f+4};
  }
  if(k==20){
    Color c=mix(rgb(0x406bb0),rgb(0xe481a0),pulse(g*.92f+f*.6f));
    c=mix(c,rgb(0x3acebb),.72f*pulse(wave*4.2f+t));
    c=mix(c,rgb(0xfdbc86),.58f*bell((wave-.38f)/.29f));
    float band=fract(wave*1.9f+g*.13f);
    return c*(.48f+.52f*band)+rgb(0x685864)*line(band-.97f,.021f);
  }
  Color c=blend(0x020e30,0x0649bf,pulse(4*x+.54f*tau*sinf(t)+2*y));
  float flap=.24f*sinf(x*1.88f+t)+.08f*cosf(4*x-t);
  float p=fract((x+.28f*y+.04f*sinf(x+t))*4.6f);
  float v=y+flap+.15f*p;
  c=c+rgb(0x00a4e9)*bell((v-.58f)*8)+rgb(0x225bd3)*bell((v-.25f)*7);
  c=c*(.53f+.43f*p)+rgb(0x508cc1)*(line(p-.93f,.018f)*(.36f+.64f*pulse(f)));
  return c;
}
Color starfield(int k,float x,float y,float t){
  if(k==13){
    float dx=x-center,dy=y-.5f,d=dist(dx,dy);
    float a=atan2f(dy,dx);
    float corona=.72f+.25f*sinf(9*a+t)+.18f*sinf(31*a-t);
    Color c=blend(0x170620,0x9c2214,bell(dx/1.6f));
    c=c+rgb(0xff4b0a)*(bell((d-.34f)/.105f)*corona)+rgb(0xff9e1a)*bell((d-.34f)/.03f);
    c=mix(c,rgb(0x090516),below(.337f-d));
    float flare=bell((d-.344f)/.011f)*(.7f+.28f*sinf(3*a+t));
    return c+rgb(0xffe69f)*flare;
  }
  if(k==7){
    float px=x-center,py=(y-.49f+.139f*px)*3.1f;
    float r=dist(px,py),ang=atan2f(py,px);
    float n=fbm(x*8,y*11);
    float spiral=cosf(3*ang-7*logf(.21f+r)+.42f*cosf(t)+2.1f*n);
    float arms=powf(sat(.5f+.5f*spiral),4)*bell(r/2.4f);
    Color space=blend(0x09051d,0x461271,bell((y-.5f+.1f*px)/.46f));
    space=space+rgb(0x6729b1)*(bell(r/1.85f)*n)+rgb(0xa83bea)*(arms*(.35f+n));
    return space+rgb(0xff96e3)*bell(r/.35f)+rgb(0xe087b6)*(.55f*bell((spiral-.79f)/.075f)*bell(r/2.f));
  }
  float z=y-.53f-.19f*sinf(2.2f*x+.7f*cosf(t))-.073f*cosf(3.7f*x-t);
  float p=fbm(2*x+.25f*cosf(t),y*3+.16f*sinf(t));
  float q=fbm(6*x+2.7f*p,6*y+.6f*p+.2f*sinf(t));
  Color c=rgb(0x020923);
  float a=z+.57f*(q-.5f);
  c=c+rgb(0x154aca)*(bell(a/.29f)*p*1.6f);
  c=c+rgb(0x1d9adb)*(bell(a/.072f)*q);
  c=c+rgb(0x4c6bee)*(bell((z-.19f)/.2f)*ease(.25f,.7f,p));
  return c;
}
Color volcanic(float x,float y,float t){
  float a=fbm(2.3f*x+.14f*cosf(t),y*2+.19f*sinf(t));
  float b=fbm(x*4+2.1f*a,3.9f*y+a+.1f*sinf(t));
  float d=abs(a*.79f+b*.48f-.628f);
  Color c=blend(0x150710,0x610d09,b*1.2f);
  c=c*sat(.63f+.58f*b)+rgb(0xf02800)*bell(d/.048f);
  c=c+rgb(0xff9e0b)*bell(d/.014f)+rgb(0xffbb69)*line(d,.0031f);
  return c;
}
Color lagoon(float x,float y,float t){
  float xx=x*4+.38f*cosf(8*y+2*x+t),yy=y*4+.41f*sinf(5*x+t);
  int a=floorf(xx),b=floorf(yy);
  float one=5,two=5;
  for(int j=b-1;j<=b+1;j++)for(int i=a-1;i<=a+1;i++){
    float d=sq(xx-i-.5f-.34f*sinf(t+hash2(i,j)*tau))+sq(yy-j-.5f-.37f*cosf(t+hash2(j,i)*tau));
    if(d<one){two=one;one=d;}else two=min(two,d);
  }
  float edge=two-one;
  Color c=blend(0x02365b,0x069b9b,.43f+.36f*sinf(2.8f*x+3*y+t)+.3f*one);
  return c+rgb(0x21a6a4)*(.25f*bell(edge/.09f))+rgb(0x7de7cc)*(.73f*bell(edge/.019f));
}
Color bullion(float x,float y,float t){
  Color c=rgb(0x1c0c02);
  for(int k=0;k<5;k++){
    float d=y-.25f-.13f*k-.23f*sinf(x*1.7f+.32f*k+.52f*cosf(t))-.07f*cosf(x*4.4f+t+.46f*k);
    float g=pulse(x*2.4f-2*t+k*1.35f);
    c=c+rgb(0x9c4b0b)*(bell(d/.13f)*(.29f+.62f*g));
    c=c+rgb(0xe39425)*(line(d,.005f)*(.26f+.74f*g));
    c=c+rgb(0x9e6b28)*(line(d+.018f,.002f)*g);
  }
  return c;
}
Color city(float x,float y,float t){
  Color c=blend(0x090b35,0xc5297d,y*1.3f);
  for(int k=0;k<3;k++){
    float u=(x+.04f*k)*(9-2*k);
    int b=floorf(u);
    float r=hash2(b,9+k),w=fract(u);
    float roof=.09f+.55f*r+.17f*k;
    if(y<roof){
      if(abs(w-.55f)<.018f&&y>roof-.09f&&r<.36f)c=rgb(0x812665);
      continue;
    }
    Color base=blend(0x221140,0x050920,k*.5f);
    Color lamp=blend(0x09b5ee,0xff247b,pulse(r*137));
    float lit=hash2(int(u*5),int(y*27)+k);
    float flash=.74f+.26f*sinf(r*61+t*2);
    if(fract(w*5)<.5f&&fract(y*27)<.45f&&lit>.57f)base=base+lamp*(.52f*flash);
    if(w<.028f||y<roof+.009f)base=base+lamp*.56f;
    if(r>.73f&&w>.66f&&w<.84f&&y<roof+.21f)base=base+lamp*(flash*(.54f+.26f*sinf(247*y)));
    c=base;
  }
  return c;
}
Color matrix(int i,int j,float t){
  int col=i/18;
  float offset=fract(float(j)/H-hash2(col,5)-t/tau*(1+int(hash2(col,8)*2)));
  float h=offset*12;
  int n=int(h);
  float f=hash2(col,n);
  int row=int(fract(h)*20.f);
  int pos=i%18;
  float intensity=sq(1-offset)*(.5f+.5f*hash2(col,10));
  Color c=rgb(0x020c09)+rgb(0x0a4a23)*intensity;
  if(pos<3||pos>14||row<2||row>16)return c;
  bool ink=(row<4||row>14||pos<5||pos>12);
  if(f>.5f)ink=(pos==11||pos==12||(row==4&&pos>=8)||(row==5&&pos>=6)||row>=15);
  if(ink)c=c+mix(rgb(0x29ef5e),rgb(0xb2ffaa),bell(offset/.065f))*intensity;
  return c;
}
Color beats(int i,int j,float x,float y,float t){
  int w=18,k=i/w;
  float amp=.065f+.39f*sq(.47f+.26f*sinf(3*t+1.24f*k)+.19f*cosf(6*t-.49f*k)+.14f*sinf(k*.23f+t));
  Color ink=blend(0x7535fc,0xff2b91,pulse(.86f*x+t));
  Color c=rgb(0x0a082a)+ink*(.31f*bell((y-.5f)/.32f));
  float v=abs(y-.5f);
  if(i%w<13&&v<amp&&j%7<5)c=c+ink*(.62f+.42f*v)+rgb(0x264e64)*pulse(x*1.6f+3*t);
  if(i%w<13&&line(v-amp-.021f,.0045f))c=c+rgb(0x8b79d2);
  return c;
}
Color garden(int i,float x,float y,float t){
  float shaft=.5f+.5f*sinf(9*x+3*y+sin(t));
  Color c=blend(0x021b21,0x35721f,bell((x-center)/1.8f));
  c=c*(.53f+.42f*shaft)+rgb(0x1b2f0d)*noise(7*x+y*1.4f,1);
  for(int k=0;k<3;k++){
    int ix=int((x+.05f*y)*(5-k));
    float w=fract((x+.05f*y)*(5-k));
    float f=hash2(ix,k);
    if(abs(w-.5f)<.017f+.13f*sq(f))c=c*(.68f-.19f*k);
    if(y>forest[k][i]+.09f)c=mix(c,rgb(0x030e11),.55f);
  }
  return c;
}
Color base(int k,int i,int j,float x,float y,float t){
  switch(k){
    case 0:return ribbon(x/ratio,y,t);
    case 1:return sky(x/ratio,y,t);
    case 2:case 7:case 13:return starfield(k,x,y,t);
    case 3:case 22:return horizon(i,x,y,t,k==22);
    case 4:return northern(i,x,y,t);
    case 5:return blend(0x370b32,0xad4364,.2f+.6f*y+.18f*cosf(2*x));
    case 6:case 12:case 20:return fluid(k,x,y,t);
    case 8:return volcanic(x,y,t);
    case 9:return lagoon(x,y,t);
    case 10:return bullion(x,y,t);
    case 11:return city(x,y,t);
    case 14:return matrix(i,j,t);
    case 15:return winter(i,x,y);
    case 16:return blend(0x02232f,0x0c6161,.46f+.26f*sinf(x*3+y*5+.35f*cosf(t))+.25f*noise(8*x,8*y));
    case 17:return beats(i,j,x,y,t);
    case 18:return dunes(x,y,t);
    case 19:return garden(i,x,y,t);
    default:return synth(i,x,y,t);
  }
}

void disk(float x,float y,float r,Color ink,float alpha=1){
  for(int j=max(0,int(y-r-1));j<=min(H-1,int(y+r+1));j++)
    for(int i=max(0,int(x-r-1));i<=min(W-1,int(x+r+1));i++){
      float a=sat(.5f+r-dist(i-x,j-y));
      scene[j][i]=mix(scene[j][i],ink,a*alpha);
    }
}
void petal(float x,float y,float r,float a,Color col){
  float c=cosf(a),s=sinf(a);
  for(int j=max(0,int(y-r-1));j<=min(H-1,int(y+r+1));j++)
    for(int i=max(0,int(x-r-1));i<=min(W-1,int(x+r+1));i++){
      float p=((i-x)*c+(j-y)*s)/r,q=((j-y)*c-(i-x)*s)/r;
      float d=sq(p)+sq(q/(.51f+.18f*p))+.36f*bell(q/.12f)*ease(.51f,1,p);
      scene[j][i]=mix(scene[j][i],col*(.85f+.15f*p),sat((1-d)*r*.48f));
    }
}
void flowers(float t){
  for(int s=0;s<4;s++){
    float root=s<2?0:W-1;
    float dir=s<2?1:-1;
    for(int m=0;m<525;m++){
      float x=root+m*dir;
      float y=s%2?H+5-.29f*m+27*sinf(m*.017f):-.04f*H+.165f*m+19*cosf(m*.024f);
      disk(x,y,5-.008f*m,rgb(0x3b1230));
    }
    for(int n=0;n<32;n++){
      float f=hash2(s,n+2)*530,r=5+12*hash2(n+3,s+3);
      float x=root+f*dir,y=s%2?H+5-.29f*f+27*sinf(f*.017f):-.04f*H+.165f*f+19*cosf(f*.024f);
      y+=64*(hash2(n,33+s)-.5f);
      for(int k=0;k<5;k++){
        float a=k*tau/5+.03f*f+.06f*sinf(t+n);
        petal(x+.81f*r*cosf(a),y+.81f*r*sinf(a),r,a,blend(0xc62b69,0xffaec2,hash2(n,k)));
      }
      disk(x,y,r*.27f,rgb(0xffc878));
    }
  }
  for(int n=0;n<52;n++){
    float x=hash2(n,3)*W+61*sinf(t+n),y=(H+58)*fract(hash2(n,4)+t/tau)-29;
    petal(x,y,4+10*hash2(n,5),n+2*t,blend(0xff6895,0xffc4ca,hash2(n,9)));
  }
}
void fish(float t){
  for(int n=0;n<6;n++){
    float phase=t+n*1.74f;
    float xx=(.091f+.167f*n)*W+81*cosf(phase),yy=H*(.48f+.261f*sinf(phase*2));
    float angle=(n%2?3.14159f:0)+.34f*sinf(phase)+.23f*cosf(2*phase);
    float ca=cosf(angle),sa=sinf(angle),size=78+13*hash2(1,n);
    for(int j=max(0,int(yy-132));j<=min(H-1,int(yy+132));j++)
      for(int i=max(0,int(xx-141));i<=min(W-1,int(xx+141));i++){
        float p=((i-xx)*ca+(j-yy)*sa)/size;
        float q=((j-yy)*ca-(i-xx)*sa)/size;
        q+=.16f*sinf(3*phase+3*p)*sq(max(0.f,.34f-p));
        float z=abs(q);
        float w=.256f*sqrtf(sat(1-sq((p-.04f)/.94f)))*(.89f+.56f*p);
        float tail=max({-.79f-p-.65f, .79f+p,z-(.055f+.45f*(-p-.81f)),(-1.04f-.91f*z)-p});
        float side=sq((p-.06f+.51f*z)/.195f)+sq((z-.25f)/.145f);
        auto &col=scene[j][i];
        if(tail<0||side<1)col=mix(col,blend(0xefa041,0xffedca,z*3),.76f);
        if(p<-.9f||p>.98f||z>w)continue;
        float field=sinf(11*p+3.4f*q+n)+.75f*sinf(14*q-5*p+1.3f*n)+.44f*cosf(20*p+8*q);
        Color scales=field>-.06f?rgb(0xf8570c):rgb(0xffe6cb);
        if(field<-.99f&&n%3!=0)scales=rgb(0x101723);
        if(n%3==0)scales=blend(0xf13605,0xffab1a,.5f+.36f*field);
        if(p<.41f&&z<.035f)scales=mix(scales,rgb(0xffd695),.56f);
        if(sq(p-.68f)+sq(z-.165f)<.0013f)scales=rgb(0x130c1a);
        float streak=bell((q+.055f)/.037f);
        col=mix(col,scales*(1-.32f*z/max(.02f,w))+rgb(0x422d1b)*streak,sat((w-z)*size));
      }
  }
  for(int n=0;n<9;n++){
    float x=hash2(n,23)*W,y=H*hash2(n,51);
    float f=fract(2*t/tau+n*.53f),r=14+f*132;
    for(int j=max(0,int(y-r-2));j<=min(H-1,int(y+r+2));j++)
      for(int i=max(0,int(x-r-2));i<=min(W-1,int(x+r+2));i++){
        float d=dist(i-x,j-y)-r;
        scene[j][i]=scene[j][i]+rgb(0x9be5d7)*((1-f)*(.52f*bell(d/1.43f)+.21f*bell((d+7)/1.1f)));
      }
  }
}
void detail(int k,float t){
  if(k==5)flowers(t);
  if(k==7)for(int n=0;n<1080;n++){
    float r=.05f+3.3f*hash2(n,138);
    float a=(7*logf(.21f+r)-.42f*cosf(t)-1.02f+tau*(n%3))/3+.26f*(hash2(n,33)-.5f);
    float x=r*cosf(a),y=.49f-.139f*x+r*sinf(a)/3.1f;
    disk(H*(x+center),y*H,.71f+1.16f*hash2(n,88),rgb(0xf490ff),.48f+.36f*pulse(t+n));
  }
  if(k==16)fish(t);
  for(int n=0;n<580;n++){
    float u=hash2(n,3),v=hash2(n,7),s=hash2(n,1),a=hash2(n,53)*tau;
    float x=u*W,y=v*H,r=1+2*s*s;
    float tw=.35f+.65f*pulse(2*t+a);
    if(k==2||k==4||k==7||k==13||k==21||k==22){
      if(k!=2&&k!=7&&(v>.43f||abs(u*ratio-center)<.46f||n>238))continue;
      if(k==2||k==7){x+=19*cosf(a+t);y+=8*sinf(t+a);}
      Color ink=blend(0x70a6ff,0xfff7da,s)*tw;
      disk(x,y,r*.69f,ink,.83f);
      if(s>.95f){
        spot(x,y,r*3.2f,r*3.2f,0,ink*.23f);
        spot(x,y,1.1f,10,0,ink*.88f);spot(x,y,9,1.1f,0,ink*.88f);
      }
    }
    if(k==8||k==10||k==19){
      if(n>(k==19?95:k==8?156:430))continue;
      x+=21*sinf(t+a);y=k==19?y+13*cosf(t+a):(H+32)*fract(v-t/tau)-16;
      Color ink=(k==8?rgb(0xff6009):k==10?rgb(0xffc645):rgb(0xdafa36))*tw;
      spot(x,y,3.1f*r,3.1f*r,0,ink*.35f);
      disk(x,y,r,ink,.9f);
      if(k==10&&s>.95f){spot(x,y,15,1,0,ink);spot(x,y,1,13,0,ink);}
    }
    if(k==11&&n<265)spot(x,(H+100)*fract(v+3*t/tau)-50,.94f,8+17*s,-.28f,rgb(0x6b7dbb)*tw);
    if(k==15&&n<295){
      float z=(H+16)*fract(v+(1+int(2*s))*t/tau)-8;
      disk(x+16*cosf(a+t),z,r,rgb(0xdfedff),.47f+.42f*s);
    }
  }
}
int main(int argc,char**argv){
  if(argc<3)return 1;
  int k=atoi(argv[1]),frames=atoi(argv[2]);
  prepare();
  for(int f=0;f<frames;f++){
    float t=tau*f/frames;
    for(int j=0;j<H;j++)for(int i=0;i<W;i++)
      scene[j][i]=base(k,i,j,(i+.5f)/H,(j+.5f)/H,t);
    detail(k,t);
    for(int j=0;j<H;j++)for(int i=0;i<W;i++){
      auto p=pixels[j][i];Color c=scene[j][i];
      c=Color{min(c.r,255.f),min(c.g,255.f),min(c.b,255.f)};
      float light=.2126f*c.r+.7152f*c.g+.0722f*c.b;
      if(light>81){
        float diff=light-81;
        c=c*((81+diff/(1+diff/65))/light);
      }
      if(k==3){
        float dx=(i+.5f)/H-center,dy=(j+.5f)/H;
        float rad=dist(dx,dy-.47f-.052f*cosf(t));
        if(dy<.635f) c=mix(c,blend(0xffba62,0xf87433,dy)+rgb(0x231d12)*line(rad-.214f,.004f),.59f*below(.22f-rad));
      }
      p[0]=clamp(c.r+.5f,0.f,255.f);p[1]=clamp(c.g+.5f,0.f,255.f);p[2]=clamp(c.b+.5f,0.f,255.f);
    }
    if(fwrite(pixels,1,sizeof(pixels),stdout)!=sizeof(pixels))return 2;
  }
}
