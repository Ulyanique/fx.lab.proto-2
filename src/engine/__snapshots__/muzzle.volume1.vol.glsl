

void fieldAll(vec3 P, out float oDens, out float oHeat, out vec3 oEmis, out vec3 oAlb) {
float v0_t = u_time;
float v0_age = u_age;
float v1_v = v0_t - u_p[0].x;
float v2_dens; float v2_heat;
fx_fireball(P, v1_v, vec3(u_p[0].y, u_p[0].z, u_p[0].w), u_p[1].x, u_p[1].y, u_p[1].z, u_p[1].w, u_p[2].x, u_p[2].y, u_p[2].z, u_p[2].w, u_p[3].x, 0, v2_dens, v2_heat);
  oDens = v2_dens;
  oHeat = v2_heat;
  oEmis = vec3(u_p[3].y, u_p[3].z, u_p[3].w);
  oAlb = vec3(u_p[4].x, u_p[4].y, u_p[4].z);
}
float fieldDensLod(vec3 P) {
float v0_t = u_time;
float v0_age = u_age;
float v1_v = v0_t - u_p[0].x;
float v2_dens; float v2_heat;
fx_fireball(P, v1_v, vec3(u_p[0].y, u_p[0].z, u_p[0].w), u_p[1].x, u_p[1].y, u_p[1].z, u_p[1].w, u_p[2].x, u_p[2].y, u_p[2].z, u_p[2].w, u_p[3].x, 2, v2_dens, v2_heat);
  return max(v2_dens, 0.0);
}
