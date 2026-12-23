import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc, updateDoc, increment, arrayUnion, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// 学科マスター（管理画面から追加された問題は各学科の questions に自動追加されます）
const QUIZ_DATA = {
  Ns: { name: "看護学科", questions: [] },
  PT: { name: "理学療法学科", questions: [] },
  OT: { name: "作業療法学科", questions: [] },
  CW: { name: "介護福祉学科", questions: [] },
  IS: { name: "情報システム学科", questions: [] }
};

document.addEventListener('DOMContentLoaded', () => {
  const deptSelect = document.getElementById('deptSelect');
  const remainingCountBadge = document.getElementById('remainingCountBadge');
  const startQuizBtn = document.getElementById('startQuizBtn');
  const completedBox = document.getElementById('completedBox');
  const quizBox = document.getElementById('quizBox');
  const questionNumber = document.getElementById('questionNumber');
  const questionText = document.getElementById('questionText');
  const choicesContainer = document.getElementById('choicesContainer');
  const resultBox = document.getElementById('resultBox');
  const nextQuizBtn = document.getElementById('nextQuizBtn');

  let currentUser = null;
  let answeredQuizIds = [];
  let currentQuestion = null;

  function getUnansweredQuestions(deptKey) {
    const allQuestions = QUIZ_DATA[deptKey]?.questions || [];
    return allQuestions.filter((q) => !answeredQuizIds.includes(q.id));
  }

  function updateAllBadges() {
    Object.keys(QUIZ_DATA).forEach((key) => {
      const badgeEl = document.getElementById(`status-${key}`);
      if (!badgeEl) return;
      const total = QUIZ_DATA[key].questions.length;
      const rem = getUnansweredQuestions(key).length;

      if (total === 0) {
        badgeEl.textContent = "準備中";
        badgeEl.classList.add('done');
      } else if (rem === 0) {
        badgeEl.textContent = "すべて回答済み";
        badgeEl.classList.add('done');
      } else {
        badgeEl.textContent = `未回答 ${rem} 問`;
        badgeEl.classList.remove('done');
      }
    });
  }

  function updateDepartmentStatus() {
    updateAllBadges();

    const deptKey = deptSelect.value;
    const totalCount = QUIZ_DATA[deptKey].questions.length;
    const unanswered = getUnansweredQuestions(deptKey);

    quizBox.classList.add('hidden');
    resultBox.classList.add('hidden');
    nextQuizBtn.classList.add('hidden');

    if (totalCount === 0) {
      remainingCountBadge.textContent = "この学科の問題はまだ登録されていません";
      startQuizBtn.disabled = true;
      completedBox.classList.add('hidden');
      return;
    }

    remainingCountBadge.textContent = `未回答：${unanswered.length}問 / 全${totalCount}問`;

    if (unanswered.length === 0) {
      startQuizBtn.disabled = true;
      completedBox.classList.remove('hidden');
    } else {
      startQuizBtn.disabled = false;
      completedBox.classList.add('hidden');
    }
  }

  function showNextQuestion() {
    const deptKey = deptSelect.value;
    const unanswered = getUnansweredQuestions(deptKey);

    if (unanswered.length === 0) {
      updateDepartmentStatus();
      return;
    }

    currentQuestion = unanswered[0];
    const totalCount = QUIZ_DATA[deptKey].questions.length;
    const currentIndex = totalCount - unanswered.length + 1;

    completedBox.classList.add('hidden');
    quizBox.classList.remove('hidden');
    resultBox.classList.add('hidden');
    nextQuizBtn.classList.add('hidden');

    questionNumber.textContent = `${QUIZ_DATA[deptKey].name} クイズ（第 ${currentIndex} 問 / 全 ${totalCount} 問）`;
    questionText.textContent = currentQuestion.question;
    choicesContainer.innerHTML = "";

    const letters = ["A", "B", "C", "D"];
    currentQuestion.choices.forEach((choiceText, index) => {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="choice-letter">${letters[index]}</span><span>${choiceText}</span>`;
      btn.addEventListener('click', () => handleAnswer(index, btn));
      choicesContainer.appendChild(btn);
    });
  }

  async function handleAnswer(selectedIndex, selectedBtn) {
    const allBtns = choicesContainer.querySelectorAll('.choice-btn');
    allBtns.forEach((btn) => (btn.disabled = true));

    const isCorrect = selectedIndex === currentQuestion.answer;
    const deptKey = deptSelect.value;
    const deptName = QUIZ_DATA[deptKey].name;

    allBtns[currentQuestion.answer].classList.add('correct');
    if (!isCorrect) {
      selectedBtn.classList.add('wrong');
    }

    answeredQuizIds.push(currentQuestion.id);

    try {
      const userRef = doc(db, "users", currentUser.uid);

      if (isCorrect) {
        const nowStr = new Date().toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' });

        await updateDoc(userRef, {
          answeredQuizzes: arrayUnion(currentQuestion.id),
          points: increment(10),
          history: arrayUnion({
            quizId: currentQuestion.id,
            createdAt: nowStr,
            event: "学科クイズ正解",
            department: deptName,
            points: 10
          })
        });

        resultBox.className = 'result-feedback win';
        resultBox.innerHTML = `<strong>⭕ 正解！ 10pt 獲得しました！</strong><br>${currentQuestion.explanation || ""}`;
      } else {
        await updateDoc(userRef, {
          answeredQuizzes: arrayUnion(currentQuestion.id)
        });

        resultBox.className = 'result-feedback lose';
        resultBox.innerHTML = `<strong>❌ 残念、不正解…</strong><br>${currentQuestion.explanation || ""}`;
      }
    } catch (error) {
      console.error("クイズ結果保存エラー:", error);
      alert("結果の保存に失敗しました。通信環境を確認してください。");
    }

    resultBox.classList.remove('hidden');
    updateAllBadges();

    const remaining = getUnansweredQuestions(deptKey).length;
    const totalCount = QUIZ_DATA[deptKey].questions.length;
    remainingCountBadge.textContent = `未回答：${remaining}問 / 全${totalCount}問`;

    if (remaining > 0) {
      nextQuizBtn.textContent = "次の問題へ";
      nextQuizBtn.classList.remove('hidden');
    } else {
      startQuizBtn.disabled = true;
      nextQuizBtn.textContent = "完了（この学科は全て回答しました）";
      nextQuizBtn.classList.remove('hidden');
    }
  }

  deptSelect.addEventListener('change', updateDepartmentStatus);
  startQuizBtn.addEventListener('click', showNextQuestion);
  nextQuizBtn.addEventListener('click', showNextQuestion);

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      alert("ログインが必要です");
      window.location.href = 'login.html';
      return;
    }

    currentUser = user;

    try {
      // 1. ユーザーの回答済みID取得
      const userSnap = await getDoc(doc(db, "users", user.uid));
      if (userSnap.exists()) {
        answeredQuizIds = userSnap.data().answeredQuizzes || [];
      }

      // 2. 管理画面（quizzesコレクション）から全問題を取得して学科ごとに振り分け
      const quizSnap = await getDocs(collection(db, "quizzes"));
      quizSnap.forEach((docSnap) => {
        const q = docSnap.data();
        if (QUIZ_DATA[q.department]) {
          QUIZ_DATA[q.department].questions.push({
            id: docSnap.id, // FirestoreのドキュメントIDを問題IDとして使用
            question: q.question,
            choices: q.choices,
            answer: Number(q.answer),
            explanation: q.explanation || `正解は「${Number(q.answer) + 1}番」です！`
          });
        }
      });

      updateDepartmentStatus();
    } catch (error) {
      console.error("クイズ読み込みエラー:", error);
      remainingCountBadge.textContent = "読み込みエラー";
    }
  });
});