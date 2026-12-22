import { auth, db } from './firebase-config.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc, collection, getDocs, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', () => {
  // ホームに戻ったら交換予約データをリセット
  localStorage.removeItem('exchange_item');

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      // 1. ユーザー情報の取得
      const userDocRef = doc(db, "users", user.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (userDocSnap.exists()) {
        const data = userDocSnap.data();
        const calculatedGrade = getCalculatedGrade(data);

        const userSchoolEl = document.getElementById('userSchool');
        const userNameEl = document.getElementById('userName');
        const userTypeEl = document.getElementById('userType');
        const userPointsEl = document.getElementById('userPoints');

        if (userSchoolEl) userSchoolEl.textContent = data.school || data.schoolName || "";
        if (userNameEl) userNameEl.innerHTML = `${data.name}`;
        if (userTypeEl) userTypeEl.textContent = calculatedGrade;
        if (userPointsEl) userPointsEl.innerHTML = `${data.points ?? 0} <span class="unit">pt</span>`;
      }

      // 2. イベント情報の取得（最新3件＋すべて見る）
      await loadHomeEvents();
    } else {
      window.location.href = 'login.html';
    }
  });

  // ログアウトボタン処理
  const logoutBtn = document.querySelector('.sub-link.logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      await signOut(auth);
      window.location.href = 'login.html';
    });
  }
});

// イベント読み込み＆3件表示切り替え
async function loadHomeEvents() {
  const listEl = document.getElementById('homeEventList');
  const toggleBtn = document.getElementById('toggleAllEventsBtn');
  const updatedEl = document.getElementById('eventLastUpdated');
  if (!listEl) return;

  try {
    // 1. 最終更新日時を settings/eventMeta から取得
    let latestDateObj = null;
    try {
      const metaSnap = await getDoc(doc(db, "settings", "eventMeta"));
      if (metaSnap.exists() && metaSnap.data().lastUpdated) {
        const ts = metaSnap.data().lastUpdated;
        latestDateObj = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
      }
    } catch (metaErr) {
      console.warn("eventMeta取得スキップ:", metaErr);
    }

    // 2. イベント一覧を取得
    const q = query(collection(db, "events"), orderBy("date", "desc"));
    const snap = await getDocs(q);

    const events = [];
    snap.forEach((docSnap) => events.push(docSnap.data()));

    // eventMetaにまだ日時がない場合は各イベントの updatedAt を確認
    if (!latestDateObj && events.length > 0) {
      events.forEach((ev) => {
        const ts = ev.updatedAt || ev.createdAt;
        if (ts) {
          const dateObj = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
          if (!isNaN(dateObj.getTime())) {
            if (!latestDateObj || dateObj.getTime() > latestDateObj.getTime()) {
              latestDateObj = dateObj;
            }
          }
        }
      });
    }

    // 最終更新日時を画面に表示（ページ更新時刻は絶対に出さない）
    if (updatedEl) {
      if (latestDateObj && !isNaN(latestDateObj.getTime())) {
        const formattedTime = latestDateObj.toLocaleString('ja-JP', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        });
        updatedEl.textContent = `（最終更新: ${formattedTime}）`;
      } else if (events.length > 0 && events[0].date) {
        updatedEl.textContent = `（最終更新: ${events[0].date}）`;
      }
    }

    if (snap.empty) {
      listEl.innerHTML = '<span style="color:#64748b; font-size:12px;">現在予定されているイベントはありません</span>';
      return;
    }

    let isExpanded = false;

    const renderEvents = () => {
      const displayEvents = isExpanded ? events : events.slice(0, 3);
      listEl.innerHTML = displayEvents.map((ev) => `
        <div style="display:flex; align-items:center; gap:8px; padding-bottom:8px; border-bottom:1px solid #f1f5f9;">
          <span style="font-size:12px; font-weight:700; color:#64748b; white-space:nowrap;">${ev.date}</span>
          <span style="font-weight:700; color:#0f2942; flex:1; line-height:1.4;">
            ${ev.title}
            ${ev.isNew ? '<span style="display:inline-block; background:#e11d48; color:#fff; font-size:10px; font-weight:800; padding:1px 6px; border-radius:4px; margin-left:5px; vertical-align:middle;">NEW</span>' : ''}
          </span>
        </div>
      `).join('');

      if (events.length > 3 && toggleBtn) {
        toggleBtn.style.display = 'inline-block';
        toggleBtn.textContent = isExpanded ? '閉じる ▲' : `すべて見る（全${events.length}件） ›`;
      }
    };

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        isExpanded = !isExpanded;
        renderEvents();
      });
    }

    renderEvents();
  } catch (error) {
    console.error("イベント取得エラー:", error);
    listEl.innerHTML = '<span style="color:#64748b; font-size:12px;">イベント情報の読み込みに失敗しました</span>';
  }
}

// 登録年度と現在の年度から学年を動的に計算する関数
function getCalculatedGrade(userData) {
  if (!userData.registeredFiscalYear || !userData.grade) {
    return userData.grade || "未設定";
  }

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentFiscalYear = currentMonth >= 4 ? currentYear : currentYear - 1;
  const yearDiff = currentFiscalYear - userData.registeredFiscalYear;

  if (yearDiff <= 0) return userData.grade;

  const gradeMap = { "1年": 1, "2年": 2, "3年": 3 };
  const baseGradeNum = gradeMap[userData.grade];

  if (!baseGradeNum) return userData.grade;

  const currentGradeNum = baseGradeNum + yearDiff;
  if (currentGradeNum === 2) return "2年";
  if (currentGradeNum === 3) return "3年";
  if (currentGradeNum >= 4) return "既卒";

  return userData.grade;
}