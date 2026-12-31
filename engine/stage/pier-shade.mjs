// Original twilight set for the walking demonstration. A distant estuary,
// layered roofs, thin clouds and two light sources painted in linear space.
export const quayVS = `
varying vec3 pt;
varying vec3 norm;
void main(){
   pt=(modelMatrix*vec4(position,1.)).xyz*.001;
   norm=normalize((modelMatrix*vec4(normal,0.)).xyz);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;
export const quayFS = `
varying vec3 pt;
varying vec3 norm;
uniform vec3 dye;
uniform float pass;
uniform vec3 lead;
uniform vec3 rear;
uniform float elapsed;

float salt(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1349,.1073,.1467));
 a+=dot(a,a.zxy+19.8);
 return fract((a.x+a.y)*a.z);
}
float gleam(float r,float w){return exp(-r*r/(w*w));}
float inside(float d,float radius,float blur){return 1.-smoothstep(radius-blur,radius+blur,d);}
float softHill(vec2 uv,float y,float phi){
 float h=y+.05*cos(6.5*uv.x+phi)+.028*cos(14.*uv.x+phi)+.009*sin(30.*uv.x);
 return 1.-smoothstep(h-.008,h+.008,uv.y);
}
vec3 town(vec2 uv,vec3 sky){
 float horizon=.507;
 for(int i=0;i<3;i++){
    float layer=float(i);
    float scale=.091+layer*.021;
    float u=(uv.x+.215*layer)/scale;
    float l=floor(u);
    float h=.045+(.17-layer*.039)*salt(vec2(l,6.+layer));
    float top=horizon+h;
    float dist=top-uv.y;
    float edge=.5-abs(fract(u)-.5);
    float slope=edge*.019;
    float mask=smoothstep(-.01,.01,dist+slope);
    vec3 indigo=mix(vec3(.198,.136,.231),vec3(.044,.039,.106),layer*.5);
    sky=mix(sky,indigo*(.82+.32*salt(vec2(l,layer))),.89*mask);
    vec2 win=(uv-vec2(layer*.517,horizon+.012))/(scale*vec2(.39,.33));
    vec2 pos=floor(win);
    float seed=salt(pos+layer);
    float radial=length(fract(win)-.5);
    vec3 window=mix(vec3(.163,.17,.391),vec3(.914,.423,.118),smoothstep(.59,.91,seed));
    sky+=.68*mask*window*gleam(radial,.214)*smoothstep(.38,.87,seed);
 }
 vec2 lights=uv*vec2(12.,13.);
 vec2 cell=floor(lights);
 float random=salt(cell);
 vec2 xy=fract(lights)-vec2(.255+.46*salt(cell+19.),.25+.43*random);
 float rank=smoothstep(.575,.99,random)*inside(abs(uv.y-.584),.113,.041);
 float r=length(xy);
 float disks=gleam(r,.321)*.39+inside(r,.107+.066*random,.032)*1.11;
 sky+=vec3(.937,.492,.16)*disks*rank;
 return sky;
}
vec3 skyLine(vec2 uv){
 float up=uv.y;
 float sun=distance(uv,vec2(-.599,.992));
 float blue=smoothstep(.67,1.44,up+.073*uv.x);
 vec3 sky=mix(vec3(.874,.371,.172),vec3(.396,.198,.339),smoothstep(.59,1.024,up));
 sky=mix(sky,vec3(.028,.042,.145),smoothstep(.705,1.219,up+.052*uv.x));
 sky=mix(sky,vec3(.009,.012,.048),.68*smoothstep(1.111,1.901,up));
 float bands=sin(34.*uv.y-2.1*uv.x+sin(7.*uv.x)+.018*elapsed)+.66*sin(54.*up+1.4*uv.x);
 sky+=vec3(.085,.022,.018)*gleam(bands-1.35,.57)*gleam(up-.841,.133);
 sky+=vec3(.265,.098,.049)*gleam(sun,.217)+vec3(.545,.333,.133)*gleam(sun,.085);
 sky=mix(sky,vec3(1.53,1.189,.776),inside(sun,.051,.0023));
 vec2 stars=uv*vec2(17.,17.);
 vec2 center=floor(stars);
 float bright=salt(center+53.);
 float shape=length(fract(stars)-.18-.645*vec2(bright,salt(center+85.)));
 float speck=gleam(shape,.019+.017*bright)*smoothstep(.38,.89,bright)*(.47+.29*sin(elapsed*.7+bright*50.));
 sky+=vec3(.66,.62,.754)*speck*smoothstep(.827,1.184,up);
 sky=mix(sky,vec3(.343,.212,.323),softHill(uv,.717,.31)*.68);
 sky=mix(sky,vec3(.213,.134,.244),softHill(uv,.641,3.7)*.74);
 sky=town(uv,sky);
 return sky;
}
vec3 water(vec2 p){
 float t=elapsed;
 float depth=smoothstep(-.227,.528,p.y);
 float wave=sin(p.y*172.+4.87*sin(p.x*11.+p.y*115.+t*.307)+t*.5);
 float riffle=sin(314.*p.y+5.42*sin(p.x*17.+p.y*26.-.381*t)+t*.67);
 float delta=wave*.018+riffle*.012;
 vec3 mid=mix(vec3(.035,.033,.092),vec3(.211,.139,.218),depth);
 float streak=gleam(p.x+.514-.065*wave,.081+.12*(1.-depth));
 mid+=vec3(.882,.401,.166)*streak*(.21+.32*smoothstep(0.,1.,wave+riffle));
 mid+=vec3(.295,.115,.045)*depth*pow(max(0.,cos(p.x*22.+10.*delta)),5.)*(.295+.217*riffle);
 return mid+vec3(.054,.037,.056)*(wave+riffle)*.47;
}
float contact(vec3 foot){
    float height=max(0.,foot.y);
    vec2 delta=(pt.xz-foot.xz)/vec2(.069+height*.55,.099+height*.55);
    float u=dot(delta,delta);
    return (.593*exp(-1.83*u)+.381*exp(-.48*u))*exp(-height*10.4);
}
vec3 boardwalk(vec3 p){
    float row=floor(9.7*p.z);
    float plank=.951+.095*salt(vec2(row,17.));
    float split=.5-abs(fract(p.z*9.7)-.5);
    plank*=1.-.46*inside(split,.007,.004);
    plank+=.021*sin(531.*p.z+2.*sin(13.*p.x)+p.x*16.)+.013*sin(330.*p.z-6.*p.x);
    float f=clamp(.6+p.z*.33,0.,1.);
    vec3 oak=mix(vec3(.069,.037,.052),vec3(.411,.224,.138),f);
    float moon=gleam(p.x+.49,.25);
    oak+=vec3(.219,.097,.047)*moon;
    oak*=.71+.29*smoothstep(-1.3,-.5,p.z);
    vec2 pole = vec2(abs(p.x)-.823, p.z+1.02);
    oak *= 1.-.73*gleam(length(pole*vec2(.72,1.)),.118);
    oak *= 1.-.24*gleam(pole.x+.24*pole.y,.109)*gleam(pole.y-.13,.37);
    float lantern=gleam(abs(p.x)-.662,.23)*gleam(p.z+.56,.79);
    oak+=vec3(.118,.043,.009)*lantern;
    float endSeam=abs(fract(p.x*.87+salt(vec2(row,1.)))-.5);
    plank*=1.-.32*inside(endSeam,.001,.005);
    float reach=length((p.xz-.5*(lead.xz+rear.xz)+vec2(.06,-.033))*vec2(.81,1.11));
    float penumbra=.408*gleam(reach,.34)*exp(-max(0.,min(lead.y,rear.y))*2.69);
    float soles=max(contact(lead),contact(rear));
    return oak*plank*(1.-penumbra)*(1.-.945*soles);
}
void main(){
    vec3 n=normalize(norm);
    vec3 sky=vec3(.0);
    if(pass<.5){
       float horizon=smoothstep(.493,.506,pt.y);
       sky=mix(water(pt.xy),skyLine(pt.xy),horizon);
    }else if(pass<1.5){
       if(cameraPosition.y<2.)discard;
       sky=boardwalk(pt);
    }else{
       float l=max(.0,dot(n,normalize(vec3(-.66,.802,.371))));
       vec3 view=normalize(cameraPosition*.001-pt);
       float soft=pow(1.-max(0.,dot(n,view)),2.);
       vec3 sunset=vec3(.44,.306,.291)+vec3(.485,.27,.172)*l+vec3(.21,.123,.09)*soft;
       sky=dye*sunset;
       if(pass<2.5)sky*=.82+.18*smoothstep(.03,.53,pt.y);
       else if(pass<3.5){
           sky+=vec3(.433,.244,.089)*pow(l,8.);
           sky+=vec3(.155,.075,.043)*soft;
       }else if(pass<4.5){
           sky=mix(vec3(.704,.22,.069),vec3(1.33,.743,.315),smoothstep(-.52,.73,n.z-.39*n.y));
           sky*=.913+.087*sin(pt.y*293.);
       }else if(pass<5.5){
           sky=mix(dye*.17,dye*1.03,smoothstep(-.72,.85,n.y-.53*n.z));
       }else sky=vec3(2.,1.101,.441);
    }
    if(pass < .5) {
      // The two lanterns cast a broader glow than their paper shades.
      vec3 ray=pt-cameraPosition*.001;
      vec2 back=(cameraPosition*.001+ray*((-.888-cameraPosition.z*.001)/min(-.001,ray.z))).xy;
      float lantern=gleam(distance(back,vec2(-.662,.585)),.162)+gleam(distance(back,vec2(.662,.776)),.163);
      sky+=vec3(.246,.086,.012)*lantern;
    }
    gl_FragColor=vec4(sky,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;
