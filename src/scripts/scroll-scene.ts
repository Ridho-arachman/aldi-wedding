// ============================================================
// Scroll scene: Lenis (smooth scroll) + GSAP ScrollTrigger (parallax + reveal).
// Modul ini di-impor DINAMIS hanya SETELAH event wedding:opened, jadi
// gsap/ScrollTrigger/lenis tidak pernah masuk initial bundle.
// ============================================================

import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- Lenis: smooth scroll (keputusan owner: pakai) ---
// respectReducedMotion dibiarkan default true (Lenis default) — smoothing
// mati otomatis saat prefers-reduced-motion, scroll tetap jalan.
const lenis = new Lenis();
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((time) => {
	lenis.raf(time * 1000);
});
gsap.ticker.lagSmoothing(0);

// --- Parallax kupu-kupu/kelopak: transform/opacity only ---
if (!reducedMotion) {
	Array.from(document.querySelectorAll<HTMLElement>('.parallax-el')).forEach((el) => {
		const speed = parseFloat(el.dataset.speed || '0.5');
		gsap.to(el, {
			y: () => window.innerHeight * speed * 0.5,
			ease: 'none',
			scrollTrigger: {
				trigger: '#main-content',
				start: 'top top',
				end: 'bottom bottom',
				scrub: 1,
			},
		});
	});
}

// --- Reveal-on-scroll: GSAP ScrollTrigger (bukan scroll listener manual) ---
if (!reducedMotion) {
	document.querySelectorAll('.reveal').forEach((section) => {
		const items = Array.from(section.querySelectorAll('.reveal-item'));
		if (!items.length) return; // Closing.astro tidak punya .reveal-item

		gsap.from(items, {
			opacity: 0,
			y: 24,
			duration: 0.7,
			stagger: 0.08,
			ease: 'power2.out',
			scrollTrigger: {
				trigger: section,
				start: 'top 85%',
				once: true,
			},
		});
	});
} else {
	// Reduced motion: langsung tampilkan semua
	document.querySelectorAll('.reveal').forEach((section) => {
		section.classList.add('revealed');
	});
}

// Hitung posisi ScrollTrigger setelah konten tampil
ScrollTrigger.refresh();