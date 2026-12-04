

void fieldAll(vec3 P, out float oDens, out float oHeat, out vec3 oEmis, out vec3 oAlb) {
float v2_dens;
fx_shock(P, u_time, vec3(u_p[0].x, u_p[0].y, u_p[0].z), u_p[0].w, u_p[1].x, u_p[1].y, u_p[1].z, 1, u_p[1].w, 0, v2_dens);
  oDens = v2_dens;
  oHeat = u_p[2].x;
  oEmis = vec3(u_p[2].y, u_p[2].z, u_p[2].w);
  oAlb = vec3(u_p[3].x, u_p[3].y, u_p[3].z);
}
float fieldDensLod(vec3 P) {
float v2_dens;
fx_shock(P, u_time, vec3(u_p[0].x, u_p[0].y, u_p[0].z), u_p[0].w, u_p[1].x, u_p[1].y, u_p[1].z, 1, u_p[1].w, 2, v2_dens);
  return max(v2_dens, 0.0);
}
