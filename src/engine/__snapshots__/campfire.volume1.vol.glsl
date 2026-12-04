

void fieldAll(vec3 P, out float oDens, out float oHeat, out vec3 oEmis, out vec3 oAlb) {
float v0_dens; float v0_heat; float v0_core;
fx_flame(P, u_time, vec3(u_p[0].x, u_p[0].y, u_p[0].z), u_p[0].w, u_p[1].x, u_p[1].y, u_p[1].z, u_p[1].w, u_p[2].x, 0, v0_dens, v0_heat, v0_core);
float u2_x = v0_core;
vec3 v2_c = mix(mix(vec3(u_p[2].z, u_p[2].w, u_p[3].x), vec3(u_p[3].z, u_p[3].w, u_p[4].x), clamp((u2_x - u_p[2].y) / max(u_p[3].y - u_p[2].y, 1e-4), 0.0, 1.0)), vec3(u_p[4].z, u_p[4].w, u_p[5].x), clamp((u2_x - u_p[3].y) / max(u_p[4].y - u_p[3].y, 1e-4), 0.0, 1.0));
vec3 v3_v = v2_c * vec3(u_p[5].y, u_p[5].z, u_p[5].w).x;
float v3_s = length(v3_v);
  oDens = v0_dens;
  oHeat = v0_heat;
  oEmis = v3_v;
  oAlb = vec3(u_p[6].x, u_p[6].y, u_p[6].z);
}
float fieldDensLod(vec3 P) {
float v0_dens; float v0_heat; float v0_core;
fx_flame(P, u_time, vec3(u_p[0].x, u_p[0].y, u_p[0].z), u_p[0].w, u_p[1].x, u_p[1].y, u_p[1].z, u_p[1].w, u_p[2].x, 2, v0_dens, v0_heat, v0_core);
  return max(v0_dens, 0.0);
}
