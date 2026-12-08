/* 김현석 국어 플랫폼 설정
   firebase 값이 있으면 실제 모드(구글 로그인 + Firestore), 비어 있으면 데모 모드로 동작합니다.
   이 값들은 웹앱용 공개 설정이라 공개 저장소에 있어도 됩니다. 데이터는 firestore.rules가 지킵니다. */
window.KHS_CONFIG = {
  firebase: {
    apiKey: "AIzaSyAlDXq3_QftHKK5kfk7MZw6yorYwJxyunI",
    authDomain: "kimhs-korean.firebaseapp.com",
    projectId: "kimhs-korean",
    storageBucket: "kimhs-korean.firebasestorage.app",
    messagingSenderId: "1009108271183",
    appId: "1:1009108271183:web:58f2e2db1a0c7b930faa3a"
  },
  teacherEmails: ["saenarachild@gmail.com"],
  brand: "김현석 국어"
};
