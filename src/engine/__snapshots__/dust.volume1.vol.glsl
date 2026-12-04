

void fieldAll(vec3 P, out float oDens, out float oHeat, out vec3 oEmis, out vec3 oAlb) {
float v0_dens; float v0_heat;
fx_fireball(P, u_time, vec3(u_p[0].x, u_p[0].y, u_p[0].z), u_p[0].w, u_p[1].x, u_p[1].y, u_p[1].z, u_p[1].w, u_p[2].x, u_p[2].y, u_p[2].z, u_p[2].w, 0, v0_dens, v0_heat);
  oDens = v0_dens;
  oHeat = u_p[3].x;
  oEmis = vec3(u_p[3].y, u_p[3].z, u_p[3].w);
  oAlb = vec3(u_p[4].x, u_p[4].y, u_p[4].z);
}
float fieldDensLod(vec3 P) {
float v0_dens; float v0_heat;
fx_fireball(P, u_time, vec3(u_p[0].x, u_p[0].y, u_p[0].z), u_p[0].w, u_p[1].x, u_p[1].y, u_p[1].z, u_p[1].w, u_p[2].x, u_p[2].y, u_p[2].z, u_p[2].w, 2, v0_dens, v0_heat);
  return max(v0_dens, 0.0);
}
