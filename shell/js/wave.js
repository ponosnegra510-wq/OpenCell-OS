/* OpenCell-OS — PS4-style animated background wave (original implementation)
   Warm gradient, glowing arc ribbon and drifting particles, as on the
   OpenOrbis-OS home screen. Pure canvas, no external assets. */
(function () {
  'use strict';

  const PALETTES = {
    ember: {
      bg0: '#5c2b0c', bg1: '#3d1c08', bg2: '#170a04',
      arcDark: '116,46,0', arcMid: '196,80,0',
      arcBright: '255,122,18', arcCore: '255,226,184',
      particle: '255,214,160',
    },
    blue: {
      bg0: '#1a4aa8', bg1: '#0a265f', bg2: '#03102c',
      arcDark: '14,58,150', arcMid: '40,110,220',
      arcBright: '120,195,255', arcCore: '225,245,255',
      particle: '190,220,255',
    },
    violet: {
      bg0: '#45206e', bg1: '#241040', bg2: '#0c0518',
      arcDark: '78,32,130', arcMid: '140,70,220',
      arcBright: '196,130,255', arcCore: '242,226,255',
      particle: '224,200,255',
    },
    green: {
      bg0: '#124a2c', bg1: '#0a2a1a', bg2: '#03100a',
      arcDark: '18,86,52', arcMid: '40,150,88',
      arcBright: '110,235,150', arcCore: '226,255,236',
      particle: '200,255,215',
    },
    midnight: {
      bg0: '#16203a', bg1: '#0a1120', bg2: '#02040a',
      arcDark: '24,40,74', arcMid: '52,86,140',
      arcBright: '120,170,235', arcCore: '225,238,255',
      particle: '200,216,245',
    },
  };

  const TAU = Math.PI * 2;

  function createWave(canvas, opts) {
    opts = opts || {};
    const ctx = canvas.getContext('2d', { alpha: false });
    let theme = PALETTES[opts.theme] ? opts.theme : 'ember';
    let w = 0;
    let h = 0;
    let dpr = 1;
    let t = 0;
    let raf = 0;
    let running = false;
    let last = 0;
    let intensity = opts.intensity == null ? 1 : opts.intensity;
    let particles = [];

    function pal() {
      return PALETTES[theme] || PALETTES.ember;
    }

    function spawnParticles() {
      const count = Math.max(36, Math.min(110, Math.round((w * h) / 22000)));
      particles = [];
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 0.6 + Math.random() * 1.9,
          a: 0.06 + Math.random() * 0.32,
          vx: -4 - Math.random() * 10,
          vy: -3 - Math.random() * 9,
          tw: Math.random() * TAU,
          tws: 0.4 + Math.random() * 1.4,
        });
      }
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      spawnParticles();
    }

    function arc(lw, col, alpha, dy, blur) {
      ctx.beginPath();
      ctx.moveTo(-0.2 * w, h * 0.96 + dy);
      ctx.quadraticCurveTo(w * 0.52, -h * 0.24 + dy, w * 1.2, h * 0.52 + dy);
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(' + col + ',' + alpha + ')';
      if (blur) {
        ctx.shadowColor = 'rgba(' + pal().arcBright + ',0.5)';
        ctx.shadowBlur = blur;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    function drawParticles(c, dt) {
      ctx.save();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx * dt * intensity;
        p.y += p.vy * dt * intensity;
        p.tw += p.tws * dt;
        if (p.x < -12) p.x = w + 12;
        if (p.y < -12) p.y = h + 12;
        const twinkle = 0.65 + 0.35 * Math.sin(p.tw);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.fillStyle = 'rgba(' + c.particle + ',' + (p.a * twinkle) + ')';
        ctx.fill();
      }
      ctx.restore();
    }

    function draw(now) {
      if (!running) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      t += dt;
      const c = pal();

      // Base radial gradient
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.46, 0, w * 0.5, h * 0.46, Math.max(w, h) * 0.9);
      bg.addColorStop(0, c.bg0);
      bg.addColorStop(0.55, c.bg1);
      bg.addColorStop(1, c.bg2);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Vignette
      const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.22, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      // Glowing arc ribbon
      const s = Math.max(0.55, Math.min(w / 1440, h / 810));
      const breathe = 1 + Math.sin(t * 0.35) * 0.04;
      ctx.globalAlpha = 0.95;
      arc(150 * s * breathe, c.arcDark, 0.5, 10 * s, 70 * s);
      arc(84 * s * breathe, c.arcMid, 0.85, 0, 46 * s);
      arc(38 * s * breathe, c.arcBright, 0.92, -5 * s, 34 * s);
      arc(9 * s * breathe, c.arcCore, 0.95, -8 * s, 20 * s);
      ctx.globalAlpha = 1;

      drawParticles(c, dt);

      raf = requestAnimationFrame(draw);
    }

    function start() {
      if (running) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(draw);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    }

    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (running) {
        last = 0;
        raf = requestAnimationFrame(draw);
      }
    });

    return {
      start: start,
      stop: stop,
      resize: resize,
      setTheme: function (name) {
        if (PALETTES[name]) theme = name;
      },
      setIntensity: function (v) {
        intensity = Math.max(0, Math.min(2, v));
      },
    };
  }

  window.createWave = createWave;
  window.WAVE_THEMES = Object.keys(PALETTES);
})();
