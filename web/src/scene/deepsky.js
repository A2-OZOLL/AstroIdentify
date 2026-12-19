/**
 * A tilted luminous disk, stellar volume, and a celestial grid share one local frame.
 * The Hubble images supply the color and stellar density. All depths are illustrative.
 * Local units are fractions of the scene radius, with +y down and +z away.
 */
import { apply } from '../math3.js';
import { createProgram, GLSL_TO_CLIP } from './gl.js';

const COMMON = /* glsl */ `
uniform vec2 uViewport, uCenter;
uniform float uRadius, uBrightness, uTime, uWire;
uniform highp int uObject;
uniform sampler2D uImage;
uniform mat2 uAngle, uTilt, uSpin;
const float perspective = 0.18;

vec2 texCoord(vec2 p) {
  if (uObject == 0) return vec2(.488, .506) + p * vec2(.403, .516);
  if (uObject == 1) return vec2(.454, .458) + p * .43;
  return .5 + p * .56;
}
float edge(vec2 uv) {
  vec2 d = abs(uv - .5);
  return 1. - smoothstep(.34, .499, max(d.x, d.y));
}
`;

const DISK_VERTEX = /* glsl */ `#version 300 es
layout(location=0) in vec2 aCorner;
out vec2 vScreen;
${COMMON}
${GLSL_TO_CLIP}
void main() {
  vScreen = aCorner * 1.58;
  gl_Position = toClip(uCenter + vScreen * uRadius, uViewport);
}`;

const DISK_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vScreen;
out vec4 outColor;
${COMMON}

// Screen-space line widths keep the orbit tracings fine on small displays.
float line(float d, float width) {
  return 1. - smoothstep(0., width, abs(d) * uRadius);
}
float gridLine(float coord) {
  float d = abs(fract(coord + .5) - .5);
  return 1. - smoothstep(0., clamp(fwidth(coord), .0001, .18), d);
}
vec3 instruments(vec2 p) {
  float r = length(p);
  // Two orbital paths inclined relative to the observed plane.
  vec2 ring = transpose(uAngle) * p;
  float orbit = length(ring * vec2(1., 1.57));
  float outer = length(ring * vec2(1., 1.34));
  float light = line(orbit - .965, 1.6) * .23;
  light += line(outer - 1.14, 1.45) * .115;
  float ticks = max(0., cos(120. * atan(ring.y * 1.57, ring.x)));
  light += line(orbit - .965, 6.) * pow(ticks, 16.) * .23;
  for (int i = 0; i < 3; i++) {
    float a = float(i) * 2.094 + .92 + uTime * .042;
    float d = length(ring - vec2(.965, .965 / 1.57) * vec2(cos(a), sin(a)));
    light += line(d, 3.6) + .4 * exp(-d * uRadius * .18);
  }
  if (uWire > .001) {
    // Ray through the front of a unit sphere. Rotating the normal gives
    // meridians and parallels that remain attached as the camera orbits.
    vec3 n = vec3(p, sqrt(max(0., 1. - r*r)));
    n.yz = transpose(uTilt) * n.yz;
    n.xz = transpose(uSpin) * n.xz;
    float longitudes = gridLine(atan(n.z, n.x) * (24. / 3.14159265));
    float latitudes = gridLine(asin(clamp(n.y,-1.,1.)) * 7.64);
    float band = exp(-abs(p.x - 1.2 + uWire*2.4) * 7.);
    light += uWire * (line(r - 1., 1.6) + max(longitudes,latitudes)
           * (1. - smoothstep(.965, 1., r)) * (.33 + .62 * band));
  }
  return light * vec3(.64, .74, 1.);
}
void main() {
  vec2 axis = transpose(uAngle) * vScreen;
  // Intersect a perspective ray with the inclined equatorial plane.
  float scale = max(.01, uTilt[0].x - axis.y * perspective * uTilt[0].y);
  vec2 disk = vec2(axis.x * uTilt[0].x, axis.y) / scale;
  vec2 uv = texCoord(transpose(uSpin) * disk);
  vec3 tex = texture(uImage, uv).rgb;
  float r = length(disk);
  float d = length(vScreen);
  float mask = edge(uv) * (1. - smoothstep(.76, 1.23, r));
  vec3 col;
  if (uObject == 0) {
    // Emphasize the blue star-forming arms and amber dust around the bulge.
    float warm = smoothstep(-.24, .21, .12 - .44*r + (tex.r - tex.b)*.84);
    vec3 dye = mix(vec3(.84,.86,1.28), vec3(1.19,.95,.81), warm);
    vec3 emission = pow(max(vec3(0.), tex - .042), vec3(1.62));
    col = mask * emission * dye * 1.02;
    col += vec3(1.,.74,.51) * (exp(-r * 15.) * .48 + exp(-d * 18.) * .64);
    col += vec3(.77,.65,1.) * exp(-r * 3.7) * .17;
    col += vec3(1.,.81,.58) * .36 * exp(-abs(vScreen.y) * 215. - abs(vScreen.x) * 8.);
  } else if (uObject == 1) {
    col = pow(tex, vec3(1.42)) * mask * vec3(1.1,1.06,1.32);
  } else {
    col = tex * mask * (1. - smoothstep(.15, .9, r)) * .7;
    col += vec3(.84,.8,1.) * exp(-d*5.) * .54;
  }
  col *= 1. - smoothstep(.0, 1., uWire);
  col += instruments(vScreen);
  col += vec3(.047,.057,.125) * exp(-d*d*1.6) * (1. - smoothstep(1.,1.55,d));
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
  outColor = vec4(max(vec3(0.), col * uBrightness + (grain - .5) / 255.), 1.);
}`;

const STAR_VERTEX = /* glsl */ `#version 300 es
precision highp float;
out vec3 vColor;
uniform float uPixelRatio;
${COMMON}
${GLSL_TO_CLIP}
vec3 random3(float x) {
  vec3 p = fract(x * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yzz) * p.zyx);
}
void main() {
  vec3 seed = random3(float(gl_VertexID)+1.);
  vec3 mass = random3(float(gl_VertexID)+42568.);
  float a = seed.x * 6.2831853;
  float r = seed.y * 1.23;
  vec3 pos = vec3(r * vec2(cos(a), sin(a)), 0.);
  vec2 uv = texCoord(pos.xy);
  vec3 tex = textureLod(uImage, uv, 0.).rgb;
  float light = smoothstep(.12, .88, tex.g) * edge(uv);
  vec3 color = mix(vec3(.5,.68,1.), vec3(1.,.75,.5), smoothstep(.66,.88,mass.z));
  if (uObject == 2) {
    // A spherical distribution with a crowded core and a sparse halo.
    float z = seed.z * 2. - 1.;
    pos = vec3(pos.xy * sqrt(1. - z*z), r*z) * (.28 + .62 * seed.y);
    pos.xz = uSpin * pos.xz;
    light = .63;
  } else {
    // Thin disk with a thicker core, or loosely distributed stars in the nebula.
    float thickness = uObject == 0 ? .056 + .14 * exp(-9.*r) : .44;
    pos.z = (seed.z + mass.y - 1.) * thickness;
    pos.xy = uSpin * pos.xy;
    if (uObject == 0) color = mix(vec3(1.,.72,.49),color,smoothstep(.1,.48,r));
  }
  pos.yz = uTilt * pos.yz;
  pos.xy = uAngle * pos.xy;
  float size = .84 + 1.1 * pow(mass.x,6.) + 2.6 * pow(mass.x,65.);
  gl_PointSize = max(1., size * uPixelRatio);
  vec2 screen = uCenter + uRadius * pos.xy / (1. + pos.z * perspective);
  gl_Position = toClip(screen, uViewport);
  float pulse = .83 + .17 * sin(uTime * 1.9 + seed.z * 133.);
  vColor = color * light * (.17 + .65 * mass.x) * uBrightness * pulse
         * (1. - smoothstep(.73,1.18,r)) * (1. - uWire);
}`;

const STAR_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 outColor;
void main() {
  vec2 diff = gl_PointCoord - .5;
  outColor = vec4(vColor * exp(-dot(diff,diff) * 17.), 1.);
}`;

const turn = (a) => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];

export function createDeepSky(gl, config, quad, quality) {
  const disk = createProgram(gl, DISK_VERTEX, DISK_FRAGMENT, 'emission');
  const stars = createProgram(gl, STAR_VERTEX, STAR_FRAGMENT, 'volume');
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  const textures = new Map();

  function loadTexture(index, image) {
    if (textures.has(index)) return;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures.set(index, texture);
  }

  function draw(view, cam, distance, brightness, rotation, scene) {
    if (brightness <= 0 || !textures.has(scene.index)) return;
    const { orbit, objects } = config;
    const spec = objects[scene.index];
    const narrow = view.layoutName === 'narrow';
    const radius = Math.min(
      view.width * (narrow ? orbit.portraitWidth : orbit.radiusWidth),
      view.height * (narrow ? orbit.portraitHeight : orbit.radiusHeight),
    );
    const depth = 105;
    const [x, y] = view.lateralAt(view.toPx(view.layout.center), depth);
    const z = cam.approach / distance * depth * 2.5;
    const eye = apply(rotation, [
      x - view.slope[0] * z - cam.lateral[0],
      y - view.slope[1] * z - cam.lateral[1],
      depth - z,
    ]);
    if (eye[2] <= 0) return;
    const scale = depth / eye[2];
    const deg = Math.PI / 180;
    // Both objects meet on the same grid pose at the midpoint of the transition.
    const weight = 1 - scene.transition;
    const angle = turn(spec.angle * deg * weight + scene.roll);
    const tilt = turn((spec.tilt * deg + scene.tilt) * weight + .5 * scene.transition);
    const spin = turn(scene.spin * weight);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.get(scene.index));
    function bind({ program, uniforms: u }) {
      gl.useProgram(program);
      gl.uniform1i(u.uObject, scene.index);
      gl.uniform1f(u.uTime, scene.time);
      gl.uniform2f(u.uViewport, view.width, view.height);
      gl.uniform2f(u.uCenter,
        view.center[0] + view.focal * eye[0] / eye[2],
        view.center[1] + view.focal * eye[1] / eye[2]);
      gl.uniform1f(u.uRadius, radius * scale * scene.zoom);
      gl.uniform1f(u.uBrightness, brightness);
      gl.uniform1f(u.uWire, scene.wire);
      gl.uniformMatrix2fv(u.uAngle, false, angle);
      gl.uniformMatrix2fv(u.uTilt, false, tilt);
      gl.uniformMatrix2fv(u.uSpin, false, spin);
    }

    bind(disk);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    bind(stars);
    gl.uniform1f(stars.uniforms.uPixelRatio, view.pixelRatio);
    gl.drawArrays(gl.POINTS, 0, quality.particles);
  }

  return { loadTexture, draw };
}
