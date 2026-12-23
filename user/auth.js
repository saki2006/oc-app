import { auth, db } from './firebase-config.js';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { 
  doc, 
  getDoc,
  setDoc, 
  updateDoc, 
  increment,
  arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', () => {

  // ----------------------------------------------------
  // 1. パスワード表示切り替え処理
  // ----------------------------------------------------
  const toggleBtns = document.querySelectorAll('.password-toggle-btn');
  toggleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const wrapper = btn.closest('.password-wrapper');
      const input = wrapper ? wrapper.querySelector('input') : null;
      if (input) {
        const isPassword = input.getAttribute('type') === 'password';
        input.setAttribute('type', isPassword ? 'text' : 'password');
        const eyeOpen = btn.querySelector('.eye-open');
        const eyeClosed = btn.querySelector('.eye-closed');
        if (eyeOpen && eyeClosed) {
          eyeOpen.classList.toggle('hidden', isPassword);
          eyeClosed.classList.toggle('hidden', !isPassword);
        }
      }
    });
  });

  // ----------------------------------------------------
  // 2. 新規アカウント登録処理 (signup.html)
  // ----------------------------------------------------
  const signupForm = document.getElementById('signupForm');
  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;

      const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/;
      if (!passwordRegex.test(password)) {
        alert("パスワードは8文字以上で、半角英字と数字の両方を含めて入力してください。");
        return;
      }

      try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        console.log("登録成功:", userCredential.user.uid);
        window.location.href = 'profile.html';
      } catch (error) {
        console.error("登録エラー:", error);
        if (error.code === 'auth/email-already-in-use') {
          alert("すでに登録されているメールアドレスです。");
        } else if (error.code === 'auth/invalid-email') {
          alert("メールアドレスの形式が正しくありません。");
        } else if (error.code === 'auth/weak-password') {
          alert("パスワードは8文字以上で、半角英字と数字の両方を含めて入力してください。");
        } else {
          alert("登録に失敗しました: " + error.message);
        }
      }
    });
  }

  // ----------------------------------------------------
  // 3. プロフィール初期情報保存処理 (profile.html)
  // ----------------------------------------------------
  const profileForm = document.getElementById('profileForm');
  if (profileForm) {
    profileForm.addEventListener('submit', (e) => {
      e.preventDefault();

      const unsubscribe = onAuthStateChanged(auth, async (user) => {
        unsubscribe();

        if (!user) {
          alert("ログイン状態が確認できません。再度新規登録を行ってください。");
          window.location.href = 'signup.html';
          return;
        }

        const userName = document.getElementById('userName').value;
        const schoolName = document.getElementById('schoolName').value;
        const grade = document.getElementById('grade').value;

        try {
          const now = new Date();
          const currentYear = now.getFullYear();
          const currentMonth = now.getMonth() + 1;
          const registeredFiscalYear = currentMonth >= 4 ? currentYear : currentYear - 1;

          await setDoc(doc(db, "users", user.uid), {
            name: userName,
            school: schoolName,
            grade: grade,
            email: user.email,
            points: 0,
            registeredFiscalYear: registeredFiscalYear,
            createdAt: new Date()
          });

          console.log("プロフィール保存成功！");
          window.location.href = 'home.html';
        } catch (error) {
          console.error("プロフィール保存エラー:", error);
          alert("保存に失敗しました: " + error.message);
        }
      });
    });
  }

  // ----------------------------------------------------
  // 4. ログイン処理 (login.html)
  // ----------------------------------------------------
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;

      try {
        await signInWithEmailAndPassword(auth, email, password);
        console.log("ログイン成功");
        window.location.href = 'home.html';
      } catch (error) {
        console.error("ログインエラー:", error);
        alert("ログインに失敗しました。メールアドレスまたはパスワードを確認してください。");
      }
    });
  }

  // ----------------------------------------------------
  // 5. QRコードスキャン処理 (qr-scanner.html)
  // ----------------------------------------------------
  const qrReaderEl = document.getElementById('qr-reader');
  if (qrReaderEl) {
    onAuthStateChanged(auth, async (user) => {
      if (!user) {
        alert("ログインが必要です");
        window.location.href = 'login.html';
        return;
      }

      const html5QrCode = new Html5Qrcode("qr-reader");

      const onScanSuccess = async (decodedText) => {
        await html5QrCode.stop();

        const itemData = JSON.parse(localStorage.getItem('exchange_item'));

        let pointChange = 0;
        let eventName = "";
        let department = "";

        // 【パターン1】景品交換モード（exchange_item がある場合）
        if (itemData) {
          if (decodedText !== "OC_EXCHANGE") {
            alert("これは違うコードです！景品交換用のQRコードを読み込んでください。");
            window.location.reload();
            return;
          }

          try {
            const userDoc = await getDoc(doc(db, "users", user.uid));
            const currentPoints = userDoc.exists() ? (userDoc.data().points || 0) : 0;

            if (currentPoints < itemData.points) {
              alert(`ポイントが不足しています。（所持: ${currentPoints}pt / 必要: ${itemData.points}pt）`);
              localStorage.removeItem('exchange_item');
              window.location.href = 'home.html';
              return;
            }

            pointChange = -itemData.points;
            eventName = `交換（${itemData.name}）`;
            department = "−";
            localStorage.removeItem('exchange_item');
          } catch (error) {
            console.error("データ取得エラー:", error);
            alert("エラーが発生しました。もう一度お試しください。");
            window.location.reload();
            return;
          }
        }
        // 【パターン2】来校ポイント取得モード（学科QR以外はすべて弾く）
        else {
          if (decodedText === "OC_DEPT_Ns") {
            pointChange = 50;
            eventName = "来校ポイント";
            department = "看護学科";
          } else if (decodedText === "OC_DEPT_PT") {
            pointChange = 50;
            eventName = "来校ポイント";
            department = "理学療法学科";
          } else if (decodedText === "OC_DEPT_OT") {
            pointChange = 50;
            eventName = "来校ポイント";
            department = "作業療法学科";
          } else if (decodedText === "OC_DEPT_CW") {
            pointChange = 50;
            eventName = "来校ポイント";
            department = "介護福祉学科";
          } else if (decodedText === "OC_DEPT_IS") {
            pointChange = 50;
            eventName = "来校ポイント";
            department = "医療情報学科";
          } else {
            alert("これは違うコードです！各学科の受付QRコードを読み込んでください。");
            window.location.reload();
            return;
          }
        }

        // Firestoreへの保存（ポイント更新 ＋ 履歴追加）
        try {
          const userRef = doc(db, "users", user.uid);
          const userSnap = await getDoc(userRef);
          const currentHistory = userSnap.exists() ? (userSnap.data().history || []) : [];

          const nowStr = new Date().toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' });

          currentHistory.push({
            createdAt: nowStr,
            event: eventName,
            department: department,
            points: pointChange
          });

          await updateDoc(userRef, {
            points: increment(pointChange),
            history: currentHistory
          });

          if (pointChange > 0) {
            alert(`【${department} / ${eventName}】\n${pointChange}pt ゲットしました！`);
          } else {
            alert(`【${eventName}】\n${Math.abs(pointChange)}pt を消費しました！`);
          }

          window.location.href = 'home.html';
        } catch (error) {
          console.error("更新エラー:", error);
          alert("データの更新に失敗しました。");
        }
      };

      const config = { fps: 10, qrbox: { width: 220, height: 220 } };

      html5QrCode.start(
        { facingMode: "environment" },
        config,
        onScanSuccess
      ).catch((err) => {
        console.error("カメラ起動エラー:", err);
      });
    });
  }

});