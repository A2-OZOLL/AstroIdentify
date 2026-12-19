/**
 * Interstellar dust along the approach. Each bank is a cross section of gas at
 * a different depth. Cast the camera ray through all of them in a single pass.
 */
import { createProgram } from './gl.js';

const VERTEX = /* glsl */ `#version 300 es
layout(location=0) in vec2 aCorner;
uniform vec2 uHalfTan;
uniform mat3 uRotation;
out vec3 vRay;
void main() {
  gl_Position = vec4(aCorner, 0., 1.);
  vRay = transpose(uRotation) * vec3(aCorner * vec2(1., -1.) * uHalfTan, 1.);
}`;

const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec3 vRay;
uniform sampler2D uGas;
uniform vec2 uSlope, uTarget;
uniform float uProgress, uLight;
out vec4 outColor;

// Sample different filaments of Orion. Attenuate the camera-side edge of each
// bank before its projection fills the lens, and soften the most distant dust.
vec3 bank(vec2 ray, float z, vec2 origin, vec2 axis, vec3 tint) {
  float d = z - uProgress;
  if (d <= 0. || d >= .62) return vec3(0.);
  vec2 uv = origin + mat2(axis, vec2(-axis.y, axis.x)) * (ray * d);
  vec2 edge = abs(uv - .5);
  float fade = smoothstep(0., .13, d) * (1. - smoothstep(.28, .62, d));
  fade *= 1. - smoothstep(.32, .49, max(edge.x, edge.y));
  vec3 gas = texture(uGas, uv, .4).rgb;
  // Suppress isolated bright pixels in the photograph. Stars crossing the
  // camera have their own trajectories and shutter blur in the star field.
  vec3 local = textureLod(uGas, uv, 4.).rgb;
  gas = min(gas, local * 1.3 + .035);
  float density = dot(gas, vec3(.44, .32, .24));
  float lit = max(0., density - .105);
  return fade * lit * lit * (tint + .46 * gas);
}

void main() {
  // Coordinates relative to the flight axis, in fractions of the full journey.
  vec2 ray = vRay.xy / max(.01, vRay.z) - uSlope;
  vec3 light = bank(ray, .24, vec2(.63,.61), vec2(1.18, .64), vec3(.22,.59,1.24))
             + bank(ray, .43, vec2(.23,.32), vec2(1.08,-.19), vec3(1.04,.31,.58))
             + bank(ray, .64, vec2(.31,.66), vec2(.73,1.12), vec3(.38,.48,1.31))
             + bank(ray, .86, vec2(.64,.31), vec2(-.63,1.05), vec3(1.18,.52,.35));

  // Hand the comet's glint to the destination before its wireframe emerges.
  vec2 beacon = ray - uTarget * smoothstep(.25, .56, uProgress);
  float r = length(beacon);
  float spark = exp(-r * 565.) + .54 * exp(-r * 72.);
  float flare = exp(-abs(beacon.y) * 450. - abs(beacon.x) * 13.);
  vec3 tint = mix(vec3(.62,.76,1.), vec3(1.,.82,.72), smoothstep(.39,.73,uProgress));
  light += tint * (spark + .25 * flare + .21 * exp(-r * 7.));
  outColor = vec4(light * uLight, 1.);
}`;

export function createPassage(gl, quad) {
  const { program, uniforms: u } = createProgram(gl, VERTEX, FRAGMENT, 'nebula passage');
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  function draw(view, rotation, texture, target, light) {
    if (!texture || light <= 0) return;
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform2fv(u.uHalfTan, view.halfTan);
    gl.uniformMatrix3fv(u.uRotation, false, rotation);
    gl.uniform2fv(u.uSlope, view.slope);
    gl.uniform2fv(u.uTarget, target.offset);
    gl.uniform1f(u.uProgress, target.progress);
    gl.uniform1f(u.uLight, light);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  return { draw };
}
