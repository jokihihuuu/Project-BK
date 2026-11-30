document.getElementById("playerForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.getElementById("playerName").value.trim();
  const school = document.getElementById("schoolName").value.trim();
  const grade = document.getElementById("grade").value;
  if (!name || !grade) return;
  sessionStorage.setItem("cyberSmartPlayer", JSON.stringify({ name, school, grade }));
  window.location.href = "/game";
});
