import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', () => {
  const historyTableBody = document.getElementById('historyTableBody');

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      alert("ログインが必要です");
      window.location.href = 'login.html';
      return;
    }

    try {
      const userDocRef = doc(db, "users", user.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (userDocSnap.exists()) {
        const data = userDocSnap.data();
        const historyList = data.history || [];

        if (historyList.length === 0) {
          historyTableBody.innerHTML = `
            <tr>
              <td colspan="4" class="empty-message">まだポイント履歴がありません</td>
            </tr>
          `;
          return;
        }

        // 新しい履歴が一番上に表示されるように逆順にする
        const reversedHistory = [...historyList].reverse();

        historyTableBody.innerHTML = reversedHistory.map((item) => {
          const isPlus = item.points > 0;
          const pointText = isPlus ? `+${item.points} pt` : `${item.points} pt`;
          const pointClass = isPlus ? 'plus' : 'minus';

          // 新データ(event / department)と旧データ(title)の両方に対応
          const eventText = item.event || item.title || "−";
          const deptText = item.department || "−";

          return `
            <tr>
              <td class="history-date">${item.createdAt || "−"}</td>
              <td>${eventText}</td>
              <td>${deptText}</td>
              <td class="history-points ${pointClass}">${pointText}</td>
            </tr>
          `;
        }).join('');
      }
    } catch (error) {
      console.error("履歴取得エラー:", error);
      historyTableBody.innerHTML = `
        <tr>
          <td colspan="4" class="empty-message">履歴の読み込みに失敗しました</td>
        </tr>
      `;
    }
  });
});