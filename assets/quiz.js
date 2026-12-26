"use strict";
const get = id => document.getElementById(id);
const bank = JSON.parse(get("bank").textContent);
let index = 0, score = 0;

function showScore() {
  get("score").textContent = `Đúng ${score}/${bank.length}`;
}

function present() {
  const q = bank[index];
  get("position").textContent = `Câu ${index + 1}/${bank.length} · Số ${q.id}`;
  get("question").textContent = q.prompt;
  get("feedback").textContent = "";
  get("next").hidden = true;
  const buttons = q.options.map((option, i) => {
    const button = document.createElement("button");
    button.textContent = `${i + 1}. ${option}`;
    button.onclick = () => {
      buttons.forEach(b => b.disabled = true);
      const ok = i + 1 === q.correct;
      if (ok) score++;
      else button.className = "wrong";
      buttons[q.correct - 1].className = "correct";
      showScore();
      document.querySelector("progress").value = index + 1;
      const last = index + 1 === bank.length;
      get("next").hidden = last;
      get("feedback").textContent = (ok ? "Chính xác! " : "Chưa đúng. ") +
        `Đáp án ${q.correct}. ${q.explanation}` + (last ? ` Kết quả cuối cùng: ${score}/${bank.length}.` : "");
    };
    return button;
  });
  get("answers").replaceChildren(...buttons);
  showScore();
}
get("next").onclick = () => {
  index++;
  present();
  get("question").focus();
};
get("retry").onclick = () => {
  index = score = 0;
  document.querySelector("progress").value = 0;
  present();
  get("question").focus();
};
present();

const fold = value => value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
const rows = Array.from(document.querySelectorAll("tbody tr"));
get("search").oninput = event => {
  const term = fold(event.target.value);
  const exact = rows.some(row => fold(row.cells[0].textContent) === term);
  let count = 0;
  for (const row of rows) {
    const id = fold(row.cells[0].textContent);
    const vehicle = fold(row.cells[1].textContent);
    row.hidden = exact ? term !== id : !(id.startsWith(term) ||
      term.split(/\s+/).every(word => vehicle.includes(word) || word === "xe"));
    if (!row.hidden) count++;
  }
  get("count").textContent = count ? `Hiển thị ${count}/15 hạng` : "Không tìm thấy hạng phù hợp.";
};
