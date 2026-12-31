import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const akar = path.dirname(fileURLToPath(import.meta.url));

/* Setiap berkas di pelanggan/*.json otomatis menjadi halaman /nama-pelanggan/
   asalkan ada folder dengan nama yang sama berisi index.html. */
function halamanPelanggan() {
  const folder = path.join(akar, "pelanggan");
  if (!fs.existsSync(folder)) return {};
  const masukan = {};
  for (const nama of fs.readdirSync(folder)) {
    if (!nama.endsWith(".json")) continue;
    const slug = nama.slice(0, -5);
    const halaman = path.join(akar, slug, "index.html");
    if (fs.existsSync(halaman)) masukan[slug] = halaman;
  }
  return masukan;
}

/* Halaman platform Undara (statis, dirender di peramban, memanggil /app/api). */
const halamanPlatform = {
  utama: path.join(akar, "index.html"),
  galeri: path.join(akar, "galeri.html"),
  masuk: path.join(akar, "masuk.html"),
  "reset-sandi": path.join(akar, "reset-sandi.html"),
  "verifikasi-email": path.join(akar, "verifikasi-email.html"),
  privasi: path.join(akar, "privasi.html"),
  syarat: path.join(akar, "syarat.html"),
  editor: path.join(akar, "editor.html"),
  checkout: path.join(akar, "checkout.html"),
  bayar: path.join(akar, "bayar.html"),
  dashboard: path.join(akar, "dashboard.html"),
  admin: path.join(akar, "admin.html"),
  undangan: path.join(akar, "u.html"),
};

/* `npm run dev:api` memakai port 3001 agar tidak bentrok dengan server lain di :3000.
   Bisa ditimpa lewat env UNDARA_API bila perlu. */
const targetApi = process.env.UNDARA_API || "http://localhost:3001";

export default defineConfig({
  /* Bila di-hosting di subfolder (mis. GitHub Pages /nama-repo/), ganti menjadi '/nama-repo/'. */
  base: "/",
  server: {
    proxy: {
      "/app/api": targetApi,
      "/unggahan": targetApi,
    },
  },
  /* Hanya dipakai bila `vite preview` dijalankan langsung; `npm run preview` memakai server Node
     (server/index.js) yang melayani API + berkas hasil build sekaligus. */
  preview: {
    proxy: {
      "/app/api": targetApi,
      "/unggahan": targetApi,
    },
  },
  build: {
    rollupOptions: {
      input: {
        ...halamanPlatform,
        ...halamanPelanggan(),
      },
    },
  },
});
