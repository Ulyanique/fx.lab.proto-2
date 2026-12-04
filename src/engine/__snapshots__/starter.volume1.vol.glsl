

void fieldAll(vec3 P, out float oDens, out float oHeat, out vec3 oEmis, out vec3 oAlb) {
vec3 v0_p = P;
vec3 v1_p = v0_p + curlFbm(v0_p * u_p[0].x + vec3(0.0, 0.0, u_time * u_p[0].y), 2, 2.0, 0.5) * u_p[0].z;
float v2_d = length(v1_p - vec3(u_p[0].w, u_p[1].x, u_p[1].y)) - u_p[1].z;
float v3_v = fbm(v1_p * u_p[2].x + vec3(u_p[1].w * 17.31, u_p[1].w * 5.17, u_p[1].w * 9.13 + u_time * u_p[2].y), 5, u_p[2].z, u_p[2].w, 1);
float v4_v = mix(u_p[3].z, u_p[3].w, clamp(sdiv(v3_v - u_p[3].x, u_p[3].y - u_p[3].x), 0.0, 1.0));
float v5_v = v2_d + v4_v;
float v6_v = sstep(v5_v - u_p[4].x, u_p[4].y * 0.5, -u_p[4].y * 0.5);
  oDens = v6_v;
  oHeat = u_p[4].z;
  oEmis = vec3(u_p[4].w, u_p[5].x, u_p[5].y);
  oAlb = vec3(u_p[5].z, u_p[5].w, u_p[6].x);
}
float fieldDensLod(vec3 P) {
vec3 v0_p = P;
vec3 v1_p = v0_p + curlFbm(v0_p * u_p[0].x + vec3(0.0, 0.0, u_time * u_p[0].y), 1, 2.0, 0.5) * u_p[0].z;
float v2_d = length(v1_p - vec3(u_p[0].w, u_p[1].x, u_p[1].y)) - u_p[1].z;
float v3_v = fbm(v1_p * u_p[2].x + vec3(u_p[1].w * 17.31, u_p[1].w * 5.17, u_p[1].w * 9.13 + u_time * u_p[2].y), 3, u_p[2].z, u_p[2].w, 1);
float v4_v = mix(u_p[3].z, u_p[3].w, clamp(sdiv(v3_v - u_p[3].x, u_p[3].y - u_p[3].x), 0.0, 1.0));
float v5_v = v2_d + v4_v;
float v6_v = sstep(v5_v - u_p[4].x, u_p[4].y * 0.5, -u_p[4].y * 0.5);
  return max(v6_v, 0.0);
}
