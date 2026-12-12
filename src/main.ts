import { createApp } from 'vue'
// Font nét cọ cho tiêu đề "Cờ Tướng" trên hoành phi (OFL-1.1, tự host). Chỉ nạp bộ Latin + tiếng Việt.
import '@fontsource/pattaya/latin-400.css'
import '@fontsource/pattaya/vietnamese-400.css'
import App from './App.vue'
import { initInstall } from './pwa/install'
import { registerServiceWorker } from './pwa/serviceWorker'
import { installAudioUnlock, onAudioReady } from './audio/context'
import { initMusic } from './audio/music'
import { applySfxVolume } from './audio/sfx'
import { audioSettings } from './audio/settings'
import { watch } from 'vue'

// PWA: bắt sự kiện cài đặt càng sớm càng tốt, đăng ký service worker để chơi offline
initInstall()
registerServiceWorker()

// Âm thanh: AudioContext chỉ được tạo sau thao tác đầu tiên của người chơi
installAudioUnlock()
onAudioReady(() => applySfxVolume())
watch(() => audioSettings.sfxVolume, applySfxVolume)
initMusic()

createApp(App).mount('#app')
