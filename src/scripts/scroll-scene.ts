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
// Catatan: Lenis v1.x menambahkan touch listeners non-passive (Chrome violation).
// Fix proper: upgrade ke Lenis v2+ saat tersedia. Saat ini violation cosmetic.
const lenis = new Lenis({
	lerp: 0.1,
	duration: 1.2,
	smoothWheel: true,
	touchMultiplier: 1.5,
});

// --- Hubungkan Lenis ke ScrollTrigger (wajib untuk scrub/pin bekerja) ---
lenis.on('scroll', ScrollTrigger.update);
ScrollTrigger.scrollerProxy(document.body, {
	scrollTop(value) {
		if (arguments.length) {
			lenis.scrollTo(value, { immediate: true });
		}
		return lenis.scroll;
	},
	getBoundingClientRect() {
		return {
			top: 0,
			left: 0,
			width: window.innerWidth,
			height: window.innerHeight,
		};
	},
	pinType: document.body.style.transform ? 'transform' : 'fixed',
});
gsap.ticker.add((time) => {
	lenis.raf(time * 1000);
});
gsap.ticker.lagSmoothing(0);

// Refresh ScrollTrigger saat Lenis resize
lenis.on('scroll', () => ScrollTrigger.update());

// Fallback: kalau ScrollTrigger tidak memicu reveal, tampilkan semua
// reveal-item setelah main visible + jeda. Diletakkan di waitForVisible.

// --- Paralax kupu-kupu & bunga: gerakan bebas via CSS saja (float-random + flap / fall),
// tidak terikat scroll supaya terasa hidup. GSAP hanya dipakai untuk reveal-on-scroll di bawah. ---

// --- Reveal-on-scroll: GSAP ScrollTrigger (bukan scroll listener manual) ---
// Catatan: CSS .reveal .reveal-item sudah opacity:0. GSAP from() animasi
// dari 0 ke current (0) = tidak kelihatan. Pakai fromTo() dengan to eksplisit.
if (!reducedMotion) {
	document.querySelectorAll('.reveal').forEach((section) => {
		const items = Array.from(section.querySelectorAll('.reveal-item'));
		if (!items.length) return; // Closing.astro tidak punya .reveal-item

		// Galeri: tiap foto muncul satu per satu saat masuk viewport (stagger by scroll)
		if (section.hasAttribute('data-reveal-individual')) {
			items.forEach((el, i) => {
				gsap.fromTo(
					el,
					{ opacity: 0, y: 44, scale: 0.96 },
					{
						opacity: 1,
						y: 0,
						scale: 1,
						duration: 0.9,
						delay: (i % 3) * 0.12,
						ease: 'power3.out',
						scrollTrigger: {
							trigger: el,
							start: 'top 88%',
							once: true,
							scroller: document.body,
						},
					}
				);
			});
			return;
		}

		gsap.fromTo(
			items,
			{ opacity: 0, y: 24 },
			{
				opacity: 1,
				y: 0,
				duration: 0.7,
				stagger: 0.08,
				ease: 'power2.out',
				scrollTrigger: {
					trigger: section,
					start: 'top 85%',
					once: true,
					scroller: document.body, // gunakan Lenis scroller via proxy
				},
			}
		);
	});
} else {
	// Reduced motion: langsung tampilkan semua
	document.querySelectorAll('.reveal').forEach((section) => {
		section.classList.add('revealed');
	});
}

// --- Galeri: scroll-sequence (foto bertumpuk, ganti satu per satu selama scroll) ---
const galleryTrack = document.getElementById('gallery-track');
if (!reducedMotion && galleryTrack) {
	const slides = Array.from(galleryTrack.querySelectorAll<HTMLElement>('.gallery-slide'));
	if (slides.length > 1) {
		galleryTrack.classList.add('gallery-ready');
		gsap.set(slides.slice(1), { yPercent: 100, scale: 1.04 });

		const tl = gsap.timeline({ defaults: { ease: 'power1.inOut' } });
		slides.slice(1).forEach((slide, idx) => {
			const prev = slides[idx];
			tl.to(prev, { scale: 0.93, duration: 1 }, idx)
				.to(prev.querySelector('.gallery-shade'), { opacity: 0.4, duration: 1, ease: 'none' }, idx)
				.to(slide, { yPercent: 0, scale: 1, duration: 1 }, idx);
		});

		ScrollTrigger.create({
			trigger: galleryTrack,
			start: 'top top',
			end: 'bottom bottom',
			scrub: 0.6,
			scroller: document.body,
			animation: tl,
		});
	}
}

// Hitung posisi ScrollTrigger setelah jeda pendek (DOM sudah stabil)
// Tunggu #main-content visible (opacity transition) lalu refresh.
const waitForVisible = () => {
	const main = document.getElementById('main-content');
	if (!main || getComputedStyle(main).opacity === '0') {
		requestAnimationFrame(waitForVisible);
		return;
	}
	// Main visible — refresh ScrollTrigger & pastikan reveal bekerja
	ScrollTrigger.refresh();

	// Galeri (data-reveal-individual) tidak boleh dipaksa tampil — harus ikut scroll.
	const isForcedRevealAllowed = (el: HTMLElement) => !el.closest('[data-reveal-individual]');

	// Fallback 1: jika ScrollTrigger tidak trigger (elemen sudah di viewport),
	// paksa reveal item yang in-view setelah 300ms.
	setTimeout(() => {
		document.querySelectorAll<HTMLElement>('.reveal-item').forEach((el) => {
			if (!isForcedRevealAllowed(el)) return;
			const rect = el.getBoundingClientRect();
			const inView = rect.top < window.innerHeight && rect.bottom > 0;
			if (inView && el.style.opacity !== '1') {
				el.style.opacity = '1';
				el.style.transform = 'none';
			}
		});
	}, 300);

	// Fallback 2: pastikan SEMUA item terlihat setelah 2 detik (aman).
	setTimeout(() => {
		document.querySelectorAll<HTMLElement>('.reveal-item').forEach((el) => {
			if (!isForcedRevealAllowed(el)) return;
			if (el.style.opacity !== '1') {
				el.style.opacity = '1';
				el.style.transform = 'none';
			}
		});
	}, 2000);
};
requestAnimationFrame(waitForVisible);
