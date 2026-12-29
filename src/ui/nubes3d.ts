// Campo periódico de densidad para el cielo de carrera. Una textura R8 de
// 256 KiB compartida por el cielo y los reflejos. Sin coste de CPU por fotograma.
export const LADO_NUBES = 64;

let datos: Uint8Array | undefined;
export function crearRuidoNubes(): Uint8Array {
  if (datos) return datos;
  const n = LADO_NUBES;
  const campo = new Float32Array(n ** 3);
  let seed = 0x7d31ac57;
  function aleatorio() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296 - .5;
  }
  for (const [lado, peso] of [[4, .58], [8, .31], [16, .17], [32, .09], [64, .045]]) {
    const grid = new Float32Array(lado ** 3);
    for (let i = 0; i < grid.length; i++) grid[i] = aleatorio();
    // Muestrear en el centro de cada texel. Los vecinos del extremo se
    // envuelven en los tres ejes antes de filtrar, también entre octavas.
    const eje = Array.from({ length: n }, (_, i) => {
      const t = (i + .5) * lado / n;
      const a = Math.floor(t), f = t - a;
      return { a, b: (a + 1) % lado, u: f * f * (3 - 2 * f) };
    });
    let k = 0;
    for (const z of eje) for (const y of eje) {
      const aa = (z.a * lado + y.a) * lado, ab = (z.a * lado + y.b) * lado;
      const ba = (z.b * lado + y.a) * lado, bb = (z.b * lado + y.b) * lado;
      const a = (1 - y.u) * (1 - z.u), b = y.u * (1 - z.u);
      const c = (1 - y.u) * z.u, d = y.u * z.u;
      for (let i = 0; i < n; i++) {
        const x = eje[i];
        const izq = grid[aa+x.a]*a + grid[ab+x.a]*b + grid[ba+x.a]*c + grid[bb+x.a]*d;
        const der = grid[aa+x.b]*a + grid[ab+x.b]*b + grid[ba+x.b]*c + grid[bb+x.b]*d;
        campo[k++] += peso * (izq + x.u * (der - izq));
      }
    }
  }
  datos = new Uint8Array(campo.length);
  for (let i = 0; i < campo.length; i++) {
    datos[i] = Math.round(Math.max(0, Math.min(1, .5 + campo[i])) * 255);
  }
  return datos;
}

// Un solo triángulo cubre la pantalla. La dirección del rayo sale de la
// proyección de la cámara, sin interpolar posiciones del mundo a kilómetros.
export const VERTICE_CIELO = `
  varying highp vec3 vDir;
  void main(){
    vec2 xy = (position.xy + projectionMatrix[2].xy) /
              vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    vDir = vec3(xy, -1.0) * mat3(viewMatrix);
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

// El mapa del radar fija la cobertura y la lluvia. El volumen se desplaza
// en metros con la misma advección que el resto del entorno.
export const VOLUMEN_NUBES = `
  uniform highp sampler3D uRuido;
  float ruido(vec3 p) { return textureLod(uRuido, p, 0.0).r; }

  vec3 coordNube(vec2 mundo, float altura) {
    vec2 q = mundo / 2600.0 + uWind;
    return vec3(mat2(.8,.6,-.6,.8) * q * .39, .31 + altura * .25);
  }

  // Combinar escalas en direcciones distintas rompe la periodicidad visual.
  float detalle(vec3 p) {
    return ruido(p.yzx * 3.73 + p.zxy * 1.37 + vec3(.23,.58,.17));
  }

  vec4 integrarNubes(vec3 d, float sol, vec2 tiempo) {
    float pendiente = sqrt(d.y*d.y + .0049);
    vec2 avance = d.xz / pendiente;
    vec3 luz = vec3(mat2(.8,.6,-.6,.8)*uSun.xz*.052, max(.02,uSun.y*.08));
    int pasos = uEnv > .5 ? 4 : int(uVol);
    float paso = 1.0 / float(pasos);
    float opacidad = 0.0;
    vec3 color = vec3(0.);
    float contraluz = pow(sol, 12.);
    float calima = 1.0 - smoothstep(.014,.22,d.y);
    float lluvia = smoothstep(.04,.82,tiempo.r);
    float cobertura = tiempo.g;
    // Los bancos de lluvia tienen una base más baja y continua.
    float base = mix(.77,.29,cobertura) - .055*lluvia;
    float alturaBase = mix(1450.,920.,lluvia);
    float bordeSol = pow(sol, 38.) * (1.-lluvia);
    vec3 luzBase = mix(vec3(.64,.74,.91),vec3(.46,.56,.73),lluvia);
    // Integración de delante hacia atrás. La base está a 1,45 km y los
    // cúmulos más densos crecen hasta unos 2,65 km.
    for(int i=0; i<12; ++i) {
      if(i>=pasos || opacidad>.995) break;
      float h = (float(i)+.5)*paso;
      vec2 mundo = uCam + avance*(alturaBase+1200.0*h);
      vec3 p = coordNube(mundo,h);
      float masa = ruido(p);
      float fino = detalle(p);
      float perfil = .16*exp(-h*17.) + .31*h*h;
      // El detalle erosiona más los bordes que el núcleo de los cúmulos.
      float forma = masa + (.51-.25*masa)*(fino-.5);
      float densidad = smoothstep(-.075,.135,forma-base-perfil);
      if(densidad<=.001) continue;
      float sombra = ruido(p+luz);
      if(pasos>=8) sombra += .34*(detalle(p+luz)-.5);
      float espesor = smoothstep(-.07,.15,sombra-base-perfil-.065-.09*h);
      float claro = 1.-espesor;
      float iluminacion = .41 + .49*h + .61*claro;
      vec3 tono = uCloudCol * iluminacion * mix(luzBase,vec3(1.),smoothstep(.0,.68,h+.24*claro));
      // La luz atraviesa los bordes finos. La masa opaca queda en sombra.
      float ribete = claro * (1.-.7*densidad);
      tono += uSunCol * ((.16 + .57*contraluz)*ribete + 1.35*bordeSol*ribete*ribete);
      tono *= 1.0-.48*tiempo.r;
      tono += vec3(.68,.75,1.)*uFlash*.54;
      float alfa = 1.0-exp(-densidad*paso*5.6/max(.42,pendiente));
      float peso = (1.-opacidad)*alfa;
      color += peso*tono;
      opacidad += peso;
    }
    color = mix(color, uHor*opacidad, calima*.65);
    return vec4(color,opacidad)*smoothstep(0.,.068,d.y);
  }
`;
