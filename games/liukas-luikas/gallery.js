// Kenttägalleria: pelaajien lähettämät ja taulukossa hyväksytyt radat (docs/tulostaulu.md).
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const COLORS = { grass: '#2f6b35', desert: '#c79a5b', snow: '#dfe8f0', asphalt: '#55555f', gravel: '#8a6a48' };

  // Pikkukuva ilman radan raskasta laskentaa.
  function thumbnail(def) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 144 });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = COLORS[def.ground]; ctx.fillRect(0, 0, 256, 144);
    ctx.scale(0.2, 0.2);
    const { pts } = LL.sampleLine(def.line, false);
    for (const [color, width] of [['#f4f2ea', def.width + 12], [COLORS[def.road], def.width]]) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round';
      ctx.beginPath(); pts.forEach((p) => ctx.lineTo(p.x, p.y)); ctx.closePath(); ctx.stroke();
    }
    const s = pts[0], half = def.width / 2;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(s.x + s.ty * half, s.y - s.tx * half); ctx.lineTo(s.x - s.ty * half, s.y + s.tx * half); ctx.stroke();
    return canvas;
  }

  // play(def): aja rata
  LL.createGallery = function (online, play) {
    const panel = document.getElementById('gallery');
    const list = panel.querySelector('.list'), status = panel.querySelector('.message');

    async function load() {
      status.textContent = 'Haetaan ratoja…';
      try {
        const defs = LL.galleryTracks(await online.gallery());
        list.replaceChildren(...defs.map((def) => {
          const button = document.createElement('button');
          const name = document.createElement('strong'), author = document.createElement('small');
          name.textContent = def.name;
          author.textContent = def.author ? `tekijä ${def.author}` : '';
          button.append(thumbnail(def), name, author);
          button.addEventListener('click', () => { toggle(); play(def); });
          return button;
        }));
        status.textContent = defs.length ? 'Valitse rata, niin pääset ajamaan.' : 'Galleriassa ei ole vielä ratoja. Tee ensimmäinen rataeditorilla!';
      } catch (e) { status.textContent = 'Galleriaan ei saatu yhteyttä.'; }
    }
    function toggle() {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) load();
      return !panel.hidden;
    }
    panel.querySelector('.close').addEventListener('click', (e) => { e.target.blur(); toggle(); });
    return { toggle };
  };
})(globalThis);
