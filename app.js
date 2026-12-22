/* SME F1 - klien PWA. Semua panggilan server lewat satu pembungkus api()/apiS(). Data pengguna selalu lewat textContent (tanpa innerHTML). */
(function () {
  "use strict";
  var CFG = window.SME_CFG || {}, KUNCI = "sme.sesi", TOKEN = null, PROFIL = null, TAB = "beranda", MENU = [];
  var NS = "http://www.w3.org/2000/svg";
  var IK = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6"/><path d="M16 5a3.5 3.5 0 010 7M18 14c2.2.6 3.5 2.6 3.5 6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', log: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 19h4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/>', out: '<path d="M10 4H5v16h5M15 8l5 4-5 4M20 12H9"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', check: '<path d="M5 12l5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  function GalatApp(m, k) { this.message = m; this.kode = k || "GALAT"; }
  GalatApp.prototype = Object.create(Error.prototype);

  function h(tag, a) {
    var e = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    Object.keys(a || {}).forEach(function (k) {
      var v = a[k]; if (v === null || v === undefined || v === false) return;
      if (k === "class") e.className = v; else if (k.indexOf("on") === 0) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
    });
    (function add(l) { l.forEach(function (c) { if (c === null || c === undefined || c === false) return; if (Array.isArray(c)) return add(c); e.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
    return e;
  }
  function ik(n) { var s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ik"); s.setAttribute("aria-hidden", "true"); s.innerHTML = IK[n] || ""; return s; }
  function $(s) { return document.querySelector(s); }
  function waktu(iso) { return iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) + " " + iso.slice(11, 16) : "-"; }
  function tampil(node) { var a = $("#app"); a.textContent = ""; a.appendChild(node); }

  function toast(m, bahaya) {
    var t = $("#toast"); t.textContent = m; t.className = "toast" + (bahaya ? " bahaya" : ""); t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 4500);
  }
  /* Dialog. fn tiap tombol: false = tetap terbuka; Promise = tunggu (galatnya tampil DI DALAM dialog); hasil "TETAP" = jangan tutup. */
  function dlg(judul, isi, aksi) {
    var d = $("#dlg"); d.textContent = "";
    var gal = h("div", { class: "galat", role: "alert", tabindex: "-1" });
    d.appendChild(h("h2", { id: "dlgJudul" }, judul)); d.appendChild(isi); d.appendChild(gal);
    var bar = h("div", { class: "dlgaksi" }); (aksi || [{ t: "Tutup", sek: 1 }]).forEach(function (x) {
      var btn = h("button", { class: "btn" + (x.sek ? " sek" : "") + (x.bahaya ? " bahaya" : ""), type: "button" }, x.t);
      btn.addEventListener("click", function () {
        gal.textContent = "";
        var r = x.fn ? x.fn() : undefined;
        if (r === false) return;
        if (r && typeof r.then === "function") {
          btn.disabled = true;
          r.then(function (v) { if (v !== "TETAP") d.close(); }, function (e) { gal.textContent = e && e.message ? e.message : "Terjadi kesalahan"; gal.focus(); btn.disabled = false; });
          return;
        }
        d.close();
      });
      bar.appendChild(btn);
    }); d.appendChild(bar);
    if (!d.open) d.showModal();
  }
  function konfirmasi(judul, teks, tombol) { return new Promise(function (ok) { var sudah = false; dlg(judul, h("p", {}, teks), [{ t: "Batal", sek: 1, fn: function () { ok(false); } }, { t: tombol || "Ya", fn: function () { ok(true); } }]); }); }

  /* ---------- pembungkus API ---------- */
  function simpanProfil() { try { localStorage.setItem("sme.profil", JSON.stringify(PROFIL)); } catch (e) { } }
  var UKUR = [], NAV = 0, CACHE_LAYAR = {}, QAKUN = "";
  var UBAH_AKUN = { apiAdminBuatAkun: 1, apiAdminResetSandi: 1, apiAdminUbahStatus: 1, apiAdminBukaKunci: 1 };
  function hapusCache(k) { if (k) delete CACHE_LAYAR[k]; else CACHE_LAYAR = {}; }
  function api(fn, args) {
    var t0 = performance.now();
    if (!CFG.API_URL || CFG.API_URL.indexOf("GANTI") === 0) return Promise.reject(new GalatApp("Alamat server belum diisi di config.js", "KONFIG"));
    var ac = new AbortController(), tm = setTimeout(function () { ac.abort(); }, 30000);
    return fetch(CFG.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ fn: fn, args: args || [] }), signal: ac.signal, redirect: "follow", credentials: "omit" })
      .catch(function () { throw new GalatApp(navigator.onLine ? "Server tidak dapat dihubungi atau terlalu lama menjawab. Coba lagi." : "Anda sedang offline. Sambungkan internet lalu coba lagi.", "JARINGAN"); })
      .then(function (r) { clearTimeout(tm); return r.json().catch(function () { throw new GalatApp("Jawaban server tidak terbaca", "SERVER"); }); })
      .then(function (j) {
        UKUR.unshift({ fn: fn, total: Math.round(performance.now() - t0), server: j.ms }); if (UKUR.length > 12) UKUR.pop();
        if (fn === "apiMasuk" && j.ok) { try { localStorage.setItem("sme.ukurMasuk", JSON.stringify({ total: Math.round(performance.now() - t0), server: j.ms })); } catch (e) { } }
        if (UBAH_AKUN[fn] && j.ok) hapusCache("akun");
        if (fn === "apiPengaturanSimpan" && j.ok) hapusCache("pengaturan");
        if (!j.ok) { if (j.kode === "SESI" && TOKEN) { hapusSesi(); toast(j.error, true); layarLogin(); } throw new GalatApp(j.error, j.kode); }
        return j.data;
      });
  }
  function apiS(fn) { return api(fn, [TOKEN].concat(Array.prototype.slice.call(arguments, 1))); }
  function sibuk(btn, teks, fn) {
    var asal = btn.textContent; btn.disabled = true; btn.textContent = teks;
    return Promise.resolve().then(fn).finally(function () { btn.disabled = false; btn.textContent = asal; });
  }
  function simpanSesi(t) { TOKEN = t; try { localStorage.setItem(KUNCI, t); } catch (e) { /* mode privat: sesi hanya di memori */ } }
  function hapusSesi() { TOKEN = null; PROFIL = null; hapusCache(); try { localStorage.removeItem("sme.profil"); } catch (e) { } try { localStorage.removeItem(KUNCI); } catch (e) { } }

  /* ---------- izin di klien (hanya untuk menu; server tetap memeriksa) ---------- */
  function punya(m, a) { var s = (PROFIL && PROFIL.izin[m]) || ""; return s.split(" ").indexOf(a) >= 0; }

  /* ---------- login ---------- */
  function sandiInput(id, nama, auto) {
    var inp = h("input", { id: id, type: "password", autocomplete: auto, autocapitalize: "off", spellcheck: "false", "aria-label": nama });
    var mata = h("button", { type: "button", class: "mata", "aria-label": "Tampilkan kata sandi", "aria-pressed": "false", onclick: function () {
      var t = inp.type === "password"; inp.type = t ? "text" : "password"; mata.setAttribute("aria-pressed", String(t));
    } }, ik("eye"));
    return { inp: inp, el: h("div", { class: "baris-in" }, inp, mata) };
  }
  function layarLogin(pesan) {
    var id = h("input", { id: "lid", autocomplete: "username", autocapitalize: "off", spellcheck: "false", inputmode: "email" });
    var sp = sandiInput("lsandi", "Kata sandi atau PIN", "current-password"), gal = h("div", { class: "galat", role: "alert" }, pesan || "");
    var btn = h("button", { class: "btn", type: "button", disabled: true }, "Masuk");
    btn.style.width = "100%";
    function cek() { btn.disabled = !(id.value.trim() && sp.inp.value); }
    id.addEventListener("input", cek); sp.inp.addEventListener("input", cek);
    function kirim() {
      if (btn.disabled) return; gal.textContent = "";
      sibuk(btn, "Memeriksa...", function () { return api("apiMasuk", [id.value, sp.inp.value, navigator.userAgent.slice(0, 80)]); })
        .then(function (d) { simpanSesi(d.token); PROFIL = d.profil; simpanProfil(); sp.inp.value = ""; mulaiApp(); })
        .catch(function (e) { gal.textContent = e.message; sp.inp.value = ""; cek(); });
    }
    sp.inp.addEventListener("keydown", function (e) { if (e.key === "Enter") kirim(); });
    id.addEventListener("keydown", function (e) { if (e.key === "Enter") sp.inp.focus(); });
    btn.addEventListener("click", kirim);
    tampil(h("main", { class: "login" },
      h("div", { class: "kiri" }, h("div", { class: "form" },
        h("img", { class: "logo-m", src: "logo-sekolah.png", alt: "", width: 72, height: 72 }),
        h("h1", {}, "Masuk ke Akun Anda"), h("p", { class: "kecil" }, "Akses sistem sesuai peran Anda"),
        h("label", { for: "lid" }, "ID masuk (NISN, NIY, atau email)"), id,
        h("label", { for: "lsandi" }, "Kata sandi / PIN"), sp.el, gal, h("div", {}, btn),
        h("p", { class: "kecil" }, "Lupa kata sandi atau PIN? Hubungi Admin sekolah."),
        h("p", { class: "kecil" }, "© 2026 SDIT Al-Istiqomah Prabumulih"))),
      h("div", { class: "kanan" }, h("img", { src: "logo-sekolah.png", alt: "Logo sekolah", width: 120, height: 120 }),
        h("h2", {}, "SME"), h("p", {}, "Sistem Manajemen Ekskul"), h("p", {}, "SDIT Al-Istiqomah Prabumulih"))));
    id.focus();
  }
  function layarGanti(wajib) {
    var lama = sandiInput("glama", "Kata sandi lama", "current-password"), baru = sandiInput("gbaru", "Kata sandi baru", "new-password"), ulang = sandiInput("gulang", "Ulangi", "new-password");
    var gal = h("div", { class: "galat", role: "alert" }), siswa = PROFIL.jenis === "SISWA";
    var btn = h("button", { class: "btn penuh", type: "button" }, "Simpan kata sandi baru");
    btn.addEventListener("click", function () {
      gal.textContent = "";
      if (baru.inp.value !== ulang.inp.value) { gal.textContent = "Pengulangan tidak sama"; return; }
      sibuk(btn, "Menyimpan...", function () { return apiS("apiGantiSandi", lama.inp.value, baru.inp.value); })
        .then(function () { toast("Kata sandi diganti"); PROFIL.wajibGanti = false; simpanProfil(); if (wajib) mulaiApp(); else { [lama, baru, ulang].forEach(function (x) { x.inp.value = ""; }); } })
        .catch(function (e) { gal.textContent = e.message; });
    });
    var bag = h("div", {}, h("h2", {}, "Ganti kata sandi"),
      siswa ? h("p", { class: "kecil" }, "PIN baru: 6 angka, tidak mudah ditebak.") : h("p", { class: "kecil" }, "Minimal 10 karakter, memuat huruf dan angka."),
      h("label", { for: "glama" }, siswa ? "PIN lama" : "Kata sandi lama"), lama.el, h("label", { for: "gbaru" }, siswa ? "PIN baru" : "Kata sandi baru"), baru.el,
      h("label", { for: "gulang" }, "Ulangi"), ulang.el, gal, h("div", { class: "tombol-tumpuk" }, btn, wajib ? h("button", { class: "btn sek penuh", type: "button", onclick: keluar }, "Keluar") : null));
    if (wajib) tampil(h("main", { class: "isi sempit" }, h("div", { class: "card" }, h("p", {}, "Demi keamanan, ganti kata sandi sementara Anda sebelum melanjutkan."), bag)));
    return bag;
  }
  function keluar() {
    var t = TOKEN; hapusSesi(); layarLogin();
    if (t) api("apiKeluar", [t]).catch(function () { });
  }

  /* ---------- kerangka ---------- */
  var SEMUA_MENU = [
    { id: "beranda", label: "Beranda", ik: "home", ada: function () { return true; } },
    { id: "akun", label: "Akun", ik: "users", ada: function () { return punya("akun", "L"); } },
    { id: "pengaturan", label: "Pengaturan", ik: "gear", ada: function () { return punya("pengaturan", "L"); } },
    { id: "audit", label: "Audit", ik: "log", ada: function () { return punya("audit", "L"); } },
    { id: "profil", label: "Profil", ik: "user", ada: function () { return true; } }
  ];
  function mulaiApp() {
    if (PROFIL.wajibGanti) return layarGanti(true);
    MENU = SEMUA_MENU.filter(function (m) { return m.ada(); });
    var isi = h("div", { id: "isi", class: "isi", tabindex: "-1" });
    var side = h("nav", { class: "side", "aria-label": "Menu utama" }, h("div", { class: "merek" }, h("img", { src: "logo-sme.png", alt: "" }), h("span", {}, "SME")));
    var bawah = h("nav", { class: "bawah", "aria-label": "Menu utama" });
    MENU.forEach(function (m) {
      side.appendChild(h("button", { class: "nav", "data-t": m.id, onclick: function () { pindah(m.id); } }, ik(m.ik), m.label));
      bawah.appendChild(h("button", { "data-t": m.id, onclick: function () { pindah(m.id); } }, ik(m.ik), h("span", {}, m.label)));
    });
    side.appendChild(h("button", { class: "nav", onclick: function () { konfirmasi("Keluar", "Keluar dari akun ini?", "Keluar").then(function (y) { if (y) keluar(); }); } }, ik("out"), "Keluar"));
    tampil(h("div", { class: "shell" }, side, h("div", { class: "utama" },
      h("header", { class: "atas" }, h("div", { class: "id" }, h("img", { src: "logo-sekolah.png", alt: "" }), h("span", {}, "SDIT Al-Istiqomah")),
        h("div", { class: "u" }, h("div", {}, PROFIL.nama), h("div", { class: "kecil" }, PROFIL.peranLabel))),
      h("main", {}, isi), bawah)));
    pindah(MENU.some(function (m) { return m.id === TAB; }) ? TAB : "beranda");
    setTimeout(prefetch, 1200);
  }
  /* Isi cache layar di latar belakang (satu per satu) agar kunjungan pertama ke menu terasa seketika. */
  var PRA = { akun: ["apiAdminDaftarAkun"], pengaturan: ["apiPengaturanDaftar"] };
  function prefetch() {
    var urut = MENU.map(function (m) { return m.id; }).filter(function (k) { return PRA[k] && !CACHE_LAYAR[k]; });
    (function lanjut() {
      var k = urut.shift(); if (!k || !TOKEN) return;
      apiS(PRA[k][0]).then(function (d) { if (!CACHE_LAYAR[k]) CACHE_LAYAR[k] = { d: d }; }, function () { }).then(lanjut);
    })();
  }
  function pindah(t) {
    TAB = t; var nav = ++NAV;
    document.querySelectorAll("[data-t]").forEach(function (b) { if (b.dataset.t === t) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    var isi = $("#isi"); isi.textContent = ""; isi.appendChild(h("p", { class: "kecil" }, "Memuat..."));
    var f = LAYAR[t] || LAYAR.beranda;
    Promise.resolve().then(function () { return f(isi); }).catch(function (e) {
      if (TOKEN && nav === NAV) { isi.textContent = ""; isi.appendChild(h("div", { class: "card" }, h("p", { class: "galat" }, e.message), h("button", { class: "btn sek", type: "button", onclick: function () { pindah(t); } }, "Coba lagi"))); }
    });
    isi.focus({ preventScroll: true });
  }
  function ganti(isi, node) { if (!isi.isConnected) return; isi.textContent = ""; isi.appendChild(node); }

  /* ---------- layar ---------- */
  function skeleton() {
    return h("div", {}, h("div", { class: "skel judul" }), [1, 2].map(function () { return h("div", { class: "card" }, h("div", { class: "skel baris" }), h("div", { class: "skel baris pendek" })); }));
  }
  /* Tampilkan data lama dari cache layar SEGERA, lalu segarkan di latar belakang (bila berubah, gambar ulang). */
  function tampilData(isi, kunci, ambil, gambar) {
    var nav = NAV, c = CACHE_LAYAR[kunci];
    function aktif() { return nav === NAV && isi.isConnected; }
    isi.textContent = "";
    if (c) gambar(isi, c.d); else isi.appendChild(skeleton());
    return ambil().then(function (d) {
      var sama = c && JSON.stringify(c.d) === JSON.stringify(d);
      CACHE_LAYAR[kunci] = { d: d };
      if (aktif() && !sama) { isi.textContent = ""; gambar(isi, d); }
    }, function (e) { if (!aktif()) return; if (c) toast(e.message, true); else throw e; });
  }
  var TAHAP = [["Fondasi: masuk, peran, pengaturan, audit", "F1", true], ["Data master dan kalender", "F2"], ["Pendaftaran ekskul", "F3"], ["Kehadiran, QR, dokumentasi", "F4"], ["Izin dan pengganti", "F5"], ["Laporan dan cetak", "F6"], ["Penilaian", "F7"], ["Pengumuman dan pesan", "F8"]];
  var LAYAR = {};
  LAYAR.beranda = function (isi) {
    var w = PROFIL.waktuServer;
    var kartu = [h("div", { class: "card" }, h("h3", {}, "Status sistem"), h("p", {}, "Versi ", PROFIL.versi || "-", " (paket F1)"), h("p", { class: "kecil" }, "Waktu server: ", waktu(w)),
      h("p", { class: "kecil" }, "Sesi berlaku sampai: ", waktu(PROFIL.kedaluwarsa))),
      h("div", { class: "card" }, h("h3", {}, "Tahap pengerjaan"), h("p", { class: "kecil" }, "Menu data ekskul belum tersedia; dikerjakan bertahap."),
        h("ul", { class: "periksa" }, TAHAP.map(function (x) { return h("li", {}, h("span", { class: "chip " + (x[2] ? "ok" : "tunggu") }, x[2] ? "Aktif" : "Belum (" + x[1] + ")"), " ", x[0]); })))];
    if (punya("akun", "T")) kartu.push(h("div", { class: "card" }, h("h3", {}, "Pintasan Admin"), h("div", { class: "aksi" },
      h("button", { class: "btn", type: "button", onclick: function () { pindah("akun"); } }, "Kelola akun"), h("button", { class: "btn sek", type: "button", onclick: function () { pindah("pengaturan"); } }, "Pengaturan"))));
    ganti(isi, h("div", {}, h("h2", {}, "Dashboard " + PROFIL.peranLabel), h("p", {}, "Selamat datang, ", PROFIL.nama, "."), h("div", { class: "grid" }, kartu)));
  };

  function dlgSandi(judul, idLogin, sandi) {
    var kotak = h("div", { class: "rahasia" }, sandi);
    dlg(judul, h("div", {}, h("p", {}, "ID masuk: ", h("b", {}, idLogin)), h("p", {}, "Kata sandi/PIN sementara (hanya tampil sekali, pengguna wajib menggantinya saat masuk):"), kotak,
      h("p", { class: "kecil" }, "Sampaikan langsung kepada pengguna. Jangan kirim lewat WhatsApp atau grup.")),
      [{ t: "Salin", sek: 1, fn: function () { if (navigator.clipboard) navigator.clipboard.writeText(sandi).then(function () { toast("Disalin"); }); return false; } }, { t: "Selesai" }]);
  }
  function gambarAkun(isi, d) {
    {
      var cari = h("input", { type: "search", placeholder: "Cari nama atau ID", "aria-label": "Cari akun" }), daftar = h("div", { class: "daftar-akun" });
      function gambar() {
        var q = cari.value.trim().toLowerCase(); daftar.textContent = "";
        var rows = d.daftar.filter(function (a) { return !q || a.nama.toLowerCase().indexOf(q) >= 0 || a.idLogin.toLowerCase().indexOf(q) >= 0; });
        if (!rows.length) daftar.appendChild(h("p", { class: "kecil" }, "Tidak ada akun."));
        rows.forEach(function (a) {
          var aksi = [];
          if (d.bisaKelola && a.peran !== "ADMIN") {
            aksi.push(h("button", { class: "btn sek kecil", type: "button", onclick: function (e) { resetSandi(a, e.target); } }, "Reset sandi"));
            if (a.terkunci) aksi.push(h("button", { class: "btn sek kecil", type: "button", onclick: function (e) { sibuk(e.target, "...", function () { return apiS("apiAdminBukaKunci", a.id); }).then(function () { toast("Kunci dibuka"); pindah("akun"); }).catch(function (x) { toast(x.message, true); }); } }, "Buka kunci"));
            aksi.push(h("button", { class: "btn sek kecil", type: "button", onclick: function () { ubahStatus(a); } }, a.status === "AKTIF" ? "Nonaktifkan" : "Aktifkan"));
          }
          daftar.appendChild(h("div", { class: "card akun-kartu" },
            h("div", { class: "akun-info" }, h("b", {}, a.nama), h("div", { class: "kecil" }, a.idLogin, " · ", PERAN[a.peran] || a.peran),
              h("div", { class: "chips" }, h("span", { class: "chip " + (a.status === "AKTIF" ? "ok" : "bahaya") }, a.status), a.terkunci ? h("span", { class: "chip tunggu" }, "Terkunci") : null, a.wajibGanti ? h("span", { class: "chip tunggu" }, "Belum ganti sandi") : null),
              h("div", { class: "kecil" }, "Terakhir masuk: ", a.terakhirLogin ? waktu(a.terakhirLogin) : "belum pernah")),
            aksi.length ? h("div", { class: "aksi" }, aksi) : null));
        });
      }
      cari.value = QAKUN; cari.addEventListener("input", function () { QAKUN = cari.value; gambar(); }); gambar();
      ganti(isi, h("div", {}, h("div", { class: "kepala" }, h("h2", {}, "Akun pengguna"), d.bisaKelola ? h("button", { class: "btn", type: "button", onclick: formAkun }, "Tambah akun") : null), cari, h("p", { class: "kecil jumlah" }, d.daftar.length + " akun"), daftar));
    }
  }
  LAYAR.akun = function (isi) { return tampilData(isi, "akun", function () { return apiS("apiAdminDaftarAkun"); }, gambarAkun); };
  var PERAN = { ADMIN: "Admin", KEPSEK: "Kepala Sekolah", KOORDINATOR: "Koordinator", PEMBINA: "Pembina", SISWA: "Siswa" };
  function resetSandi(a, btn) {
    konfirmasi("Reset kata sandi", "Buat kata sandi sementara baru untuk " + a.nama + "? Sesi aktifnya akan dicabut.", "Reset").then(function (y) {
      if (!y) return;
      sibuk(btn, "...", function () { return apiS("apiAdminResetSandi", a.id); }).then(function (r) { dlgSandi("Kata sandi sementara baru", r.idLogin, r.sandiBaru); pindah("akun"); }).catch(function (e) { toast(e.message, true); });
    });
  }
  function ubahStatus(a) {
    if (a.status === "AKTIF") {
      var al = h("input", { id: "alasan", maxlength: 200, "aria-label": "Alasan" });
      dlg("Nonaktifkan " + a.nama, h("div", {}, h("label", { for: "alasan" }, "Alasan (wajib)"), al), [{ t: "Batal", sek: 1 }, { t: "Nonaktifkan", bahaya: 1, fn: function () {
        if (!al.value.trim()) return Promise.reject(new Error("Alasan wajib diisi"));
        return apiS("apiAdminUbahStatus", a.id, "NONAKTIF", al.value).then(function () { toast("Akun dinonaktifkan"); pindah("akun"); });
      } }]);
    } else apiS("apiAdminUbahStatus", a.id, "AKTIF", "").then(function () { toast("Akun diaktifkan"); pindah("akun"); }).catch(function (e) { toast(e.message, true); });
  }
  function formAkun() {
    var jenis = h("select", { id: "fj" }, h("option", { value: "STAF" }, "Staf (Pembina/Koordinator/Kepala Sekolah)"), h("option", { value: "SISWA" }, "Siswa"));
    var peran = h("select", { id: "fp" }, h("option", { value: "PEMBINA" }, "Pembina Ekskul"), h("option", { value: "KOORDINATOR" }, "Koordinator Ekskul"), h("option", { value: "KEPSEK" }, "Kepala Sekolah"));
    var idl = h("input", { id: "fi", autocapitalize: "off", spellcheck: "false" }), nama = h("input", { id: "fn", maxlength: 80 }), niy = h("input", { id: "fy", maxlength: 30 });
    var idLabel = h("label", { for: "fi" }, "ID masuk (NIY atau email)"), pw = h("div", {}, h("label", { for: "fp" }, "Peran"), peran, h("label", { for: "fy" }, "NIY (opsional)"), niy);
    jenis.addEventListener("change", function () { var s = jenis.value === "SISWA"; pw.hidden = s; idLabel.textContent = s ? "NISN (10 angka)" : "ID masuk (NIY atau email)"; });
    dlg("Tambah akun", h("div", {}, h("label", { for: "fj" }, "Jenis akun"), jenis, h("label", { for: "fn" }, "Nama lengkap"), nama, idLabel, idl, pw), [{ t: "Batal", sek: 1 }, { t: "Buat akun", fn: function () {
      var f = { jenis: jenis.value, nama: nama.value, idLogin: idl.value, peran: peran.value, niy: niy.value };
      return apiS("apiAdminBuatAkun", f).then(function (r) { pindah("akun"); dlgSandi("Akun dibuat", r.idLogin, r.sandiAwal); return "TETAP"; });
    } }]);
  }

  function gambarPengaturan(isi, d) {
    {
      var grup = []; d.item.forEach(function (x) { if (grup.indexOf(x.grup) < 0) grup.push(x.grup); });
      var inputs = {};
      var kotak = grup.map(function (g, i) {
        return h("details", { class: "card", open: i === 0 }, h("summary", {}, g), d.item.filter(function (x) { return x.grup === g; }).map(function (x) {
          var id = "pg_" + x.kunci, el;
          if (x.tipe === "YA_TIDAK" || x.tipe === "PILIHAN") { var op = x.tipe === "YA_TIDAK" ? ["YA", "TIDAK"] : x.opsi; el = h("select", { id: id }, op.map(function (o) { return h("option", { value: o, selected: o === x.nilai }, o); })); }
          else el = h("input", { id: id, value: x.nilai, maxlength: 300 });
          if (!d.bisaUbah || !x.ubah) el.disabled = true; inputs[x.kunci] = { el: el, awal: x.nilai };
          return h("div", {}, h("label", { for: id }, x.kunci), el, h("div", { class: "kecil" }, x.keterangan));
        }));
      });
      var simpan = h("button", { class: "btn", type: "button" }, "Simpan pengaturan"), gal = h("div", { class: "galat", role: "alert" });
      simpan.addEventListener("click", function () {
        var u = {}; Object.keys(inputs).forEach(function (k) { if (!inputs[k].el.disabled && inputs[k].el.value.trim() !== inputs[k].awal) u[k] = inputs[k].el.value.trim(); });
        if (!Object.keys(u).length) return toast("Tidak ada perubahan");
        gal.textContent = ""; sibuk(simpan, "Menyimpan...", function () { return apiS("apiPengaturanSimpan", u); }).then(function (r) { toast(r.diubah + " pengaturan disimpan"); pindah("pengaturan"); }).catch(function (e) { gal.textContent = e.message; });
      });
      var cekBtn = h("button", { class: "btn sek", type: "button" }, "Periksa sistem");
      cekBtn.addEventListener("click", function () {
        sibuk(cekBtn, "Memeriksa...", function () { return apiS("apiPeriksaSistem"); }).then(function (r) {
          dlg("Hasil periksa sistem", h("ul", { class: "periksa" }, r.butir.map(function (b) { return h("li", {}, h("span", { class: "chip " + (b.ok ? "ok" : "bahaya") }, b.ok ? "OK" : "GAGAL"), " ", b.butir, b.catatan ? h("span", { class: "kecil" }, " - " + b.catatan) : null); })));
        }).catch(function (e) { toast(e.message, true); });
      });
      var flag = h("details", { class: "card" }, h("summary", {}, "Fitur (hanya baca di F1)"), d.flag.map(function (f) { return h("p", {}, h("span", { class: "chip " + (f.aktif === "YA" ? "ok" : "") }, f.aktif), " ", f.kunci, h("span", { class: "kecil" }, " - " + f.keterangan)); }));
      ganti(isi, h("div", {}, h("h2", {}, "Pengaturan"), d.bisaUbah ? null : h("p", { class: "kecil" }, "Anda hanya dapat melihat."), kotak, flag,
        d.bisaUbah ? h("div", { class: "aksi" }, simpan, cekBtn) : null, gal));
    }
  }
  LAYAR.pengaturan = function (isi) { return tampilData(isi, "pengaturan", function () { return apiS("apiPengaturanDaftar"); }, gambarPengaturan); };


  LAYAR.audit = function (isi) {
    var q = h("input", { type: "search", placeholder: "Saring jenis aksi (mis. LOGIN)", "aria-label": "Saring aksi" }), hasil = h("div", { class: "gulir" });
    function muat() {
      return apiS("apiAuditDaftar", { aksi: q.value, batas: 100 }).then(function (d) {
        hasil.textContent = "";
        hasil.appendChild(h("p", { class: "kecil" }, "Menampilkan " + d.baris.length + " dari " + d.total + " catatan terbaru"));
        hasil.appendChild(h("table", { class: "tabel" }, h("thead", {}, h("tr", {}, ["Waktu", "Pengguna", "Aksi", "Hasil", "Keterangan"].map(function (x) { return h("th", {}, x); }))),
          h("tbody", {}, d.baris.map(function (r) { return h("tr", {}, h("td", {}, waktu(r.waktu)), h("td", {}, r.pengguna, h("div", { class: "kecil" }, r.peran)), h("td", {}, r.aksi), h("td", {}, h("span", { class: "chip " + (r.hasil === "OK" ? "ok" : "bahaya") }, r.hasil)), h("td", {}, r.alasan)); }))));
      });
    }
    var t; q.addEventListener("input", function () { clearTimeout(t); t = setTimeout(function () { muat().catch(function (e) { toast(e.message, true); }); }, 400); });
    ganti(isi, h("div", {}, h("h2", {}, "Log audit"), q, hasil));
    return muat();
  };

  function infoMasuk() {
    var m = null; try { m = JSON.parse(localStorage.getItem("sme.ukurMasuk") || "null"); } catch (e) { }
    return m ? h("p", {}, h("b", {}, "Masuk terakhir: "), (m.total / 1000).toFixed(1) + " s total, " + (m.server === undefined ? "-" : (m.server / 1000).toFixed(1)) + " s di server") : null;
  }
  LAYAR.profil = function (isi) {
    ganti(isi, h("div", {}, h("h2", {}, "Profil"),
      h("div", { class: "card" }, h("p", {}, h("b", {}, PROFIL.nama)), h("p", { class: "kecil" }, PROFIL.peranLabel, " · ", PROFIL.idLogin)),
      h("div", { class: "card" }, layarGanti(false)),
      h("div", { class: "card" }, h("img", { src: "logo-sme.png", alt: "Logo SME", width: 96, height: 96 }), h("h3", {}, "Tentang aplikasi"),
        h("p", {}, "SME - Sistem Manajemen Ekskul"), h("p", { class: "kecil" }, "Versi ", PROFIL.versi || "-", " (F1, fondasi)"), h("p", { class: "kecil" }, "© 2026 SDIT Al-Istiqomah Prabumulih")),
      h("div", { class: "card" }, h("h3", {}, "Kecepatan (diagnostik)"), h("p", { class: "kecil" }, "Waktu tiap permintaan ke server. Tangkap layar bagian ini bila diminta."), infoMasuk(),
        UKUR.length ? h("div", { class: "gulir" }, h("table", { class: "tabel" }, h("thead", {}, h("tr", {}, ["Fungsi", "Total", "Di server"].map(function (x) { return h("th", {}, x); }))),
          h("tbody", {}, UKUR.map(function (u) { return h("tr", {}, h("td", {}, u.fn.replace(/^api/, "")), h("td", {}, (u.total / 1000).toFixed(1) + " s"), h("td", {}, u.server === undefined ? "-" : (u.server / 1000).toFixed(1) + " s")); })))) : h("p", { class: "kecil" }, "Belum ada data.")),
      h("button", { class: "btn sek", type: "button", onclick: keluar }, "Keluar")));
  };

  /* ---------- mulai ---------- */
  function banner() { var b = $("#banner"); b.hidden = navigator.onLine; b.textContent = navigator.onLine ? "" : "Anda sedang offline. Perubahan tidak dapat dikirim."; }
  window.addEventListener("online", banner); window.addEventListener("offline", banner); banner();

  function awal() {
    var t = null; try { t = localStorage.getItem(KUNCI); } catch (e) { }
    var min = new Promise(function (r) { setTimeout(r, 700); });
    if (!t) return min.then(function () { layarLogin(); });
    TOKEN = t;
    var pc = null; try { pc = JSON.parse(localStorage.getItem("sme.profil") || "null"); } catch (e) { }
    if (pc && pc.id && !pc.wajibGanti) {            // buka seketika dari profil tersimpan, verifikasi di latar belakang
      PROFIL = pc; mulaiApp();
      return api("apiProfil", [t]).then(function (p) {
        var beda = JSON.stringify(p.izin) !== JSON.stringify(PROFIL.izin) || p.wajibGanti !== PROFIL.wajibGanti;
        PROFIL = p; simpanProfil(); if (beda) mulaiApp();
      }).catch(function () { /* SESI ditangani api(); gangguan jaringan: tetap di layar */ });
    }
    return Promise.all([api("apiProfil", [t]).then(function (p) { return { p: p }; }).catch(function (e) { return { e: e }; }), min]).then(function (x) {
      var r = x[0];
      if (r.p) { PROFIL = r.p; return mulaiApp(); }
      if (r.e.kode === "SESI") return;                      // api() sudah menampilkan layar masuk
      tampil(h("main", { class: "isi" }, h("div", { class: "card" }, h("h2", {}, "Tidak dapat terhubung"), h("p", {}, r.e.message), h("button", { class: "btn", type: "button", onclick: function () { location.reload(); } }, "Coba lagi"))));
    });
  }
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").then(function (reg) {
      function tawar(w) { var d = h("button", { class: "btn kecil", type: "button" }, "Muat ulang"); var t = $("#toast"); t.textContent = "Versi baru tersedia. "; t.className = "toast"; t.appendChild(d); t.hidden = false; d.addEventListener("click", function () { w.postMessage("LEWATI_MENUNGGU"); }); }
      if (reg.waiting && navigator.serviceWorker.controller) tawar(reg.waiting);
      reg.addEventListener("updatefound", function () { var w = reg.installing; if (w) w.addEventListener("statechange", function () { if (w.state === "installed" && navigator.serviceWorker.controller) tawar(w); }); });
    }).catch(function () { });
    navigator.serviceWorker.addEventListener("controllerchange", function () { if (!window.__sudahMuat) { window.__sudahMuat = 1; location.reload(); } });
  }
  awal();
})();
