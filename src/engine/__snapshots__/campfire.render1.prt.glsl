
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
p0 += vec3(cos(sang), 0.0, sin(sang)) * sqrt(rnd.y) * u_p[0].z + vec3(0.0, (rnd.z - 0.5) * u_p[0].w, 0.0);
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
float dt = age / float(22);
for (int si = 0; si < 22; si++) {
  float ta = (float(si) + 0.5) * dt;
  float TT = (T - age) + ta;
  vec3 a = vec3(0.0);
  a += vec3(u_p[4].x, u_p[4].y, u_p[4].z) * (1.0 + (rnd.w * 2.0 - 1.0) * u_p[4].w);
a += curlFbm(p * u_p[5].z + vec3(0.0, 0.0, TT * u_p[5].w), 2, 2.0, 0.5) * u_p[6].x * smoothstep(0.0, max(u_p[6].y, 1e-3), ta);
a += (vec3(u_p[6].z, u_p[6].w, u_p[7].x) + u_p[7].y * curlN(p * u_p[7].z + vec3(0.0, 0.0, TT * 0.5)) - v) * u_p[7].w;

  v += a * dt;
  v *= exp(-u_p[5].x * (1.0 + (rnd.z * 2.0 - 1.0) * u_p[5].y) * dt);

  p += v * dt;
  
}