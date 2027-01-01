// Loaded only when the visitor chooses the interactive workspace.
export function createDesk({ isMobileQuery, openModal, home, profile, completed }) {
  const byId = id => document.getElementById(id);
  const appRoot = byId("app");
  const canvas = document.querySelector("canvas.webgl");
  const lightweight = isMobileQuery.matches || matchMedia("(pointer: coarse)").matches ||
    navigator.deviceMemory <= 4 || navigator.connection?.saveData;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const deskView = { yaw: 0, pitch: 0, zoom: 0 };
  const globeInteraction = { autoYaw: 0 };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .1, 100);
  const lookTarget = new THREE.Vector3();
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: !lightweight, powerPreference: lightweight ? "low-power" : "default"
  });
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let running = false, paused = false, frame = 0;
  function queue() {
    if (!frame && running && !paused && !document.hidden) frame = requestAnimationFrame(animate);
  }
  function segments(count) {
    return lightweight ? Math.max(8, Math.ceil(count / 2)) : count;
  }

  function createMat({ color, roughness = 0.55, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0, map = null }) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity, map });
  }

  function mesh(geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1], cast = true, receive = true) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(...position);
    m.rotation.set(...rotation);
    m.scale.set(...scale);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  }

  const objectSurfaceGlowFx = [];

  function createObjectSurfaceGlowMaterial(color = 0x7ee9ff, opacity = 0.12) {
    return new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
  }

  function registerObjectSurfaceGlow(object, config = {}) {
    object.userData.objectSurfaceGlow = {
      baseOpacity: config.baseOpacity ?? (object.material?.opacity ?? 0.10),
      amp: config.amp ?? 0.035,
      speed: config.speed ?? 1.5,
      phase: config.phase ?? objectSurfaceGlowFx.length * 0.67,
      scaleAmp: config.scaleAmp ?? 0.008,
      baseScaleX: object.scale.x,
      baseScaleY: object.scale.y,
      baseScaleZ: object.scale.z,
      boostWhenLabelsHidden: config.boostWhenLabelsHidden ?? true
    };
    objectSurfaceGlowFx.push(object);
    return object;
  }

  function makeTexture(size, draw) {
    const c = document.createElement("canvas");
    const requested = size;
    if (lightweight) size = Math.min(size, 512);
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    ctx.scale(size / requested, size / requested);
    draw(ctx, requested, requested);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }

  function globeWorldTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = lightweight ? 1024 : 2048;
    canvas.height = canvas.width / 2;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#2d56b3";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;

    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.filter = "blur(0.52px) saturate(0.78) contrast(0.80) brightness(0.82)";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.globalCompositeOperation = "multiply";
      const tone = ctx.createLinearGradient(0, 0, 0, canvas.height);
      tone.addColorStop(0, "rgba(202, 220, 242, 0.20)");
      tone.addColorStop(0.44, "rgba(176, 198, 224, 0.12)");
      tone.addColorStop(1, "rgba(82, 112, 154, 0.18)");
      ctx.fillStyle = tone;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = "rgba(178, 198, 218, 0.12)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(34, 70, 132, 0.055)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = "overlay";
      for (let i = 0; i < 2400; i++) {
        const v = 95 + Math.random() * 80;
        const a = Math.random() * 0.018;
        ctx.fillStyle = `rgba(${v},${v},${v},${a})`;
        ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 1, 1);
      }

      ctx.globalCompositeOperation = "source-over";
      texture.needsUpdate = true;
      queue();
    };
    img.src = "/assets/images/globe.png";
    return texture;
  }

  function globeMicroBumpTexture() {
    return makeTexture(1024, (ctx, w, h) => {
      ctx.fillStyle = "rgb(124,124,124)";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9500; i++) {
        const v = 116 + Math.random() * 20;
        const a = 0.045 + Math.random() * 0.055;
        const s = Math.random() > 0.92 ? 2 : 1;
        ctx.fillStyle = `rgba(${v},${v},${v},${a})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
      }
      for (let i = 0; i < 46; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const rx = 30 + Math.random() * 130;
        const ry = 12 + Math.random() * 54;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((Math.random() - 0.5) * 1.3);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        g.addColorStop(0, `rgba(156,156,156,${0.052 + Math.random() * 0.030})`);
        g.addColorStop(0.48, `rgba(136,136,136,${0.026 + Math.random() * 0.020})`);
        g.addColorStop(1, "rgba(128,128,128,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = "rgba(144,144,144,0.038)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= w; x += w / 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += h / 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    });
  }

  function globeMetalVariationTexture() {
    return makeTexture(512, (ctx, w, h) => {
      const base = ctx.createLinearGradient(0, 0, w, h);
      base.addColorStop(0, "rgb(116,116,116)");
      base.addColorStop(0.46, "rgb(86,86,86)");
      base.addColorStop(1, "rgb(62,62,62)");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 1200; i++) {
        const shade = 50 + Math.random() * 110;
        const alpha = Math.random() * 0.055;
        ctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      }

      for (let i = 0; i < 22; i++) {
        ctx.beginPath();
        ctx.strokeStyle = `rgba(255,255,255,${0.025 + Math.random() * 0.035})`;
        ctx.lineWidth = 0.8 + Math.random() * 1.4;
        const y = Math.random() * h;
        ctx.moveTo(0, y);
        for (let x = 0; x < w; x += 24) {
          ctx.lineTo(x, y + Math.sin(x * 0.018 + i) * (1.5 + Math.random() * 2.5));
        }
        ctx.stroke();
      }
    });
  }

  function plantSoftShadowTexture() {
    return makeTexture(256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.50, h * 0.50, 6, w * 0.50, h * 0.50, w * 0.48);
      g.addColorStop(0, "rgba(0,0,0,0.34)");
      g.addColorStop(0.45, "rgba(0,0,0,0.18)");
      g.addColorStop(0.75, "rgba(0,0,0,0.055)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  function deskContactShadowTexture() {
    return makeTexture(256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.50, h * 0.50, w * 0.03, w * 0.50, h * 0.50, w * 0.38);
      g.addColorStop(0, "rgba(0,0,0,0.26)");
      g.addColorStop(0.30, "rgba(0,0,0,0.15)");
      g.addColorStop(0.62, "rgba(0,0,0,0.05)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  function addDeskContactShadow(width, depth, x, z, rotZ = 0, opacity = 0.30) {
    const sh = mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshBasicMaterial({ map: deskContactShadowTexture(), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }),
      [x, 1.1561, z],
      [-Math.PI / 2, 0, rotZ],
      [1, 1, 1],
      false,
      false
    );
    scene.add(sh);
    return sh;
  }

  function cityRoomViewTexture() {
    return makeTexture(1400, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#020612");
      sky.addColorStop(0.34, "#06142a");
      sky.addColorStop(0.68, "#0a3752");
      sky.addColorStop(1, "#050b16");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const horizonGlow = ctx.createRadialGradient(w * 0.54, h * 0.64, 20, w * 0.54, h * 0.64, w * 0.58);
      horizonGlow.addColorStop(0, "rgba(73,212,255,0.24)");
      horizonGlow.addColorStop(0.48, "rgba(46,124,220,0.08)");
      horizonGlow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 110; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h * 0.40;
        const s = 0.45 + Math.random() * 1.15;
        ctx.globalAlpha = 0.22 + Math.random() * 0.48;
        ctx.fillStyle = "rgba(225,248,255,0.78)";
        ctx.fillRect(x, y, s, s);
      }
      ctx.globalAlpha = 1;

      ctx.fillStyle = "rgba(2,13,27,0.54)";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.66);
      for (let x = 0; x <= w; x += 80) {
        ctx.lineTo(x, h * (0.60 + Math.sin(x * 0.009) * 0.035 + Math.random() * 0.025));
      }
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      function tint(hex, amount) {
        const n = parseInt(hex.slice(1), 16);
        let r = (n >> 16) & 255;
        let g = (n >> 8) & 255;
        let b = n & 255;
        r = Math.max(0, Math.min(255, r + amount));
        g = Math.max(0, Math.min(255, g + amount));
        b = Math.max(0, Math.min(255, b + amount));
        return `rgb(${r},${g},${b})`;
      }

      function draw3DBuilding(x, baseY, bw, bh, depth, color, windowStep = 28, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = alpha;

        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.beginPath();
        ctx.ellipse(x + bw * 0.52, baseY + 10, bw * 0.78, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        const topY = baseY - bh;

        const side = [
          [x + bw, topY],
          [x + bw + depth, topY - depth * 0.36],
          [x + bw + depth, baseY - depth * 0.30],
          [x + bw, baseY]
        ];
        const sideGrad = ctx.createLinearGradient(x + bw, topY, x + bw + depth, baseY);
        sideGrad.addColorStop(0, tint(color, 18));
        sideGrad.addColorStop(1, tint(color, -22));
        ctx.fillStyle = sideGrad;
        ctx.beginPath();
        side.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
        ctx.closePath();
        ctx.fill();

        const roof = [
          [x, topY],
          [x + depth, topY - depth * 0.36],
          [x + bw + depth, topY - depth * 0.36],
          [x + bw, topY]
        ];
        const roofGrad = ctx.createLinearGradient(x, topY - depth, x + bw, topY + 10);
        roofGrad.addColorStop(0, tint(color, 46));
        roofGrad.addColorStop(1, tint(color, 5));
        ctx.fillStyle = roofGrad;
        ctx.beginPath();
        roof.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
        ctx.closePath();
        ctx.fill();

        const faceGrad = ctx.createLinearGradient(x, topY, x + bw, baseY);
        faceGrad.addColorStop(0, tint(color, 10));
        faceGrad.addColorStop(0.56, color);
        faceGrad.addColorStop(1, tint(color, -18));
        ctx.fillStyle = faceGrad;
        ctx.fillRect(x, topY, bw, bh);

        ctx.strokeStyle = "rgba(145,220,248,0.16)";
        ctx.lineWidth = 1.2;
        for (let px = x + 12; px < x + bw; px += Math.max(22, bw / 4)) {
          ctx.beginPath();
          ctx.moveTo(px, topY + 6);
          ctx.lineTo(px + depth * 0.08, baseY - 8);
          ctx.stroke();
        }

        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 2, topY + 2, bw - 4, bh - 4);

        ctx.strokeStyle = "rgba(215,242,255,0.14)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x + 1, topY + 1);
        ctx.lineTo(x + bw - 1, topY + 1);
        ctx.stroke();

        for (let wy = topY + 18; wy < baseY - 18; wy += windowStep) {
          for (let wx = x + 12; wx < x + bw - 10; wx += 22) {
            if (Math.random() > 0.44) {
              const lit = Math.random();
              ctx.fillStyle = lit > 0.30 ? "rgba(219,244,255,0.80)" : "rgba(84,190,236,0.44)";
              ctx.fillRect(wx, wy, 8, 12);
              if (lit > 0.82) {
                ctx.fillStyle = "rgba(95,220,255,0.18)";
                ctx.fillRect(wx - 3, wy - 3, 14, 18);
              }
            }
          }
        }

        for (let wy = topY + 20; wy < baseY - 18; wy += windowStep + 4) {
          for (let s = 0; s < 2; s++) {
            if (Math.random() > 0.52) {
              const wx = x + bw + 8 + s * 18;
              const skew = (baseY - wy) / bh * depth * 0.45;
              ctx.fillStyle = "rgba(124,211,255,0.38)";
              ctx.fillRect(wx + skew * 0.18, wy - skew * 0.04, 7, 11);
            }
          }
        }

        ctx.fillStyle = "rgba(190,235,255,0.22)";
        ctx.fillRect(x + bw * 0.18, topY - depth * 0.22 - 6, bw * 0.52, 4);
        if (Math.random() > 0.55) {
          ctx.strokeStyle = "rgba(180,230,255,0.45)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + bw * 0.62, topY - depth * 0.30);
          ctx.lineTo(x + bw * 0.62, topY - depth * 0.30 - 42);
          ctx.stroke();
        }

        ctx.restore();
      }

      [
        [8, h * 0.83, 70, 210, 18, "#06101e"],
        [96, h * 0.80, 88, 260, 24, "#07172a"],
        [210, h * 0.84, 96, 220, 22, "#061421"],
        [330, h * 0.78, 74, 300, 22, "#071b32"],
        [435, h * 0.82, 110, 250, 24, "#061421"],
        [570, h * 0.76, 86, 340, 28, "#08213a"],
        [690, h * 0.84, 98, 220, 24, "#061321"],
        [810, h * 0.79, 112, 295, 28, "#081d34"],
        [950, h * 0.83, 86, 245, 24, "#061421"],
        [1062, h * 0.78, 120, 310, 30, "#08213a"],
        [1220, h * 0.83, 92, 250, 26, "#061421"]
      ].forEach((b) => draw3DBuilding(...b, 32, 0.74));

      ctx.save();
      ctx.filter = "blur(10px)";
      const midFog = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.76);
      midFog.addColorStop(0, "rgba(210,245,255,0.000)");
      midFog.addColorStop(0.42, "rgba(135,225,255,0.055)");
      midFog.addColorStop(0.64, "rgba(190,245,255,0.070)");
      midFog.addColorStop(1, "rgba(20,70,110,0.000)");
      ctx.fillStyle = midFog;
      ctx.fillRect(0, h * 0.34, w, h * 0.46);

      for (let i = 0; i < 18; i++) {
        const x = Math.random() * w;
        const y = h * (0.48 + Math.random() * 0.20);
        const g = ctx.createRadialGradient(x, y, 8, x, y, 150 + Math.random() * 160);
        g.addColorStop(0, "rgba(220,250,255,0.070)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, 160 + Math.random() * 170, 35 + Math.random() * 35, Math.random() * 0.2 - 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      [
        [36, h * 0.92, 118, 360, 34, "#07182c"],
        [188, h * 0.90, 136, 430, 42, "#09233d"],
        [366, h * 0.93, 150, 330, 38, "#061525"],
        [552, h * 0.88, 126, 500, 46, "#0a2a49"],
        [728, h * 0.94, 160, 380, 44, "#07182c"],
        [930, h * 0.88, 136, 505, 48, "#0b2a46"],
        [1114, h * 0.92, 150, 398, 42, "#07182b"]
      ].forEach((b) => draw3DBuilding(...b, 26, 1));

      const reflection = ctx.createLinearGradient(0, h * 0.64, 0, h);
      reflection.addColorStop(0, "rgba(0,0,0,0.00)");
      reflection.addColorStop(0.46, "rgba(65,190,240,0.055)");
      reflection.addColorStop(1, "rgba(2,8,18,0.78)");
      ctx.fillStyle = reflection;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);

      ctx.strokeStyle = "rgba(255,255,255,0.055)";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h * 0.06);
      ctx.lineTo(w * 0.46, h * 0.92);
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(w * 0.68, h * 0.04);
      ctx.lineTo(w * 0.93, h * 0.96);
      ctx.stroke();

      const vignette = ctx.createRadialGradient(w * 0.50, h * 0.45, w * 0.16, w * 0.50, h * 0.50, w * 0.72);
      vignette.addColorStop(0, "rgba(0,0,0,0)");
      vignette.addColorStop(1, "rgba(0,0,0,0.38)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);
    });
  }

  function marbleFloorTexture() {
    return makeTexture(1800, (ctx, w, h) => {
      const base = ctx.createLinearGradient(0, 0, w, h);
      base.addColorStop(0, "#101922");
      base.addColorStop(0.30, "#14202c");
      base.addColorStop(0.60, "#121d28");
      base.addColorStop(0.84, "#182532");
      base.addColorStop(1, "#0f1821");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);

      const softTone = ctx.createLinearGradient(0, 0, w, h * 0.92);
      softTone.addColorStop(0, "rgba(178, 198, 218, 0.052)");
      softTone.addColorStop(0.28, "rgba(118, 140, 166, 0.036)");
      softTone.addColorStop(0.65, "rgba(72, 92, 114, 0.024)");
      softTone.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = softTone;
      ctx.fillRect(0, 0, w, h);

      const tile = 230;

      function drawSoftVein(startX, startY, length, angle, width, alpha, color) {
        ctx.save();
        ctx.translate(startX, startY);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let x = 0; x <= length; x += 22) {
          const y = Math.sin(x * 0.018 + startY * 0.01) * (8 + width * 1.15)
            + Math.sin(x * 0.047 + startX * 0.02) * (4 + width * 0.45)
            + Math.cos(x * 0.011 + startX * 0.013) * 5;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color.replace('ALPHA', alpha.toFixed(3));
        ctx.lineWidth = width;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.shadowColor = color.replace('ALPHA', (alpha * 0.32).toFixed(3));
        ctx.shadowBlur = width * 1.8;
        ctx.stroke();
        ctx.restore();
      }

      function drawWideVeinBand(startX, startY, length, angle, width, alpha) {
        ctx.save();
        ctx.translate(startX, startY);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, -width * 0.25);
        for (let x = 0; x <= length; x += 24) {
          const y = Math.sin(x * 0.016 + startY * 0.012) * width * 0.20
            + Math.cos(x * 0.043 + startX * 0.013) * width * 0.08;
          ctx.lineTo(x, y - width * 0.25);
        }
        for (let x = length; x >= 0; x -= 24) {
          const y = Math.sin(x * 0.016 + startY * 0.012 + 0.4) * width * 0.22
            + Math.cos(x * 0.043 + startX * 0.013 + 0.6) * width * 0.08;
          ctx.lineTo(x, y + width * 0.25);
        }
        ctx.closePath();
        const g = ctx.createLinearGradient(0, -width, 0, width);
        g.addColorStop(0, `rgba(68, 86, 108, ${alpha * 0.075})`);
        g.addColorStop(0.35, `rgba(84, 104, 126, ${alpha * 0.135})`);
        g.addColorStop(0.60, `rgba(48, 64, 82, ${alpha * 0.104})`);
        g.addColorStop(1, `rgba(76, 92, 112, ${alpha * 0.066})`);
        ctx.fillStyle = g;
        ctx.filter = "blur(0.45px)";
        ctx.fill();
        ctx.restore();
      }

      const diagonalSets = [
        { x: -w * 0.05, y: h * 0.70, len: w * 0.86, angle: -0.32, width: 34, alpha: 0.88 },
        { x: w * 0.08, y: h * 0.58, len: w * 0.94, angle: -0.30, width: 26, alpha: 0.72 },
        { x: w * 0.22, y: h * 0.42, len: w * 0.90, angle: -0.28, width: 22, alpha: 0.60 },
        { x: -w * 0.04, y: h * 0.24, len: w * 0.68, angle: -0.26, width: 18, alpha: 0.48 }
      ];

      diagonalSets.forEach((v, i) => {
        drawWideVeinBand(v.x, v.y, v.len, v.angle, v.width, v.alpha);
        drawSoftVein(v.x + 8, v.y - 4, v.len * 0.96, v.angle - 0.015, v.width * 0.12, 0.14 + i * 0.02, "rgba(88, 104, 124, ALPHA)");
        drawSoftVein(v.x + 20, v.y + 10, v.len * 0.86, v.angle + 0.012, v.width * 0.08, 0.08 + i * 0.015, "rgba(112, 132, 156, ALPHA)");
        drawSoftVein(v.x + 38, v.y - 12, v.len * 0.80, v.angle - 0.02, v.width * 0.05, 0.05 + i * 0.008, "rgba(190, 205, 220, ALPHA)");
      });

      for (let i = 0; i < 8; i++) {
        const sx = -80 + i * (w * 0.15);
        const sy = h * (0.18 + i * 0.08);
        drawSoftVein(sx, sy, w * (0.42 + (i % 3) * 0.08), -0.34 + i * 0.015, 2.2 + (i % 3), 0.05 + (i % 2) * 0.02, "rgba(102, 118, 138, ALPHA)");
      }

      for (let i = 0; i < 28; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 60 + Math.random() * 160;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(170, 195, 220, ${0.006 + Math.random() * 0.010})`);
        g.addColorStop(0.48, `rgba(84, 108, 136, ${0.004 + Math.random() * 0.008})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      for (let x = 0; x <= w; x += tile) {
        ctx.strokeStyle = "rgba(82,94,108,0.18)";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 14, h);
        ctx.stroke();
        ctx.strokeStyle = "rgba(200,210,220,0.05)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x + 2, 0);
        ctx.lineTo(x + 16, h);
        ctx.stroke();
      }

      for (let y = 0; y <= h; y += tile) {
        ctx.strokeStyle = "rgba(82,94,108,0.16)";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + 6);
        ctx.stroke();
        ctx.strokeStyle = "rgba(200,210,220,0.045)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(0, y + 2);
        ctx.lineTo(w, y + 8);
        ctx.stroke();
      }

      const polish = ctx.createLinearGradient(0, 0, w, h * 0.80);
      polish.addColorStop(0, "rgba(238,242,246,0.10)");
      polish.addColorStop(0.16, "rgba(178,190,208,0.06)");
      polish.addColorStop(0.36, "rgba(255,255,255,0.02)");
      polish.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = polish;
      ctx.fillRect(0, 0, w, h);

      const vignette = ctx.createRadialGradient(w * 0.52, h * 0.46, w * 0.10, w * 0.52, h * 0.46, w * 0.84);
      vignette.addColorStop(0, "rgba(0,0,0,0)");
      vignette.addColorStop(1, "rgba(6, 10, 16, 0.16)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);
    });
  }

  function softReflectionTexture(kind) {
    return makeTexture(512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      function roundedRect(x, y, width, height, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + width, y, x + width, y + height, r);
        ctx.arcTo(x + width, y + height, x, y + height, r);
        ctx.arcTo(x, y + height, x, y, r);
        ctx.arcTo(x, y, x + width, y, r);
        ctx.closePath();
      }

      if (kind === "desk") {
        const body = ctx.createRadialGradient(w * 0.50, h * 0.46, w * 0.08, w * 0.50, h * 0.46, w * 0.42);
        body.addColorStop(0, "rgba(78,118,164,0.16)");
        body.addColorStop(0.62, "rgba(58,92,132,0.10)");
        body.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = body;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.filter = "blur(12px)";
        roundedRect(w * 0.16, h * 0.22, w * 0.68, h * 0.38, 24);
        ctx.fillStyle = "rgba(76,118,168,0.12)";
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.filter = "blur(10px)";
        [[0.25, 0.38], [0.75, 0.38], [0.25, 0.73], [0.75, 0.73]].forEach(([x, y]) => {
          ctx.fillStyle = "rgba(68,102,144,0.11)";
          ctx.fillRect(w * x - 16, h * y - 40, 32, 100);
        });
        ctx.restore();

        const shine = ctx.createLinearGradient(w * 0.18, h * 0.18, w * 0.62, h * 0.58);
        shine.addColorStop(0, "rgba(255,255,255,0.11)");
        shine.addColorStop(0.28, "rgba(176,220,255,0.07)");
        shine.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = shine;
        ctx.beginPath();
        ctx.moveTo(w * 0.18, h * 0.22);
        ctx.lineTo(w * 0.70, h * 0.22);
        ctx.lineTo(w * 0.58, h * 0.60);
        ctx.lineTo(w * 0.08, h * 0.60);
        ctx.closePath();
        ctx.fill();
      } else if (kind === "chair") {
        const seat = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.06, w * 0.5, h * 0.48, w * 0.30);
        seat.addColorStop(0, "rgba(78,120,170,0.16)");
        seat.addColorStop(0.72, "rgba(64,96,136,0.08)");
        seat.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = seat;
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.filter = "blur(10px)";
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.beginPath();
        ctx.ellipse(w * 0.46, h * 0.32, w * 0.16, h * 0.08, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (kind === "sheen") {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "rgba(255,255,255,0.12)");
        g.addColorStop(0.18, "rgba(193,227,255,0.08)");
        g.addColorStop(0.45, "rgba(145,189,228,0.03)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(w * 0.04, h * 0.18);
        ctx.lineTo(w * 0.95, h * 0.07);
        ctx.lineTo(w * 0.78, h * 0.58);
        ctx.lineTo(0, h * 0.70);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  function woodTexture() {
    return makeTexture(1024, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#654b39");
      grad.addColorStop(0.24, "#5a4333");
      grad.addColorStop(0.52, "#4d382b");
      grad.addColorStop(0.78, "#443126");
      grad.addColorStop(1, "#39291f");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 120; i++) {
        ctx.beginPath();
        ctx.strokeStyle = `rgba(230, 197, 156, ${0.012 + Math.random() * 0.022})`;
        ctx.lineWidth = 0.8 + Math.random() * 2.0;
        const y = Math.random() * h;
        ctx.moveTo(0, y);
        for (let x = 0; x < w; x += 18) {
          ctx.lineTo(x, y + Math.sin(x * 0.014 + i * 0.58) * (1.5 + Math.random() * 4.2));
        }
        ctx.stroke();
      }

      for (let i = 0; i < 28; i++) {
        const y = Math.random() * h;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(58, 35, 22, ${0.030 + Math.random() * 0.030})`;
        ctx.lineWidth = 2.2 + Math.random() * 3.4;
        ctx.moveTo(0, y);
        for (let x = 0; x < w; x += 26) {
          ctx.lineTo(x, y + Math.sin(x * 0.010 + i * 0.9) * (3.5 + Math.random() * 4.8));
        }
        ctx.stroke();
      }

      for (let i = 0; i < 18; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const rx = 45 + Math.random() * 110;
        const ry = 12 + Math.random() * 24;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((Math.random() - 0.5) * 0.25);
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
        g.addColorStop(0, `rgba(255,255,255,${0.020 + Math.random() * 0.018})`);
        g.addColorStop(0.45, `rgba(110,78,55,${0.028 + Math.random() * 0.026})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < 1800; i++) {
        const alpha = Math.random() * 0.040;
        const v = Math.random() > 0.5 ? 255 : 0;
        ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
        const s = Math.random() > 0.9 ? 1.8 : 1.0;
        ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
      }
    });
  }

  function woodRoughnessTexture() {
    return makeTexture(1024, (ctx, w, h) => {
      const base = ctx.createLinearGradient(0, 0, w, h);
      base.addColorStop(0, "rgb(156,156,156)");
      base.addColorStop(0.40, "rgb(122,122,122)");
      base.addColorStop(0.75, "rgb(96,96,96)");
      base.addColorStop(1, "rgb(84,84,84)");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 160; i++) {
        ctx.beginPath();
        ctx.strokeStyle = `rgba(255,255,255,${0.020 + Math.random() * 0.045})`;
        ctx.lineWidth = 0.6 + Math.random() * 1.8;
        const y = Math.random() * h;
        ctx.moveTo(0, y);
        for (let x = 0; x < w; x += 18) {
          ctx.lineTo(x, y + Math.sin(x * 0.014 + i * 0.62) * (1.8 + Math.random() * 3.5));
        }
        ctx.stroke();
      }

      for (let i = 0; i < 32; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 22 + Math.random() * 95;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, `rgba(255,255,255,${0.08 + Math.random() * 0.07})`);
        g.addColorStop(0.55, `rgba(160,160,160,${0.04 + Math.random() * 0.05})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }

      for (let i = 0; i < 3000; i++) {
        const shade = 58 + Math.random() * 125;
        const alpha = Math.random() * 0.065;
        const size = Math.random() > 0.94 ? 1.8 : 1.0;
        ctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, size, size);
      }
    });
  }

  function deskImperfectionTexture() {
    return makeTexture(1024, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < 34; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const rx = 40 + Math.random() * 160;
        const ry = 12 + Math.random() * 42;
        const rot = Math.random() * Math.PI;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        g.addColorStop(0, `rgba(0,0,0,${0.045 + Math.random() * 0.04})`);
        g.addColorStop(0.55, `rgba(35,25,18,${0.015 + Math.random() * 0.02})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < 20; i++) {
        ctx.beginPath();
        ctx.strokeStyle = `rgba(255,255,255,${0.018 + Math.random() * 0.016})`;
        ctx.lineWidth = 0.8 + Math.random() * 1.2;
        const startX = Math.random() * w * 0.9;
        const startY = Math.random() * h;
        ctx.moveTo(startX, startY);
        ctx.bezierCurveTo(
          startX + 30 + Math.random() * 110,
          startY + Math.random() * 18 - 9,
          startX + 75 + Math.random() * 160,
          startY + Math.random() * 20 - 10,
          startX + 150 + Math.random() * 180,
          startY + Math.random() * 18 - 9
        );
        ctx.stroke();
      }
    });
  }

  function fileTexture() {
    return makeTexture(1024, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#0b1826");
      bg.addColorStop(0.46, "#122b43");
      bg.addColorStop(1, "#091321");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.045})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1.2, 1.2);
      }

      ctx.strokeStyle = "rgba(215,180,106,0.32)";
      ctx.lineWidth = 8;
      ctx.strokeRect(86, 78, w - 172, h - 156);

      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 2;
      for (let y = 130; y < h - 130; y += 18) {
        ctx.beginPath();
        ctx.moveTo(118, y);
        ctx.lineTo(w - 118, y + Math.sin(y * 0.02) * 2);
        ctx.stroke();
      }

      ctx.textAlign = "left";

      ctx.fillStyle = "#ffffff";
      ctx.font = "950 70px Inter, Arial";
      ctx.fillText(profile.name.toUpperCase(), 160, 570, 690);

      ctx.fillStyle = "#8ba7c2";
      ctx.font = "800 42px Inter, Arial";
      ctx.letterSpacing = "8px";
      ctx.fillText("PROFILE", 160, 730);

      ctx.strokeStyle = "#48d6ff";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(160, 800);
      ctx.lineTo(430, 800);
      ctx.stroke();
    });
  }

  const mats = {
    floor: new THREE.MeshPhysicalMaterial({ map: marbleFloorTexture(), color: 0x616c78, roughness: 0.26, metalness: 0.02, clearcoat: 0.84, clearcoatRoughness: 0.26, reflectivity: 0.36 }),
    wall: createMat({ color: 0x071120, roughness: 0.8 }),
    paper: createMat({ color: 0xe7e1d8, roughness: 0.54 }),
    file: new THREE.MeshStandardMaterial({ map: fileTexture(), roughness: 0.82, metalness: 0.04, emissive: 0x0c1b2d, emissiveIntensity: 0.07 }),
    black: createMat({ color: 0x080b12, roughness: 0.48 }),
    metal: createMat({ color: 0x8aa4bd, roughness: 0.31, metalness: 0.45 }),
    gold: createMat({ color: 0xd7b46a, roughness: 0.42, metalness: 0.28 }),
    cityView: new THREE.MeshBasicMaterial({ map: cityRoomViewTexture(), transparent: false, opacity: 0.98, side: THREE.DoubleSide }),
    windowGlass: new THREE.MeshBasicMaterial({ color: 0x9aeaff, transparent: true, opacity: 0.048, depthWrite: false, side: THREE.DoubleSide }),
    windowDepthTint: new THREE.MeshBasicMaterial({ color: 0x07182a, transparent: true, opacity: 0.10, depthWrite: false, side: THREE.DoubleSide }),
    windowFrame: createMat({ color: 0x060b14, roughness: 0.58, metalness: 0.12, emissive: 0x000000, emissiveIntensity: 0 }),
  };

  const floor = mesh(new THREE.PlaneGeometry(32, 32), mats.floor, [0, -0.05, 0], [-Math.PI / 2, 0, 0], [1, 1, 1], false, true);
  scene.add(floor);

  const BACK_WALL_Z = -4.10;
  const LEFT_WALL_X = -4.85;
  const WALL_CENTER_Y = 3.05;

  const backWall = mesh(new THREE.PlaneGeometry(26.0, 7.8), mats.wall, [0.10, WALL_CENTER_Y, BACK_WALL_Z - 0.08], [0, 0, 0], [1, 1, 1], false, true);
  scene.add(backWall);

  const sideWall = mesh(new THREE.PlaneGeometry(12.4, 7.8), mats.wall, [LEFT_WALL_X - 0.08, WALL_CENTER_Y, -0.05], [0, Math.PI / 2, 0], [1, 1, 1], false, true);
  scene.add(sideWall);

  const cityWindowGroup = new THREE.Group();
  scene.add(cityWindowGroup);

  const frameMat = mats.windowFrame;
  const glassBottomY = -0.06;
  const glassHeight = 6.85;
  const glassCenterY = glassBottomY + glassHeight / 2;

  const backWindowX = 0.10;
  const backWindowY = glassCenterY;
  const backWindowZ = BACK_WALL_Z - 0.035;
  const backGlassZ = BACK_WALL_Z + 0.075;
  const backWindowW = 24.80;
  const backWindowH = glassHeight;

  const backWindow = mesh(
    new THREE.PlaneGeometry(backWindowW, backWindowH),
    mats.cityView,
    [backWindowX, backWindowY, backWindowZ],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(backWindow);

  const backDepthTint = mesh(
    new THREE.PlaneGeometry(backWindowW, backWindowH),
    mats.windowDepthTint,
    [backWindowX, backWindowY, backWindowZ + 0.050],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(backDepthTint);

  const backGlassPane = mesh(
    new THREE.PlaneGeometry(backWindowW, backWindowH),
    mats.windowGlass,
    [backWindowX, backWindowY, backGlassZ],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(backGlassPane);

  const frameZ = backGlassZ + 0.025;
  [
    [backWindowX, backWindowY + backWindowH / 2, backWindowW + 0.18, 0.085],
    [backWindowX, backWindowY - backWindowH / 2, backWindowW + 0.18, 0.085],
    [backWindowX - backWindowW / 2, backWindowY, 0.085, backWindowH + 0.16],
    [backWindowX + backWindowW / 2, backWindowY, 0.085, backWindowH + 0.16]
  ].forEach(([x, y, w, h]) => {
    cityWindowGroup.add(mesh(new THREE.BoxGeometry(w, h, 0.055), frameMat, [x, y, frameZ], [0, 0, 0], [1, 1, 1], false, false));
  });

  [-10.55, -7.25, -3.95, -0.65, 2.65, 5.95, 9.25, 11.55].forEach((x, index) => {
    cityWindowGroup.add(mesh(
      new THREE.BoxGeometry(0.065, backWindowH + 0.08, 0.050),
      frameMat,
      [backWindowX + x, backWindowY, frameZ + 0.012],
      [0, 0, index % 2 ? 0.08 : -0.08],
      [1, 1, 1],
      false,
      false
    ));
  });

  const glassHighlight = mesh(
    new THREE.PlaneGeometry(backWindowW * 0.92, backWindowH * 0.84),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.040, depthWrite: false, side: THREE.DoubleSide }),
    [backWindowX - 0.12, backWindowY + 0.10, backGlassZ + 0.018],
    [0, 0, 0.018],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(glassHighlight);

  const bottomGlassSheen = mesh(
    new THREE.PlaneGeometry(backWindowW * 0.98, 0.46),
    new THREE.MeshBasicMaterial({ color: 0x6edcff, transparent: true, opacity: 0.018, depthWrite: false, side: THREE.DoubleSide }),
    [backWindowX, glassBottomY + 0.22, backGlassZ + 0.020],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(bottomGlassSheen);

  const sideWindow = mesh(
    new THREE.PlaneGeometry(13.60, glassHeight),
    mats.cityView,
    [LEFT_WALL_X - 0.025, glassCenterY, -0.05],
    [0, Math.PI / 2, 0],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(sideWindow);

  const sideDepthTint = mesh(
    new THREE.PlaneGeometry(13.60, glassHeight),
    mats.windowDepthTint,
    [LEFT_WALL_X + 0.010, glassCenterY, -0.05],
    [0, Math.PI / 2, 0],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(sideDepthTint);

  const sideGlassPane = mesh(
    new THREE.PlaneGeometry(13.60, glassHeight),
    mats.windowGlass,
    [LEFT_WALL_X + 0.100, glassCenterY, -0.05],
    [0, Math.PI / 2, 0],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(sideGlassPane);

  const sideFrameX = LEFT_WALL_X + 0.115;
  [
    [glassCenterY + glassHeight / 2, -0.52, 0.055, 13.75],
    [glassCenterY - glassHeight / 2, -0.52, 0.055, 13.75],
  ].forEach(([y, z, h, d]) => {
    cityWindowGroup.add(mesh(new THREE.BoxGeometry(0.055, h, d), frameMat, [sideFrameX, y, z], [0, 0, 0], [1, 1, 1], false, false));
  });

  [-6.70, -4.05, -1.35, 1.35, 4.05, 6.70].forEach((z) => {
    cityWindowGroup.add(mesh(new THREE.BoxGeometry(0.055, glassHeight + 0.08, 0.055), frameMat, [sideFrameX, glassCenterY, z], [0, 0, 0], [1, 1, 1], false, false));
  });

  const sideBottomSheen = mesh(
    new THREE.PlaneGeometry(13.10, 0.42),
    new THREE.MeshBasicMaterial({ color: 0x6edcff, transparent: true, opacity: 0.016, depthWrite: false, side: THREE.DoubleSide }),
    [LEFT_WALL_X + 0.120, glassBottomY + 0.22, -0.05],
    [0, Math.PI / 2, 0],
    [1, 1, 1],
    false,
    false
  );
  cityWindowGroup.add(sideBottomSheen);


  function cityParallaxLayerTexture(seed = 0, palette = "mid") {
    return makeTexture(1400, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      function tint(hex, amount) {
        const n = parseInt(hex.slice(1), 16);
        let r = (n >> 16) & 255;
        let g = (n >> 8) & 255;
        let b = n & 255;
        r = Math.max(0, Math.min(255, r + amount));
        g = Math.max(0, Math.min(255, g + amount));
        b = Math.max(0, Math.min(255, b + amount));
        return `rgb(${r},${g},${b})`;
      }

      function rand(index) {
        const x = Math.sin(seed * 971 + index * 12.9898) * 43758.5453;
        return x - Math.floor(x);
      }

      function drawLayerBuilding(x, baseY, bw, bh, depth, color, alpha, index) {
        const topY = baseY - bh;
        ctx.save();
        ctx.globalAlpha = alpha;

        ctx.shadowColor = palette === "near" ? "rgba(90,210,255,0.14)" : "rgba(60,150,220,0.10)";
        ctx.shadowBlur = palette === "near" ? 22 : 12;

        const side = [
          [x + bw, topY],
          [x + bw + depth, topY - depth * 0.38],
          [x + bw + depth, baseY - depth * 0.18],
          [x + bw, baseY]
        ];
        const sideGrad = ctx.createLinearGradient(x + bw, topY, x + bw + depth, baseY);
        sideGrad.addColorStop(0, tint(color, 28));
        sideGrad.addColorStop(0.48, tint(color, -4));
        sideGrad.addColorStop(1, tint(color, -38));
        ctx.fillStyle = sideGrad;
        ctx.beginPath();
        side.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
        ctx.closePath();
        ctx.fill();

        const roof = [
          [x, topY],
          [x + depth, topY - depth * 0.38],
          [x + bw + depth, topY - depth * 0.38],
          [x + bw, topY]
        ];
        const roofGrad = ctx.createLinearGradient(x, topY - depth, x + bw, topY);
        roofGrad.addColorStop(0, tint(color, 55));
        roofGrad.addColorStop(0.52, tint(color, 18));
        roofGrad.addColorStop(1, tint(color, -6));
        ctx.fillStyle = roofGrad;
        ctx.beginPath();
        roof.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
        ctx.closePath();
        ctx.fill();

        const faceGrad = ctx.createLinearGradient(x, topY, x + bw, baseY);
        faceGrad.addColorStop(0, tint(color, 20));
        faceGrad.addColorStop(0.32, tint(color, 6));
        faceGrad.addColorStop(0.72, color);
        faceGrad.addColorStop(1, tint(color, -24));
        ctx.fillStyle = faceGrad;
        ctx.fillRect(x, topY, bw, bh);

        ctx.shadowBlur = 0;
        ctx.strokeStyle = palette === "near" ? "rgba(195,240,255,0.14)" : "rgba(170,230,255,0.10)";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x + 1.5, topY + 1.5, bw - 3, bh - 3);

        ctx.strokeStyle = "rgba(255,255,255,0.05)";
        ctx.lineWidth = 1;
        for (let sy = topY + 18; sy < baseY - 10; sy += 32) {
          ctx.beginPath();
          ctx.moveTo(x + 8, sy);
          ctx.lineTo(x + bw - 8, sy);
          ctx.stroke();
        }

        for (let wx = x + 11; wx < x + bw - 11; wx += 20) {
          ctx.strokeStyle = "rgba(90,170,225,0.07)";
          ctx.beginPath();
          ctx.moveTo(wx, topY + 10);
          ctx.lineTo(wx, baseY - 10);
          ctx.stroke();
        }

        for (let wy = topY + 16; wy < baseY - 14; wy += 24) {
          for (let wx = x + 10; wx < x + bw - 10; wx += 20) {
            if (rand(index + wx + wy) > 0.30) {
              const bright = rand(index * 2 + wx - wy);
              ctx.fillStyle = bright > 0.62 ? "rgba(231,249,255,0.82)" : "rgba(90,201,252,0.42)";
              ctx.fillRect(wx, wy, 8, 12);
              if (bright > 0.89) {
                ctx.fillStyle = "rgba(103,233,255,0.18)";
                ctx.fillRect(wx - 2, wy - 2, 12, 16);
              }
            }
          }
        }

        if (palette === "near" && rand(index + 700) > 0.42) {
          const crownW = Math.max(10, bw * 0.12);
          const crownH = 22 + rand(index + 710) * 34;
          ctx.fillStyle = "rgba(114,222,255,0.52)";
          ctx.fillRect(x + bw * 0.44, topY - crownH, crownW, crownH);
          ctx.fillStyle = "rgba(185,245,255,0.78)";
          ctx.fillRect(x + bw * 0.44 + crownW * 0.35, topY - crownH - 18, 2.5, 18);
        }

        ctx.restore();
      }

      const palettes = palette === "near"
        ? ["#0d3154", "#0a2746", "#103863", "#0b2946"]
        : ["#08192d", "#091c31", "#0a2035", "#0b2239"];

      const buildingCount = palette === "near" ? 7 : 9;
      for (let i = 0; i < buildingCount; i++) {
        const bw = 72 + rand(i + 1) * (palette === "near" ? 78 : 46);
        const bh = 190 + rand(i + 7) * (palette === "near" ? 255 : 180);
        const depth = 24 + rand(i + 15) * (palette === "near" ? 44 : 22);
        const gap = palette === "near" ? 122 : 106;
        const x = i * gap + rand(i + 21) * 24 - 10;
        const baseY = h * (palette === "near" ? 0.90 : 0.84) + rand(i + 31) * 18;
        const color = palettes[i % palettes.length];
        drawLayerBuilding(x, baseY, bw, bh, depth, color, palette === "near" ? 0.94 : 0.74, i + seed * 10);
      }

      ctx.save();
      ctx.filter = palette === "near" ? "blur(5px)" : "blur(8px)";
      for (let i = 0; i < (palette === "near" ? 10 : 14); i++) {
        const x = rand(i + 44) * w;
        const y = h * (palette === "near" ? 0.58 : 0.54) + rand(i + 58) * h * 0.16;
        const rx = 110 + rand(i + 66) * 120;
        const ry = 24 + rand(i + 74) * 30;
        const g = ctx.createRadialGradient(x, y, 8, x, y, rx);
        g.addColorStop(0, palette === "near" ? "rgba(170,240,255,0.10)" : "rgba(145,225,255,0.07)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rand(i + 81) * 0.2 - 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const haze = ctx.createLinearGradient(0, h * 0.44, 0, h);
      haze.addColorStop(0, "rgba(0,0,0,0)");
      haze.addColorStop(0.55, palette === "near" ? "rgba(8,16,28,0.08)" : "rgba(8,16,28,0.05)");
      haze.addColorStop(1, palette === "near" ? "rgba(5,9,18,0.22)" : "rgba(5,9,18,0.12)");
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, w, h);
    });
  }

  const cityParallaxLayers = [];
  const cityParallaxMotion = { x: 0, y: 0, mapOffset: 0 };

  function getCityParallaxTarget() {
    return {
      x: clamp((camera.position.x - 1.4) * 0.22 + (camera.position.z - 4.2) * -0.12 + (lookTarget.x - 0.30) * 0.45, -0.95, 0.95),
      y: clamp((camera.position.y - 2.7) * 0.16 + (lookTarget.y - 1.12) * 0.22, -0.42, 0.42),
      mapOffset: clamp((camera.position.x - 2.2) * 0.018 + (lookTarget.x - 0.30) * 0.028, -0.032, 0.032)
    };
  }

  function registerCityParallaxLayer(meshObj, config) {
    meshObj.userData.baseX = meshObj.position.x;
    meshObj.userData.baseY = meshObj.position.y;
    meshObj.userData.baseZ = meshObj.position.z;
    meshObj.userData.baseOpacity = config.baseOpacity;
    meshObj.userData.axis = config.axis;
    meshObj.userData.parallaxX = config.parallaxX || 0;
    meshObj.userData.parallaxY = config.parallaxY || 0;
    meshObj.userData.mapDrift = config.mapDrift || 0;
    meshObj.userData.phase = config.phase || 0;
    meshObj.userData.floatAmp = config.floatAmp || 0.025;
    cityParallaxLayers.push(meshObj);
    cityWindowGroup.add(meshObj);
  }

  const backLayerFar = mesh(
    new THREE.PlaneGeometry(backWindowW * 1.00, backWindowH * 0.90),
    new THREE.MeshBasicMaterial({ map: cityParallaxLayerTexture(4, "mid"), transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
    [backWindowX, backWindowY + 0.02, backWindowZ + 0.015],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  );
  registerCityParallaxLayer(backLayerFar, { axis: "back", baseOpacity: 0.30, parallaxX: 0.18, parallaxY: 0.06, mapDrift: 0.0028, phase: 0.4, floatAmp: 0.018 });

  const backLayerNear = mesh(
    new THREE.PlaneGeometry(backWindowW * 0.98, backWindowH * 0.86),
    new THREE.MeshBasicMaterial({ map: cityParallaxLayerTexture(9, "near"), transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }),
    [backWindowX + 0.08, backWindowY - 0.04, backWindowZ + 0.060],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  );
  registerCityParallaxLayer(backLayerNear, { axis: "back", baseOpacity: 0.27, parallaxX: 0.38, parallaxY: 0.09, mapDrift: 0.0042, phase: 1.4, floatAmp: 0.024 });

  const sideLayerFar = mesh(
    new THREE.PlaneGeometry(13.15, glassHeight * 0.88),
    new THREE.MeshBasicMaterial({ map: cityParallaxLayerTexture(13, "mid"), transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }),
    [LEFT_WALL_X + 0.032, glassCenterY + 0.02, -0.05],
    [0, Math.PI / 2, 0],
    [1, 1, 1],
    false,
    false
  );
  registerCityParallaxLayer(sideLayerFar, { axis: "side", baseOpacity: 0.27, parallaxX: 0.15, parallaxY: 0.06, mapDrift: 0.0025, phase: 2.0, floatAmp: 0.018 });

  const sideLayerNear = mesh(
    new THREE.PlaneGeometry(12.85, glassHeight * 0.82),
    new THREE.MeshBasicMaterial({ map: cityParallaxLayerTexture(17, "near"), transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    [LEFT_WALL_X + 0.082, glassCenterY - 0.08, -0.12],
    [0, Math.PI / 2, 0],
    [1, 1, 1],
    false,
    false
  );
  registerCityParallaxLayer(sideLayerNear, { axis: "side", baseOpacity: 0.25, parallaxX: 0.34, parallaxY: 0.08, mapDrift: 0.0035, phase: 2.8, floatAmp: 0.022 });

  const windowSoftLight = new THREE.PointLight(0x557ea8, 0.26, 7.8, 2.0);
  windowSoftLight.position.set(-1.15, 2.92, -2.62);
  scene.add(windowSoftLight);

  const roomParticleBounds = { minX: -4.45, maxX: 6.15, minY: 0.65, maxY: 6.05, minZ: -3.85, maxZ: 3.2 };
  const chairLightParticles = new THREE.Group();
  scene.add(chairLightParticles);
  const chairLightGeo = new THREE.SphereGeometry(0.0085, 8, 8);
  const chairLightMats = [
    new THREE.MeshBasicMaterial({ color: 0x7ee9ff, transparent: true, opacity: 0.24 }),
    new THREE.MeshBasicMaterial({ color: 0x4fb8ff, transparent: true, opacity: 0.20 }),
    new THREE.MeshBasicMaterial({ color: 0xb6f6ff, transparent: true, opacity: 0.22 })
  ];
  for (let i = 0; i < (lightweight ? 0 : 64); i++) {
    const p = new THREE.Mesh(chairLightGeo, chairLightMats[i % chairLightMats.length].clone());
    const x = roomParticleBounds.minX + Math.random() * (roomParticleBounds.maxX - roomParticleBounds.minX);
    const y = roomParticleBounds.minY + Math.random() * (roomParticleBounds.maxY - roomParticleBounds.minY);
    const z = roomParticleBounds.minZ + Math.random() * (roomParticleBounds.maxZ - roomParticleBounds.minZ);
    p.position.set(x, y, z);
    p.userData.baseY = y;
    p.userData.phase = i * 0.63 + Math.random() * 0.75;
    p.userData.floatSpeed = 0.18 + Math.random() * 0.18;
    p.userData.amp = 0.045 + Math.random() * 0.060;
    p.userData.driftX = (0.020 + Math.random() * 0.045) * (i % 2 === 0 ? 1 : -1);
    p.userData.driftZ = (Math.random() - 0.5) * 0.040;
    p.userData.opacityBase = 0.085 + Math.random() * 0.075;
    p.scale.setScalar(0.55 + Math.random() * 0.45);
    chairLightParticles.add(p);
  }
  const chairParticleGlow = new THREE.PointLight(0x4f7dab, 0.18, 7.2, 2);
  chairParticleGlow.position.set(-0.8, 2.7, -3.9);
  if (!lightweight) scene.add(chairParticleGlow);

  const chairEdgeLight = new THREE.PointLight(0x6f91b6, 0.30, 4.4, 2.1);
  chairEdgeLight.position.set(2.85, 1.62, -1.08);
  if (!lightweight) scene.add(chairEdgeLight);

  const chairWarmEdgeLight = new THREE.PointLight(0xb38b6a, 0.075, 3.8, 2.2);
  chairWarmEdgeLight.position.set(2.25, 1.38, -0.10);
  if (!lightweight) scene.add(chairWarmEdgeLight);

  const grid = new THREE.GridHelper(32, 32, 0x174b7a, 0x0c253d);
  grid.position.y = -0.047;
  grid.material.opacity = 0.03;
  grid.material.transparent = true;
  scene.add(grid);

  const hemi = new THREE.HemisphereLight(0x8faeca, 0x081018, 0.68);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xe1e8f0, 1.22);
  keyLight.position.set(4.2, 7.8, -3.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1536, 1536);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 22;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.radius = 8;
  keyLight.shadow.bias = -0.00014;
  keyLight.shadow.normalBias = 0.022;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xa7bfd4, 0.34);
  fillLight.position.set(-4.8, 5.2, 3.8);
  scene.add(fillLight);

  const ambientFill = new THREE.AmbientLight(0x9eaebc, 0.09);
  scene.add(ambientFill);

  const rimLight = new THREE.PointLight(0xcfb299, 0.24, 16, 2.0);
  rimLight.position.set(5.6, 2.95, 3.35);
  scene.add(rimLight);

  const moonlight = new THREE.DirectionalLight(0xc6d7ea, 0.16);
  moonlight.position.set(-5.2, 6.2, -3.4);
  scene.add(moonlight);

  const deskBounceLight = new THREE.PointLight(0x8999ab, 0.14, 4.8, 2.2);
  deskBounceLight.position.set(0.05, 1.48, 0.18);
  if (!lightweight) scene.add(deskBounceLight);

  const deskGroup = new THREE.Group();
  scene.add(deskGroup);

  const grain = woodTexture();
  const roughness = woodRoughnessTexture();
  const deskTopMat = new THREE.MeshStandardMaterial({
    color: 0xe7dfd3,
    map: grain,
    roughness: 0.90,
    roughnessMap: roughness,
    metalness: 0.0,
    bumpMap: lightweight ? null : roughness,
    bumpScale: 0.0075
  });
  const deskBaseMat = new THREE.MeshStandardMaterial({
    color: 0x162332,
    roughness: 0.94,
    metalness: 0.04,
    emissive: 0x08111b,
    emissiveIntensity: 0.02
  });
  const deskAccentMat = new THREE.MeshStandardMaterial({
    color: 0x24374b,
    roughness: 0.82,
    metalness: 0.10,
    emissive: 0x0b1724,
    emissiveIntensity: 0.018
  });
  const deskFootMat = new THREE.MeshStandardMaterial({
    color: 0x0e1620,
    roughness: 0.88,
    metalness: 0.14
  });
  const deskEdgeSoftMat = new THREE.MeshStandardMaterial({
    color: 0x5b4434,
    map: grain,
    roughness: 0.91,
    roughnessMap: roughness,
    metalness: 0.0,
    bumpMap: lightweight ? null : roughness,
    bumpScale: 0.0060
  });

  const tabletop = mesh(new THREE.BoxGeometry(4.24, 0.095, 2.26), deskTopMat, [0, 1.108, 0]);
  deskGroup.add(tabletop);

  const tabletopCore = mesh(new THREE.BoxGeometry(4.02, 0.045, 2.04), deskBaseMat, [0, 1.040, 0]);
  deskGroup.add(tabletopCore);

  const tabletopImperfection = mesh(
    new THREE.PlaneGeometry(4.00, 2.02),
    new THREE.MeshBasicMaterial({ map: deskImperfectionTexture(), transparent: true, opacity: 0.075, depthWrite: false, side: THREE.DoubleSide }),
    [0, 1.1565, 0],
    [-Math.PI / 2, 0, 0],
    [1, 1, 1],
    false,
    false
  );
  deskGroup.add(tabletopImperfection);

  const frontLip = mesh(new THREE.BoxGeometry(4.10, 0.030, 0.050), deskEdgeSoftMat, [0, 1.075, 1.105], [0.08, 0, 0]);
  const backLip = mesh(new THREE.BoxGeometry(4.10, 0.030, 0.050), deskEdgeSoftMat, [0, 1.075, -1.105], [-0.08, 0, 0]);
  const leftLip = mesh(new THREE.BoxGeometry(0.050, 0.030, 2.12), deskEdgeSoftMat, [-2.085, 1.075, 0], [0, 0, -0.08]);
  const rightLip = mesh(new THREE.BoxGeometry(0.050, 0.030, 2.12), deskEdgeSoftMat, [2.085, 1.075, 0], [0, 0, 0.08]);
  deskGroup.add(frontLip, backLip, leftLip, rightLip);

  const apronFront = mesh(new THREE.BoxGeometry(3.76, 0.13, 0.09), deskBaseMat, [0, 0.955, 0.94]);
  const apronBack = mesh(new THREE.BoxGeometry(3.76, 0.13, 0.09), deskBaseMat, [0, 0.955, -0.94]);
  const apronLeft = mesh(new THREE.BoxGeometry(0.09, 0.13, 1.78), deskBaseMat, [-1.84, 0.955, 0]);
  const apronRight = mesh(new THREE.BoxGeometry(0.09, 0.13, 1.78), deskBaseMat, [1.84, 0.955, 0]);
  deskGroup.add(apronFront, apronBack, apronLeft, apronRight);

  const leftPanel = mesh(new THREE.BoxGeometry(0.13, 1.00, 1.92), deskBaseMat, [-1.92, 0.45, 0]);
  const rightPanel = mesh(new THREE.BoxGeometry(0.13, 1.00, 1.92), deskBaseMat, [1.92, 0.45, 0]);
  deskGroup.add(leftPanel, rightPanel);

  const leftPanelInset = mesh(new THREE.BoxGeometry(0.018, 0.78, 1.58), deskAccentMat, [-1.845, 0.44, 0]);
  const rightPanelInset = mesh(new THREE.BoxGeometry(0.018, 0.78, 1.58), deskAccentMat, [1.845, 0.44, 0]);
  deskGroup.add(leftPanelInset, rightPanelInset);

  const modestyPanel = mesh(new THREE.BoxGeometry(2.78, 0.42, 0.055), deskAccentMat, [0.0, 0.69, 0.77]);
  deskGroup.add(modestyPanel);

  const backStretcher = mesh(new THREE.BoxGeometry(2.40, 0.10, 0.05), deskBaseMat, [0, 0.79, -0.74]);
  deskGroup.add(backStretcher);

  const leftFoot = mesh(new THREE.BoxGeometry(0.28, 0.035, 1.98), deskFootMat, [-1.92, -0.035, 0]);
  const rightFoot = mesh(new THREE.BoxGeometry(0.28, 0.035, 1.98), deskFootMat, [1.92, -0.035, 0]);
  deskGroup.add(leftFoot, rightFoot);

  const chairGroup = new THREE.Group();
  chairGroup.position.set(1.66, 0.08, -2.08);
  chairGroup.rotation.y = -0.28;
  chairGroup.scale.set(1.24, 1.24, 1.24);
  scene.add(chairGroup);

  const chairFabric = createMat({ color: 0x07111f, roughness: 0.72, metalness: 0.02, emissive: 0x02101d, emissiveIntensity: 0.06 });
  const chairPanel = createMat({ color: 0x0c1f33, roughness: 0.68, metalness: 0.04, emissive: 0x05192b, emissiveIntensity: 0.05 });
  const chairTrim = createMat({ color: 0x1c4f72, roughness: 0.42, metalness: 0.12, emissive: 0x0b4d72, emissiveIntensity: 0.08 });
  const chairSeam = createMat({ color: 0x24384c, roughness: 0.70, metalness: 0.02 });

  chairGroup.add(mesh(new THREE.BoxGeometry(0.84, 0.10, 0.74), chairFabric, [0, 0.54, 0]));
  chairGroup.add(mesh(new THREE.BoxGeometry(0.72, 0.045, 0.62), chairPanel, [0, 0.615, 0]));
  chairGroup.add(mesh(new THREE.BoxGeometry(0.78, 0.035, 0.045), chairTrim, [0, 0.645, 0.35]));
  chairGroup.add(mesh(new THREE.BoxGeometry(0.045, 0.04, 0.58), chairTrim, [-0.42, 0.62, 0]));
  chairGroup.add(mesh(new THREE.BoxGeometry(0.045, 0.04, 0.58), chairTrim, [0.42, 0.62, 0]));

  chairGroup.add(mesh(new THREE.BoxGeometry(0.76, 0.86, 0.12), chairFabric, [0, 1.00, -0.28], [-0.16, 0, 0]));
  chairGroup.add(mesh(new THREE.BoxGeometry(0.62, 0.64, 0.025), chairPanel, [0, 1.01, -0.205], [-0.16, 0, 0]));
  chairGroup.add(mesh(new THREE.BoxGeometry(0.70, 0.045, 0.030), chairTrim, [0, 1.40, -0.17], [-0.16, 0, 0]));
  [-0.20, 0, 0.20].forEach((x) => {
    chairGroup.add(mesh(new THREE.BoxGeometry(0.012, 0.50, 0.018), chairSeam, [x, 1.02, -0.185], [-0.16, 0, 0]));
  });
  [-0.53, 0.53].forEach((x) => {
    chairGroup.add(mesh(new THREE.BoxGeometry(0.075, 0.38, 0.055), mats.metal, [x, 0.75, -0.02], [0.05, 0, 0]));
    chairGroup.add(mesh(new THREE.BoxGeometry(0.13, 0.045, 0.46), chairFabric, [x, 0.92, 0.07], [0, 0, 0]));
  });
  chairGroup.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.54, 18), mats.metal, [0, 0.24, 0]));
  chairGroup.add(mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 24), mats.black, [0, -0.04, 0]));
  [[0.45,0.0], [-0.45,0.0], [0.0,0.45], [0.0,-0.45], [0.32,0.32]].forEach(([x,z]) => {
    chairGroup.add(mesh(new THREE.BoxGeometry(0.56, 0.03, 0.08), mats.metal, [x * 0.28, 0.0, z * 0.28], [0, Math.atan2(z,x || 0.0001), 0]));
  });
  [[0.16,0.16], [-0.16,0.16], [0.16,-0.16], [-0.16,-0.16], [0.0,0.23]].forEach(([x,z]) => {
    chairGroup.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 18), mats.black, [x, -0.06, z], [Math.PI / 2, 0, 0]));
  });

  function createFloorReflection(kind, width, depth, position, rotationZ = 0, opacity = 1) {
    const reflection = mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshBasicMaterial({
        map: softReflectionTexture(kind),
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide
      }),
      [position[0], -0.043, position[1]],
      [-Math.PI / 2, 0, rotationZ],
      [1, 1, 1],
      false,
      false
    );
    return reflection;
  }

  const floorReflectionGroup = new THREE.Group();
  scene.add(floorReflectionGroup);
  floorReflectionGroup.add(createFloorReflection("sheen", 10.8, 7.2, [-0.7, -0.85], -0.12, 0.00));
  floorReflectionGroup.add(createFloorReflection("desk", 5.10, 3.20, [0.0, 0.05], -0.02, 0.00));
  floorReflectionGroup.add(createFloorReflection("chair", 2.20, 1.80, [1.74, -2.08], -0.28, 0.00));

  const tableSurfaceY = 1.1555;

  const fileGroup = new THREE.Group();
  fileGroup.position.set(-0.03, tableSurfaceY + 0.034, -0.01);
  fileGroup.rotation.set(-Math.PI / 2, 0, -0.035);
  fileGroup.scale.set(0.82, 0.82, 0.82);
  scene.add(fileGroup);

  const fileCover = mesh(new THREE.BoxGeometry(1.32, 1.88, 0.08), mats.file, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
  fileCover.name = "premiumPortfolioFile";
  fileGroup.add(fileCover);

  const pagesBlock = mesh(new THREE.BoxGeometry(1.22, 1.78, 0.052), mats.paper, [0.04, -0.035, -0.067]);
  fileGroup.add(pagesBlock);

  const spine = mesh(new THREE.BoxGeometry(0.10, 1.84, 0.03), mats.gold, [-0.62, 0, 0.034]);
  fileGroup.add(spine);

  const fileEdgeGlowMat = createObjectSurfaceGlowMaterial(0x5b7ea8, 0.080);
  const fileEdgeTop = registerObjectSurfaceGlow(
    mesh(new THREE.BoxGeometry(1.08, 0.012, 0.010), fileEdgeGlowMat.clone(), [0.07, 0.80, 0.060], [0, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.046, amp: 0.022, speed: 1.22, phase: 0.20 }
  );
  const fileEdgeBottom = registerObjectSurfaceGlow(
    mesh(new THREE.BoxGeometry(1.08, 0.012, 0.010), fileEdgeGlowMat.clone(), [0.07, -0.80, 0.060], [0, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.024, amp: 0.016, speed: 1.22, phase: 0.75 }
  );
  const fileSpineGlow = registerObjectSurfaceGlow(
    mesh(new THREE.BoxGeometry(0.030, 1.54, 0.010), fileEdgeGlowMat.clone(), [-0.60, 0.02, 0.062], [0, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.030, amp: 0.018, speed: 1.18, phase: 1.10 }
  );
  fileGroup.add(fileEdgeTop, fileEdgeBottom, fileSpineGlow);

  const pen = new THREE.Group();
  pen.position.set(0.86, tableSurfaceY + 0.022, 0.49);
  pen.scale.set(0.72, 0.72, 0.72);
  pen.rotation.set(Math.PI / 2, 0, -0.18);
  deskGroup.add(pen);
  const penBodyMat = createMat({ color: 0xd7eef8, roughness: 0.34, metalness: 0.18, emissive: 0x5cc9ff, emissiveIntensity: 0.035 });
  const penGripMat = createMat({ color: 0x6fd2ef, roughness: 0.38, metalness: 0.10, emissive: 0x1c92c4, emissiveIntensity: 0.06 });
  const penCapMat = createMat({ color: 0x1e5f9e, roughness: 0.42, metalness: 0.16, emissive: 0x0c396f, emissiveIntensity: 0.07 });
  const penClipMat = createMat({ color: 0xc9e3f0, roughness: 0.24, metalness: 0.62 });
  const penTipMat = createMat({ color: 0x9fb7ca, roughness: 0.28, metalness: 0.68 });
  const penInkMat = createMat({ color: 0x194bba, roughness: 0.46, metalness: 0.12, emissive: 0x0b38a8, emissiveIntensity: 0.08 });
  pen.add(mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.74, 32), penBodyMat, [0, -0.02, 0]));
  pen.add(mesh(new THREE.CylinderGeometry(0.029, 0.030, 0.20, 32), penGripMat, [0, -0.35, 0]));
  pen.add(mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.16, 32), penCapMat, [0, 0.40, 0]));
  pen.add(mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.028, 32), penClipMat, [0, 0.305, 0]));
  pen.add(mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 32), penClipMat, [0, 0.485, 0]));
  pen.add(mesh(new THREE.BoxGeometry(0.012, 0.245, 0.011), penClipMat, [0.033, 0.41, 0.004], [0, 0, 0.055]));
  pen.add(mesh(new THREE.CylinderGeometry(0.017, 0.028, 0.095, 32), penTipMat, [0, -0.495, 0]));
  pen.add(mesh(new THREE.ConeGeometry(0.016, 0.07, 32), penTipMat, [0, -0.585, 0], [Math.PI, 0, 0]));
  pen.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.035, 16), penInkMat, [0, -0.635, 0]));
  [-0.43, -0.39, -0.31].forEach((y) => pen.add(mesh(new THREE.TorusGeometry(0.031, 0.0022, 8, segments(40)), penInkMat, [0, y, 0], [Math.PI / 2, 0, 0])));

  const penObjectGlowMat = createObjectSurfaceGlowMaterial(0x8df0ff, 0.16);
  const penTipObjectGlow = registerObjectSurfaceGlow(
    mesh(new THREE.SphereGeometry(0.018, 20, 14), penObjectGlowMat.clone(), [0, -0.633, 0.002], [0, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.088, amp: 0.060, speed: 1.72, scaleAmp: 0.10, phase: 1.35 }
  );
  const penRingGlowA = registerObjectSurfaceGlow(
    mesh(new THREE.TorusGeometry(0.034, 0.0026, 8, segments(44)), penObjectGlowMat.clone(), [0, -0.350, 0], [Math.PI / 2, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.050, amp: 0.040, speed: 1.42, scaleAmp: 0.020, phase: 1.85 }
  );
  const penRingGlowB = registerObjectSurfaceGlow(
    mesh(new THREE.TorusGeometry(0.033, 0.0023, 8, segments(44)), penObjectGlowMat.clone(), [0, 0.405, 0], [Math.PI / 2, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.044, amp: 0.035, speed: 1.30, scaleAmp: 0.018, phase: 2.20 }
  );
  pen.add(penTipObjectGlow, penRingGlowA, penRingGlowB);

  const globeToy = new THREE.Group();
  globeToy.position.set(-1.62, tableSurfaceY + 0.0005, 0.50);
  globeToy.rotation.set(0, -0.42, 0);
  globeToy.scale.set(1.30, 1.30, 1.30);
  deskGroup.add(globeToy);

  const globeMetalVariation = globeMetalVariationTexture();
  const globeSurfaceBump = lightweight ? null : globeMicroBumpTexture();

  const globeStandMat = new THREE.MeshStandardMaterial({
    color: 0x070b11,
    roughness: 0.84,
    roughnessMap: globeMetalVariation,
    metalness: 0.22,
    bumpMap: globeMetalVariation,
    bumpScale: 0.0024,
    emissive: 0x010408,
    emissiveIntensity: 0.008
  });
  const globeBaseMat = new THREE.MeshStandardMaterial({
    color: 0x05080c,
    roughness: 0.86,
    roughnessMap: globeMetalVariation,
    metalness: 0.20,
    bumpMap: globeMetalVariation,
    bumpScale: 0.0022,
    emissive: 0x010306,
    emissiveIntensity: 0.008
  });
  const globeAccentMat = new THREE.MeshStandardMaterial({
    color: 0x111820,
    roughness: 0.88,
    roughnessMap: globeMetalVariation,
    metalness: 0.15,
    bumpMap: globeMetalVariation,
    bumpScale: 0.002,
    emissive: 0x02070d,
    emissiveIntensity: 0.008
  });
  const globeWorldMap = globeWorldTexture();
  globeWorldMap.wrapS = THREE.RepeatWrapping;
  globeWorldMap.wrapT = THREE.ClampToEdgeWrapping;
  globeWorldMap.offset.x = 0;

  const globeOceanMat = new THREE.MeshStandardMaterial({
    color: 0xc9d6e1,
    roughness: 0.96,
    metalness: 0.0,
    emissive: 0x020712,
    emissiveIntensity: 0.002,
    map: globeWorldMap,
    bumpMap: globeSurfaceBump,
    bumpScale: 0.0024,
    roughnessMap: globeSurfaceBump
  });
  globeOceanMat.envMapIntensity = 0.0;

  const globeLineMat = new THREE.MeshBasicMaterial({
    color: 0xaec2d6,
    transparent: true,
    opacity: 0.027,
    depthWrite: false,
    depthTest: true
  });
  const globeLineSoftMat = new THREE.MeshBasicMaterial({
    color: 0x7f98b2,
    transparent: true,
    opacity: 0.006,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending
  });

  const standGroup = new THREE.Group();
  globeToy.add(standGroup);
  standGroup.add(mesh(
    new THREE.CylinderGeometry(0.218, 0.248, 0.018, segments(128)),
    globeBaseMat,
    [0.000, 0.012, 0.000]
  ));
  standGroup.add(mesh(
    new THREE.CylinderGeometry(0.162, 0.198, 0.0055, segments(128)),
    globeAccentMat,
    [0.000, 0.0255, 0.000]
  ));

  const baseEdgeMat = new THREE.MeshBasicMaterial({
    color: 0x8fa7bb,
    transparent: true,
    opacity: 0.018,
    depthWrite: false
  });
  standGroup.add(mesh(
    new THREE.CylinderGeometry(0.172, 0.176, 0.002, segments(128)),
    baseEdgeMat,
    [0.000, 0.0298, 0.000],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  ));
  standGroup.add(mesh(
    new THREE.CylinderGeometry(0.027, 0.052, 0.068, segments(56)),
    globeStandMat,
    [0.020, 0.065, 0.006],
    [0, 0, 0],
    [1.0, 1.0, 1.0]
  ));
  standGroup.add(mesh(
    new THREE.CylinderGeometry(0.032, 0.028, 0.007, segments(56)),
    globeAccentMat,
    [0.020, 0.102, 0.006],
    [0, 0, 0],
    [1.0, 1.0, 1.0]
  ));
  const globeAxisMat = globeStandMat.clone();
  globeAxisMat.roughness = 0.88;
  globeAxisMat.metalness = 0.16;
  const globePivot = new THREE.Group();
  globePivot.position.set(0.052, 0.410, 0.034);
  globePivot.rotation.z = -0.315;
  globeToy.add(globePivot);

  const globeRadius = 0.214;
  const globeSpinGroup = new THREE.Group();
  globePivot.add(globeSpinGroup);

  const rotatingGlobeSphere = mesh(new THREE.SphereGeometry(globeRadius, segments(80), segments(64)), globeOceanMat, [0, 0, 0]);
  globeSpinGroup.add(rotatingGlobeSphere);

  const globeEquatorLine = mesh(new THREE.TorusGeometry(0.218, 0.0016, 12, segments(136)), globeLineMat.clone(), [0, 0, 0], [Math.PI / 2, 0, 0]);
  globeEquatorLine.scale.set(1.000, 0.992, 1.006);
  const globeMeridianLine = mesh(new THREE.TorusGeometry(0.218, 0.0015, 12, segments(132)), globeLineMat.clone(), [0, 0, 0], [0, Math.PI / 2, 0]);
  globeMeridianLine.scale.set(0.994, 1.000, 1.008);
  const globeDiagonalLine = mesh(new THREE.TorusGeometry(0.218, 0.00135, 12, segments(128)), globeLineMat.clone(), [0, 0, 0], [0.035, 0.80, -0.018]);
  globeDiagonalLine.material.opacity = 0.020;
  const globeEquatorSoft = mesh(new THREE.TorusGeometry(0.218, 0.0028, 12, segments(120)), globeLineSoftMat.clone(), [0, 0, 0], [Math.PI / 2, 0, 0]);
  globeEquatorSoft.scale.set(1.010, 0.988, 1.004);
  const globeMeridianSoft = mesh(new THREE.TorusGeometry(0.218, 0.0025, 12, segments(120)), globeLineSoftMat.clone(), [0, 0, 0], [0, Math.PI / 2, 0]);
  globeMeridianSoft.material.opacity = 0.006;
  globeSpinGroup.add(globeEquatorSoft, globeMeridianSoft, globeEquatorLine, globeMeridianLine, globeDiagonalLine);
  const axisAngle = -0.315;
  const axisSin = Math.sin(axisAngle);
  const axisCos = Math.cos(axisAngle);
  const bottomLocal = new THREE.Vector3(axisSin * globeRadius, -axisCos * globeRadius, 0.024);

  const bottomAxisWorld = new THREE.Vector3(
    0.052 + bottomLocal.x,
    0.410 + bottomLocal.y,
    0.034 + bottomLocal.z
  );
  const bottomCradleStart = new THREE.Vector3(0.020, 0.106, 0.006);
  const bottomCradleEnd = new THREE.Vector3(bottomAxisWorld.x, bottomAxisWorld.y - 0.006, bottomAxisWorld.z);
  const bottomPinCurve = new THREE.CatmullRomCurve3([
    bottomCradleStart,
    new THREE.Vector3(0.030, 0.138, 0.014),
    new THREE.Vector3((bottomCradleEnd.x + 0.030) * 0.5, bottomCradleEnd.y - 0.010, bottomCradleEnd.z - 0.004),
    bottomCradleEnd
  ]);
  const bottomPin = new THREE.Mesh(
    new THREE.TubeGeometry(bottomPinCurve, 24, 0.0068, 14, false),
    globeAxisMat
  );
  bottomPin.castShadow = true;
  bottomPin.receiveShadow = true;
  standGroup.add(bottomPin);
  standGroup.add(mesh(new THREE.SphereGeometry(0.0105, 22, 16), globeAxisMat, [bottomAxisWorld.x, bottomAxisWorld.y, bottomAxisWorld.z]));
  standGroup.add(mesh(
    new THREE.CylinderGeometry(0.014, 0.018, 0.016, 24),
    globeAxisMat,
    [bottomAxisWorld.x, bottomAxisWorld.y - 0.013, bottomAxisWorld.z],
    [0, 0, 0]
  ));
  const globeBaseContactMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.070,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  standGroup.add(mesh(
    new THREE.CircleGeometry(0.225, 64),
    globeBaseContactMat,
    [0.000, 0.003, 0.000],
    [-Math.PI / 2, 0, 0],
    [1, 1, 1],
    false,
    false
  ));

  const globeFocusBackdropMaterial = new THREE.MeshBasicMaterial({
    map: makeTexture(768, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.50, h * 0.50, w * 0.12, w * 0.50, h * 0.50, w * 0.72);
      g.addColorStop(0, "rgba(3, 9, 18, 0.08)");
      g.addColorStop(0.45, "rgba(3, 9, 18, 0.20)");
      g.addColorStop(1, "rgba(2, 5, 12, 0.38)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.filter = "blur(10px)";
      ctx.fillStyle = "rgba(70, 105, 142, 0.08)";
      ctx.beginPath();
      ctx.ellipse(w * 0.50, h * 0.50, w * 0.42, h * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide
  });
  const globeFocusBackdrop = mesh(
    new THREE.PlaneGeometry(42.0, 26.0),
    globeFocusBackdropMaterial,
    [-1.62, tableSurfaceY + 0.74, 0.10],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  );
  globeFocusBackdrop.visible = false;
  globeFocusBackdrop.renderOrder = -200;
  scene.add(globeFocusBackdrop);

  const booksStack = new THREE.Group();
  booksStack.position.set(-1.44, tableSurfaceY - 0.001, -0.42);
  booksStack.rotation.y = 0.08;
  deskGroup.add(booksStack);

  function buildDeskBook(width, thickness, depth, coverColor, pageColor, yOffset, xOffset = 0, zOffset = 0, rotZ = 0) {
    const book = new THREE.Group();
    book.position.set(xOffset, yOffset, zOffset);
    book.rotation.z = rotZ;
    const coverMat = createMat({ color: coverColor, roughness: 0.58, metalness: 0.05, emissive: 0x07111f, emissiveIntensity: 0.025 });
    const pageMat = createMat({ color: pageColor, roughness: 0.88 });
    const spineMat = createMat({ color: coverColor, roughness: 0.62, metalness: 0.08 });
    const bandMat = createMat({ color: 0x90aec6, roughness: 0.50, metalness: 0.08, emissive: 0x35506f, emissiveIntensity: 0.025 });
    book.add(mesh(new THREE.BoxGeometry(width, thickness, depth), coverMat, [0, 0, 0]));
    book.add(mesh(new THREE.BoxGeometry(width * 0.88, thickness * 0.70, depth * 0.88), pageMat, [0.015, 0.004, 0]));
    book.add(mesh(new THREE.BoxGeometry(0.05, thickness * 0.96, depth * 0.96), spineMat, [-(width / 2) + 0.025, 0, 0]));
    book.add(mesh(new THREE.BoxGeometry(width * 0.52, 0.010, depth * 0.76), bandMat, [0.04, (thickness / 2) + 0.006, 0]));
    return book;
  }

  booksStack.add(buildDeskBook(0.96, 0.11, 0.62, 0x1d4770, 0xe9e3da, 0.055, 0.00, 0.00, 0.00));
  booksStack.add(buildDeskBook(0.86, 0.09, 0.56, 0x315f8b, 0xece8e1, 0.155, -0.02, 0.01, 0.02));
  booksStack.add(buildDeskBook(0.78, 0.08, 0.50, 0xcfd6dc, 0xf0f0ec, 0.245, 0.02, -0.01, -0.015));

  const indoorPlant = new THREE.Group();
  indoorPlant.position.set(3.92, -0.045, -1.72);
  indoorPlant.rotation.y = -0.48;
  indoorPlant.scale.set(1.18, 1.18, 1.18);
  scene.add(indoorPlant);

  const potMat = createMat({
    color: 0x13263a,
    roughness: 0.64,
    metalness: 0.08,
    emissive: 0x091724,
    emissiveIntensity: 0.05
  });
  const potRimMat = createMat({
    color: 0x4f708e,
    roughness: 0.46,
    metalness: 0.16,
    emissive: 0x1a3248,
    emissiveIntensity: 0.06
  });
  const soilMat = createMat({ color: 0x081018, roughness: 0.92, metalness: 0.00 });
  const stemMat = createMat({ color: 0x1d8a8f, roughness: 0.62, metalness: 0.02, emissive: 0x05323a, emissiveIntensity: 0.04 });
  const leafMat = createMat({ color: 0x1d6f8e, roughness: 0.70, metalness: 0.02, emissive: 0x06334b, emissiveIntensity: 0.06 });
  const leafLightMat = createMat({ color: 0x38c6d4, roughness: 0.66, metalness: 0.02, emissive: 0x0b5c70, emissiveIntensity: 0.07 });
  const flowerMat = createMat({ color: 0x6fe9ff, roughness: 0.38, metalness: 0.02, emissive: 0x37cfff, emissiveIntensity: 0.38 });
  const flowerCoreMat = createMat({ color: 0xd7fbff, roughness: 0.32, metalness: 0.02, emissive: 0x92f4ff, emissiveIntensity: 0.24 });

  indoorPlant.add(mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.48, 32), potMat, [0, 0.24, 0]));
  indoorPlant.add(mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.055, 32), potRimMat, [0, 0.50, 0]));
  indoorPlant.add(mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.030, 32), soilMat, [0, 0.535, 0]));
  indoorPlant.add(mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.055, 32), potRimMat, [0, 0.035, 0]));

  indoorPlant.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.035, 32), createMat({
    color: 0x071827,
    roughness: 0.58,
    metalness: 0.12,
    emissive: 0x061a2d,
    emissiveIntensity: 0.06
  }), [0, 0.015, 0]));

  function addLeaf(group, x, y, z, sx, sy, sz, rx, ry, rz, mat) {
    const leaf = mesh(new THREE.SphereGeometry(0.11, 18, 10), mat, [x, y, z], [rx, ry, rz], [sx, sy, sz]);
    group.add(leaf);
    return leaf;
  }

  function addFlower(group, x, y, z, scale = 1) {
    const flower = new THREE.Group();
    flower.position.set(x, y, z);
    group.add(flower);

    const petalGeo = new THREE.SphereGeometry(0.035 * scale, 14, 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const petal = mesh(
        petalGeo,
        flowerMat,
        [Math.cos(a) * 0.052 * scale, Math.sin(a) * 0.052 * scale, 0],
        [0, 0, a],
        [1.00, 0.55, 0.28]
      );
      flower.add(petal);
    }
    flower.add(mesh(new THREE.SphereGeometry(0.027 * scale, 14, 8), flowerCoreMat, [0, 0, 0.012 * scale]));
    flower.rotation.set(-0.25, 0.15, 0.10);
  }

  const stems = [
    [0.00, 0.90, 0.00, 0.012, 0.78, 0.04, 0.00],
    [-0.10, 0.82, 0.04, 0.010, 0.66, -0.22, 0.20],
    [0.12, 0.80, -0.03, 0.010, 0.64, 0.22, -0.15],
    [-0.17, 0.72, -0.05, 0.010, 0.54, -0.35, -0.28],
    [0.18, 0.74, 0.06, 0.010, 0.56, 0.34, 0.25],
  ];

  stems.forEach(([x, y, z, r, h, rz, rx]) => {
    indoorPlant.add(mesh(
      new THREE.CylinderGeometry(r, r * 1.35, h, 12),
      stemMat,
      [x, y, z],
      [rx, 0, rz]
    ));
  });

  addLeaf(indoorPlant, -0.23, 0.78, 0.03, 1.55, 0.42, 0.22, 0.10, 0.25, -0.55, leafMat);
  addLeaf(indoorPlant, 0.24, 0.86, -0.03, 1.45, 0.40, 0.22, -0.05, -0.30, 0.55, leafLightMat);
  addLeaf(indoorPlant, -0.12, 1.02, -0.06, 1.35, 0.34, 0.18, -0.15, 0.10, 0.20, leafMat);
  addLeaf(indoorPlant, 0.16, 1.08, 0.05, 1.28, 0.34, 0.18, 0.12, -0.15, -0.20, leafLightMat);
  addLeaf(indoorPlant, -0.28, 0.62, -0.04, 1.25, 0.34, 0.18, -0.20, 0.22, -0.78, leafMat);
  addLeaf(indoorPlant, 0.29, 0.66, 0.04, 1.22, 0.34, 0.18, 0.18, -0.25, 0.78, leafLightMat);
  addLeaf(indoorPlant, 0.00, 1.22, 0.02, 1.15, 0.32, 0.18, 0.05, 0.00, 0.05, leafMat);

  addFlower(indoorPlant, 0.02, 1.34, 0.08, 1.20);
  addFlower(indoorPlant, -0.18, 1.12, 0.10, 0.96);
  addFlower(indoorPlant, 0.22, 1.12, 0.02, 0.92);

  const plantGlow = new THREE.PointLight(0x55dfff, 0.32, 1.35, 2.0);
  plantGlow.position.set(0.03, 1.18, 0.18);
  indoorPlant.add(plantGlow);

  indoorPlant.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });

  const plantShadow = mesh(
    new THREE.PlaneGeometry(1.12, 0.66),
    new THREE.MeshBasicMaterial({ map: plantSoftShadowTexture(), transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }),
    [3.92, -0.0475, -1.72],
    [-Math.PI / 2, 0, -0.10],
    [1, 1, 1],
    false,
    false
  );
  scene.add(plantShadow);

  const controllerRestY = tableSurfaceY + 0.029;
  const controllerGroup = new THREE.Group();
  controllerGroup.position.set(1.66, controllerRestY, 0.76);
  controllerGroup.rotation.set(-Math.PI / 2, 0.018, -0.185);
  controllerGroup.scale.set(0.46, 0.50, 0.50);
  scene.add(controllerGroup);

  const handheldShell = createMat({ color: 0xd5d7d3, roughness: 0.62 });
  const handheldSide = createMat({ color: 0x5b86a8, roughness: 0.54, emissive: 0x25405b, emissiveIntensity: 0.050 });
  const handheldAccentMint = createMat({ color: 0x85c7c2, roughness: 0.40 });
  const handheldAccentBlue = createMat({ color: 0x6685a5, roughness: 0.40 });
  const handheldScreen = createMat({ color: 0x313b47, roughness: 0.28, metalness: 0.14, emissive: 0x28455a, emissiveIntensity: 0.015 });
  const handheldBezel = createMat({ color: 0x171a20, roughness: 0.38 });
  handheldAccentBlue.emissive = new THREE.Color(0x35506d);
  handheldAccentBlue.emissiveIntensity = 0.024;
  handheldSide.emissiveIntensity = 0.050;

  controllerGroup.add(mesh(new THREE.BoxGeometry(0.56, 0.78, 0.082), handheldShell, [0, 0, 0]));
  controllerGroup.add(mesh(new THREE.BoxGeometry(0.58, 0.80, 0.018), handheldSide, [0, 0, -0.041]));
  controllerGroup.add(mesh(new THREE.BoxGeometry(0.36, 0.24, 0.018), handheldBezel, [0, 0.22, 0.045]));
  controllerGroup.add(mesh(new THREE.BoxGeometry(0.28, 0.16, 0.010), handheldScreen, [0, 0.22, 0.060]));
  controllerGroup.add(mesh(new THREE.BoxGeometry(0.18, 0.010, 0.009), handheldAccentBlue, [-0.02, 0.275, 0.070]));
  controllerGroup.add(mesh(new THREE.CircleGeometry(0.070, 24), handheldAccentBlue, [-0.16, -0.08, 0.044]));
  controllerGroup.add(mesh(new THREE.CircleGeometry(0.048, 24), handheldShell, [-0.16, -0.08, 0.053]));
  controllerGroup.add(mesh(new THREE.BoxGeometry(0.12, 0.024, 0.016), handheldAccentMint, [-0.12, -0.28, 0.054]));
  controllerGroup.add(mesh(new THREE.BoxGeometry(0.024, 0.12, 0.016), handheldAccentMint, [-0.12, -0.28, 0.054]));
  const rightDPad = new THREE.Group();
  rightDPad.position.set(0.125, -0.165, 0.062);
  rightDPad.add(mesh(new THREE.BoxGeometry(0.155, 0.034, 0.018), handheldAccentBlue, [0, 0, 0]));
  rightDPad.add(mesh(new THREE.BoxGeometry(0.034, 0.155, 0.018), handheldAccentBlue, [0, 0, 0]));
  rightDPad.add(mesh(new THREE.BoxGeometry(0.058, 0.058, 0.020), handheldAccentMint, [0, 0, 0.003]));
  controllerGroup.add(rightDPad);
  [-0.17, -0.12, -0.07, -0.02, 0.03].forEach((x) => {
    controllerGroup.add(mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.010, 12), handheldBezel, [x, -0.35, 0.064]));
  });
  controllerGroup.add(mesh(new THREE.BoxGeometry(0.09, 0.014, 0.016), handheldAccentBlue, [0.14, -0.34, 0.054]));

  const gamepadObjectGlowMat = createObjectSurfaceGlowMaterial(0x607fa5, 0.090);
  const gamepadScreenObjectGlow = registerObjectSurfaceGlow(
    mesh(new THREE.PlaneGeometry(0.30, 0.17), gamepadObjectGlowMat.clone(), [0, 0.22, 0.072], [0, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.048, amp: 0.026, speed: 1.40, scaleAmp: 0.010, phase: 0.85 }
  );
  const gamepadLeftButtonGlow = registerObjectSurfaceGlow(
    mesh(new THREE.CircleGeometry(0.074, 28), gamepadObjectGlowMat.clone(), [-0.16, -0.08, 0.065], [0, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.026, amp: 0.018, speed: 1.30, scaleAmp: 0.014, phase: 1.20 }
  );
  const gamepadRightButtonGlow = registerObjectSurfaceGlow(
    mesh(new THREE.CircleGeometry(0.044, 28), gamepadObjectGlowMat.clone(), [0.125, -0.165, 0.076], [0, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.028, amp: 0.020, speed: 1.38, scaleAmp: 0.014, phase: 1.70 }
  );
  const gamepadStatusGlow = registerObjectSurfaceGlow(
    mesh(new THREE.PlaneGeometry(0.095, 0.016), gamepadObjectGlowMat.clone(), [0.14, -0.34, 0.073], [0, 0, 0], [1, 1, 1], false, false),
    { baseOpacity: 0.018, amp: 0.008, speed: 1.30, scaleAmp: 0.004, phase: 2.10 }
  );
  controllerGroup.add(gamepadScreenObjectGlow, gamepadLeftButtonGlow, gamepadRightButtonGlow, gamepadStatusGlow);

  addDeskContactShadow(1.12, 1.56, -0.03, -0.01, -0.035, 0.17);
  addDeskContactShadow(0.44, 0.30, -1.62, 0.50, 0.00, 0.17);
  addDeskContactShadow(0.86, 0.58, -1.44, -0.42, 0.02, 0.18);
  addDeskContactShadow(0.48, 0.30, 1.66, 0.76, -0.185, 0.13);
  addDeskContactShadow(0.16, 0.48, 0.86, 0.49, -0.18, 0.11);
  addDeskContactShadow(0.84, 0.56, 1.40, -0.70, -0.075, 0.125);

  function certificatePaperTexture() {
    return makeTexture(512, (ctx, w, h) => {
      const base = ctx.createLinearGradient(0, 0, w, h);
      base.addColorStop(0, "#cfd6df");
      base.addColorStop(0.50, "#c5ced8");
      base.addColorStop(1, "#b9c3cf");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      const center = ctx.createRadialGradient(w * 0.48, h * 0.42, 0, w * 0.48, h * 0.42, w * 0.62);
      center.addColorStop(0, "rgba(255,255,255,0.060)");
      center.addColorStop(0.62, "rgba(255,255,255,0.010)");
      center.addColorStop(1, "rgba(8,18,32,0.145)");
      ctx.fillStyle = center;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const v = 150 + Math.random() * 72;
        const a = Math.random() * 0.028;
        ctx.fillStyle = `rgba(${v},${v},${v},${a})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      }
      ctx.strokeStyle = "rgba(82, 104, 128, 0.115)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.17, h * 0.22);
      ctx.lineTo(w * 0.50, h * 0.22);
      ctx.stroke();

      ctx.strokeStyle = "rgba(70, 95, 122, 0.080)";
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.18, h * (0.35 + i * 0.065));
        ctx.lineTo(w * (0.56 - i * 0.05), h * (0.35 + i * 0.065));
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(70, 96, 126, 0.105)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.66, w * 0.055, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(70, 96, 126, 0.070)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.61, h * 0.80);
      ctx.lineTo(w * 0.81, h * 0.80);
      ctx.stroke();
      ctx.strokeStyle = "rgba(13, 26, 43, 0.080)";
      ctx.lineWidth = 10;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    });
  }

  function certificatePaperRoughnessTexture() {
    return makeTexture(512, (ctx, w, h) => {
      ctx.fillStyle = "rgb(222,222,222)";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3600; i++) {
        const v = 168 + Math.random() * 62;
        const a = Math.random() * 0.065;
        ctx.fillStyle = `rgba(${v},${v},${v},${a})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      }
      const edge = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.08, w * 0.5, h * 0.45, w * 0.66);
      edge.addColorStop(0, "rgba(255,255,255,0.040)");
      edge.addColorStop(1, "rgba(80,80,80,0.105)");
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, w, h);
    });
  }

  const certificatePaperMap = certificatePaperTexture();
  const certificatePaperRoughMap = certificatePaperRoughnessTexture();

  const paperStackTopMat = new THREE.MeshStandardMaterial({
    color: 0xc2cbd6,
    map: certificatePaperMap,
    roughness: 0.93,
    roughnessMap: certificatePaperRoughMap,
    bumpMap: certificatePaperRoughMap,
    bumpScale: 0.0018,
    metalness: 0.0,
    emissive: 0x0a1018,
    emissiveIntensity: 0.0018
  });
  const paperStackSideMat = new THREE.MeshStandardMaterial({
    color: 0x9faab7,
    roughness: 0.96,
    metalness: 0.0,
    emissive: 0x05080d,
    emissiveIntensity: 0.002
  });
  const paperStackUnderMat = new THREE.MeshStandardMaterial({
    color: 0xb1bbc6,
    roughness: 0.97,
    metalness: 0.0
  });
  const paperStackInkMat = new THREE.MeshStandardMaterial({
    color: 0x65788e,
    roughness: 0.98,
    metalness: 0.0,
    emissive: 0x02060a,
    emissiveIntensity: 0.002
  });
  const paperInterShadowMat = new THREE.MeshBasicMaterial({
    color: 0x03070d,
    transparent: true,
    opacity: 0.125,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const paperStackShadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.132,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const researchPapers = new THREE.Group();
  deskGroup.add(researchPapers);

  const paperStack = new THREE.Group();
  paperStack.position.set(1.40, tableSurfaceY + 0.014, -0.70);
  paperStack.rotation.set(-Math.PI / 2, 0, -0.075);
  researchPapers.add(paperStack);
  paperStack.add(mesh(
    new THREE.PlaneGeometry(0.82, 0.56),
    paperStackShadowMat,
    [0.035, -0.024, -0.032],
    [0, 0, 0],
    [1, 1, 1],
    false,
    false
  ));

  function addPaperStackSheet(index, total, width, height, x, y, rotZ) {
    const z = index * 0.0068;
    const sheet = new THREE.Group();
    sheet.position.set(x, y, z);
    sheet.rotation.z = rotZ;
    if (index > 0) {
      sheet.add(mesh(
        new THREE.PlaneGeometry(width * 0.94, height * 0.88),
        paperInterShadowMat,
        [0.018, -0.018, -0.0052],
        [0, 0, 0],
        [1, 1, 1],
        false,
        false
      ));
    }
    const mat = index === total - 1 ? paperStackTopMat : paperStackUnderMat;
    sheet.add(mesh(new THREE.BoxGeometry(width, height, 0.0062), mat, [0, 0, 0]));
    sheet.add(mesh(new THREE.BoxGeometry(width * 0.98, 0.011, 0.007), paperStackSideMat, [0, -height * 0.49, -0.001]));
    sheet.add(mesh(new THREE.BoxGeometry(0.011, height * 0.84, 0.007), paperStackSideMat, [width * 0.49, -height * 0.035, -0.001]));
    if (index % 2 === 0 || index > total - 5) {
      sheet.add(mesh(
        new THREE.BoxGeometry(width * (0.58 + (index % 5) * 0.055), 0.0048, 0.0024),
        paperStackSideMat,
        [-width * (0.030 + (index % 3) * 0.018), -height * (0.456 + (index % 2) * 0.014), 0.0042]
      ));
    }
    if (index === total - 1) {
      sheet.add(mesh(new THREE.BoxGeometry(width * 0.22, height * 0.012, 0.002), paperStackInkMat, [-width * 0.22, height * 0.25, 0.0052]));
      sheet.add(mesh(new THREE.BoxGeometry(width * 0.28, height * 0.007, 0.002), paperStackInkMat, [-width * 0.11, height * 0.12, 0.0054]));
      sheet.add(mesh(new THREE.BoxGeometry(width * 0.22, height * 0.006, 0.002), paperStackInkMat, [-width * 0.14, height * 0.055, 0.0054]));
      const seal = mesh(new THREE.TorusGeometry(width * 0.035, 0.0024, 8, 24), paperStackInkMat, [width * 0.29, -height * 0.18, 0.006], [0, 0, 0], [1, 1, 1], false, false);
      sheet.add(seal);
      sheet.add(mesh(new THREE.BoxGeometry(width * 0.14, height * 0.006, 0.002), paperStackInkMat, [width * 0.27, -height * 0.32, 0.0052]));
    }

    paperStack.add(sheet);
  }
  const stackSheets = [
    [-0.024, -0.014,  0.0087, 0.780, 0.520],
    [-0.007, -0.003, -0.0175, 0.765, 0.510],
    [ 0.009,  0.007,  0.0210, 0.750, 0.500],
    [ 0.022,  0.016, -0.0105, 0.735, 0.492]
  ];

  stackSheets.forEach(([x, y, r, w, h], index) => {
    addPaperStackSheet(index, stackSheets.length, w, h, x, y, r);
  });
  const liftedCornerShape = new THREE.Shape();
  liftedCornerShape.moveTo(0, 0);
  liftedCornerShape.lineTo(0.105, 0);
  liftedCornerShape.lineTo(0.105, -0.072);
  liftedCornerShape.lineTo(0, 0);
  const liftedCorner = new THREE.Mesh(new THREE.ShapeGeometry(liftedCornerShape), paperStackTopMat);
  liftedCorner.position.set(0.280, 0.235, stackSheets.length * 0.0068 + 0.0035);
  liftedCorner.rotation.z = -0.018;
  liftedCorner.castShadow = true;
  liftedCorner.receiveShadow = true;
  paperStack.add(liftedCorner);

  const particles = new THREE.Group();
  scene.add(particles);
  const particleGeo = new THREE.SphereGeometry(0.0075, 8, 8);
  const particleMats = [
    new THREE.MeshBasicMaterial({ color: 0x4bdcff, transparent: true, opacity: 0.16 }),
    new THREE.MeshBasicMaterial({ color: 0x9af2ff, transparent: true, opacity: 0.13 }),
    new THREE.MeshBasicMaterial({ color: 0x3aa8ff, transparent: true, opacity: 0.12 })
  ];
  for (let i = 0; i < (lightweight ? 0 : 46); i++) {
    const p = new THREE.Mesh(particleGeo, particleMats[i % particleMats.length].clone());
    p.position.set((Math.random() - 0.5) * 15.5, Math.random() * 6.6 + 0.45, (Math.random() - 0.5) * 12.5);
    p.userData.speed = 0.045 + Math.random() * 0.085;
    p.userData.phase = Math.random() * Math.PI * 2;
    p.userData.driftX = (Math.random() - 0.5) * 0.018;
    p.userData.driftZ = (Math.random() - 0.5) * 0.020;
    p.userData.opacityBase = 0.055 + Math.random() * 0.060;
    p.scale.setScalar(0.55 + Math.random() * 0.55);
    particles.add(p);
  }

  const shots = {
    intro: { pos: new THREE.Vector3(5.85, 2.46, 4.85), look: new THREE.Vector3(0.32, 1.22, 0.02) },
    deskHero: { pos: new THREE.Vector3(2.55, 2.98, 4.18), look: new THREE.Vector3(0.42, 1.10, 0.22) },
    deskHeroDesktop: { pos: new THREE.Vector3(2.78, 2.74, 4.52), look: new THREE.Vector3(0.26, 1.12, 0.08) },
    fileClose: { pos: new THREE.Vector3(0.08, 2.54, 3.86), look: new THREE.Vector3(-0.02, 1.22, 0.02) },
    mobileFileOnly: { pos: new THREE.Vector3(-0.06, 2.66, 3.86), look: new THREE.Vector3(-0.03, 1.22, -0.02) },
    mobilePenClose: { pos: new THREE.Vector3(1.30, 2.34, 3.45), look: new THREE.Vector3(0.86, tableSurfaceY + 0.04, 0.49) },
    penClose: { pos: new THREE.Vector3(1.22, 2.08, 2.72), look: new THREE.Vector3(0.86, tableSurfaceY + 0.035, 0.49) },
    controllerClose: { pos: new THREE.Vector3(2.42, 2.22, 3.18), look: new THREE.Vector3(1.72, controllerRestY, 0.76) },
    globeClose: { pos: new THREE.Vector3(-1.76, tableSurfaceY + 0.70, 3.04), look: new THREE.Vector3(-1.60, tableSurfaceY + 0.43, 0.50) },
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function getDeskHeroShot() {
    return isMobileQuery.matches ? shots.deskHero : shots.deskHeroDesktop;
  }

  function getDeskCameraPose() {
    const deskHeroShot = getDeskHeroShot();
    const basePos = deskHeroShot.pos;
    const baseLook = deskHeroShot.look;

    return {
      pos: new THREE.Vector3(
        basePos.x + deskView.yaw * 1.35,
        basePos.y + deskView.pitch * 1.15 + deskView.zoom * 0.10,
        basePos.z + deskView.zoom * 1.05 - deskView.yaw * 0.08
      ),
      look: new THREE.Vector3(
        baseLook.x + deskView.yaw * 0.58,
        baseLook.y + deskView.pitch * 0.86,
        baseLook.z + deskView.zoom * 0.06
      ),
      up: new THREE.Vector3(0, 1, 0)
    };
  }

  function getGlobeFocusShot() {
    return isMobileQuery.matches
      ? { pos: new THREE.Vector3(-1.72, tableSurfaceY + 0.68, 2.70), look: new THREE.Vector3(-1.60, tableSurfaceY + 0.425, 0.50) }
      : shots.globeClose;
  }

  function updateObjects(delta, elapsed, animationBusy) {
    const labelsHidden = !!(appRoot && appRoot.classList.contains("ui-labels-hidden"));
    const fxBoost = labelsHidden ? 1.35 : 1.0;
    const fileHover = fileGroup.userData.hovered ? 1 : 0;
    const gamepadHover = controllerGroup.userData.hovered ? 1 : 0;
    const penHover = pen.userData.hovered ? 1 : 0;
    const filePulse = 0.5 + Math.sin(elapsed * 1.75) * 0.5;
    const gamePulse = 0.5 + Math.sin(elapsed * 1.95 + 0.85) * 0.5;
    const penPulse = 0.5 + Math.sin(elapsed * 2.15 + 1.35) * 0.5;

    fileCover.material.emissiveIntensity = (0.026 + filePulse * 0.020 + fileHover * 0.028) * fxBoost;
    penGripMat.emissiveIntensity = (0.028 + penPulse * 0.040 + penHover * 0.036) * fxBoost;
    penCapMat.emissiveIntensity = (0.028 + penPulse * 0.034 + penHover * 0.030) * fxBoost;
    penInkMat.emissiveIntensity = (0.032 + penPulse * 0.038 + penHover * 0.034) * fxBoost;
    handheldSide.emissiveIntensity = (0.040 + gamePulse * 0.052 + gamepadHover * 0.040) * fxBoost;
    handheldAccentBlue.emissiveIntensity = (0.024 + gamePulse * 0.042 + gamepadHover * 0.032) * fxBoost;
    handheldScreen.emissiveIntensity = (0.012 + gamePulse * 0.040 + gamepadHover * 0.045) * fxBoost;

    objectSurfaceGlowFx.forEach((fx) => {
      const cfg = fx.userData.objectSurfaceGlow || {};
      const pulse = 0.5 + Math.sin(elapsed * cfg.speed + cfg.phase) * 0.5;
      const boost = labelsHidden && cfg.boostWhenLabelsHidden ? 1.18 : 1.0;
      if (fx.material) fx.material.opacity = (cfg.baseOpacity + pulse * cfg.amp) * boost;
      const scale = 1 + pulse * cfg.scaleAmp;
      fx.scale.set(cfg.baseScaleX * scale, cfg.baseScaleY * scale, cfg.baseScaleZ * scale);
    });

    rimLight.intensity = 0.24 + Math.sin(elapsed * 1.4) * 0.025;
    windowSoftLight.intensity = 0.17 + Math.sin(elapsed * 0.65) * 0.012;

    if (animationBusy) {
      const cityParallaxTarget = getCityParallaxTarget();
      cityParallaxMotion.x += (cityParallaxTarget.x - cityParallaxMotion.x) * 0.15;
      cityParallaxMotion.y += (cityParallaxTarget.y - cityParallaxMotion.y) * 0.15;
      cityParallaxMotion.mapOffset += (cityParallaxTarget.mapOffset - cityParallaxMotion.mapOffset) * 0.12;
    }
    cityParallaxLayers.forEach((layer, index) => {
      if (layer.userData.axis === "back") {
        layer.position.x = layer.userData.baseX - cityParallaxMotion.x * layer.userData.parallaxX;
      } else {
        layer.position.z = layer.userData.baseZ + cityParallaxMotion.x * layer.userData.parallaxX;
      }
      layer.position.y = layer.userData.baseY + cityParallaxMotion.y * layer.userData.parallaxY + (animationBusy ? Math.sin(elapsed * 0.15 + layer.userData.phase) * layer.userData.floatAmp : 0);
      const layerMap = layer.material && layer.material.map;
      if (layerMap) layerMap.offset.x = cityParallaxMotion.mapOffset * (layer.userData.mapDrift * 18);
      layer.material.opacity = layer.userData.baseOpacity + (animationBusy ? Math.sin(elapsed * 0.20 + index * 0.7 + layer.userData.phase) * 0.014 : 0);
    });

    fileGroup.position.y = tableSurfaceY + 0.034 + fileHover * 0.0020;
    fileGroup.rotation.z = -0.035 + fileHover * 0.0030;
    fileGroup.scale.setScalar(0.82 + fileHover * 0.015);

    controllerGroup.position.y = controllerRestY + gamepadHover * 0.0015;
    controllerGroup.scale.set(0.46 + gamepadHover * 0.008, 0.50 + gamepadHover * 0.009, 0.50 + gamepadHover * 0.009);

    pen.position.y = tableSurfaceY + 0.022 + penHover * 0.0018;
    pen.rotation.z = -0.18 + penHover * 0.004;
    pen.scale.setScalar(0.72 + penHover * 0.013);

    const globeAutoSpeed = 0.26;
    globeInteraction.autoYaw += delta * globeAutoSpeed;
    const globeVisibleYaw = globeInteraction.autoYaw;

    globeSpinGroup.rotation.y = globeVisibleYaw;
    rotatingGlobeSphere.rotation.y = globeVisibleYaw * 0.18;
    // UV offsets change the sampler transform, not the image pixels.
    globeWorldMap.offset.x = -((globeVisibleYaw * 0.045) % 1);

    globePivot.rotation.y = 0;
    globePivot.rotation.x = -0.075;
    const globeTargetScale = globeFocusActive ? 1.35 : (globeToy.userData.hovered ? 1.305 : 1.28);
    globeToy.scale.setScalar(globeTargetScale);

    const focusOpacityTarget = globeFocusActive ? 0.12 : 0;
    globeFocusBackdrop.material.opacity += (focusOpacityTarget - globeFocusBackdrop.material.opacity) * 0.10;
    globeFocusBackdrop.visible = globeFocusBackdrop.material.opacity > 0.012;
    if (globeFocusBackdrop.visible) {
      const globeCenter = new THREE.Vector3(-1.62, tableSurfaceY + 0.39, 0.50);
      const cameraToGlobe = globeCenter.clone().sub(camera.position).normalize();
      globeFocusBackdrop.position.copy(globeCenter).add(cameraToGlobe.multiplyScalar(2.35));
      globeFocusBackdrop.lookAt(camera.position);
    }

    chairGroup.rotation.y = -0.28 + Math.sin(elapsed * 0.45) * 0.012;
    chairLightParticles.children.forEach((p, index) => {
      p.position.x += delta * p.userData.driftX;
      p.position.z += delta * p.userData.driftZ;
      if (p.position.x > roomParticleBounds.maxX) p.position.x = roomParticleBounds.minX;
      if (p.position.x < roomParticleBounds.minX) p.position.x = roomParticleBounds.maxX;
      if (p.position.z > roomParticleBounds.maxZ) p.position.z = roomParticleBounds.minZ;
      if (p.position.z < roomParticleBounds.minZ) p.position.z = roomParticleBounds.maxZ;
      p.position.y = p.userData.baseY + Math.sin(elapsed * p.userData.floatSpeed + p.userData.phase) * p.userData.amp;
      const pulse = 0.88 + Math.sin(elapsed * 0.72 + p.userData.phase) * 0.12;
      p.scale.setScalar(pulse);
      p.material.opacity = p.userData.opacityBase + Math.sin(elapsed * 0.9 + index) * 0.06;
    });
    chairParticleGlow.position.set(-0.8, 2.7, -3.9);
    chairParticleGlow.intensity = 0.12;
    particles.children.forEach((p, index) => {
      p.position.y += delta * p.userData.speed;
      p.position.x += Math.sin(elapsed * 0.18 + p.userData.phase) * 0.00055 + delta * p.userData.driftX;
      p.position.z += Math.cos(elapsed * 0.16 + p.userData.phase) * 0.00045 + delta * p.userData.driftZ;
      if (p.position.y > 7.4) p.position.y = 0.35;
      if (p.position.x > 7.6) p.position.x = -7.6;
      if (p.position.x < -7.6) p.position.x = 7.6;
      if (p.position.z > 6.2) p.position.z = -6.2;
      if (p.position.z < -6.2) p.position.z = 6.2;
      p.material.opacity = p.userData.opacityBase + Math.sin(elapsed * 0.62 + index * 0.31) * 0.022;
    });
  }

  const targets = [
    ["globe", globeToy, -1.62, tableSurfaceY + 0.51, 0.50, null],
    ["file", fileGroup, -0.03, tableSurfaceY + 0.24, -0.01, "portfolioModal"],
    ["pen", pen, 0.86, tableSurfaceY + 0.14, 0.49, "feedbackModal"],
    ["controller", controllerGroup, 1.66, controllerRestY + 0.14, 0.76, "gameModal"]
  ].map(([name, model, x, y, z, modal], shotIndex) => ({
    shotIndex,
    button: byId(name + "Target"), model, point: new THREE.Vector3(x, y, z), modal
  })).filter(target => (target.modal !== "gameModal" || profile.showGame) &&
    (target.modal !== "feedbackModal" || profile.showContact));
  const previous = byId("mobileNavLeft");
  const next = byId("mobileNavRight");
  const exitGlobe = byId("exitGlobe");
  const toggle = byId("uiVisibilityToggle");
  const nav = byId("mobileNavArrows");
  const wish = byId("goodDayArrow");
  const mobileShots = [getGlobeFocusShot(), shots.mobileFileOnly, shots.mobilePenClose, shots.controllerClose];
  const desktopShots = [shots.globeClose, shots.fileClose, shots.penClose, shots.controllerClose];
  const projected = new THREE.Vector3();
  let selected = 0;
  let transition = null;
  let drag = null;
  let last = 0;
  let elapsed = 0;
  let lost = false;
  let globeFocusActive = false;

  function resize() {
    const w = innerWidth, h = innerHeight;
    const lean = lightweight || isMobileQuery.matches;
    camera.aspect = w / h;
    camera.fov = isMobileQuery.matches ? 46 : Math.max(40, 58 / camera.aspect);
    camera.updateProjectionMatrix();
    const scale = Math.min(devicePixelRatio || 1, lean ? 1.15 : 1.6, Math.sqrt((lean ? 850000 : 2800000) / (w * h)));
    renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
    renderer.shadowMap.enabled = !lean;
    renderer.shadowMap.needsUpdate = true;
  }

  function restingPose() {
    if (globeFocusActive) return getGlobeFocusShot();
    return isMobileQuery.matches ? mobileShots[targets[selected].shotIndex] : getDeskCameraPose();
  }

  function setPose(shot) {
    camera.position.copy(shot.pos);
    lookTarget.copy(shot.look);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();
  }

  // Targets only move when the camera moves. Keep their layout out of idle frames.
  function controls() {
    const ready = running && !paused && !transition && !drag;
    const mobile = isMobileQuery.matches;
    nav.classList.toggle("active", ready && mobile && !globeFocusActive);
    previous.disabled = selected === 0;
    next.disabled = selected === targets.length - 1;
    exitGlobe.hidden = !ready || !globeFocusActive;
    wish.classList.toggle("active", ready && completed() && !globeFocusActive);
    targets.forEach(({button, point}, index) => {
      const visible = ready && !globeFocusActive && (!mobile || selected === index);
      button.classList.toggle("active", visible);
      if (!visible) return;
      projected.copy(point).project(camera);
      const x = (projected.x + 1) * innerWidth / 2;
      const y = (1 - projected.y) * innerHeight / 2;
      button.style.left = clamp(x, 80, innerWidth - 80) + "px";
      button.style.top = clamp(y, 75, innerHeight - 85) + "px";
    });
  }

  function travel(to, duration, done) {
    transition = { to, pos: camera.position.clone(), look: lookTarget.clone(),
      start: performance.now(), duration: reduced.matches ? 0 : duration, done };
    controls();
    queue();
  }

  function select(step) {
    if (paused || transition || globeFocusActive || !isMobileQuery.matches) return;
    selected = clamp(selected + step, 0, targets.length - 1);
    travel(mobileShots[targets[selected].shotIndex], 430, () => targets[selected].button.focus({ preventScroll: true }));
  }
  previous.onclick = () => select(-1);
  next.onclick = () => select(1);
  toggle.onclick = () => {
    const hidden = appRoot.classList.toggle("ui-labels-hidden");
    toggle.setAttribute("aria-pressed", String(!hidden));
    toggle.querySelector(".ui-toggle-state").textContent = hidden ? "Off" : "On";
    queue();
  };

  targets.forEach(({ button, model, modal }, index) => {
    button.onpointerenter = () => { model.userData.hovered = true; queue(); };
    button.onpointerleave = () => { model.userData.hovered = false; queue(); };
    button.onclick = () => {
      if (!running || paused || transition) return;
      if (!modal) {
        globeFocusActive = true;
        travel(getGlobeFocusShot(), 500, () => exitGlobe.focus());
      } else if (isMobileQuery.matches) {
        openModal(modal);
      } else {
        travel(desktopShots[targets[index].shotIndex], 540, () => openModal(modal));
      }
    };
  });
  function closeGlobe() {
    if (running && globeFocusActive && !paused && !transition) {
      globeFocusActive = false;
      travel(restingPose(), 450, () => targets[0].button.focus());
    }
  }
  exitGlobe.onclick = closeGlobe;
  canvas.ondblclick = closeGlobe;
  window.addEventListener("keydown", e => {
    if (!running || paused || e.defaultPrevented) return;
    if (e.key === "Escape") closeGlobe();
    if (e.key === "ArrowLeft") select(-1);
    if (e.key === "ArrowRight") select(1);
  });

  canvas.onpointerdown = e => {
    if (transition || globeFocusActive || paused || !e.isPrimary) return;
    drag = { x: e.clientX, y: e.clientY, yaw: deskView.yaw, pitch: deskView.pitch, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!drag || e.pointerId !== drag.id || isMobileQuery.matches) return;
    deskView.yaw = clamp(drag.yaw - (e.clientX - drag.x) / innerWidth * 1.55, -0.42, 0.42);
    deskView.pitch = clamp(drag.pitch + (e.clientY - drag.y) / innerHeight * 0.95, -0.06, 0.24);
    setPose(restingPose());
    controls();
    queue();
  };
  canvas.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = null;
    if (isMobileQuery.matches && Math.abs(dx) > Math.max(36, Math.abs(dy) * 1.2)) select(dx < 0 ? 1 : -1);
    controls();
  };
  canvas.onlostpointercapture = () => { drag = null; controls(); };
  canvas.onwheel = e => {
    if (isMobileQuery.matches || transition || paused || globeFocusActive) return;
    deskView.zoom = clamp(deskView.zoom + e.deltaY * .0012, -.02, .72);
    setPose(restingPose());
    controls();
    queue();
  };

  function suspend() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }

  function animate(now) {
    frame = 0;
    if (document.hidden || paused || !running || lost) return;
    const busy = !!transition || !!drag;
    const lean = lightweight || isMobileQuery.matches;
    const fps = lean ? (busy || globeFocusActive ? 30 : 12) : (busy ? 60 : 30);
    if (!reduced.matches && now - last < 1000 / fps - 1) return queue();
    const delta = reduced.matches || !last ? 0 : Math.min((now - last) / 1000, .1);
    elapsed += delta;
    last = now;
    let done;
    if (transition) {
      const { start, duration, pos, look, to } = transition;
      const t = duration ? clamp((now - start) / duration, 0, 1) : 1;
      const progress = t * t * (3 - 2 * t);
      camera.position.lerpVectors(pos, to.pos, progress);
      lookTarget.lerpVectors(look, to.look, progress);
      camera.lookAt(lookTarget);
      if (t === 1) {
        done = transition.done;
        transition = null;
        camera.updateMatrixWorld();
        controls();
      }
    }
    updateObjects(delta, elapsed, !!transition);
    renderer.render(scene, camera);
    done?.();
    // A stationary phone only needs continuous frames while the globe is visible.
    if (transition || (!reduced.matches && (!isMobileQuery.matches || selected === 0))) queue();
  }

  window.addEventListener("resize", () => {
    if (!running || lost) return;
    resize();
    transition = drag = null;
    setPose(restingPose());
    controls();
    queue();
  });
  document.addEventListener("visibilitychange", () => document.hidden ? suspend() : queue());
  canvas.addEventListener("webglcontextlost", e => {
    e.preventDefault();
    lost = true;
    if (running) home("3D paused. You can keep browsing here or try the desk again.");
  });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; });
  return {
    start() {
      if (lost) throw new Error("WebGL unavailable");
      running = true;
      paused = false;
      selected = 0;
      globeFocusActive = false;
      if (appRoot.classList.contains("ui-labels-hidden")) toggle.click();
      deskView.yaw = deskView.pitch = deskView.zoom = 0;
      resize();
      setPose(shots.intro);
      travel(restingPose(), isMobileQuery.matches ? 500 : 900);
    },
    pause(value) {
      if (!running) return;
      paused = value;
      transition = drag = null;
      if (paused) suspend();
      else {
        setPose(restingPose());
        queue();
      }
      controls();
    },
    stop() {
      running = false;
      transition = drag = null;
      suspend();
      controls();
    }
  };
}
