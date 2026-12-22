// The stone and the line of light. The gem is ray traced: every pixel follows light
// through the cut facets, bouncing inside until it escapes, the way a real stone works.
{
  const T = THREE, root = document.documentElement, canvas = document.getElementById("stage"), lit = v => document.getElementById("lit").style.setProperty("--p", v);
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches, N = 8, MAXP = 76;
  const V = (x, y, z) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  let gl;
  lit(.25);
  const finish = () => { lit(1); setTimeout(() => root.classList.add("ready"), 650); };
  try { gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" }); } catch { canvas.remove(); finish(); }
  if (gl) {
    root.classList.add("gl"); gl.outputColorSpace = T.LinearSRGBColorSpace; gl.setClearColor(0, 0);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(35, 1, .1, 80);

    // ---- cutting the stone: a solid is the space behind a list of planes ----
    const D = Math.PI / 180, G = .025, planes = [];
    const cut = (az, tilt, up, r, y) => { const n = V(Math.cos(az) * Math.sin(tilt), Math.cos(tilt) * up, Math.sin(az) * Math.sin(tilt)); planes.push([n, n.dot(V(Math.cos(az) * r, y, Math.sin(az) * r))]); };
    const crown = G + (1 - .56) * Math.tan(34 * D); planes.push([V(0, 1, 0), crown]);
    for (let i = 0; i < 8; i++) { const a = i * 45 * D; cut(a, 34 * D, 1, 1, G); cut(a, 41 * D, -1, 1, -G); cut(a + 22.5 * D, 21 * D, 1, .59, crown); }
    for (let i = 0; i < 16; i++) { const a = (i * 22.5 + 11.25) * D; cut(a, 39 * D, 1, 1, G); cut(a, 42.6 * D, -1, 1, -G); cut(a, 90 * D, 1, .995, 0); }
    function solid(ps) {
      const pos = [], nor = [], edge = [], used = [], pts = [];
      for (const [n, d] of ps) {
        const u = V(0, 0, 0).crossVectors(n, Math.abs(n.y) < .9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), w = V(0, 0, 0).crossVectors(n, u), c = n.clone().multiplyScalar(d);
        let poly = [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([a, b]) => c.clone().addScaledVector(u, a).addScaledVector(w, b));
        for (const [m, e] of ps) {
          if (m === n || !poly.length) continue; const out = [];
          poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = m.dot(p) - e, b = m.dot(q) - e; if (a <= 1e-6) out.push(p); if ((a < -1e-6 && b > 1e-6) || (a > 1e-6 && b < -1e-6)) out.push(p.clone().lerp(q, a / (a - b))); });
          poly = out;
        }
        if (poly.length < 3) continue; used.push([n, d]);
        for (let i = 1; i < poly.length - 1; i++) for (const p of [poly[0], poly[i + 1], poly[i]]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
        poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; edge.push(p.x, p.y, p.z, q.x, q.y, q.z); pts.push(p); });
      }
      return { pos, nor, edge, used, pts };
    }
    const GLSL_ENV = `
      uniform vec3 uLight; uniform float uHeat, uPower;
      float box(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)*(1.-smoothstep(b-s,b+s,x));}
      vec3 env(vec3 d){
        float az=atan(d.x,d.z), y=d.y; vec3 c=mix(vec3(.05,.006,.022),vec3(.24,.03,.09),smoothstep(-.7,.9,y));
        c+=vec3(1.9,1.62,1.3)*box(y,.42,.74,.04)*box(sin(az*2.+.6),.1,.9,.1);
        c+=vec3(1.8,1.05,.9)*box(y,.86,1.2,.03);
        c+=vec3(1.5,.55,.42)*box(y,-.42,-.2,.05)*box(sin(az*3.),.2,1.2,.1);
        c+=vec3(1.1,.18,.36)*box(az,1.2,2.1,.15)*box(y,-.3,.5,.1);
        float l=max(dot(d,uLight),0.); c+=vec3(4.2,3.2,2.1)*pow(l,60.)+vec3(.3,.09,.08)*pow(l,6.);
        return c;}`;
    const uni = { uLight: { value: V(0, .5, 1).normalize() }, uHeat: { value: 0 }, uPower: { value: 0 }, uTitle: { value: null }, uTW: { value: new T.Vector4(0, .8, -1.8, 1) }, uTS: { value: new T.Vector2(4, 1) } };
    function gem(ps, piece) {
      const s = solid(ps), c = V(0, 0, 0); if (piece) { s.pts.forEach(p => c.add(p)); c.divideScalar(s.pts.length); }
      const shift = a => a.map((v, i) => v - [c.x, c.y, c.z][i % 3]);
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(shift(s.pos), 3)); g.setAttribute("normal", new T.Float32BufferAttribute(s.nor, 3));
      const count = s.used.length, arr = s.used.map(([n, d]) => new T.Vector4(n.x, n.y, n.z, d - n.dot(c)));
      const m = new T.ShaderMaterial({
        side: T.DoubleSide, uniforms: { ...uni, uP: { value: arr }, uCam: { value: V(0, 0, 0) }, uR: { value: new T.Matrix3() }, uM: { value: new T.Matrix4() }, uGlow: { value: 0 }, uDense: { value: piece ? 1.35 : 1 } }, defines: { NP: count },
        vertexShader: `varying vec3 vP,vN; void main(){vP=position;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float; varying vec3 vP,vN; uniform vec4 uP[NP]; uniform vec3 uCam; uniform mat3 uR; uniform mat4 uM; uniform float uGlow,uDense; uniform sampler2D uTitle; uniform vec4 uTW; uniform vec2 uTS;
        ${GLSL_ENV}
        vec3 see(vec3 p,vec3 d){ vec3 w=uR*d, c=env(w); if(w.z<-.05&&uTW.w>0.){vec3 o=(uM*vec4(p,1.)).xyz; float t=(uTW.z-o.z)/w.z; vec2 q=(o.xy+w.xy*t-uTW.xy)/uTS*.5+.5; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) c+=vec3(2.3,1.9,1.45)*texture2D(uTitle,q).a*uTW.w;} return c;}
        float fres(float c){float f=1.-c; float f2=f*f; return .05+.95*f2*f2*f;}
        void main(){
          vec3 n=normalize(vN), v=normalize(vP-uCam), p=vP; if(dot(n,v)>0.) discard; float F=fres(clamp(-dot(v,n),0.,1.));
          vec3 col=F*.5*vec3(1.,.8,.78)*env(uR*reflect(v,n)), tr=vec3(1.-F), d=refract(v,n,1./1.78); vec3 ab=vec3(.2,1.7,1.)*uDense;
          for(int b=0;b<5;b++){
            float t=1e5; vec3 m=vec3(0.,1.,0.);
            for(int i=0;i<NP;i++){float c=dot(d,uP[i].xyz); if(c>1e-4){float k=(uP[i].w-dot(p,uP[i].xyz))/c; if(k<t){t=k;m=uP[i].xyz;}}}
            t=max(t,0.); p+=d*t; tr*=exp(-ab*t);
            vec3 r=refract(d,-m,1.78);
            if(dot(r,r)>.01){ float f=fres(clamp(dot(r,m),0.,1.));
              vec3 r1=refract(d,-m,1.75), r2=refract(d,-m,1.82); if(dot(r1,r1)<.01)r1=r; if(dot(r2,r2)<.01)r2=r;
              col+=tr*(1.-f)*vec3(see(p,r1).r,see(p,r).g,see(p,r2).b); tr*=f; }
            d=reflect(d,m); p-=m*1e-4;
          }
          col+=tr*env(uR*d)*.7;
          col+=vec3(1.5,.72,.3)*uHeat*(.05+exp(-dot(vP,vP)*5.)*1.5);
          col+=vec3(.5,.2,.12)*uGlow*pow(1.-clamp(-dot(v,n),0.,1.),2.);
          col*=uPower; col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
          gl_FragColor=vec4(pow(col,vec3(1./2.2)),1.);}` });
      const mesh = new T.Mesh(g, m), eg = new T.BufferGeometry(); eg.setAttribute("position", new T.Float32BufferAttribute(shift(s.edge), 3));
      const wire = new T.LineSegments(eg, new T.LineBasicMaterial({ color: 0xf6dcae, transparent: true, opacity: .16, blending: T.AdditiveBlending, depthWrite: false })); wire.scale.setScalar(1.002); mesh.add(wire);
      mesh.userData = { home: c, wire, u: m.uniforms }; scene.add(mesh); return mesh;
    }
    const whole = gem(planes, false); let R = 1.5;
    const cuts = [0, 38, 92, 131, 180, 226, 268, 322].map(a => (a + 11) * D);
    const shards = cuts.map((a, i) => { const b = cuts[(i + 1) % N] + (i === N - 1 ? 2 * Math.PI : 0); return gem([...planes, [V(Math.sin(a), 0, -Math.cos(a)), 0], [V(-Math.sin(b), 0, Math.cos(b)), 0]], true); });

    // ---- the name, painted once and seen both directly and through the stone ----
    const tc = document.createElement("canvas"), tex = new T.CanvasTexture(tc); tex.minFilter = T.LinearFilter; tex.generateMipmaps = false; uni.uTitle.value = tex;
    const title = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); title.renderOrder = -2; scene.add(title);
    let phone = false;
    function paintTitle() {
      const lines = phone ? ["MUNEVVER", "COSKUN"] : ["MUNEVVER COSKUN"], x = tc.getContext("2d"), px = phone ? 230 : 210, font = `${px}px Italiana, Didot, Georgia, serif`;
      x.font = font; const w = Math.max(...lines.map(l => x.measureText(l).width)); tc.width = Math.ceil(w + 24); tc.height = Math.ceil(px * 1.02 * lines.length + 20);
      x.font = font; x.textAlign = "center"; x.textBaseline = "alphabetic"; const g = x.createLinearGradient(0, 0, tc.width, tc.height); g.addColorStop(0, "#fff8ec"); g.addColorStop(.55, "#ecd2a2"); g.addColorStop(1, "#fbeedb"); x.fillStyle = g;
      lines.forEach((l, i) => x.fillText(l, tc.width / 2, px * (.82 + i * 1.02))); tex.dispose(); tex.needsUpdate = true;
    }

    // ---- where everything stands ----
    let st = [], gemA = V(0, 0, 0), gemB = V(0, 0, 0), camPts = [], line, dust;
    const lineMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uHead: { value: 0 }, uRes: { value: new T.Vector2(1, 1) }, uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: `attribute vec3 along; attribute vec3 meta; uniform vec2 uRes; varying vec3 vM; varying float vW; void main(){vM=meta; vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.), b=projectionMatrix*modelViewMatrix*vec4(position+along*.05,1.);
        vec2 d=(b.xy/max(b.w,.01)-a.xy/max(a.w,.01))*uRes; d=length(d)>1e-5?normalize(d):vec2(1.,0.); float w=meta.z*clamp(9./max(a.w,.4),.7,4.5); vW=a.w; a.xy+=vec2(-d.y,d.x)*meta.y*w/uRes*2.*a.w; gl_Position=a;}`,
      fragmentShader: `varying vec3 vM; varying float vW; uniform float uHead,uT,uA; void main(){float x=abs(vM.y), back=uHead-vM.x; if(back<0.)discard; float core=exp(-x*x*260.), halo=exp(-x*x*9.)*.2*(1.-x);
        float tip=exp(-back*9.), pulse=.75+.25*sin(vM.x*9.-uT*1.6); float a=(core*(vM.z>20.?1.:.35)+halo)*(pulse*.75+tip*2.2)*uA*smoothstep(1.4,4.2,vW); gl_FragColor=vec4(mix(vec3(1.,.62,.36),vec3(1.,.93,.78),core+tip*.5)*a,a);}` });
    const dustMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: { value: 0 }, uPx: { value: 1 }, uA: { value: 0 } },
      vertexShader: `attribute float r; uniform float uT,uPx; varying float vA; void main(){vec3 p=position; p.y+=sin(uT*.22+r*40.)*.3; p.x+=cos(uT*.17+r*60.)*.3; vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=uPx*(1.+r*r*3.)*7./max(-v.z,1.); vA=(.35+.65*sin(uT*(.5+r)+r*90.))*smoothstep(26.,8.,-v.z)*smoothstep(.6,2.5,-v.z);}`,
      fragmentShader: `varying float vA; uniform float uA; void main(){float d=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,.82,.6,smoothstep(.5,0.,d)*max(vA,0.)*uA);}` });
    const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "#fff"); g.addColorStop(.12, "#ffe9c4"); g.addColorStop(.35, "#c9603f55"); g.addColorStop(1, "#0000"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
    const glow = s => { const g = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0 })); g.scale.setScalar(s); g.renderOrder = 3; scene.add(g); return g; };
    const head = glow(1), flash = glow(5), aura = glow(7); aura.renderOrder = -3; aura.material.depthTest = true; let path = [], pathS = [];
    function build() {
      const side = k => k % 2 ? -1 : 1, cx = k => Math.sin(k * 1.35 + .4) * 2.6; st = []; camPts = [];
      gemA = phone ? V(0, -.1, 0) : V(0, -.22, 0);
      camPts.push(V(0, 0, phone ? 9.4 : 7.4), V(0, .1, phone ? 10.4 : 8.8));
      for (let k = 0; k < N; k++) { const c = V(cx(k), Math.cos(k * 1.1) * 1.3, -13 * (k + 1)); camPts.push(V(c.x, c.y, c.z + 6)); st.push(phone ? V(c.x, c.y + 1.12, c.z) : V(c.x + side(k) * 1.62 * Math.min(1.25, cam.aspect / 1.6), c.y, c.z)); }
      const zr = -13 * (N + 1); camPts.push(V(-.6, .4, zr + 6)); gemB = V(0, phone ? .75 : .62, zr - 12); camPts.push(V(0, 0, gemB.z + (phone ? 9.6 : 7.6)));
      const P = [[V(-9, -2.6, 2.5), -.6], [V(-3.4, -.9, .6), -.25], [gemA.clone(), 0], [V(2.2, .9, -2.6), .8], [V(cx(0) + 2.3, .1, -7), 1.4]];
      st.forEach((s, k) => { P.push([s.clone(), k + 2]); const n = st[k + 1] || V(1.6, -.4, zr + 1); P.push([V(k < N - 1 ? cx(k + 1) + side(k + 1) * 2.3 : 2, n.y - 1.1, s.z - 7), k + 2.5]); });
      P.push([V(1.8, -.2, zr - 1), 10.05], [V(-2.6, -1.3, zr - 6), 10.5], [V(-1.2, .2, gemB.z + .4), 10.8], [gemB.clone(), 11]);
      const curve = new T.CatmullRomCurve3(P.map(p => p[0]), false, "centripetal"), M = 1500, strands = phone ? 3 : 5, pos = [], tan = [], meta = [], idx = [];
      const S = t => { const f = t * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)); return mix(P[i][1], P[i + 1][1], f - i); };
      path = []; pathS = []; for (let i = 0; i <= M; i++) { path.push(curve.getPoint(i / M)); pathS.push(S(i / M)); }
      for (let s = 0; s < strands; s++) {
        const off = i => { if (!s) return path[i]; const w = pathS[i], r = .34 * Math.min(1, Math.abs(w - Math.round(w)) * 3.2); return V(path[i].x + Math.sin(w * 5 + s * 1.7) * r, path[i].y + Math.cos(w * 4.2 + s * 2.3) * r, path[i].z); };
        const base = pos.length / 3; for (let i = 0; i <= M; i++) { const a = off(i), t = off(Math.min(M, i + 1)).clone().sub(off(Math.max(0, i - 1))).normalize(); for (const y of [-1, 1]) { pos.push(a.x, a.y, a.z); tan.push(t.x, t.y, t.z); meta.push(pathS[i], y, s ? 9 : 30); } if (i < M) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("along", new T.Float32BufferAttribute(tan, 3)); g.setAttribute("meta", new T.Float32BufferAttribute(meta, 3)); g.setIndex(idx);
      if (line) { line.geometry.dispose(); line.geometry = g; } else { line = new T.Mesh(g, lineMat); line.frustumCulled = false; line.renderOrder = 2; scene.add(line); }
      const dp = [], ds = []; for (let i = 0; i < 1300; i++) { dp.push((Math.random() - .5) * 17, (Math.random() - .5) * 10, mix(6, gemB.z - 6, Math.random())); ds.push(Math.random()); }
      const dg = new T.BufferGeometry(); dg.setAttribute("position", new T.Float32BufferAttribute(dp, 3)); dg.setAttribute("r", new T.Float32BufferAttribute(ds, 1));
      if (dust) { dust.geometry.dispose(); dust.geometry = dg; } else { dust = new T.Points(dg, dustMat); dust.frustumCulled = false; scene.add(dust); }
    }

    // ---- one frame of the story ----
    const mouse = { x: 0, y: 0, sx: 0, sy: 0, spin: 0 }, Q = () => new T.Quaternion(), qa = Q(), qb = Q(), qc = Q(), e = new T.Euler(), va = V(0, 0, 0), vb = V(0, 0, 0), inv = new T.Matrix4(), rot = new T.Matrix4();
    let ang = .3, hover = -1;
    const camAt = S => { const f = clamp(S, 0, camPts.length - 1), i = Math.min(camPts.length - 2, Math.floor(f)); return camPts[i].clone().lerp(camPts[i + 1], f - i); };
    function pose(S, t) {
      const c = camAt(S), ahead = camAt(S + .25);
      cam.position.set(c.x + mouse.sx * .28, c.y + mouse.sy * .18, c.z); cam.rotation.set(mouse.sy * .012, -(ahead.x - c.x) * .055 - mouse.sx * .018, -(ahead.x - c.x) * .03); cam.updateMatrixWorld();
      uni.uLight.value.set(mouse.sx * 1.3, mouse.sy * 1.1 + .25, .75).normalize();
      qa.setFromEuler(e.set(.62 - mouse.sy * .22, ang, mouse.sx * -.16));
      const end = S > 6, crack = smooth(.1, .34, S), burst = smooth(.3, .98, S), go = smooth(1.08, 1.9, S), gather = smooth(10.2, 10.9, S), closed = S < .3 || S > 10.93;
      uni.uHeat.value = closed ? (end ? .5 * (1 - smooth(10.93, 11, S)) : crack * .55) : end ? gather * .5 : .55 * (1 - smooth(.3, .8, S));
      const gp = end ? gemB : gemA;
      whole.visible = closed; whole.position.copy(gp); whole.quaternion.copy(qa); whole.scale.setScalar(R);
      shards.forEach((m, k) => {
        m.visible = !closed; if (closed) return; const h = m.userData.home;
        const own = end ? gather : 1 - go, spread = end ? (1 - gather) * 2 : burst * (phone ? 1.7 : 2.5);
        vb.set(h.x, 0, h.z).normalize().multiplyScalar(spread).applyQuaternion(qa); vb.x *= phone ? .75 : 1.6; vb.y *= 1.25; vb.y += end ? 0 : Math.sin(k * 2.4) * burst * .5;
        va.copy(h).multiplyScalar(R).applyQuaternion(qa).add(vb).add(gp);
        vb.copy(st[k]); vb.y += Math.sin(t * .6 + k) * .05; m.position.copy(vb).lerp(va, own);
        const near = clamp(1 - Math.abs(S - k - 2) * 1.5); qb.setFromEuler(e.set(.35 + mouse.sy * -.35 * near + Math.sin(t * .3 + k) * .12, t * .22 + k * 1.3 + mouse.sx * .8 * near + (S - k) * 1.6, .35 * (k % 2 ? 1 : -1) + mouse.sx * .1));
        if (end) qc.identity(); else qc.setFromEuler(e.set(burst * Math.sin(k * 3) * .8, burst * Math.cos(k * 2) * .9, burst * Math.sin(k) * .5)); qc.premultiply(qa);
        m.quaternion.copy(qb).slerp(qc, own); m.scale.setScalar(mix(phone ? 1.12 : 1.62, R, own) * Math.max(end ? smooth(k + 1.2, k + 1.65, S) : own, smooth(k + 1.2, k + 1.65, S), .001));
        m.userData.u.uGlow.value += ((hover === k ? 1.4 : 0) - m.userData.u.uGlow.value) * .12; m.visible = m.position.z < cam.position.z + 1 && cam.position.z - m.position.z < 34;
      });
      const P = uni.uPower.value, fade = 1 - smooth(.22, .62, S); title.visible = S < .8; title.material.opacity = fade * P; uni.uTW.value.w = fade * P;
      const rest = S > 1.5 && S < 9.5 ? smooth(.62, .93, 1 - Math.abs(S - Math.round(S))) : 0, hs = S + .42 * (1 - rest) + .02 * rest + (still || rest ? 0 : .05 * Math.sin(t * .8)); lineMat.uniforms.uHead.value = hs; lineMat.uniforms.uT.value = still ? 0 : t; const calm = 1 - smooth(9.4, 9.95, S) * (1 - smooth(10.13, 10.35, S)); lineMat.uniforms.uA.value = P * calm;
      let i = 0; while (i < pathS.length - 1 && pathS[i] < hs) i++; head.position.copy(path[i]); head.material.opacity = P * calm * .9 * (S > 10.8 ? 1 - smooth(10.8, 11, S) : 1); head.scale.setScalar(.75);
      flash.position.copy(gp); const f2 = Math.exp(-Math.pow(end ? (S - 10.93) / .05 : (S - .3) / .07, 2)); flash.material.opacity = Math.min(1, f2) * .95; flash.visible = f2 > .01; flash.scale.setScalar(3 + f2 * 4);
      aura.position.copy(gp); aura.position.z -= 1; aura.material.opacity = .3 * P * (end ? smooth(10.7, 11, S) : 1 - burst); aura.scale.setScalar(phone ? 6 : 8);
      dustMat.uniforms.uT.value = still ? 0 : t; dustMat.uniforms.uA.value = P;
      for (const m of [whole, ...shards]) if (m.visible) { const u = m.userData.u; m.updateMatrixWorld(); u.uCam.value.copy(cam.position).applyMatrix4(inv.copy(m.matrixWorld).invert()); u.uR.value.setFromMatrix4(rot.makeRotationFromQuaternion(m.quaternion)); u.uM.value.copy(m.matrixWorld); m.userData.wire.material.opacity = (.13 + uni.uHeat.value * .7) * P; }
    }
    let px = 1, painted = false;
    function size() {
      const w = innerWidth, h = canvas.clientHeight || innerHeight, was = phone; phone = w <= 820; R = phone ? Math.min(1.5, 1.06 * Math.max(1, w / h / .46)) : 1.5; cam.aspect = w / h; cam.updateProjectionMatrix();
      gl.setPixelRatio(px); gl.setSize(w, h, false); lineMat.uniforms.uRes.value.set(w, h); dustMat.uniforms.uPx.value = px * h / 700;
      if (was !== phone || !painted) { paintTitle(); painted = true; } build();
      const z = -1.7, view = 2 * Math.tan(17.5 * D) * (camPts[0].z - z), tw = view * cam.aspect * (phone ? .88 : .9), th = tw * tc.height / tc.width, y = phone ? view * .25 : view * .17;
      title.scale.set(tw / 2, th / 2, 1); title.position.set(0, y, z); uni.uTW.value.set(0, y, z, 1); uni.uTS.value.set(tw / 2, th / 2);
    }
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    function aim(ev) { hover = -1; const k = PAGE.active; if (k >= 0 && PROJECTS[k].demo && !ev.target.closest?.("a,button,dialog,.panel")) { ndc.set(ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2); ray.setFromCamera(ndc, cam); if (ray.intersectObject(shards[k], false).length) hover = k; } PAGE.overStone = hover >= 0; root.style.cursor = hover >= 0 ? "pointer" : ""; }
    addEventListener("pointermove", ev => { const x = ev.clientX / innerWidth * 2 - 1, y = 1 - ev.clientY / innerHeight * 2; if (ev.pointerType === "mouse") mouse.spin += clamp((x - mouse.x) * .05, -.05, .05); mouse.x = x; mouse.y = y; aim(ev); }, { passive: true });
    addEventListener("click", ev => { aim(ev); if (hover >= 0) PAGE.openDemo(hover); });
    let cur = 0, last = 0, clock = 0, slow = 0, power = 0, run = true, started = false;
    function frame(now) {
      if (!run) return; requestAnimationFrame(frame); const gap = last ? now - last : 16, dt = Math.min(.05, gap / 1000); last = now;
      if (gap > 30 && gap < 400) slow++; else slow = Math.max(0, slow - 1);
      if (slow > 45 && px > .6) { px = Math.max(.6, px * .8); slow = 0; gl.setPixelRatio(px); gl.setSize(innerWidth, canvas.clientHeight, false); }
      const f = 1 - Math.exp(-dt * (still ? 60 : 5.5)); cur += (PAGE.S - cur) * f; mouse.sx += (mouse.x - mouse.sx) * f * .7; mouse.sy += (mouse.y - mouse.sy) * f * .7;
      if (!still) { clock += dt; mouse.spin *= Math.exp(-dt * 2.2); ang += dt * .16 + mouse.spin * .35; }
      if (root.classList.contains("ready")) power += (1 - power) * (1 - Math.exp(-dt * 1.8)); uni.uPower.value = power;
      pose(cur, clock); gl.render(scene, cam);
    }
    addEventListener("resize", () => { if (started) size(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) run = false; else if (!run && started) { run = true; last = 0; requestAnimationFrame(frame); } });
    // For checking a single moment by hand: STONE.at(3.02)
    self.STONE = { at(S, t = 2, x = .2, y = .2) { run = false; mouse.sx = x; mouse.sy = y; ang = .3 + t * .16; uni.uPower.value = 1; pose(S, t); gl.render(scene, cam); } };
    (async () => {
      const t0 = performance.now(), wait = ms => new Promise(r => setTimeout(r, ms)); lit(.45);
      try { await Promise.race([document.fonts.load("200px Italiana", "MUNEVVER COSKUN"), wait(3000)]); } catch { }
      lit(.65); px = Math.min(devicePixelRatio || 1, innerWidth <= 820 ? 1.5 : 1.6); size(); cur = PAGE.S;
      try { await Promise.race([gl.compileAsync(scene, cam), wait(5000)]); } catch { }
      lit(.9); started = true; await wait(Math.max(0, 1500 - (performance.now() - t0))); finish(); requestAnimationFrame(frame);
    })();
  }
}
