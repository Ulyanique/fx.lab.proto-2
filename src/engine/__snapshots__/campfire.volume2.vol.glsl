

void fieldAll(vec3 P, out float oDens, out float oHeat, out vec3 oEmis, out vec3 oAlb) {
float v4_dens;
fx_plume(P, u_time, vec3(u_p[0].x, u_p[0].y, u_p[0].z), u_p[0].w, u_p[1].x, u_p[1].y, u_p[1].z, u_p[1].w, vec3(u_p[2].x, u_p[2].y, u_p[2].z), u_p[2].w, 0, v4_dens);
  oDens = v4_dens;
  oHeat = u_p[3].x;
  oEmis = vec3(u_p[3].y, u_p[3].z, u_p[3].w);
  oAlb = vec3(u_p[4].x, u_p[4].y, u_p[4].z);
}
float fieldDensLod(vec3 P) {
float v4_dens;
fx_plume(P, u_time, vec3(u_p[0].x, u_p[0].y, u_p[0].z), u_p[0].w, u_p[1].x, u_p[1].y, u_p[1].z, u_p[1].w, vec3(u_p[2].x, u_p[2].y, u_p[2].z), u_p[2].w, 2, v4_dens);
  return max(v4_dens, 0.0);
}
