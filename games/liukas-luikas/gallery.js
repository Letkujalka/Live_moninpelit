// Kenttägalleria: pelaajien lähettämät ja taulukossa hyväksytyt radat (docs/tulostaulu.md).
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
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
          button.append(LL.trackThumbnail(def), name, author);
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
