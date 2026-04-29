const $ = (id) => document.getElementById(id);

// State
let questions = [];
let current = 0;
let score = 0;
let answered = false;
let userAnswers = [];

// UI helpers
function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
}

// === Setup Screen ===
const countInput = $("count");
const countDisplay = $("count-display");
countInput.addEventListener("input", () => {
  countDisplay.textContent = countInput.value;
});

const quizForm = $("quiz-form");
const generateBtn = $("generate-btn");
const btnText = generateBtn.querySelector(".btn-text");
const btnSpinner = generateBtn.querySelector(".btn-spinner");
const errorMsg = $("error-msg");

quizForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const topic = $("topic").value.trim();
  const count = parseInt(countInput.value);

  errorMsg.classList.add("hidden");
  generateBtn.disabled = true;
  btnText.classList.add("hidden");
  btnSpinner.classList.remove("hidden");

  try {
    const res = await fetch("/api/generate-quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, count }),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Failed to generate quiz.");
    }

    startQuiz(data.questions);
  } catch (err) {
    errorMsg.textContent = err.message;
    errorMsg.classList.remove("hidden");
  } finally {
    generateBtn.disabled = false;
    btnText.classList.remove("hidden");
    btnSpinner.classList.add("hidden");
  }
});

// === Quiz Logic ===
const LABELS = ["A", "B", "C", "D"];

function startQuiz(qs) {
  questions = qs;
  current = 0;
  score = 0;
  answered = false;
  userAnswers = [];
  showScreen("quiz-screen");
  renderQuestion();
}

function renderQuestion() {
  answered = false;
  const q = questions[current];
  const total = questions.length;

  // Progress
  $("progress-fill").style.width = `${(current / total) * 100}%`;
  $("progress-text").textContent = `${current + 1} / ${total}`;
  $("score-badge").textContent = `Score: ${score}`;

  // Question
  $("question-text").textContent = q.question;

  // Choices
  const list = $("choices-list");
  list.innerHTML = "";
  q.choices.forEach((choice, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="choice-label">${LABELS[i]}</span><span>${escapeHtml(choice)}</span>`;
    li.addEventListener("click", () => selectAnswer(i));
    list.appendChild(li);
  });

  // Feedback / next
  const feedback = $("feedback");
  feedback.className = "feedback hidden";
  feedback.classList.add("hidden");
  $("next-btn").classList.add("hidden");
}

function selectAnswer(index) {
  if (answered) return;
  answered = true;

  const q = questions[current];
  const correct = q.correct;
  const isCorrect = index === correct;

  if (isCorrect) score++;
  userAnswers.push({ selected: index, correct });

  const items = $("choices-list").children;
  for (let i = 0; i < items.length; i++) {
    items[i].classList.add("disabled");
    if (i === correct) items[i].classList.add("correct");
    else if (i === index && !isCorrect) items[i].classList.add("wrong");
  }

  const feedback = $("feedback");
  feedback.classList.remove("hidden");
  if (isCorrect) {
    feedback.className = "feedback correct-fb";
    $("feedback-msg").textContent = "✓ Correct!";
    $("explanation").textContent = "";
  } else {
    feedback.className = "feedback wrong-fb";
    $("feedback-msg").textContent = "✗ Incorrect";
    $("explanation").textContent = `The correct answer was: ${LABELS[correct]}. ${q.choices[correct]}`;
  }

  $("next-btn").classList.remove("hidden");
  $("next-btn").textContent =
    current + 1 < questions.length ? "Next Question →" : "See Results →";
}

$("next-btn").addEventListener("click", () => {
  current++;
  if (current < questions.length) {
    renderQuestion();
  } else {
    showResults();
  }
});

$("back-btn").addEventListener("click", () => {
  showScreen("setup-screen");
});

// === Results ===
function showResults() {
  const total = questions.length;
  const pct = Math.round((score / total) * 100);

  $("result-score").textContent = `${score} / ${total} (${pct}%)`;

  let emoji, title, msg;
  if (pct === 100) { emoji = "🏆"; title = "Perfect Score!"; msg = "Outstanding! You got every question right."; }
  else if (pct >= 80) { emoji = "🎉"; title = "Excellent!"; msg = "Great job! You really know this topic."; }
  else if (pct >= 60) { emoji = "👍"; title = "Good Work!"; msg = "Solid effort. A bit more study and you'll ace it."; }
  else if (pct >= 40) { emoji = "📚"; title = "Keep Practicing"; msg = "You're getting there. Review the material and try again."; }
  else { emoji = "💪"; title = "Don't Give Up!"; msg = "This topic needs more practice. You can do it!"; }

  $("result-emoji").textContent = emoji;
  $("result-title").textContent = title;
  $("result-msg").textContent = msg;

  // Review list
  const reviewList = $("review-list");
  reviewList.innerHTML = "";
  questions.forEach((q, i) => {
    const ua = userAnswers[i];
    const isCorrect = ua.selected === ua.correct;
    const div = document.createElement("div");
    div.className = `review-item ${isCorrect ? "correct" : "wrong"}`;
    div.innerHTML = `
      <span class="review-icon">${isCorrect ? "✓" : "✗"}</span>
      <div>
        <div class="review-q">${escapeHtml(q.question)}</div>
        <div class="review-a">
          ${isCorrect
            ? `<span>${LABELS[ua.correct]}. ${escapeHtml(q.choices[ua.correct])}</span>`
            : `Your answer: ${LABELS[ua.selected]}. ${escapeHtml(q.choices[ua.selected])} &nbsp;·&nbsp; Correct: <span>${LABELS[ua.correct]}. ${escapeHtml(q.choices[ua.correct])}</span>`
          }
        </div>
      </div>`;
    reviewList.appendChild(div);
  });

  showScreen("results-screen");
}

$("retry-btn").addEventListener("click", () => {
  startQuiz(questions);
});

$("new-quiz-btn").addEventListener("click", () => {
  showScreen("setup-screen");
});

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
