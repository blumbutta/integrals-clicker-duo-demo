(() => {
  const button = document.getElementById('winter');
  const field = document.querySelector('.snowfield');
  const preference = 'integrals.widget.snowfall';
  let previousTheme;

  // Paint once, then let the compositor move three seamless sheets at different speeds.
  function layer(height) {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = height * 2;
    field.append(canvas);
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    return ctx;
  }

  function landscape() {
    const ctx = layer(360);
    const glow = ctx.createRadialGradient(225, 209, 12, 225, 209, 224);
    glow.addColorStop(0, '#9eddfaa0');
    glow.addColorStop(.55, '#79dec645');
    glow.addColorStop(1, '#66dfff00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 480, 360);

    function fir(x, y, height, color, frost) {
      ctx.fillStyle = color;
      ctx.fillRect(x - height * .012, y - height, height * .024, height);
      for (let n = 0; n < 10; n++) {
        const half = height * (.037 + n * .016);
        const top = y - height * (1 - n * .081);
        for (const side of [-1, 1]) {
          const tip = x + side * half * (.8 + Math.random() * .35);
          const base = top + height * (.13 + Math.random() * .033);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(x, top);
          ctx.quadraticCurveTo(x + (tip - x) * .45, base - height * .023, tip, base);
          ctx.lineTo(x, base - height * .022);
          ctx.fill();
          ctx.strokeStyle = frost;
          ctx.lineWidth = Math.max(.45, height * .013);
          ctx.beginPath();
          ctx.moveTo(x + (tip - x) * .38, top + height * .082);
          ctx.lineTo(tip, base);
          ctx.stroke();
        }
      }
    }

    // The trees frame the control on either side of the valley.
    const ridges = [
      {level: 244, color: '#426989', snow: '#b3dfec7d', height: 34},
      {level: 278, color: '#214967', snow: '#a0cee2a1', height: 55},
      {level: 317, color: '#11344e', snow: '#91bdd6ca', height: 95},
      {level: 365, color: '#092239', snow: '#b4d5eccc', height: 140},
    ];
    for (const ridge of ridges) {
      const edge = x => Math.abs(x - 240) / 240;
      const ground = x => ridge.level - 58 * edge(x) ** 2 + 5 * Math.sin(x / 26 + ridge.level);
      ctx.fillStyle = ridge.color;
      ctx.beginPath();
      ctx.moveTo(0, 360);
      for (let x = 0; x <= 480; x += 2) ctx.lineTo(x, ground(x));
      ctx.lineTo(480, 360);
      ctx.fill();
      for (let x = 0; x < 495; x += ridge.height * (.07 + Math.random() * .14)) {
        const height = ridge.height * (.45 + Math.random() * .62) * (.44 + .65 * edge(x));
        fir(x, ground(x) + 4, height, ridge.color, ridge.snow);
      }
    }
  }

  function flurry(count, radius, seconds, sway) {
    const ctx = layer(720);
    const sheet = ctx.canvas;
    sheet.className = 'flurry';
    sheet.style.setProperty('--fall', seconds + 's');
    sheet.style.setProperty('--breeze', sway + 's');
    for (let i = 0; i < count; i++) {
      const x = Math.random() * 480;
      const y = Math.random() * 360;
      const size = radius * (.42 + Math.random() * .58);
      ctx.fillStyle = 'white';
      ctx.shadowColor = '#dbf6ff';
      ctx.shadowBlur = size * 2;
      ctx.globalAlpha = .38 + .58 * Math.random();
      for (const offset of [-360, 0, 360, 720]) {
        ctx.beginPath();
        ctx.arc(x, y + offset, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function setWinter(active) {
    if (active && !field.childElementCount) {
      landscape();
      flurry(120, 1.15, 17, 7);
      flurry(68, 2.1, 11, 4.7);
      flurry(23, 3.4, 7.5, 3.2);
    }
    field.hidden = !active;
    button.setAttribute('aria-pressed', String(active));
    button.title = active ? 'Выключить снегопад' : 'Включить снегопад';
  }

  function choose(active) {
    setWinter(active);
    try { localStorage.setItem(preference, active ? 'on' : 'off'); } catch {}
  }

  let enabled = true;
  try { enabled = localStorage.getItem(preference) !== 'off'; } catch {}
  setWinter(enabled);
  button.addEventListener('click', () => choose(field.hidden));
  window.addEventListener('duoappearancechange', () => {
    const theme = window.Appearance.selection().themes;
    if (previousTheme && previousTheme !== theme && !field.hidden) choose(false);
    previousTheme = theme;
  });
})();
