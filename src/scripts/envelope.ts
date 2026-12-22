// ============================================================
// Envelope 3D — low-poly, lighting minimal, TANPA postprocessing.
// Modul ini di-impor dinamis HANYA setelah tamu klik "Buka Undangan",
// jadi three.js tidak pernah masuk initial bundle.
// ============================================================

import * as THREE from 'three';

export interface EnvelopeOptions {
	/** prefers-reduced-motion: tampilkan cover terbuka tanpa animasi 3D. */
	reducedMotion?: boolean;
}

const GOLD = 0xc49a4f;
const CREAM = 0xfdfbf7;
const PAPER = 0xf3ebdd;

/**
 * Mount scene envelope ke canvas dan mainkan animasi buka saat dipanggil.
 * Mengembalikan promise yang resolve setelah animasi selesai (atau fallback).
 */
export async function openEnvelope(
	canvas: HTMLCanvasElement,
	options: EnvelopeOptions = {},
): Promise<void> {
	const { reducedMotion = false } = options;

	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		alpha: true,
		powerPreference: 'low-power',
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(35, canvas.clientWidth / canvas.clientHeight, 0.1, 50);
	camera.position.set(0, 0.2, 6.5);

	// Lighting minimal: ambient + satu directional. Tanpa shadow map.
	scene.add(new THREE.AmbientLight(0xfff4e0, 1.4));
	const key = new THREE.DirectionalLight(0xffffff, 1.6);
	key.position.set(3, 4, 5);
	scene.add(key);

	// --- Envelope (low-poly) ---
	const envelope = new THREE.Group();
	const bodyMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.85 });
	const flapMat = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.85, side: THREE.DoubleSide });
	const waxMat = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.4 });

	// Badan amplop
	const body = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 0.12), bodyMat);
	envelope.add(body);

	// Flap (segitiga) — pivot di tepi atas supaya bisa diputar buka
	const flapPivot = new THREE.Group();
	flapPivot.position.set(0, 1, 0.07);
	const flapShape = new THREE.Shape();
	flapShape.moveTo(-1.5, 0);
	flapShape.lineTo(1.5, 0);
	flapShape.lineTo(0, -1.3);
	flapShape.closePath();
	const flap = new THREE.Mesh(new THREE.ShapeGeometry(flapShape), flapMat);
	flapPivot.add(flap);
	envelope.add(flapPivot);

	// Kartu undangan di dalam (muncul saat amplop terbuka)
	const card = new THREE.Mesh(
		new THREE.BoxGeometry(2.5, 1.7, 0.04),
		new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.9 }),
	);
	card.position.set(0, 0, -0.02);
	card.scale.setScalar(0.001);
	envelope.add(card);

	// Seal lilin emas
	const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 24), waxMat);
	wax.rotation.x = Math.PI / 2;
	wax.position.set(0, 0.15, 0.1);
	envelope.add(wax);

	envelope.rotation.x = -0.15;
	scene.add(envelope);

	// --- Resize ---
	const resize = () => {
		const w = canvas.clientWidth;
		const h = canvas.clientHeight;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
	};
	resize();
	window.addEventListener('resize', resize, { passive: true });

	// --- Animasi buka ---
	await new Promise<void>((resolve) => {
		if (reducedMotion) {
			// Fallback: buka seketika tanpa animasi, then fade out
			flapPivot.rotation.x = Math.PI;
			card.scale.setScalar(1);
			card.position.y = 0.9;
			card.position.z = 0.4;
			resolve();
			return;
		}

		const start = performance.now();
		const DURATION = 1400; // ms
		const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
		const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

		const tick = (now: number) => {
			const t = Math.min((now - start) / DURATION, 1);

			// Flap membuka (rotasi X dari 0 ke PI), sedikit delay 0-30%
			const flapT = easeInOut(Math.min(t / 0.55, 1));
			flapPivot.rotation.x = flapT * Math.PI;

			// Seal pecah/terangkat saat flap mulai
			const waxT = easeOut(Math.min(t / 0.35, 1));
			wax.position.y = 0.15 + waxT * 0.9;
			wax.position.z = 0.1 + waxT * 0.5;
			wax.scale.setScalar(1 - waxT * 0.85);

			// Kartu naik keluar amplop setelah flap terbuka (35%-100%)
			const cardT = easeOut(Math.max(0, Math.min((t - 0.35) / 0.65, 1)));
			card.scale.setScalar(0.001 + cardT * 0.999);
			card.position.y = cardT * 1.1;
			card.position.z = -0.02 + cardT * 0.7;

			// Kamera sedikit mundur untuk memberi ruang
			camera.position.z = 6.5 + cardT * 1.2;

			renderer.render(scene, camera);

			if (t < 1) {
				requestAnimationFrame(tick);
			} else {
				// Fade out canvas setelah animasi selesai
				canvas.style.transition = 'opacity 600ms cubic-bezier(0.22, 1, 0.36, 1)';
				canvas.style.opacity = '0';
				setTimeout(() => resolve(), 500);
			}
		};
		requestAnimationFrame(tick);
	});

	// Cleanup
	window.removeEventListener('resize', resize);
	scene.traverse((obj) => {
		if (obj instanceof THREE.Mesh) {
			obj.geometry.dispose();
			const mat = obj.material;
			if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
			else mat.dispose();
		}
	});
	renderer.dispose();
}