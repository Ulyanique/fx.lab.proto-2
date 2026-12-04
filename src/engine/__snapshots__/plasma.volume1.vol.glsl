

void fieldAll(vec3 P, out float oDens, out float oHeat, out vec3 oEmis, out vec3 oAlb) {
vec3 v6_p = P;
vec3 u0_q = v6_p;
{
  float dtt = min(u_time, u_p[0].x) / 4.0;
  for (int i = 0; i < 4; i++) {
    vec3 vel = curlN(u0_q * u_p[0].y + vec3(0.0, 0.0, u_time * u_p[0].z)) * u_p[0].w + vec3(0.0, u_p[1].x, 0.0);
    u0_q -= vel * dtt;
  }
}
vec3 v0_p = u0_q;
float v1_d = length(v0_p - vec3(u_p[1].y, u_p[1].z, u_p[1].w)) - u_p[2].x;
float v2_v = fbm(v0_p * u_p[2].z + vec3(u_p[2].y * 17.31, u_p[2].y * 5.17, u_p[2].y * 9.13 + u_time * u_p[2].w), 4, u_p[3].x, u_p[3].y, 2);
float v3_v = mix(u_p[4].x, u_p[4].y, clamp(sdiv(v2_v - u_p[3].z, u_p[3].w - u_p[3].z), 0.0, 1.0));
float v4_v = v1_d + v3_v;
float v5_v = sstep(v4_v - u_p[4].z, u_p[4].w * 0.5, -u_p[4].w * 0.5);
float v7_v = v5_v * u_p[5].x;
float v8_v = v5_v * v2_v;
float u9_x = v8_v;
vec3 v9_c = mix(mix(mix(mix(vec3(u_p[5].w, u_p[6].x, u_p[6].y), vec3(u_p[6].w, u_p[7].x, u_p[7].y), clamp((u9_x - u_p[5].z) / max(u_p[6].z - u_p[5].z, 1e-4), 0.0, 1.0)), vec3(u_p[7].w, u_p[8].x, u_p[8].y), clamp((u9_x - u_p[6].z) / max(u_p[7].z - u_p[6].z, 1e-4), 0.0, 1.0)), vec3(u_p[8].w, u_p[9].x, u_p[9].y), clamp((u9_x - u_p[7].z) / max(u_p[8].z - u_p[7].z, 1e-4), 0.0, 1.0)), vec3(u_p[9].w, u_p[10].x, u_p[10].y), clamp((u9_x - u_p[8].z) / max(u_p[9].z - u_p[8].z, 1e-4), 0.0, 1.0));
vec3 v10_v = v9_c * vec3(u_p[10].z, u_p[10].w, u_p[11].x).x;
float v10_s = length(v10_v);
  oDens = v7_v;
  oHeat = u_p[5].y;
  oEmis = v10_v;
  oAlb = vec3(u_p[11].y, u_p[11].z, u_p[11].w);
}
float fieldDensLod(vec3 P) {
vec3 v6_p = P;
vec3 u0_q = v6_p;
{
  float dtt = min(u_time, u_p[0].x) / 2.0;
  for (int i = 0; i < 2; i++) {
    vec3 vel = curlN(u0_q * u_p[0].y + vec3(0.0, 0.0, u_time * u_p[0].z)) * u_p[0].w + vec3(0.0, u_p[1].x, 0.0);
    u0_q -= vel * dtt;
  }
}
vec3 v0_p = u0_q;
float v1_d = length(v0_p - vec3(u_p[1].y, u_p[1].z, u_p[1].w)) - u_p[2].x;
float v2_v = fbm(v0_p * u_p[2].z + vec3(u_p[2].y * 17.31, u_p[2].y * 5.17, u_p[2].y * 9.13 + u_time * u_p[2].w), 2, u_p[3].x, u_p[3].y, 2);
float v3_v = mix(u_p[4].x, u_p[4].y, clamp(sdiv(v2_v - u_p[3].z, u_p[3].w - u_p[3].z), 0.0, 1.0));
float v4_v = v1_d + v3_v;
float v5_v = sstep(v4_v - u_p[4].z, u_p[4].w * 0.5, -u_p[4].w * 0.5);
float v7_v = v5_v * u_p[5].x;
  return max(v7_v, 0.0);
}
