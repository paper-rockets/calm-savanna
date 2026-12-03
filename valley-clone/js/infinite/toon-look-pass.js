// The colour part of the shading looks (toon-looks.js), run in the final screen pass (atmosphere-post.js) after
// tone mapping, so it covers everything drawn: ground, trees, buildings, water, sky. Works in display colour (0..1).
// Uses from the screen shader: d (distance of this pixel), vUv, uPixel, uLineW, uFar, uSunScreenPos, uAspect,
// distanceAt(), vlNoise(). uLook: 1 Ghibli toon, 2 Zelda, 3 Bluey 2D, 4 Studio Ghibli, 5 Pencil sketch, 6 Duo-tone comic.
export const LOOK_GLSL = `
  vec3 s=pow(clamp(gl_FragColor.rgb,0.,1.),vec3(1./2.2));
  float L=dot(s,vec3(.299,.587,.114));
  float ground=1.-step(uFar*.45,d);          // 0 on the open sky
  int look=int(uLook+.5);
  if(look==1){
    // Ghibli toon: clean colours, cool green-blue shadows, warm sunlit side
    s=mix(vec3(L),s,1.12);
    s=mix(s,s*vec3(.84,.92,1.1),(1.-smoothstep(.22,.5,L))*.55*ground);
    s=mix(s,s*vec3(1.05,1.03,.94),smoothstep(.55,.9,L)*.45);
  } else if(look==2){
    // Zelda: soft light, gentle saturation, a warm rim of light on edges where the sun is behind them
    s=mix(vec3(L),s,1.1);
    vec2 toSun=uSunScreenPos-vUv;toSun=length(toSun)>1e-4?normalize(toSun*vec2(uAspect,1.))/vec2(uAspect,1.):vec2(0.,1.);
    float px=max(1.,uLineW)*3.;
    float behind=distanceAt(vUv+toSun*uPixel*px);
    float anyEdge=max(max(distanceAt(vUv+vec2(uPixel.x*px,0.)),distanceAt(vUv-vec2(uPixel.x*px,0.))),max(distanceAt(vUv+vec2(0.,uPixel.y*px)),distanceAt(vUv-vec2(0.,uPixel.y*px))));
    float near=(1.-smoothstep(150.,700.,d))*ground;
    float rim=max(smoothstep(.12,.4,(behind-d)/max(d,1.)),smoothstep(.2,.6,(anyEdge-d)/max(d,1.))*.35)*near;
    s+=vec3(1.,.93,.74)*rim*.42;
    s=mix(s,s*vec3(.9,.96,1.06),(1.-smoothstep(.2,.5,L))*.4*ground);
  } else if(look==3){
    // Bluey 2D: bright, very saturated flat colours, lilac-blue shadows
    s=mix(vec3(L),s,1.38)*1.04+.025;
    s=mix(s,s*vec3(.86,.88,1.12),(1.-smoothstep(.25,.5,L))*.6*ground);
  } else if(look==4){
    // Studio Ghibli: soft painted light, blue-violet shadows, warm gold light, faint watercolour paper
    s=mix(vec3(L),s,1.15);
    s=mix(s,s*vec3(.86,.88,1.1),(1.-smoothstep(.18,.55,L))*.6*ground);
    s=mix(s,s*vec3(1.07,1.03,.9),smoothstep(.5,.92,L)*.5);
    vec2 pp=gl_FragCoord.xy/max(1.,uLineW);
    s*=1.+(vlNoise(pp*.35)-.5)*.03*ground;
  } else if(look==5){
    // Pencil sketch: paper with a faint colour wash, three directions of hatching by darkness
    vec2 f=gl_FragCoord.xy/max(1.,uLineW);
    float w1=1.-smoothstep(.1,.18,abs(fract((f.x+f.y)/7.)-.5));
    float w2=1.-smoothstep(.1,.18,abs(fract((f.x-f.y)/7.)-.5));
    float w3=1.-smoothstep(.12,.2,abs(fract(f.x/5.)-.5));
    float wob=vlNoise(f*.08);
    float ink=w1*(1.-smoothstep(.3+wob*.1,.5,L))*.7+w2*(1.-smoothstep(.16,.3,L))+w3*(1.-smoothstep(.06,.14,L));
    vec3 paper=vec3(.97,.95,.9)*(.97+.03*vlNoise(f*.6));
    vec3 wash=mix(paper,s*.85+.15,.55);
    s=wash*(1.-clamp(ink,0.,1.)*.7);
  } else if(look==6){
    // Duo-tone comic: navy ink on cream paper, halftone dots in the middle tones
    vec2 g=gl_FragCoord.xy/(6.*max(1.,uLineW));
    g=vec2(g.x+g.y,g.y-g.x)*.7071;
    float r=length(fract(g)-.5);
    float rad=sqrt(clamp(1.-L*1.2,0.,1.))*.66;
    float dotInk=1.-smoothstep(rad-.06,rad+.02,r);
    float solid=1.-smoothstep(.1,.16,L);
    s=mix(vec3(1.,.94,.8),vec3(.13,.15,.3),max(dotInk,solid));
  }
  gl_FragColor.rgb=pow(max(s,vec3(0.)),vec3(2.2));
`;
