// ============================================================
// Envelope 3D — amplop kertas realistis, buka halus berbasis waktu.
// Modul ini di-impor dinamis HANYA setelah tamu klik "Buka Undangan",
// jadi three.js tidak pernah masuk initial bundle.
//
// Prinsip:
// - Amplop di-mount sebagai preview idle (melayang + parallax pointer), lalu
//   open() memicu animasi buka.
// - Semua animasi berbasis waktu (bukan spring per-frame) => sama halusnya
//   di 60Hz / 120Hz / 144Hz.
// - Kartu undangan tersimpan di dalam badan amplop lalu naik keluar dari
//   balik sisi depan (tanpa scale pop / tanpa melayang ke depan).
// - Seal lilin menempel di ujung flap, ikut terbuka bersama flap.
// - prefers-reduced-motion => pose terbuka statis, resolve langsung.
// ============================================================

import * as THREE from 'three';

export interface EnvelopeOptions {
	/** prefers-reduced-motion: tanpa idle/animasi, pose terbuka statis. */
	reducedMotion?: boolean;
}

export interface EnvelopeHandle {
	/** Mulai animasi buka; resolve setelah animasi selesai dan canvas memudar. */
	open(): Promise<void>;
}

const CREAM = 0xfbf7ee;
const PAPER = 0xf5eddf;
const GOLD = 0xb08a3e;

// ---------- Tekstur prosedural (tanpa file aset eksternal) ----------

function makeCanvas(w: number, h: number) {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return c;
}

function canvasTexture(c: HTMLCanvasElement, srgb = true) {
	const t = new THREE.CanvasTexture(c);
	if (srgb) t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 4;
	return t;
}

function paperBase(ctx: CanvasRenderingContext2D, w: number, h: number, base: string) {
	ctx.fillStyle = base;
	ctx.fillRect(0, 0, w, h);
	// serat/grain kertas halus
	for (let i = 0; i < 1400; i++) {
		const a = Math.random() * 0.045;
		ctx.fillStyle = Math.random() > 0.5 ? `rgba(120,96,60,${a})` : `rgba(255,255,255,${a})`;
		ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 2 + 0.5, Math.random() * 1.5 + 0.5);
	}
}

function makeBumpTexture() {
	const S = 128;
	const c = makeCanvas(S, S);
	const ctx = c.getContext('2d')!;
	ctx.fillStyle = '#808080';
	ctx.fillRect(0, 0, S, S);
	for (let i = 0; i < 3000; i++) {
		const g = (110 + Math.random() * 40) | 0;
		ctx.fillStyle = `rgb(${g},${g},${g})`;
		ctx.fillRect(Math.random() * S, Math.random() * S, 1.2, 1.2);
	}
	const t = canvasTexture(c, false);
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.repeat.set(2, 2);
	return t;
}

function makeEnvelopeFrontTexture() {
	const W = 768;
	const H = 512;
	const c = makeCanvas(W, H);
	const ctx = c.getContext('2d')!;
	paperBase(ctx, W, H, '#f8f2e6');

	// Gradasi lembut: kertas sedikit lebih gelap ke tepi bawah
	const grad = ctx.createLinearGradient(0, 0, 0, H);
	grad.addColorStop(0, 'rgba(255,252,244,0.35)');
	grad.addColorStop(0.55, 'rgba(255,252,244,0)');
	grad.addColorStop(1, 'rgba(96,74,42,0.16)');
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, W, H);

	// Lipatan pocket amplop (V dari sudut bawah ke tengah)
	ctx.strokeStyle = 'rgba(120,94,56,0.22)';
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(0, H);
	ctx.lineTo(W / 2, 246);
	ctx.lineTo(W, H);
	ctx.stroke();
	ctx.strokeStyle = 'rgba(255,255,255,0.45)';
	ctx.lineWidth = 1;
	ctx.beginPath();
	ctx.moveTo(0, H - 3);
	ctx.lineTo(W / 2, 243);
	ctx.lineTo(W, H - 3);
	ctx.stroke();

	// bingkai emas tipis
	ctx.strokeStyle = 'rgba(168,126,52,0.85)';
	ctx.lineWidth = 4;
	ctx.strokeRect(22, 22, W - 44, H - 44);
	ctx.strokeStyle = 'rgba(168,126,52,0.45)';
	ctx.lineWidth = 1.5;
	ctx.strokeRect(34, 34, W - 68, H - 68);

	// Nama tercetak di badan amplop (di bawah area flap)
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillStyle = '#9a712c';
	ctx.font = '600 62px "Cormorant Garamond", Georgia, serif';
	ctx.fillText('Aldi  &  Sari', W / 2, 372);

	// ornamen garis + diamond
	ctx.strokeStyle = 'rgba(168,126,52,0.65)';
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(W / 2 - 78, 414);
	ctx.lineTo(W / 2 - 13, 414);
	ctx.moveTo(W / 2 + 13, 414);
	ctx.lineTo(W / 2 + 78, 414);
	ctx.stroke();
	ctx.save();
	ctx.translate(W / 2, 414);
	ctx.rotate(Math.PI / 4);
	ctx.fillStyle = 'rgba(168,126,52,0.85)';
	ctx.fillRect(-4.5, -4.5, 9, 9);
	ctx.restore();

	ctx.fillStyle = 'rgba(92,70,38,0.82)';
	ctx.font = '600 22px "Plus Jakarta Sans", Arial, sans-serif';
	ctx.fillText('1 3  ·  0 2  ·  2 0 2 7', W / 2, 450);

	return canvasTexture(c);
}

function makeCardTexture() {
	const W = 768;
	const H = 522;
	const c = makeCanvas(W, H);
	const ctx = c.getContext('2d')!;
	paperBase(ctx, W, H, '#fffdf7');

	const grad = ctx.createLinearGradient(0, 0, 0, H);
	grad.addColorStop(0, 'rgba(255,255,255,0.5)');
	grad.addColorStop(0.6, 'rgba(255,255,255,0)');
	grad.addColorStop(1, 'rgba(110,86,48,0.12)');
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, W, H);

	ctx.strokeStyle = 'rgba(168,126,52,0.85)';
	ctx.lineWidth = 4;
	ctx.strokeRect(20, 20, W - 40, H - 40);
	ctx.strokeStyle = 'rgba(168,126,52,0.45)';
	ctx.lineWidth = 1.5;
	ctx.strokeRect(34, 34, W - 68, H - 68);

	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillStyle = 'rgba(92,70,38,0.85)';
	ctx.font = '600 22px "Plus Jakarta Sans", Arial, sans-serif';
	ctx.fillText('T H E   W E D D I N G   O F', W / 2, 164);

	ctx.fillStyle = '#8f6828';
	ctx.font = '600 96px "Cormorant Garamond", Georgia, serif';
	ctx.fillText('Aldi  &  Sari', W / 2, 262);

	ctx.strokeStyle = 'rgba(168,126,52,0.65)';
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(W / 2 - 90, 336);
	ctx.lineTo(W / 2 - 15, 336);
	ctx.moveTo(W / 2 + 15, 336);
	ctx.lineTo(W / 2 + 90, 336);
	ctx.stroke();
	ctx.save();
	ctx.translate(W / 2, 336);
	ctx.rotate(Math.PI / 4);
	ctx.fillStyle = 'rgba(168,126,52,0.85)';
	ctx.fillRect(-4.5, -4.5, 9, 9);
	ctx.restore();

	ctx.fillStyle = 'rgba(92,70,38,0.85)';
	ctx.font = '600 24px "Plus Jakarta Sans", Arial, sans-serif';
	ctx.fillText('S A B T U ,  1 3  F E B R U A R I  2 0 2 7', W / 2, 390);

	return canvasTexture(c);
}

function makeSealTexture() {
	const S = 256;
	const c = makeCanvas(S, S);
	const ctx = c.getContext('2d')!;
	const g = ctx.createRadialGradient(98, 88, 18, 128, 128, 132);
	g.addColorStop(0, '#e8cc8c');
	g.addColorStop(0.55, '#c49a4f');
	g.addColorStop(1, '#8d6829');
	ctx.fillStyle = g;
	ctx.beginPath();
	ctx.arc(128, 128, 124, 0, Math.PI * 2);
	ctx.fill();

	// ring emboss
	ctx.strokeStyle = 'rgba(78,54,18,0.5)';
	ctx.lineWidth = 7;
	ctx.beginPath();
	ctx.arc(128, 128, 102, 0, Math.PI * 2);
	ctx.stroke();
	ctx.strokeStyle = 'rgba(255,236,194,0.35)';
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.arc(128, 123, 102, 0, Math.PI * 2);
	ctx.stroke();

	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.font = 'italic 600 74px "Cormorant Garamond", Georgia, serif';
	ctx.fillStyle = 'rgba(255,242,206,0.55)';
	ctx.fillText('A & S', 130, 133);
	ctx.fillStyle = '#5b4017';
	ctx.fillText('A & S', 128, 130);

	return canvasTexture(c);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOutSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;

/**
 * Mount scene envelope ke canvas sebagai preview idle.
 * Panggil handle.open() saat tamu menekan tombol buka undangan.
 */
export function mountEnvelope(
	canvas: HTMLCanvasElement,
	options: EnvelopeOptions = {},
): EnvelopeHandle {
	const { reducedMotion = false } = options;

	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		alpha: true,
		powerPreference: 'low-power',
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.0;

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
	const CAM_BASE_Z = 5.2;
	const CAM_PULL = 1.9;
	const BASE_Y = -0.35;
	camera.position.set(0, 0.25, CAM_BASE_Z);
	camera.lookAt(0, -0.05, 0);

	// --- Lighting: hangat, lembut, ada fill & rim ---
	scene.add(new THREE.HemisphereLight(0xfff8ec, 0xcbb694, 0.7));
	scene.add(new THREE.AmbientLight(0xfff4e0, 0.22));
	const key = new THREE.DirectionalLight(0xfff6e8, 2.0);
	key.position.set(3.2, 4.2, 5.5);
	scene.add(key);
	const rim = new THREE.DirectionalLight(0xffe2b8, 0.85);
	rim.position.set(-4, 2.2, 3);
	scene.add(rim);

	// --- Textures & materials ---
	const frontTex = makeEnvelopeFrontTexture();
	const cardTex = makeCardTexture();
	const sealTex = makeSealTexture();
	const bumpTex = makeBumpTexture();
	const textures = [frontTex, cardTex, sealTex, bumpTex];

	const paperMat = new THREE.MeshStandardMaterial({
		color: PAPER,
		roughness: 0.94,
		bumpMap: bumpTex,
		bumpScale: 0.015,
	});
	const frontMat = new THREE.MeshStandardMaterial({
		map: frontTex,
		roughness: 0.9,
		bumpMap: bumpTex,
		bumpScale: 0.012,
	});
	const flapMat = new THREE.MeshStandardMaterial({
		color: 0xefe4d1,
		roughness: 0.92,
		side: THREE.DoubleSide,
		bumpMap: bumpTex,
		bumpScale: 0.018,
	});
	const cardSideMat = new THREE.MeshStandardMaterial({
		color: 0xfdf9f0,
		roughness: 0.9,
		bumpMap: bumpTex,
		bumpScale: 0.008,
	});
	const cardFrontMat = new THREE.MeshStandardMaterial({
		map: cardTex,
		roughness: 0.88,
		bumpMap: bumpTex,
		bumpScale: 0.006,
	});
	const sealTopMat = new THREE.MeshStandardMaterial({
		map: sealTex,
		metalness: 0.45,
		roughness: 0.34,
	});
	const sealEdgeMat = new THREE.MeshStandardMaterial({
		color: 0x9c7635,
		metalness: 0.5,
		roughness: 0.4,
	});

	// --- Envelope ---
	const envelope = new THREE.Group();
	envelope.position.y = BASE_Y;
	envelope.rotation.x = -0.12;

	const body = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 0.1), [
		paperMat,
		paperMat,
		paperMat,
		paperMat,
		frontMat,
		paperMat,
	]);
	envelope.add(body);

	// Flap — pivot di tepi atas
	const flapPivot = new THREE.Group();
	flapPivot.position.set(0, 1, 0.056);
	const flapShape = new THREE.Shape();
	flapShape.moveTo(-1.5, 0);
	flapShape.lineTo(1.5, 0);
	flapShape.lineTo(0, -1.1);
	flapShape.closePath();
	const flap = new THREE.Mesh(new THREE.ShapeGeometry(flapShape), flapMat);
	flapPivot.add(flap);
	// Garis tepi emas tipis di flap (mempertegas bentuk amplop)
	const flapEdge = new THREE.LineLoop(
		new THREE.BufferGeometry().setFromPoints([
			new THREE.Vector3(-1.5, 0, 0.003),
			new THREE.Vector3(1.5, 0, 0.003),
			new THREE.Vector3(0, -1.1, 0.003),
		]),
		new THREE.LineBasicMaterial({ color: 0xb08a3e, transparent: true, opacity: 0.55 }),
	);
	flapPivot.add(flapEdge);
	envelope.add(flapPivot);

	// Seal lilin emas menempel di ujung flap (ikut berputar saat flap dibuka)
	const seal = new THREE.Group();
	seal.position.set(0, -0.95, 0.04);
	const sealDisc = new THREE.Mesh(
		new THREE.CylinderGeometry(0.23, 0.24, 0.06, 48),
		[sealEdgeMat, sealTopMat, sealEdgeMat],
	);
	sealDisc.rotation.x = Math.PI / 2;
	seal.add(sealDisc);
	const sealRim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.02, 12, 48), sealEdgeMat);
	sealRim.position.z = 0.02;
	seal.add(sealRim);
	flapPivot.add(seal);

	// Kartu undangan — tersimpan di dalam badan amplop, naik keluar dari balik sisi depan
	const card = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.65, 0.035), [
		cardSideMat,
		cardSideMat,
		cardSideMat,
		cardSideMat,
		cardFrontMat,
		cardSideMat,
	]);
	card.position.set(0, 0, -0.015);
	envelope.add(card);

	scene.add(envelope);

	// --- Partikel cahaya lembut ---
	const PARTICLE_COUNT = 28;
	const particleGeo = new THREE.BufferGeometry();
	const positions = new Float32Array(PARTICLE_COUNT * 3);
	for (let i = 0; i < PARTICLE_COUNT; i++) {
		positions[i * 3] = (Math.random() - 0.5) * 4.6;
		positions[i * 3 + 1] = (Math.random() - 0.5) * 3.6;
		positions[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
	}
	particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	const particleMat = new THREE.PointsMaterial({
		color: GOLD,
		size: 0.05,
		transparent: true,
		opacity: 0.45,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
	});
	const particles = new THREE.Points(particleGeo, particleMat);
	scene.add(particles);

	// --- Resize ---
	const resize = () => {
		const w = canvas.clientWidth || 1;
		const h = canvas.clientHeight || 1;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
	};
	resize();
	window.addEventListener('resize', resize, { passive: true });

	// --- State animasi ---
	const OPEN_DURATION = 2400;
	const FLAP_OPEN = Math.PI * 0.94; // ~169°, rebah ke belakang
	const CARD_RISE = 1.48;

	let opened = false;
	let openStart = 0;
	const started = performance.now();
	let last = started;

	// Pointer parallax halus (desktop); diabaikan saat reduced motion
	let pointerX = 0;
	let pointerY = 0;
	let curX = 0;
	let curY = 0;
	const onPointerMove = (e: PointerEvent) => {
		pointerX = (e.clientX / window.innerWidth) * 2 - 1;
		pointerY = (e.clientY / window.innerHeight) * 2 - 1;
	};
	if (!reducedMotion) window.addEventListener('pointermove', onPointerMove, { passive: true });

	let resolveFn: (() => void) | undefined;
	const done = new Promise<void>((r) => {
		resolveFn = r;
	});
	let finished = false;

	const cleanup = () => {
		window.removeEventListener('resize', resize);
		window.removeEventListener('pointermove', onPointerMove);
		scene.traverse((obj) => {
			if (obj instanceof THREE.Mesh) {
				obj.geometry.dispose();
				const mat = obj.material;
				if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
				else mat.dispose();
			} else if (obj instanceof THREE.Line) {
				obj.geometry.dispose();
				(obj.material as THREE.Material).dispose();
			}
		});
		textures.forEach((t) => t.dispose());
		particleGeo.dispose();
		particleMat.dispose();
		renderer.dispose();
	};

	const finish = () => {
		if (finished) return;
		finished = true;
		cleanup();
		resolveFn?.();
	};

	const tick = (now: number) => {
		const dt = Math.min((now - last) / 1000, 0.05);
		last = now;
		const elapsed = (now - started) / 1000;

		if (!opened) {
			// --- Idle: amplop melayang & miring lembut mengikuti pointer ---
			const pk = 1 - Math.exp(-dt * 4);
			curX += (pointerX - curX) * pk;
			curY += (pointerY - curY) * pk;

			envelope.position.y = BASE_Y + Math.sin(elapsed * 1.15) * 0.055;
			envelope.rotation.z = Math.sin(elapsed * 0.75) * 0.022;
			envelope.rotation.y = Math.sin(elapsed * 0.55) * 0.025 + curX * 0.09;
			envelope.rotation.x = -0.12 + Math.sin(elapsed * 0.9) * 0.01 + curY * 0.05;

			particles.rotation.y = elapsed * 0.04;
			particles.position.y = Math.sin(elapsed * 0.3) * 0.08;

			renderer.render(scene, camera);
			requestAnimationFrame(tick);
			return;
		}

		// --- Animasi buka (time-based, halus di semua refresh rate) ---
		const t = clamp01((now - openStart) / OPEN_DURATION);

		// 1) Flap membuka (0–60%) dengan rebound sangat lembut di akhir
		const flapT = easeInOutCubic(clamp01(t / 0.6));
		const rebound = t > 0.6 ? Math.sin((t - 0.6) * 14) * 0.04 * Math.exp(-(t - 0.6) * 6) : 0;
		flapPivot.rotation.x = flapT * FLAP_OPEN + rebound;

		// 2) Kartu naik keluar dari dalam amplop (35–100%)
		const cardT = easeOutCubic(clamp01((t - 0.35) / 0.65));
		card.position.y = cardT * CARD_RISE;

		// 3) Amplop menenangkan diri menghadap kamera
		const k = 1 - Math.exp(-dt * 5);
		envelope.position.y += (BASE_Y + cardT * 0.06 - envelope.position.y) * k;
		envelope.rotation.z += (0 - envelope.rotation.z) * k;
		envelope.rotation.y += (0 - envelope.rotation.y) * k;
		envelope.rotation.x += (-0.05 - envelope.rotation.x) * k;

		// 4) Kamera mundur halus mengikuti kartu (berbasis waktu, tanpa lag)
		const ease = easeInOutSine(t);
		camera.position.z = CAM_BASE_Z + ease * CAM_PULL;
		camera.position.y = 0.25 + ease * 0.1;
		camera.lookAt(0, -0.05 + cardT * 0.35, 0);

		// 5) Partikel memudar di paruh akhir
		particleMat.opacity = 0.45 * (1 - easeInOutSine(clamp01((t - 0.4) / 0.6)));

		renderer.render(scene, camera);

		if (t >= 1) {
			canvas.style.transition = 'opacity 650ms cubic-bezier(0.22, 1, 0.36, 1)';
			canvas.style.opacity = '0';
			setTimeout(finish, 550);
			return;
		}

		requestAnimationFrame(tick);
	};

	if (reducedMotion) {
		// Tanpa idle/animasi: tampilkan pose tertutup statis sebagai preview.
		renderer.render(scene, camera);
	} else {
		requestAnimationFrame(tick);
	}

	const open = (): Promise<void> => {
		if (reducedMotion) {
			// Fallback: pose terbuka statis tanpa animasi (kamera sudah mundur penuh)
			flapPivot.rotation.x = FLAP_OPEN;
			card.position.y = CARD_RISE;
			particleMat.opacity = 0;
			camera.position.z = CAM_BASE_Z + CAM_PULL;
			camera.position.y = 0.35;
			camera.lookAt(0, 0.3, 0);
			renderer.render(scene, camera);
			return Promise.resolve();
		}
		if (!opened) {
			opened = true;
			openStart = performance.now();
		}
		return done;
	};

	return { open };
}
