import { createApp } from 'vue'
// Font nét cọ cho tiêu đề "Cờ Tướng" trên hoành phi (OFL-1.1, tự host). Chỉ nạp bộ Latin + tiếng Việt.
import '@fontsource/pattaya/latin-400.css'
import '@fontsource/pattaya/vietnamese-400.css'
import App from './App.vue'
import { initInstall } from './pwa/install'
import { registerServiceWorker } from './pwa/serviceWorker'

// PWA: bắt sự kiện cài đặt càng sớm càng tốt, đăng ký service worker để chơi offline
initInstall()
registerServiceWorker()

createApp(App).mount('#app')
