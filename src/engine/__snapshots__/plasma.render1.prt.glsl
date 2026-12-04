
float T = u_time;
float lifeMax = u_p[1].x;
float life = max(mix(lifeMax * (1.0 - u_p[1].y), lifeMax, R0.w), 0.01);
float age = 0.0; float alive = 1.0; vec4 rnd;
float per = life;
float tt = T - u_p[0].x + R0.x * per;
float cyc = floor(tt / per);
age = tt - cyc * per;
if ((T - age) < u_p[0].x) alive = 0.0;
if (u_p[0].y > 0.0 && (T - age) > u_p[0].x + u_p[0].y) alive = 0.0;
rnd = rand4(R0.xyz + vec3(cyc * 0.7123, cyc * 1.3317, cyc * 2.1031));
vec3 emPos = vec3(u_p[1].z, u_p[1].w, u_p[2].x);
vec3 p0 = emPos;
float sang = rnd.x * TAU;
p0 += sphereDir(rnd.yz) * u_p[0].z;
vec4 r2 = rand4(rnd.wzx * 91.7 + 1.3);
vec3 axis = normalize(vec3(u_p[2].y, u_p[2].z, u_p[2].w) + vec3(1e-5));
float cosMax = cos(radians(clamp(u_p[3].x, 0.0, 180.0)));
float cz = mix(cosMax, 1.0, r2.x);
float szc = sqrt(max(1.0 - cz * cz, 0.0));
float ph = r2.y * TAU;
vec3 upv = abs(axis.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
vec3 tx = normalize(cross(upv, axis));
vec3 ty = cross(axis, tx);
vec3 vd = tx * cos(ph) * szc + ty * sin(ph) * szc + axis * cz;
vec3 radv = p0 - emPos;
float radl = length(radv);
vec3 radd = radl > 1e-4 ? radv / radl : vd;
vd = normalize(mix(vd, radd, u_p[3].y));
float spd = u_p[3].z * (1.0 + (r2.z * 2.0 - 1.0) * u_p[3].w);
vec3 v0 = vd * spd;

vec3 p = p0;
vec3 v = v0;
float dt = age / float(28);
for (int si = 0; si < 28; si++) {
  float ta = (float(si) + 0.5) * dt;
  float TT = (T - age) + ta;
  vec3 a = vec3(0.0);
  {
  vec3 ad = vec3(u_p[4].x, u_p[4].y, u_p[4].z) - p;
  float al = max(length(ad), 1e-3);
  a += ad / al * u_p[4].w / (1.0 + (al / u_p[5].x) * (al / u_p[5].x));
}
{
  vec3 vax = normalize(vec3(u_p[5].y, u_p[5].z, u_p[5].w) + vec3(1e-5));
  vec3 vrr = p - vec3(u_p[6].x, u_p[6].y, u_p[6].z);
  vec3 vrp = vrr - vax * dot(vrr, vax);
  float vdist = max(length(vrp), 1e-3);
  float vfall = 1.0 / (1.0 + (vdist / u_p[6].w) * (vdist / u_p[6].w));
  a += (cross(vax, vrp) / vdist * u_p[7].x - vrp / vdist * u_p[7].y) * vfall;
}

  v += a * dt;
  v *= exp(-u_p[7].z * (1.0 + (rnd.z * 2.0 - 1.0) * u_p[7].w) * dt);

  p += v * dt;
  
}