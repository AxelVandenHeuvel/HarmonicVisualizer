import * as THREE from 'three';

const STAR_COUNT = 1200;
const MAX_CONNECTIONS = 400;
const BASE_STAR_SIZE = 1.2;
const SPARK_COUNT = 320;

const nebulaVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const nebulaFragmentShader = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uHue;

  float rand(vec2 co) {
    return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float a = rand(i);
    float b = rand(i + vec2(1.0, 0.0));
    float c = rand(i + vec2(0.0, 1.0));
    float d = rand(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p);
      p *= 2.0;
      amplitude *= 0.5;
    }
    return value;
  }

  vec3 hsl2rgb(float h, float s, float l) {
    float c = (1.0 - abs(2.0 * l - 1.0)) * s;
    float hp = mod(h, 1.0) * 6.0;
    float x = c * (1.0 - abs(mod(hp, 2.0) - 1.0));
    vec3 rgb;
    if (hp < 1.0) rgb = vec3(c, x, 0.0);
    else if (hp < 2.0) rgb = vec3(x, c, 0.0);
    else if (hp < 3.0) rgb = vec3(0.0, c, x);
    else if (hp < 4.0) rgb = vec3(0.0, x, c);
    else if (hp < 5.0) rgb = vec3(x, 0.0, c);
    else rgb = vec3(c, 0.0, x);
    float m = l - 0.5 * c;
    return rgb + vec3(m);
  }

  void main() {
    vec2 uv = (vUv - 0.5) * vec2(2.5, 1.5);
    float t = uTime * 0.07;
    float n = fbm(uv * 0.8 + vec2(t, -t));
    float m = fbm(uv * 1.6 - vec2(t * 0.7, t * 0.5));
    float cloud = smoothstep(0.2, 0.9, n + m * 0.6);
    float alpha = cloud * (0.25 + uIntensity * 0.75);
    vec3 color = hsl2rgb(uHue + cloud * 0.1, 0.8, 0.45 + uIntensity * 0.3);
    gl_FragColor = vec4(color, alpha);
  }
`;

export function createScene(container) {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x020414, 0.0015);

  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
  camera.position.z = 220;

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
  scene.add(ambientLight);

  const nebulaMaterial = createNebulaMaterial();
  const nebulaGeometry = new THREE.PlaneGeometry(2000, 2000, 1, 1);
  const nebula = new THREE.Mesh(nebulaGeometry, nebulaMaterial);
  nebula.position.z = -450;
  scene.add(nebula);

  const starPositions = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const radius = 80 + Math.random() * 320;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const sinPhi = Math.sin(phi);
    const x = radius * sinPhi * Math.cos(theta);
    const y = radius * sinPhi * Math.sin(theta);
    const z = radius * Math.cos(phi);
    starPositions[i * 3] = x;
    starPositions[i * 3 + 1] = y;
    starPositions[i * 3 + 2] = z;
  }

  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));

  const starMaterial = new THREE.PointsMaterial({
    color: 0x7fd0ff,
    size: BASE_STAR_SIZE,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const stars = new THREE.Points(starGeometry, starMaterial);
  scene.add(stars);

  const connections = buildConnections(starPositions, STAR_COUNT, MAX_CONNECTIONS);
  const linePositions = new Float32Array(connections.length * 2 * 3);
  fillLinePositions(connections, starPositions, linePositions);

  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  lineGeometry.setDrawRange(0, 0);

  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0xcbb5ff,
    transparent: true,
    opacity: 0.15,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
  scene.add(lines);

  const energyRingGeometry = new THREE.RingGeometry(30, 38, 128);
  const energyRingMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const energyRing = new THREE.Mesh(energyRingGeometry, energyRingMaterial);
  energyRing.rotation.x = Math.PI / 2;
  scene.add(energyRing);

  const sparkSystem = createSparkSystem(scene);
  const planets = createPlanetSystem(scene);

  return {
    container,
    renderer,
    scene,
    camera,
    stars,
    lines,
    starGeometry,
    lineGeometry,
    starMaterial,
    lineMaterial,
    starPositions,
    linePositions,
    nebula,
    nebulaGeometry,
    nebulaMaterial,
    energyRing,
    energyRingGeometry,
    energyRingMaterial,
    sparkSystem,
    planets,
    params: {
      baseCameraZ: camera.position.z,
      connectionCount: connections.length,
      baseStarSize: BASE_STAR_SIZE
    },
    helpers: {
      starColor: new THREE.Color(),
      lineColor: new THREE.Color()
    },
    state: {
      time: 0,
      ringPulse: 0,
      prevHigh: 0
    }
  };
}

export function updateScene(
  ctx,
  levels = { low: 0, mid: 0, high: 0, overall: 0 },
  deltaTime = 0
) {
  if (!ctx) return;
  const low = (levels.low || 0) / 255;
  const mid = (levels.mid || 0) / 255;
  const high = (levels.high || 0) / 255;
  const overall = (levels.overall || 0) / 255;

  ctx.state.time += deltaTime;

  const rotationSpeed = 0.05 + overall * 0.2;
  ctx.stars.rotation.y += rotationSpeed * deltaTime;
  ctx.lines.rotation.y += rotationSpeed * 0.6 * deltaTime;
  ctx.stars.rotation.x += 0.01 * deltaTime;

  ctx.camera.position.z = ctx.params.baseCameraZ + low * 25;
  ctx.camera.position.x = Math.sin(ctx.state.time * 0.6) * (5 + low * 5);

  const visibleSegments = Math.max(2, Math.floor(mid * ctx.params.connectionCount));
  ctx.lineGeometry.setDrawRange(0, visibleSegments * 2);
  ctx.lineMaterial.opacity = 0.08 + mid * 0.5;

  const starSize = ctx.params.baseStarSize * (1 + high * 0.9);
  ctx.starMaterial.size = THREE.MathUtils.lerp(ctx.starMaterial.size, starSize, 0.2);

  updateNebula(ctx, low, overall);
  updateEnergyRing(ctx, low, high, deltaTime);
  updateSparkSystem(ctx.sparkSystem, high, mid, deltaTime);
  animatePlanets(ctx, { low, mid, high, overall }, deltaTime);

  const hueShift = 0.58 + high * 0.15;
  const starColor = ctx.helpers.starColor;
  starColor.setHSL(hueShift, 0.8, 0.6 + overall * 0.2);
  ctx.starMaterial.color.copy(starColor);

  const lineColor = ctx.helpers.lineColor;
  lineColor.copy(starColor);
  lineColor.offsetHSL(-0.08, 0, -0.05);
  ctx.lineMaterial.color.copy(lineColor);

  ctx.state.prevHigh = high;
}

export function handleResize(ctx, width, height) {
  if (!ctx) return;
  const w = width || window.innerWidth;
  const h = height || window.innerHeight;
  ctx.renderer.setSize(w, h);
  ctx.camera.aspect = w / h;
  ctx.camera.updateProjectionMatrix();
}

export function disposeScene(ctx) {
  if (!ctx) return;
  ctx.scene.remove(ctx.stars);
  ctx.scene.remove(ctx.lines);
  ctx.scene.remove(ctx.nebula);
  ctx.scene.remove(ctx.energyRing);
  if (ctx.sparkSystem?.mesh) {
    ctx.scene.remove(ctx.sparkSystem.mesh);
  }
  ctx.starGeometry.dispose();
  ctx.lineGeometry.dispose();
  ctx.starMaterial.dispose();
  ctx.lineMaterial.dispose();
  ctx.nebulaGeometry.dispose();
  ctx.nebulaMaterial.dispose();
  ctx.energyRingGeometry.dispose();
  ctx.energyRingMaterial.dispose();
  if (ctx.sparkSystem) {
    ctx.sparkSystem.geometry.dispose();
    ctx.sparkSystem.material.dispose();
  }
  if (ctx.planets) {
    ctx.planets.forEach((planet) => {
      planet.mesh.geometry.dispose();
      planet.mesh.material.dispose();
      if (planet.ring) {
        planet.ring.geometry.dispose();
        planet.ring.material.dispose();
      }
      if (planet.cloudLayer) {
        planet.cloudLayer.geometry.dispose();
        planet.cloudLayer.material.dispose();
      }
      if (planet.moons) {
        planet.moons.forEach((moon) => {
          moon.mesh.geometry.dispose();
          moon.mesh.material.dispose();
        });
      }
      if (planet.surfaceMap) planet.surfaceMap.dispose();
      if (planet.bumpMap) planet.bumpMap.dispose();
      if (planet.cloudTexture) planet.cloudTexture.dispose();
    });
  }
  ctx.renderer.dispose();
  if (ctx.renderer.domElement && ctx.renderer.domElement.parentNode) {
    ctx.renderer.domElement.parentNode.removeChild(ctx.renderer.domElement);
  }
}

function buildConnections(positions, count, maxConnections) {
  const pairs = [];
  for (let i = 0; i < count && pairs.length < maxConnections; i += 1) {
    for (let k = 0; k < 4 && pairs.length < maxConnections; k += 1) {
      const j = Math.floor(Math.random() * count);
      if (i === j) continue;
      const ix = positions[i * 3];
      const iy = positions[i * 3 + 1];
      const iz = positions[i * 3 + 2];
      const jx = positions[j * 3];
      const jy = positions[j * 3 + 1];
      const jz = positions[j * 3 + 2];
      const dx = ix - jx;
      const dy = iy - jy;
      const dz = iz - jz;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < 160 * 160 && Math.random() > 0.5) {
        pairs.push([i, j]);
      }
    }
  }
  return pairs;
}

function fillLinePositions(pairs, starPositions, linePositions) {
  for (let i = 0; i < pairs.length; i += 1) {
    const [a, b] = pairs[i];
    const baseIndex = i * 6;
    linePositions[baseIndex] = starPositions[a * 3];
    linePositions[baseIndex + 1] = starPositions[a * 3 + 1];
    linePositions[baseIndex + 2] = starPositions[a * 3 + 2];
    linePositions[baseIndex + 3] = starPositions[b * 3];
    linePositions[baseIndex + 4] = starPositions[b * 3 + 1];
    linePositions[baseIndex + 5] = starPositions[b * 3 + 2];
  }
}

function createNebulaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.3 },
      uHue: { value: 0.6 }
    },
    vertexShader: nebulaVertexShader,
    fragmentShader: nebulaFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

function createSparkSystem(scene) {
  const positions = new Float32Array(SPARK_COUNT * 3);
  const velocities = new Float32Array(SPARK_COUNT);
  for (let i = 0; i < SPARK_COUNT; i += 1) {
    resetSpark(i, positions, velocities);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 1.2,
    transparent: true,
    opacity: 0.15,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh = new THREE.Points(geometry, material);
  scene.add(mesh);
  return {
    positions,
    velocities,
    geometry,
    material,
    mesh
  };
}

function resetSpark(index, positions, velocities) {
  const angle = Math.random() * Math.PI * 2;
  const radius = 30 + Math.random() * 160;
  positions[index * 3] = Math.cos(angle) * radius;
  positions[index * 3 + 1] = -200 - Math.random() * 200;
  positions[index * 3 + 2] = Math.sin(angle) * radius;
  velocities[index] = 40 + Math.random() * 60;
}

function updateSparkSystem(system, high, mid, deltaTime) {
  if (!system) return;
  const positions = system.positions;
  const velocities = system.velocities;
  const drift = 5 + mid * 50;
  const surge = 1 + high * 3;
  for (let i = 0; i < velocities.length; i += 1) {
    const idx = i * 3;
    positions[idx] += Math.sin((positions[idx + 2] + i) * 0.01) * drift * deltaTime;
    positions[idx + 1] += velocities[i] * surge * deltaTime;
    positions[idx + 2] += Math.cos((positions[idx] - i) * 0.015) * drift * deltaTime;
    if (positions[idx + 1] > 220 || Math.random() < high * 0.002) {
      resetSpark(i, positions, velocities);
    }
  }
  system.geometry.attributes.position.needsUpdate = true;
  system.material.opacity = 0.1 + high * 0.9;
  system.material.size = THREE.MathUtils.lerp(system.material.size, 0.8 + high * 3.5, 0.1);
  system.mesh.rotation.y += deltaTime * (0.1 + mid * 0.5);
}

function updateNebula(ctx, low, overall) {
  const uniforms = ctx.nebulaMaterial.uniforms;
  uniforms.uTime.value = ctx.state.time;
  uniforms.uIntensity.value = THREE.MathUtils.lerp(
    uniforms.uIntensity.value,
    0.2 + overall * 0.9,
    0.05
  );
  uniforms.uHue.value = THREE.MathUtils.lerp(uniforms.uHue.value, 0.58 + low * 0.12, 0.05);
  ctx.nebula.rotation.z += 0.002 + low * 0.01;
}

function updateEnergyRing(ctx, low, high, deltaTime) {
  const previousHigh = ctx.state.prevHigh || 0;
  ctx.state.ringPulse = Math.max(0, ctx.state.ringPulse - deltaTime * 0.9);
  if (high > previousHigh + 0.08) {
    ctx.state.ringPulse = Math.min(1, ctx.state.ringPulse + high * 1.2);
  }
  if (high > 0.85) {
    ctx.state.ringPulse = 1;
  }

  const scale = 1 + low * 0.5 + ctx.state.ringPulse * 2.5;
  ctx.energyRing.scale.set(scale, scale, scale);
  ctx.energyRing.rotation.z += deltaTime * (0.5 + high * 2);
  ctx.energyRingMaterial.opacity = 0.1 + ctx.state.ringPulse * 0.8;
}

function animatePlanets(ctx, levels, deltaTime) {
  if (!ctx.planets || !ctx.planets.length) return;
  const { low, mid, high, overall } = levels;
  const time = ctx.state.time;

  ctx.planets.forEach((planet, index) => {
    const angle = time * planet.orbitSpeed + planet.phase;
    const radius = planet.orbitRadius * (1 + low * 0.05);
    const yWave = Math.sin(angle * planet.verticalWave) * planet.verticalAmplitude;
    planet.mesh.position.set(
      Math.cos(angle) * radius,
      yWave,
      Math.sin(angle) * radius
    );

    planet.mesh.rotation.y += deltaTime * planet.selfRotate;

    const emissiveBoost = planet.baseEmissive + mid * planet.emissiveResponse + overall * 0.2;
    planet.mesh.material.emissiveIntensity = emissiveBoost;
    const scale = 1 + low * planet.scaleResponse;
    planet.mesh.scale.set(scale, scale, scale);

    if (planet.surfaceMap) {
      planet.surfaceMap.offset.x = (time * planet.textureScroll) % 1;
      planet.surfaceMap.needsUpdate = true;
    }
    if (planet.bumpMap) {
      planet.bumpMap.offset.x = (time * planet.textureScroll) % 1;
      planet.bumpMap.needsUpdate = true;
    }

    if (planet.cloudLayer) {
      planet.cloudLayer.rotation.y += deltaTime * (0.08 + high * 0.3);
      planet.cloudLayer.material.opacity = 0.25 + mid * 0.4 + high * 0.2;
    }

    if (planet.moons?.length) {
      planet.moons.forEach((moon) => {
        const moonAngle = time * moon.speed + moon.phase;
        moon.mesh.position.set(
          planet.mesh.position.x + Math.cos(moonAngle) * moon.distance,
          planet.mesh.position.y + Math.sin(moonAngle * moon.incline) * moon.distance * 0.3,
          planet.mesh.position.z + Math.sin(moonAngle) * moon.distance
        );
        moon.mesh.rotation.y += deltaTime * moon.selfRotate;
      });
    }

    if (planet.ring) {
      const ringPulse = 1 + high * 0.3;
      planet.ring.scale.set(ringPulse, ringPulse, ringPulse);
      planet.ring.material.emissiveIntensity = planet.ringBaseEmissive + mid * 1.5 + high * 0.8;
      planet.ring.material.opacity = 0.5 + high * 0.4;
      planet.ring.rotation.z += deltaTime * (0.1 + high * 0.5);
    }
  });
}

function createPlanetSystem(scene) {
  const configs = [
    {
      color: '#4cc9f0',
      emissive: '#1f8adb',
      radius: 4,
      orbitRadius: 50,
      orbitSpeed: 0.18,
      verticalWave: 0.25,
      verticalAmplitude: 3,
      selfRotate: 0.4,
      emissiveResponse: 1.1,
      scaleResponse: 0.15,
      phase: 0.2,
      texture: { base: ['#030b1d', '#0d3b66', '#1f8adb', '#83d0ff'], highlights: '#b1e9ff' },
      atmosphere: { color: '#9be7ff', opacity: 0.35 }
    },
    {
      color: '#f9c74f',
      emissive: '#f9844a',
      radius: 3.2,
      orbitRadius: 68,
      orbitSpeed: 0.12,
      verticalWave: 0.35,
      verticalAmplitude: 4,
      selfRotate: 0.6,
      emissiveResponse: 1.5,
      scaleResponse: 0.2,
      phase: 1.1,
      ring: {
        radius: 6,
        thickness: 0.35,
        color: '#ffe0b2',
        emissive: '#ffb47d'
      },
      texture: { base: ['#4a2000', '#af5505', '#f7a11a', '#ffd27a'], highlights: '#ffe7c2' },
      atmosphere: { color: '#ffdba5', opacity: 0.25 }
    },
    {
      color: '#9b5de5',
      emissive: '#6a4fbf',
      radius: 5.2,
      orbitRadius: 95,
      orbitSpeed: 0.08,
      verticalWave: 0.18,
      verticalAmplitude: 2.2,
      selfRotate: 0.3,
      emissiveResponse: 0.9,
      scaleResponse: 0.12,
      phase: 2.3,
      texture: { base: ['#0e001a', '#46125a', '#8736ad', '#d9abff'], highlights: '#ffe2ff' },
      moons: [
        { radius: 0.9, distance: 9, speed: 0.9, color: '#d9d3c1', emissive: '#b9b39f', incline: 0.6, selfRotate: 0.4, phase: 0.5 },
        { radius: 0.6, distance: 6, speed: 1.4, color: '#9ca7be', emissive: '#7e8aa3', incline: 1.1, selfRotate: 0.2, phase: 2.1 }
      ]
    }
  ];

  return configs.map((cfg) => {
    const geometry = new THREE.SphereGeometry(cfg.radius, 64, 64);
    const { map, bumpMap, cloudTexture } = createPlanetTextures(cfg.texture || null);
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.color),
      emissive: new THREE.Color(cfg.emissive),
      emissiveIntensity: 0.5,
      roughness: 0.45,
      metalness: 0.2,
      map,
      bumpMap,
      bumpScale: 0.12
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(cfg.orbitRadius, 0, 0);
    scene.add(mesh);

    let atmosphere = null;
    if (cfg.atmosphere) {
      const atmoGeometry = new THREE.SphereGeometry(cfg.radius * 1.08, 64, 64);
      const atmoMaterial = new THREE.MeshPhysicalMaterial({
        color: cfg.atmosphere.color,
        transparent: true,
        opacity: cfg.atmosphere.opacity,
        roughness: 0,
        metalness: 0,
        emissive: new THREE.Color(cfg.atmosphere.color).multiplyScalar(0.5),
        emissiveIntensity: 0.8,
        depthWrite: false
      });
      atmosphere = new THREE.Mesh(atmoGeometry, atmoMaterial);
      if (cloudTexture) {
        atmoMaterial.map = cloudTexture;
        atmoMaterial.transparent = true;
        atmoMaterial.opacity = cfg.atmosphere.opacity;
      }
      mesh.add(atmosphere);
    }

    let ringMesh = null;
    let ringBase = 0;
    if (cfg.ring) {
      const ringGeometry = new THREE.TorusGeometry(cfg.ring.radius, cfg.ring.thickness, 48, 192);
      const ringMaterial = new THREE.MeshStandardMaterial({
        color: cfg.ring.color,
        emissive: cfg.ring.emissive,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.55,
        roughness: 0.3,
        metalness: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      ringMesh = new THREE.Mesh(ringGeometry, ringMaterial);
      ringMesh.rotation.x = Math.PI / 2;
      mesh.add(ringMesh);
      ringBase = ringMaterial.emissiveIntensity;
    }

    let moons = null;
    if (cfg.moons?.length) {
      moons = cfg.moons.map((moonCfg) => {
        const moonGeo = new THREE.SphereGeometry(moonCfg.radius, 32, 32);
        const moonMat = new THREE.MeshStandardMaterial({
          color: moonCfg.color,
          emissive: moonCfg.emissive,
          emissiveIntensity: 0.3,
          roughness: 0.6,
          metalness: 0.1
        });
        const moonMesh = new THREE.Mesh(moonGeo, moonMat);
        scene.add(moonMesh);
        return {
          mesh: moonMesh,
          distance: moonCfg.distance,
          speed: moonCfg.speed,
          phase: moonCfg.phase,
          incline: moonCfg.incline,
          selfRotate: moonCfg.selfRotate
        };
      });
    }

    return {
      mesh,
      orbitRadius: cfg.orbitRadius,
      orbitSpeed: cfg.orbitSpeed,
      verticalWave: cfg.verticalWave,
      verticalAmplitude: cfg.verticalAmplitude,
      selfRotate: cfg.selfRotate,
      emissiveResponse: cfg.emissiveResponse,
      scaleResponse: cfg.scaleResponse,
      baseEmissive: material.emissiveIntensity,
      phase: cfg.phase,
      surfaceMap: map,
      bumpMap,
      textureScroll: 0.02 + Math.random() * 0.04,
      cloudLayer: atmosphere,
       cloudTexture,
      ring: ringMesh,
      ringBaseEmissive: ringBase,
      moons
    };
  });
}

function createPlanetTextures(textureConfig) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const colors = textureConfig?.base || ['#1a1a1a', '#3d3d3d', '#707070'];
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  colors.forEach((c, idx) => gradient.addColorStop(idx / (colors.length - 1 || 1), c));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = textureConfig?.highlights || 'rgba(255,255,255,0.4)';
  for (let i = 0; i < 60; i += 1) {
    const radius = size * (0.2 + Math.random() * 0.5);
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.lineWidth = 2 + Math.random() * 3;
    ctx.beginPath();
    ctx.arc(x, y, radius, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2);
    ctx.stroke();
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d');
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, size, size);
  bumpCtx.globalAlpha = 0.6;
  bumpCtx.strokeStyle = '#a0a0a0';
  for (let i = 0; i < 80; i += 1) {
    bumpCtx.lineWidth = 1 + Math.random() * 2;
    bumpCtx.beginPath();
    bumpCtx.moveTo(Math.random() * size, Math.random() * size);
    bumpCtx.lineTo(Math.random() * size, Math.random() * size);
    bumpCtx.stroke();
  }

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = cloudCanvas.height = size;
  const cloudCtx = cloudCanvas.getContext('2d');
  cloudCtx.fillStyle = 'rgba(255,255,255,0)';
  cloudCtx.fillRect(0, 0, size, size);
  cloudCtx.strokeStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 50; i += 1) {
    cloudCtx.lineWidth = 8 + Math.random() * 12;
    cloudCtx.beginPath();
    const startX = Math.random() * size;
    const startY = Math.random() * size;
    cloudCtx.moveTo(startX, startY);
    cloudCtx.bezierCurveTo(startX + 30, startY - 20, startX + 80, startY + 20, startX + 120, startY + 5);
    cloudCtx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const cloudTexture = new THREE.CanvasTexture(cloudCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  cloudTexture.wrapS = cloudTexture.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap, cloudTexture };
}
