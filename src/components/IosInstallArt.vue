<script setup lang="ts">
// Hình minh hoạ cách thêm vào màn hình chính trên iPhone/iPad (vẽ bằng SVG):
// 1) bấm nút Chia sẻ ở thanh công cụ Safari, 2) chọn "Thêm vào MH chính".
</script>

<template>
  <svg class="ios-art" viewBox="0 0 260 176" role="img" aria-label="Bước 1: bấm nút Chia sẻ. Bước 2: chọn Thêm vào MH chính.">
    <!-- Bước 1: thanh công cụ Safari -->
    <rect x="8" y="8" width="244" height="46" rx="12" class="bar" />
    <g class="tool" transform="translate(40 31)"><path d="M4 -7 L-3 0 L4 7" /></g>
    <g class="tool dim" transform="translate(84 31)"><path d="M-4 -7 L3 0 L-4 7" /></g>
    <g class="share-pulse" transform="translate(130 31)"><circle r="17" /></g>
    <g class="tool share" transform="translate(130 32)">
      <path d="M-7 -3 H-9 V9 H9 V-3 H7" />
      <path d="M0 4 V-11 M-4.5 -6.5 L0 -11 L4.5 -6.5" />
    </g>
    <g class="tool dim" transform="translate(176 31)"><path d="M-8 -6 Q0 -9 0 -4 Q0 -9 8 -6 V7 Q0 4 0 8 Q0 4 -8 7 Z" /></g>
    <g class="tool dim" transform="translate(220 31)"><rect x="-6" y="-6" width="10" height="10" rx="2" /><rect x="-3" y="-3" width="10" height="10" rx="2" /></g>
    <circle cx="22" cy="16" r="9" class="badge" /><text x="22" y="20" class="badge-text">1</text>

    <!-- Mũi tên xuống -->
    <path d="M130 60 V80 M124 74 L130 81 L136 74" class="arrow" />

    <!-- Bước 2: bảng chia sẻ -->
    <rect x="8" y="88" width="244" height="80" rx="12" class="sheet" />
    <g transform="translate(0 0)">
      <text x="26" y="114" class="row dim-text">Sao chép</text>
      <g class="tool dim" transform="translate(228 109)"><rect x="-6" y="-6" width="10" height="11" rx="2" /><rect x="-2" y="-2" width="10" height="11" rx="2" /></g>
      <line x1="16" y1="126" x2="244" y2="126" class="sep" />
      <rect x="12" y="130" width="236" height="34" rx="8" class="hl" />
      <text x="26" y="152" class="row">Thêm vào MH chính</text>
      <g class="tool add" transform="translate(228 147)"><rect x="-8" y="-8" width="16" height="16" rx="4" /><path d="M0 -4 V4 M-4 0 H4" /></g>
    </g>
    <circle cx="22" cy="96" r="9" class="badge" /><text x="22" y="100" class="badge-text">2</text>
  </svg>
</template>

<style scoped>
.ios-art {
  display: block;
  width: 100%;
  max-width: 280px;
  margin: 0 auto 12px;
  font-family: -apple-system, system-ui, sans-serif;
}
.bar {
  fill: #f2f2f4;
  stroke: #cfcfd4;
}
.sheet {
  fill: #fff;
  stroke: #cfcfd4;
}
.tool {
  fill: none;
  stroke: #1a73e8;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tool.dim {
  stroke: #9a9aa2;
}
.tool.add {
  stroke: #1f1f1f;
}
.share-pulse circle {
  fill: rgba(179, 36, 26, 0.12);
  stroke: #b3241a;
  stroke-width: 2.5;
  transform-box: fill-box;
  transform-origin: center;
  animation: pulse 1.4s ease-in-out infinite;
}
@keyframes pulse {
  50% {
    transform: scale(1.15);
    opacity: 0.6;
  }
}
.arrow {
  fill: none;
  stroke: #b3241a;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.row {
  font-size: 14px;
  fill: #1f1f1f;
  font-weight: 600;
}
.dim-text {
  fill: #9a9aa2;
  font-weight: 400;
}
.sep {
  stroke: #e3e3e8;
}
.hl {
  fill: rgba(179, 36, 26, 0.08);
  stroke: #b3241a;
  stroke-width: 2;
}
.badge {
  fill: #b3241a;
  stroke: #fff3d6;
  stroke-width: 1.5;
}
.badge-text {
  font-size: 11px;
  font-weight: 700;
  fill: #fff3d6;
  text-anchor: middle;
}
@media (prefers-reduced-motion: reduce) {
  .share-pulse circle {
    animation: none;
  }
}
</style>
