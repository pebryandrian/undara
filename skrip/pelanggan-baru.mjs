#!/usr/bin/env node
/* Membuat pelanggan baru dengan cepat.
   Contoh:  npm run pelanggan:baru -- andi-sari
   Hasil:
     - pelanggan/andi-sari.json  (data contoh, tinggal diedit)
     - andi-sari/index.html      (halaman untuk /andi-sari/)
   Tidak menyentuh kode di src/. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const akar = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const slug = (process.argv[2] || "").trim().toLowerCase();

if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error("Nama pelanggan harus huruf kecil, angka, dan tanda hubung. Contoh: andi-sari");
  process.exit(1);
}

const berkasData = path.join(akar, "pelanggan", slug + ".json");
const folderHalaman = path.join(akar, slug);
if (fs.existsSync(berkasData) || fs.existsSync(folderHalaman)) {
  console.error(`Pelanggan "${slug}" sudah ada. Pilih nama lain atau hapus dulu berkas/foldernya.`);
  process.exit(1);
}

const contoh = fs.readFileSync(path.join(akar, "pelanggan", "rina-dimas.json"), "utf8");
const data = JSON.parse(contoh);
const gantiNama = (s) => s.replace(/\bRina Lestari\b/g, "Nama Mempelai Wanita").replace(/\bDimas Pratama\b/g, "Nama Mempelai Pria");

const baru = {
  ...data,
  slug,
  judul: "Undangan Pernikahan",
  deskripsi: "Undangan pernikahan digital.",
  mempelai: {
    wanita: { nama: "Nama Mempelai Wanita", panggilan: "Mempelai Wanita", ortu: "Putri Bapak ... dan Ibu ..." },
    pria: { nama: "Nama Mempelai Pria", panggilan: "Mempelai Pria", ortu: "Putra Bapak ... dan Ibu ..." },
  },
  kalender: [],
  cerita: [],
  galeri: [
    { src: "", alt: "Foto 1" },
    { src: "", alt: "Foto 2" },
    { src: "", alt: "Foto 3" },
    { src: "", alt: "Foto 4" },
  ],
  amplop: { bank: "Bank ...", rekening: "0000000000", pemilik: "Nama Mempelai Wanita" },
  kontak: { nomorWA: "", musik: "" },
  catatan: gantiNama(data.catatan || "Contoh undangan, semua data fiktif."),
};

fs.writeFileSync(berkasData, JSON.stringify(baru, null, 2) + "\n", "utf8");

const templat = fs.readFileSync(path.join(akar, "templat", "undangan.html"), "utf8");
const halaman = templat.replace(/content="slug-contoh"/, `content="${slug}"`);
fs.mkdirSync(folderHalaman, { recursive: true });
fs.writeFileSync(path.join(folderHalaman, "index.html"), halaman, "utf8");

console.log("Pelanggan baru dibuat:");
console.log("  - pelanggan/" + slug + ".json");
console.log("  - " + slug + "/index.html");
console.log("");
console.log("Langkah berikutnya:");
console.log("  1. Isi data di pelanggan/" + slug + ".json");
console.log("  2. Taruh foto di public/gambar/" + slug + "/ lalu isi bagian \"galeri\"");
console.log("  3. Jalankan: npm run dev  lalu buka http://localhost:5173/" + slug + "/");
