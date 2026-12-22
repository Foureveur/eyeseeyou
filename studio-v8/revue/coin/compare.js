
  const el = id => document.getElementById(id);
  const pose = el('pose'), versions = el('versions'), slider = el('slider');
  const names = { v8: 'V8', limbe: 'Limbe seul', affine: 'V8 affinée' };
  const percent = n => Number(n.toFixed(1)).toLocaleString('fr-FR') + ' %';
  let request = 0;

  function showCut(value) {
    slider.value = value;
    const left = Number(slider.value);
    const [a, b] = versions.value.split(',');
    slider.parentElement.style.setProperty('--cut', left + '%');
    slider.setAttribute('aria-valuetext', names[a] + ' ' + percent(left) + ', ' + names[b] + ' ' + percent(100 - left));
    el('before').setAttribute('aria-pressed', left === 100);
    el('after').setAttribute('aria-pressed', left === 0);
    el('split').setAttribute('aria-pressed', left > 0 && left < 100);
    el('marker').hidden = left === 0 || left === 100;
    const mode = left === 100 ? names[a] : left === 0 ? names[b] : names[a] + ' à gauche, ' + names[b] + ' à droite';
    const summary = pose.selectedOptions[0].text + ' · ' + mode;
    if (el('active').textContent !== summary) el('active').textContent = summary;
  }

  async function loadPair() {
    const id = ++request;
    const pair = versions.value.split(',');
    const view = pose.selectedOptions[0].text;
    const notice = el('notice');
    el('before').querySelector('span').textContent = names[pair[0]];
    el('after').querySelector('span').textContent = names[pair[1]];
    showCut(slider.value);
    notice.textContent = 'Chargement…';
    notice.hidden = false;
    el('images').replaceChildren();
    try {
      const images = await Promise.all(pair.map(async version => {
        const img = new Image();
        const path = version + '/' + pose.value + '.png';
        img.alt = names[version] + ' · ' + view;
        img.src = path;
        try { await img.decode() }
        catch { throw new Error('Image indisponible · ' + path) }
        return img;
      }));
      if (id !== request) return;
      const [a, b] = images;
      if (a.naturalWidth !== b.naturalWidth || a.naturalHeight !== b.naturalHeight) {
        throw new Error('Les dimensions des deux rendus diffèrent.');
      }
      slider.parentElement.style.aspectRatio = a.naturalWidth + ' / ' + a.naturalHeight;
      el('images').replaceChildren(...images);
      notice.hidden = true;
    } catch (error) {
      if (id === request) notice.textContent = error.message;
    }
  }

  function stepView(delta) {
    pose.selectedIndex = (pose.selectedIndex + delta + pose.length) % pose.length;
    loadPair();
  }
  function toggle() { showCut(Number(slider.value) === 100 ? 0 : 100) }

  versions.onchange = pose.onchange = loadPair;
  el('prev').onclick = () => stepView(-1);
  el('next').onclick = () => stepView(1);
  slider.oninput = () => showCut(slider.value);
  el('before').onclick = () => showCut(100);
  el('after').onclick = () => showCut(0);
  el('split').onclick = () => showCut(50);
  el('swap').onclick = toggle;
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.defaultPrevented) return;
    const space = event.code === 'Space' && (event.target === slider || event.target === document.body);
    if (space || event.key.toLowerCase() === 'b') {
      event.preventDefault();
      if (!event.repeat) toggle();
    }
  });
  const params = new URLSearchParams(location.search);
  for (const [select, key] of [[pose, 'vue'], [versions, 'comparaison']]) {
    const value = params.get(key);
    if ([...select.options].some(o => o.value === value)) select.value = value;
  }
  loadPair();
