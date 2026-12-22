// ============================================================
// Envelope 3D — low-poly, lighting minimal, TANPA postprocessing.
// Modul ini di-impor dinamis HANYA setelah tamu klik "Buka Undangan",
// jadi three.js tidak pernah masuk initial bundle.
//
// Revisi: idle motion (melayang + partikel cahaya), flap spring/overshoot,
// kamera damping/lerp. prefers-reduced-motion => idle mati, buka seketika.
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
 * Mount scene envelope ke canvas, mainkan idle motion + animasi buka.
 * Mengembalikan promise yang resolve setelah animasi buka selesai (atau fallback).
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

	// --- Partikel cahaya lembut (cheap: additive blending, jumlah kecil) ---
	const PARTICLE_COUNT = 40;
	const particleGeo = new THREE.BufferGeometry();
	const positions = new Float32Array(PARTICLE_COUNT * 3);
	for (let i = 0; i < PARTICLE_COUNT; i++) {
		positions[i * 3] = (Math.random() - 0.5) * 5;
		positions[i * 3 + 1] = (Math.random() - 0.5) * 4;
		positions[i * 3 + 2] = (Math.random() - 0.5) * 2;
	}
	particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	const particleMat = new THREE.PointsMaterial({
		color: GOLD,
		size: 0.06,
		transparent: true,
		opacity: 0.6,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
	});
	const particles = new THREE.Points(particleGeo, particleMat);
	scene.add(particles);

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

	// --- State animasi ---
	// Pola (a): openEnvelope() berjalan tuntas sendiri — idle beat pendek
	// (supaya "idle motion sebelum dibuka" tetap terasa) → otomatis masuk
	// phase buka → resolve setelah animasi buka selesai. Tidak ada trigger
	// eksternal yang bisa lupa dipanggil.
	const IDLE_BEAT = 600; // ms idle motion sebelum buka otomatis
	const OPEN_DURATION = 1600; // ms animasi buka
	// Spring/overshoot: flap membuka dengan damping oscillation
	let flapAngle = 0;
	let flapVelocity = 0;
	const FLAP_TARGET = Math.PI;
	const FLAP_STIFFNESS = 0.08; // spring constant
	const FLAP_DAMPING = 0.82; // velocity damping per frame
	// Kamera damping
	const cameraTarget = new THREE.Vector3(0, 0.2, 6.5);

	let opened = false;
	const started = performance.now();
	let openStart = 0; // waktu animasi buka dimulai (pisah dari started/idle)

	const tick = () => {
		const elapsed = (performance.now() - started) / 1000;

		if (!opened) {
			// --- Idle motion: envelope melayang + goyang pelan ---
			if (!reducedMotion) {
				envelope.position.y = Math.sin(elapsed * 0.8) * 0.08;
				envelope.rotation.z = Math.sin(elapsed * 0.6) * 0.03;
				envelope.rotation.y = Math.sin(elapsed * 0.4) * 0.02;

				// Partikel melayang pelan
				particles.rotation.y = elapsed * 0.05;
				particles.position.y = Math.sin(elapsed * 0.3) * 0.1;
			}

			// Idle beat selesai → otomatis masuk phase buka
			if (!reducedMotion && elapsed * 1000 >= IDLE_BEAT) {
				opened = true;
				openStart = performance.now();
				flapVelocity = 0.15; // initial impulse untuk spring
			}

			renderer.render(scene, camera);
			requestAnimationFrame(tick);
			return;
		}

		// --- Animasi buka ---
		const t = Math.min((performance.now() - openStart) / OPEN_DURATION, 1);

		// Flap: spring physics dengan overshoot
		if (!reducedMotion) {
			const force = (FLAP_TARGET - flapAngle) * FLAP_STIFFNESS;
			flapVelocity += force;
			flapVelocity *= FLAP_DAMPING;
			flapAngle += flapVelocity;
			flapPivot.rotation.x = flapAngle;
		} else {
			flapPivot.rotation.x = FLAP_TARGET;
		}

		// Seal terangkat
		const waxT = 1 - Math.pow(1 - Math.min(t / 0.3, 1), 3);
		wax.position.y = 0.15 + waxT * 0.9;
		wax.position.z = 0.1 + waxT * 0.5;
		wax.scale.setScalar(1 - waxT * 0.85);

		// Kartu naik keluar amplop
		const cardT = 1 - Math.pow(1 - Math.max(0, Math.min((t - 0.3) / 0.7, 1)), 3);
		card.scale.setScalar(0.001 + cardT * 0.999);
		card.position.y = cardT * 1.1;
		card.position.z = -0.02 + cardT * 0.7;

		// Kamera mundur dengan damping (lerp)
		cameraTarget.z = 6.5 + cardT * 1.2;
		camera.position.lerp(cameraTarget, 0.05);
		camera.lookAt(0, 0, 0);

		// Partikel fade out saat buka
		if (!reducedMotion) {
			particleMat.opacity = 0.6 * (1 - t);
		}

		renderer.render(scene, camera);

		if (t >= 1) {
			// Fade out canvas setelah animasi selesai
			canvas.style.transition = 'opacity 600ms cubic-bezier(0.22, 1, 0.36, 1)';
			canvas.style.opacity = '0';
			setTimeout(() => resolveFn?.(), 500);
			return;
		}

		requestAnimationFrame(tick);
	};

	let resolveFn: (() => void) | undefined;
	const done = new Promise<void>((r) => {
		resolveFn = r;
	});

	if (reducedMotion) {
		// Fallback: buka seketika tanpa animasi
		flapPivot.rotation.x = FLAP_TARGET;
		card.scale.setScalar(1);
		card.position.y = 0.9;
		card.position.z = 0.4;
		resolveFn?.();
	} else {
		requestAnimationFrame(tick);
	}

	await done;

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
	particleGeo.dispose();
	particleMat.dispose();
	renderer.dispose();
}