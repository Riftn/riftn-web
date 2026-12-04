#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
using namespace std;
constexpr int W=1456,H=192;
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
  return Color{min(c.r,255.f),min(c.g,255.f),min(c.b,255.f)}*.65f+Color{20,36,44}*(p*bell(d/.009f));
}
Color sky(float u,float v,float t){
  float x=7.583f*u+.24f*cosf(t),y=v+.042f*sinf(t);
  Color c=mix({10,78,188},{56,172,244},.1f+.75f*v+.11f*sinf(1.8f*x+t));
  float m=fbm(x*1.55f+3.f,y*1.74f+.061f*cosf(t));
  float n=fbm(x*2.3f+m*.85f+1.5f,y*2.65f+m*.35f+1.2f+.095f*sinf(t));
  float h=.31f+.49f*bell((x-4.5f)/.76f)+.50f*bell((x-7.8f)/.72f)+.32f*bell((x-.18f)/.81f)+.12f*sinf(x*3.14f);
  float w=fbm(x*5.f+.7f*m,y*5.5f+n-.065f*cosf(t));
  float d=v-1.29f-.145f*(1.f-bell((u-.57f)/.11f))+h+m*.42f+(n-.5f)*.65f+.17f*(w-.5f);
  float br=.38f+.44f*n+.30f*w+.26f*bell((d-.04f)/.09f)-.42f*d;
  c=mix(c,mix({62,131,209},{237,251,255},sat(br)),ease(-.035f,.085f,d)*.95f);
  float haze=(.4f+fbm(x*.8f+31,y*3.7f))*bell((v-.75f+.14f*sinf(2.f*x))/.145f);
  c=c+Color{16,17,14}*haze;
  return mix(c,{0,46,126},bell((v-.50f)/.40f)*(.50f-.37f*bell((u-.579f)/.092f)))*.55f;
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
void details(int style,float t){
  for(int n=0;n<360;n++){
    float u=hash2(n,11),v=hash2(n,12),s=hash2(n,13),a=hash2(n,14)*tau;
    float x=W*u,y=H*v,tw=.52f+.48f*sinf(a+2*t);
    switch(style){
      case 2:case 4:case 7:case 13:case 21:case 22:{
        if(style!=2&&style!=7&&v>.41f)continue;
        if(style==2||style==7){x+=21*sinf(t+a);y+=7*cosf(t+u*9);}
        Color c=Color{58,76,97}*(tw*(.3f+.7f*s));
        float r=.75f+1.15f*s*s;
        spot(x,y,r,r,0,c);
        if(s>.94f){spot(x,y,6,.69f,0,c*.49f);spot(x,y,.69f,5,0,c*.44f);}
        break;
      }
      case 5:{
        if(n>37)continue;
        x+=34*sinf(t+a);y=(H+36)*fract(v+t/tau)-18;
        float r=2.f+6.f*s,w=r*(.22f+.42f*abs(cosf(a+2*t)));
        spot(x,y,w,r,.68f*sinf(a+t),{27,19,24});
        spot(x+1,y,1.f,r*.84f,.68f*sinf(a+t),{13,8,8});
        break;
      }
      case 8:case 10:case 19:{
        if(style==19&&n>65)continue;
        x+=16*sinf(a+t);y=style==19?y+10*cosf(t+a):(H+16)*fract(v-t/tau)-8;
        Color c=(style==8?Color{120,42,8}:style==19?Color{85,104,28}:Color{93,72,28})*(tw*(.3f+.7f*s));
        spot(x,y,.85f+s,1.05f+s,-.25f,c);
        if(s>.72f)spot(x,y,5,5,0,c*.19f);
        break;
      }
      case 11:spot(x,(H+65)*fract(v+3*t/tau)-32,.73f,6+10*s,-.24f,Color{46,37,72}*(.35f+.65f*s));break;
      case 15:{
        float r=.7f+1.5f*s;
        spot(x+15*cosf(a+t),(H+9)*fract(v+(1+int(2*s))*t/tau)-4,r,r,0,Color{69,76,83}*(.38f+.57f*s));break;
      }
    }
  }
}
Color finish(int style,int i,int j,float t,Color c){
  float u=(i+.5f)/W,v=(j+.5f)/H,x=u*W/H;
  float phase=tau*x;
  float sheen=0;
  switch(style){
    case 0:return ribbon(u,v,t);
    case 1:return sky(u,v,t);
    case 4:{
      float edge=v-.28f-.12f*sinf(phase*.36f+t)-.085f*cosf(phase*.77f-t);
      float ray=.35f+.65f*noise(x*78+.83f*sinf(t)+v*3,1.8f*v+cosf(t));
      return c+Color{6,43,31}*(ray*(.37f*bell(edge/.14f)+.64f*bell(edge/.012f)));
    }
    case 6:{
      float w=sin(3*x+2.1f*v+.5f*sinf(t))+cosf(8*v+2.6f*sinf(2*x+t));
      float line=bell((w-.34f)/.055f)+.45f*bell((w-.56f)/.03f);
      return c+Color{23,25,28}*line;
    }
    case 8:{
      float f=fbm(x*2+.2f*cosf(t),v*2+.25f*sinf(t));
      return c+Color{31,9,2}*(bell((f-.53f)/.013f)*sat(c.r/84));
    }
    case 9:case 16:{
      float w=sinf(11*x+t+3*sinf(v*5+t))+1.2f*cosf(12*v+2*sinf(x*6-t))+.6f*sinf(12*x+16*v-t);
      return c+(style==9?Color{16,34,33}:Color{12,23,20})*(.53f*bell(w/.14f)+.6f*bell(w/.043f));
    }
    case 12:{
      float line=v-.53f-.4f*sinf(x*2.3f+.52f*sinf(t));
      return c+Color{19,43,57}*(bell(line/.012f)+.31f*bell(line/.08f))+
        Color{4,8,13}*(bell((fract(x*15+.32f*sinf(t))-.2f)/.10f));
    }
    case 13:{
      float d=hypotf(x-3.79f,v-.50f);
      return c+Color{77,41,15}*(bell((d-.33f)/.007f)*(.42f+.39f*cosf(t)));
    }
    case 14:{
      int column=i/13;
      float speed=1+int(3*hash2(column,2));
      float h=fract(v-speed*t/tau+hash2(column,3));
      int row=int(h*16),bit=(i%13)/3+5*int(fract(h*16)*5);
      float lamp=hash2(column*20+row,bit)>.53f&&i%13<9&&fract(h*16)<.84f?1.f:0.f;
      return c+Color{10,53,16}*(lamp*sq(1-h));
    }
    case 17:{
      int k=i/15;
      float amp=.035f+.35f*sq(.5f+.5f*sinf(4*t+.29f*k+2*sinf(.6f*k+t)));
      float level=abs(v-.5f);
      return c+Color{43,22,51}*((i%15<10&&j%6<4&&level<amp)?1.f:0.f);
    }
    case 18:{
      float ridge=v-.65f-.16f*sinf(1.93f*x+.29f*cosf(t))-.06f*sinf(5*x-t);
      float shadow=bell((ridge-.018f)/.024f);
      return c*(1-.14f*shadow)+Color{42,24,7}*(bell(ridge/.009f)+.23f*ease(.01f,.08f,ridge)*bell((fract((ridge+.024f*sinf(x*2+t))*39)-.41f)/.18f));
    }
    case 20:{
      float curve=v-.57f-.32f*sinf(2*x+.6f*sinf(t))-.16f*sinf(x*4-v+t);
      return c+Color{19,15,24}*(bell(curve/.009f)+.35f*bell(curve/.061f));
    }
    case 21: {
      float z=v-.59f;
      if(z<.014f)return c;
      float grid=bell((fract((x-3.79f)/(z+.18f)*1.23f)-.5f)/.029f);
      float h=bell((fract(2.1f/(z+.22f)+t/tau)-.5f)/.041f);
      return c+Color{42,9,34}*(max(grid,h)*ease(.02f,.21f,z));
    }
    case 22:{
      if(v<.68f)return c;
      float light=noise(x*51.f+.8f*sinf(t+j*.79f),j*3);
      return c+Color{39,46,55}*(bell((x-3.79f)/.69f)*ease(.45f,.91f,light)*bell((v-.74f)/.11f));
    }
    default:return c;
  }
}
int main(int argc,char**argv){
  if(argc!=3)return 2;
  int style=atoi(argv[1]),count=atoi(argv[2]);
  for(int k=0;k<count;k++){
    if(fread(pixels,1,sizeof(pixels),stdin)!=sizeof(pixels))return 3;
    float t=tau*k/count;
    for(int j=0;j<H;j++)for(int i=0;i<W;i++){
      auto p=pixels[j][i];
      scene[j][i]=finish(style,i,j,t,{float(p[0]),float(p[1]),float(p[2])});
    }
    details(style,t);
    for(int j=0;j<H;j++)for(int i=0;i<W;i++){
      auto p=pixels[j][i];Color c=scene[j][i];
      float l=.2126f*c.r+.7152f*c.g+.0722f*c.b;
      if(l>100){float extra=l-100;c=c*((100+extra/(1+extra/21))/l);}
      p[0]=clamp(c.r+.5f,0.f,255.f);p[1]=clamp(c.g+.5f,0.f,255.f);p[2]=clamp(c.b+.5f,0.f,255.f);
    }
    if(fwrite(pixels,1,sizeof(pixels),stdout)!=sizeof(pixels))return 4;
    fflush(stdout);
  }
}
