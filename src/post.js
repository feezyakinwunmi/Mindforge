/**
 * post.js
 * ------------------------------------------------------------------
 * Finishes the picture, the way a camera and a film editor would:
 *   - soft dark contact shadows where things meet (AO, best quality only)
 *   - glow round the sun, lamps and bright sky
 *   - warm light, cooler shadows, a little more contrast
 */
import * as THREE from 'three';

const QUAD_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const quadMaterial = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({
  vertexShader: QUAD_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra,
});

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    /* ---- contact shadows, worked out from the depth of the picture ---- */
    this.ao = quadMaterial(`
      varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv, uProj; uniform vec2 uPx;
      vec3 at(vec2 uv) { vec4 p = uInv * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).r * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() {
        vec3 p = at(vUv);
        if (p.z < -70.0) { gl_FragColor = vec4(1.0); return; }
        vec3 dx = at(vUv + vec2(uPx.x, 0.0)) - p, ex = p - at(vUv - vec2(uPx.x, 0.0));
        vec3 dy = at(vUv + vec2(0.0, uPx.y)) - p, ey = p - at(vUv - vec2(0.0, uPx.y));
        vec3 n = normalize(cross(abs(dx.z) < abs(ex.z) ? dx : ex, abs(dy.z) < abs(ey.z) ? dy : ey));
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
        float reach = 0.55, size = min(0.14, reach * uProj[1][1] * 0.5 / -p.z), dark = 0.0;
        for (int i = 0; i < 10; i++) {
          float f = (float(i) + 0.6) / 10.0, a = turn + float(i) * 2.39996;
          vec3 d = at(vUv + vec2(cos(a) * uPx.x / uPx.y, sin(a)) * size * sqrt(f)) - p;
          float l = length(d) + 1e-4;
          dark += max(0.0, dot(d, n) / l - 0.12) * smoothstep(reach * 1.6, reach * 0.4, l);
        }
        gl_FragColor = vec4(vec3(clamp(1.0 - dark * 0.235, 0.0, 1.0)), 1.0);
      }`, { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } });
    this.aoBlur = quadMaterial(`
      varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx;
      void main() { float s = 0.0; for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) s += texture2D(t, vUv + (vec2(float(x), float(y)) - 0.5) * uPx).r; gl_FragColor = vec4(vec3(s / 16.0), 1.0); }`, { t: { value: null }, uPx: { value: new THREE.Vector2() } });

    /* ---- glow ---- */
    this.bright = quadMaterial(`
      varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx;
      void main() {
        vec3 c = (texture2D(t, vUv + uPx * vec2(-1, -1)).rgb + texture2D(t, vUv + uPx * vec2(1, -1)).rgb + texture2D(t, vUv + uPx * vec2(-1, 1)).rgb + texture2D(t, vUv + uPx * vec2(1, 1)).rgb) * 0.25;
        c = min(c, vec3(6.0)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.75, 1.9, l), 1.0);
      }`, { t: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.blur = quadMaterial(`
      varying vec2 vUv; uniform sampler2D t; uniform vec2 uDir;
      void main() {
        vec3 c = texture2D(t, vUv).rgb * 0.227;
        c += (texture2D(t, vUv + uDir * 1.385).rgb + texture2D(t, vUv - uDir * 1.385).rgb) * 0.316;
        c += (texture2D(t, vUv + uDir * 3.231).rgb + texture2D(t, vUv - uDir * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`, { t: { value: null }, uDir: { value: new THREE.Vector2() } });

    /* ---- the final picture ---- */
    this.final = quadMaterial(`
      varying vec2 vUv; uniform sampler2D t, tAO, tGlow, tWide; uniform float uAO, uTime, uNight; uniform vec2 uPx;
      float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 c = texture2D(t, vUv).rgb;
        // a touch of sharpening, like a phone camera does
        vec3 around = (texture2D(t, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(t, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, uPx.y)).rgb + texture2D(t, vUv - vec2(0.0, uPx.y)).rgb) * 0.25;
        c = max(vec3(0.0), c + clamp(c - around, -0.12, 0.12) * 0.45);
        if (uAO > 0.5) { float ao = texture2D(tAO, vUv).r; c *= mix(vec3(0.34, 0.30, 0.30), vec3(1.0), ao); }
        c += texture2D(tGlow, vUv).rgb * 0.16 + texture2D(tWide, vUv).rgb * 0.20;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        vec3 g = gl_FragColor.rgb; float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
        g = mix(vec3(l), g, 1.10);
        g = mix(g * vec3(0.94, 1.0, 1.09), g * vec3(1.045, 1.0, 0.945), smoothstep(0.02, 0.5, l));
        g = mix(g, g * g * (3.0 - 2.0 * g), 0.12);
        vec2 q = vUv - 0.5; g *= 1.0 - dot(q, q) * 0.36;
        gl_FragColor.rgb = max(vec3(0.0), g);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (rnd(gl_FragCoord.xy + uTime) - 0.5) * 0.014;
      }`, { t: { value: null }, tAO: { value: null }, tGlow: { value: null }, tWide: { value: null }, uAO: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uPx: { value: new THREE.Vector2() } }, { toneMapped: true });
    this.useAO = false;
    this.samples = 4;
  }

  /** Makes the off-screen pictures again when the screen or quality changes. */
  resize(w, h) {
    this.dispose();
    const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples });
    if (this.useAO) {
      this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      const a = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      this.a1 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, a);
      this.a2 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, a);
    }
    this.g1 = new THREE.WebGLRenderTarget(w >> 2, h >> 2, half); this.g2 = this.g1.clone();
    this.w1 = new THREE.WebGLRenderTarget(w >> 4, h >> 4, half); this.w2 = this.w1.clone();
    this.size = [w, h];
  }

  pass(material, target) {
    this.quad.material = material;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }

  render(scene, camera, time) {
    const { r, main, size: [w, h] } = this, keepShadow = r.shadowMap.autoUpdate;
    r.setRenderTarget(main);
    r.render(scene, camera);
    r.shadowMap.autoUpdate = false;

    if (this.useAO) {
      const u = this.ao.uniforms;
      u.tDepth.value = main.depthTexture; u.uInv.value.copy(camera.projectionMatrixInverse); u.uProj.value.copy(camera.projectionMatrix); u.uPx.value.set(2 / w, 2 / h);
      this.pass(this.ao, this.a1);
      this.aoBlur.uniforms.t.value = this.a1.texture; this.aoBlur.uniforms.uPx.value.set(2 / w, 2 / h);
      this.pass(this.aoBlur, this.a2);
      this.final.uniforms.tAO.value = this.a2.texture;
    }
    this.bright.uniforms.t.value = main.texture; this.bright.uniforms.uPx.value.set(1.2 / w, 1.2 / h);
    this.pass(this.bright, this.g1);
    const soft = (from, a, b, px, py) => { this.blur.uniforms.t.value = from.texture; this.blur.uniforms.uDir.value.set(px, 0); this.pass(this.blur, b); this.blur.uniforms.t.value = b.texture; this.blur.uniforms.uDir.value.set(0, py); this.pass(this.blur, a); };
    soft(this.g1, this.g1, this.g2, 4 / w, 4 / h);
    soft(this.g1, this.w1, this.w2, 16 / w, 16 / h);
    soft(this.w1, this.w1, this.w2, 26 / w, 26 / h);

    const f = this.final.uniforms;
    f.t.value = main.texture; f.tGlow.value = this.g1.texture; f.tWide.value = this.w1.texture; f.uAO.value = this.useAO ? 1 : 0; f.uTime.value = time % 10; f.uPx.value.set(1 / w, 1 / h);
    this.pass(this.final, null);
    r.shadowMap.autoUpdate = keepShadow;
  }

  dispose() { for (const k of ['main', 'a1', 'a2', 'g1', 'g2', 'w1', 'w2']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; } }
}
