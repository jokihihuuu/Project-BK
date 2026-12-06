document.getElementById("playerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = document.getElementById("playerName").value.trim();
  const school = document.getElementById("schoolName").value.trim();
  const grade = document.getElementById("grade").value;
  if (name.length < 2 || name.length > 80) {
    if (typeof showWarning === "function") {
      await showWarning("Nama pemain wajib diisi antara 2 sampai 80 karakter.");
    }
    return;
  }
  if (!grade) {
    if (typeof showWarning === "function") {
      await showWarning("Silakan pilih jenjang / kelas terlebih dahulu.");
    }
    return;
  }
  sessionStorage.setItem("cyberSmartPlayer", JSON.stringify({ name, school, grade }));
  window.location.href = "/game";
});
