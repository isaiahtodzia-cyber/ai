(() => {
  const $ = (id) => document.getElementById(id);
  const state = { mode: 'item', item: null, stream: null, roomStream: null, roomCaptures: [], furniture: [{ name: 'Desk', width: 4, depth: 2, height: 2.5 }], scene: null, recognition: null };
  const money = (value) => Number.isFinite(Number(value)) ? `$${Number(value).toFixed(2)}` : '—';
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  class SimpleOrbitControls {
    constructor(camera, domElement) {
      this.camera = camera; this.domElement = domElement; this.target = new THREE.Vector3();
      this.enableDamping = true; this.minDistance = 4; this.maxDistance = 45;
      this.theta = .78; this.phi = 1.05; this.radius = 18; this.dragging = false; this.lastX = 0; this.lastY = 0;
      domElement.addEventListener('pointerdown', (e) => { this.dragging = true; this.lastX = e.clientX; this.lastY = e.clientY; domElement.setPointerCapture?.(e.pointerId); });
      domElement.addEventListener('pointermove', (e) => { if (!this.dragging) return; this.theta -= (e.clientX - this.lastX) * .008; this.phi = clamp(this.phi + (e.clientY - this.lastY) * .008, .22, 2.75); this.lastX = e.clientX; this.lastY = e.clientY; });
      domElement.addEventListener('pointerup', () => { this.dragging = false; });
      domElement.addEventListener('pointercancel', () => { this.dragging = false; });
      domElement.addEventListener('wheel', (e) => { e.preventDefault(); this.radius = clamp(this.radius + e.deltaY * .02, this.minDistance, this.maxDistance); }, { passive: false });
    }
    update() { const s = Math.sin(this.phi); this.camera.position.set(this.target.x + this.radius * s * Math.sin(this.theta), this.target.y + this.radius * Math.cos(this.phi), this.target.z + this.radius * s * Math.cos(this.theta)); this.camera.lookAt(this.target); }
  }

  const catalog = [
    { keys: ['switch', 'nintendo'], title: 'Nintendo Switch OLED', category: 'Video games', confidence: 94, low: 190, median: 248, high: 315, count: 126 },
    { keys: ['iphone', 'apple phone'], title: 'Apple iPhone (used)', category: 'Cell phones', confidence: 91, low: 180, median: 329, high: 610, count: 214 },
    { keys: ['airpod', 'earbud'], title: 'Apple AirPods Pro', category: 'Headphones', confidence: 88, low: 72, median: 124, high: 185, count: 87 },
    { keys: ['pokemon', 'card'], title: 'Pokémon trading card lot', category: 'Collectibles', confidence: 82, low: 22, median: 58, high: 165, count: 64 },
    { keys: ['lego'], title: 'LEGO set', category: 'Toys & hobbies', confidence: 84, low: 35, median: 88, high: 220, count: 103 },
    { keys: ['camera'], title: 'Digital camera', category: 'Cameras & photo', confidence: 80, low: 45, median: 140, high: 420, count: 78 },
    { keys: ['sneaker', 'shoe', 'jordan'], title: 'Collectible sneakers', category: 'Shoes', confidence: 79, low: 55, median: 145, high: 390, count: 96 },
    { keys: ['watch'], title: 'Wristwatch', category: 'Watches', confidence: 76, low: 25, median: 110, high: 550, count: 59 },
  ];

  function lookupItem(description = '') {
    const text = description.toLowerCase();
    return catalog.find((x) => x.keys.some((key) => text.includes(key))) || { title: description.trim() || 'Unidentified item', category: 'General merchandise', confidence: description.trim() ? 61 : 0, low: 20, median: 55, high: 120, count: 18 };
  }

  function setCameraStatus(text, active = false) {
    $('cameraStatus').innerHTML = `<i></i> ${text}`;
    $('cameraStatus').classList.toggle('active', active);
  }

  async function startCamera(video, type) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      video.srcObject = stream;
      await video.play();
      if (type === 'item') { state.stream = stream; $('captureItem').disabled = false; $('cameraMessage').style.display = 'none'; setCameraStatus('live', true); }
      else { state.roomStream = stream; $('captureRoomView').disabled = false; $('roomCameraMessage').style.display = 'none'; }
    } catch (error) {
      const msg = error.name === 'NotAllowedError' ? 'Camera permission was declined.' : 'Camera is unavailable in this browser.';
      if (type === 'item') $('cameraMessage').textContent = msg; else $('roomCameraMessage').textContent = msg;
    }
  }

  function showPreview(dataUrl) {
    $('itemPreview').src = dataUrl; $('itemPreview').style.display = 'block'; $('previewPlaceholder').style.display = 'none';
  }

  function setItem(item, source = 'demo estimate') {
    state.item = item;
    $('confidenceBadge').textContent = item.confidence ? `${item.confidence}% match` : 'waiting';
    $('identificationResult').innerHTML = `<strong>${item.title}</strong><span>${item.category} · ${item.confidence ? `${item.confidence}% visual match` : 'add a description to identify'}</span>`; $('chatgptLink').href = `https://chatgpt.com/?q=${encodeURIComponent(`Help me evaluate this resale item: ${item.title}. Category: ${item.category}. Give me a concise checklist for condition, authenticity, and listing price.`)}`;
    $('soldLow').textContent = money(item.low); $('soldMedian').textContent = money(item.median); $('soldHigh').textContent = money(item.high); $('soldCount').textContent = item.count ? `${item.count} recent sold comps` : 'directional range';
    $('marketSource').textContent = source;
    $('saleInput').value = item.median || 0;
    $('ebayLink').href = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(item.title)}&LH_Sold=1&LH_Complete=1`;
    calculateProfit();
    refreshLiveSold(item.title);
  }

  async function refreshLiveSold(query) {
    try {
      const response = await fetch(`/api/ebay/sold?q=${encodeURIComponent(query)}`);
      if (!response.ok) return;
      const live = await response.json();
      if (!live || !Number.isFinite(Number(live.median))) return;
      $('soldLow').textContent = money(live.low); $('soldMedian').textContent = money(live.median); $('soldHigh').textContent = money(live.high); $('soldCount').textContent = `${live.count} recent sold comps`; $('marketSource').textContent = live.source || 'live eBay estimate'; $('saleInput').value = Number(live.median).toFixed(2); calculateProfit();
    } catch (_) { /* static/demo mode intentionally falls back to local estimates */ }
  }

  function identifyFromDescription() {
    const description = $('itemDescription').value.trim();
    if (!description) { $('voiceStatus').textContent = 'Type an item description or capture a photo first.'; return; }
    setItem(lookupItem(description));
  }

  function captureItem() {
    const video = $('cameraVideo'); const canvas = $('captureCanvas');
    if (!video.videoWidth) return;
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d'); ctx.translate(canvas.width, 0); ctx.scale(-1, 1); ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', .84); showPreview(data);
    if (!$('itemDescription').value.trim()) $('itemDescription').value = 'Camera item';
    identifyFromDescription(); $('identificationResult').insertAdjacentHTML('afterbegin', '<span class="scan-tag">Captured locally</span>');
  }

  function processImage(file) {
    if (!file) return; const reader = new FileReader(); reader.onload = () => { showPreview(reader.result); if (!$('itemDescription').value.trim()) $('itemDescription').value = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' '); identifyFromDescription(); }; reader.readAsDataURL(file);
  }

  function calculateProfit() {
    const cost = Number($('costInput').value) || 0, sale = Number($('saleInput').value) || 0, shipping = Number($('shippingInput').value) || 0, feeRate = (Number($('feeInput').value) || 0) / 100;
    const fees = sale * feeRate; const net = sale - fees; const profit = net - shipping - cost; const roi = cost > 0 ? (profit / cost) * 100 : 0;
    $('profitValue').textContent = money(profit); $('profitValue').style.color = profit >= 0 ? 'var(--green)' : 'var(--danger)'; $('roiValue').textContent = `${roi.toFixed(0)}%`; $('netValue').textContent = money(net);
  }

  function switchMode(mode) {
    state.mode = mode; document.querySelectorAll('.mode-tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.mode === mode)); $('itemMode').classList.toggle('active', mode === 'item'); $('roomMode').classList.toggle('active', mode === 'room');
  }

  function addFurnitureRow(data = { name: 'Chair', width: 2, depth: 2, height: 3 }) { state.furniture.push(data); renderFurniture(); }
  function renderFurniture() { $('furnitureRows').innerHTML = state.furniture.map((f, i) => `<div class="furniture-row" data-index="${i}"><input data-key="name" value="${f.name}" aria-label="Furniture name"><input data-key="width" type="number" step="0.5" value="${f.width}" aria-label="Furniture width"><input data-key="depth" type="number" step="0.5" value="${f.depth}" aria-label="Furniture depth"><input data-key="height" type="number" step="0.5" value="${f.height}" aria-label="Furniture height"><button class="remove-furniture" data-remove="${i}" aria-label="Remove furniture">×</button></div>`).join(''); }
  function readFurniture() { document.querySelectorAll('.furniture-row').forEach((row) => { const i = Number(row.dataset.index); row.querySelectorAll('input').forEach((input) => { state.furniture[i][input.dataset.key] = input.dataset.key === 'name' ? input.value : Number(input.value) || 0; }); }); }

  function captureRoomView() { const video = $('roomVideo'), canvas = $('roomCanvasCapture'); if (!video.videoWidth) return; canvas.width = video.videoWidth; canvas.height = video.videoHeight; canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height); addRoomCapture(canvas.toDataURL('image/jpeg', .78)); }
  function addRoomCapture(dataUrl) { state.roomCaptures.push(dataUrl); $('captureCount').textContent = `${state.roomCaptures.length} view${state.roomCaptures.length === 1 ? '' : 's'}`; $('captureStrip').innerHTML = state.roomCaptures.map((src, i) => `<img class="capture-thumb" src="${src}" alt="Room capture ${i + 1}">`).join(''); }

  function initRoomScene() {
    if (state.scene) { state.scene.renderer.dispose(); $('roomCanvas').replaceWith($('roomCanvas').cloneNode(false)); }
    const canvas = $('roomCanvas'), viewer = $('roomViewer');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(viewer.clientWidth, viewer.clientHeight, false); renderer.shadowMap.enabled = true;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x09121f); scene.fog = new THREE.Fog(0x09121f, 35, 70);
    const camera = new THREE.PerspectiveCamera(45, viewer.clientWidth / viewer.clientHeight, .1, 200); camera.position.set(10, 8, 12);
    const controls = new SimpleOrbitControls(camera, renderer.domElement); controls.target.set(0, 2.5, 0); controls.radius = 18;
    scene.add(new THREE.HemisphereLight(0x9edbff, 0x17233a, 2.2)); const light = new THREE.DirectionalLight(0xffffff, 2.1); light.position.set(4, 10, 5); light.castShadow = true; scene.add(light);
    const group = new THREE.Group(); scene.add(group); state.scene = { renderer, scene, camera, controls, group };
    const tick = () => { if (!state.scene || state.scene.renderer !== renderer) return; if (controls) controls.update(); renderer.render(scene, camera); requestAnimationFrame(tick); }; tick();
    window.addEventListener('resize', () => { if (!state.scene || state.scene.renderer !== renderer) return; renderer.setSize(viewer.clientWidth, viewer.clientHeight, false); camera.aspect = viewer.clientWidth / viewer.clientHeight; camera.updateProjectionMatrix(); });
    return group;
  }

  function buildRoom() { readFurniture(); const width = Number($('roomWidth').value) || 12, depth = Number($('roomDepth').value) || 14, height = Number($('roomHeight').value) || 8; const group = initRoomScene();
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1c3551, roughness: .84, metalness: .05 }); const wallMat = new THREE.MeshStandardMaterial({ color: 0x243956, roughness: .9, side: THREE.DoubleSide }); const trimMat = new THREE.MeshStandardMaterial({ color: 0x58dff5, emissive: 0x0c3d4a, emissiveIntensity: .7 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(width, .12, depth), floorMat); floor.position.y = 0; floor.receiveShadow = true; group.add(floor);
    const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, .12), wallMat); back.position.set(0, height / 2, -depth / 2); group.add(back); const left = new THREE.Mesh(new THREE.BoxGeometry(.12, height, depth), wallMat); left.position.set(-width / 2, height / 2, 0); group.add(left);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(width, .08, depth), new THREE.MeshStandardMaterial({ color: 0x152338, transparent: true, opacity: .55, side: THREE.DoubleSide })); ceiling.position.y = height; group.add(ceiling);
    const grid = new THREE.GridHelper(Math.max(width, depth), Math.round(Math.max(width, depth) * 2), 0x4a7894, 0x1d3855); grid.position.y = .08; group.add(grid);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth)), new THREE.LineBasicMaterial({ color: 0x58e6ff, transparent: true, opacity: .35 })); edge.position.y = height / 2; group.add(edge);
    state.furniture.forEach((f, i) => { const w = Math.max(.4, Number(f.width) || 2), d = Math.max(.4, Number(f.depth) || 2), h = Math.max(.3, Number(f.height) || 2); const mat = new THREE.MeshStandardMaterial({ color: [0x806dff, 0xffa96b, 0x69e6b1, 0x5edaf5][i % 4], roughness: .72 }); const obj = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); obj.position.set(-width / 2 + 1 + (i * 1.8) % Math.max(2, width - 2), h / 2, -depth / 2 + 1 + (i % 3) * 2.2); obj.castShadow = true; obj.receiveShadow = true; group.add(obj); });
    $('viewerPlaceholder').style.display = 'none'; $('exportRoom').disabled = false; $('roomStatus').textContent = `${state.roomCaptures.length || 'No'} captures · ${state.furniture.length} furniture blocks · ${width} × ${depth} × ${height} ft`; }

  function exportRoom() { readFurniture(); const payload = { app: 'Astra Lens', version: 1, createdAt: new Date().toISOString(), dimensions: { width: Number($('roomWidth').value), depth: Number($('roomDepth').value), height: Number($('roomHeight').value) }, captures: state.roomCaptures.length, furniture: state.furniture }; const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'astra-room.json'; a.click(); URL.revokeObjectURL(a.href); }

  function startVoice() { const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SpeechRecognition) { $('voiceStatus').textContent = 'Voice commands need Safari speech recognition or Chrome on iPhone.'; return; } if (state.recognition) { state.recognition.stop(); return; } const recognition = new SpeechRecognition(); state.recognition = recognition; recognition.lang = 'en-US'; recognition.interimResults = false; recognition.maxAlternatives = 1; $('voiceButton').classList.add('listening'); $('voiceStatus').textContent = 'Listening…'; recognition.onresult = (event) => { const text = event.results[0][0].transcript; $('voiceStatus').textContent = `Heard “${text}”`; handleVoice(text); }; recognition.onerror = () => { $('voiceStatus').textContent = 'I could not hear that. Try again.'; }; recognition.onend = () => { state.recognition = null; $('voiceButton').classList.remove('listening'); }; recognition.start(); }
  function handleVoice(text) { const lower = text.toLowerCase(); const amount = lower.match(/(?:cost|bought|paid|sale|sell|shipping)\s*(?:is|at|of)?\s*\$?([0-9]+(?:\.[0-9]+)?)/); if (lower.includes('room')) { switchMode('room'); return; } if (lower.includes('scan') || lower.includes('identify')) { if (state.mode !== 'item') switchMode('item'); identifyFromDescription(); return; } if (lower.includes('cost') || lower.includes('paid') || lower.includes('bought')) { if (amount) $('costInput').value = amount[1]; calculateProfit(); return; } if (lower.includes('sell') || lower.includes('sale')) { if (amount) $('saleInput').value = amount[1]; calculateProfit(); return; } if (lower.includes('shipping') && amount) { $('shippingInput').value = amount[1]; calculateProfit(); return; } if (lower.includes('camera')) { startCamera($('cameraVideo'), 'item'); return; } $('voiceStatus').textContent += ' · Try “set cost 25” or “open room scan”.'; }

  document.querySelectorAll('.mode-tab').forEach((tab) => tab.addEventListener('click', () => switchMode(tab.dataset.mode)));
  $('startCamera').addEventListener('click', () => startCamera($('cameraVideo'), 'item')); $('captureItem').addEventListener('click', captureItem); $('photoInput').addEventListener('change', (e) => processImage(e.target.files[0])); $('identifyButton').addEventListener('click', identifyFromDescription); $('itemDescription').addEventListener('keydown', (e) => { if (e.key === 'Enter') identifyFromDescription(); }); $('voiceButton').addEventListener('click', startVoice);
  ['costInput', 'saleInput', 'shippingInput', 'feeInput'].forEach((id) => $(id).addEventListener('input', calculateProfit));
  $('startRoomCamera').addEventListener('click', () => startCamera($('roomVideo'), 'room')); $('captureRoomView').addEventListener('click', captureRoomView); $('roomPhotoInput').addEventListener('change', (e) => Array.from(e.target.files).forEach(addRoomCapture)); $('addFurniture').addEventListener('click', () => addFurnitureRow()); $('furnitureRows').addEventListener('click', (e) => { if (e.target.dataset.remove !== undefined) { state.furniture.splice(Number(e.target.dataset.remove), 1); renderFurniture(); } }); $('generateRoom').addEventListener('click', buildRoom); $('exportRoom').addEventListener('click', exportRoom);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.deferredInstall = e; $('installButton').hidden = false; }); $('installButton').addEventListener('click', async () => { if (window.deferredInstall) { window.deferredInstall.prompt(); window.deferredInstall = null; } });
  renderFurniture(); calculateProfit();
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
