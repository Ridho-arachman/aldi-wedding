// ============================================================
// DATA DUMMY — semuanya placeholder, diganti saat data asli ada.
// Nomor WhatsApp di bawah ADALAH PLACEHOLDER (format Indonesia).
// ============================================================

export const couple = {
	groom: {
		name: 'Aldi Pratama',
		nickname: 'Aldi',
		description: 'Putra pertama dari Bapak Hendra Pratama & Ibu Siti Rahayu',
		instagram: 'https://instagram.com/aldi.pratama', // dummy
		parents: { father: 'Hendra Pratama', mother: 'Siti Rahayu' },
	},
	bride: {
		name: 'Sari Wijaya',
		nickname: 'Sari',
		description: 'Putri kedua dari Bapak Bambang Wijaya & Ibu Dewi Anggraini',
		instagram: 'https://instagram.com/sari.wijaya', // dummy
		parents: { father: 'Bambang Wijaya', mother: 'Dewi Anggraini' },
	},
} as const;

// ISO date — Sabtu, 13 Februari 2027
export const weddingDate = '2027-02-13T08:00:00+07:00';

export const events = [
	{
		id: 'akad',
		title: 'Akad Nikah',
		time: '08.00 WIB',
		address: 'Grha Kencana Ballroom, Jl. Cendrawasih No. 88, Bandung, Jawa Barat 40135',
		mapEmbed:
			'https://www.google.com/maps?q=-6.9034,107.6183&hl=id&z=16&output=embed',
		mapUrl: 'https://www.google.com/maps?q=-6.9034,107.6183&hl=id', // dummy koordinat
	},
	{
		id: 'resepsi',
		title: 'Resepsi',
		time: '11.00 – 14.00 WIB',
		address: 'Grha Kencana Ballroom, Jl. Cendrawasih No. 88, Bandung, Jawa Barat 40135',
		mapEmbed:
			'https://www.google.com/maps?q=-6.9034,107.6183&hl=id&z=16&output=embed',
		mapUrl: 'https://www.google.com/maps?q=-6.9034,107.6183&hl=id', // dummy koordinat
	},
] as const;

export const gallery = [
	'https://picsum.photos/seed/aldi-sari-1/640/800',
	'https://picsum.photos/seed/aldi-sari-2/640/800',
	'https://picsum.photos/seed/aldi-sari-3/640/800',
	'https://picsum.photos/seed/aldi-sari-4/640/800',
	'https://picsum.photos/seed/aldi-sari-5/640/800',
	'https://picsum.photos/seed/aldi-sari-6/640/800',
] as const;

export const gifts = {
	// DUMMY — ganti dengan rekening & QRIS asli
	accounts: [
		{ bank: 'BCA', number: '123456789', holder: 'Aldi Pratama' },
		{ bank: 'Mandiri', number: '987654321', holder: 'Sari Wijaya' },
	],
	// DUMMY — QRIS placeholder (gambar digenerate via API, bukan QR asli)
	qris: {
		image: 'https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=DUMMY-QRIS-ALDI-WEDDING',
		label: 'Scan QRIS (dummy)',
	},
} as const;

// Placeholder — format Indonesia. Ganti dengan nomor asli sebelum dipakai.
export const whatsapp = {
	number: '6281234567890',
	message:
		'Halo, kami ingin konfirmasi kehadiran ke pernikahan Aldi & Sari, Sabtu 13 Februari 2027.',
} as const;

export const thankYouNote =
	'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir untuk memberikan doa restu kepada kedua mempelai.';