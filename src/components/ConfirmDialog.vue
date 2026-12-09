<script setup lang="ts">
// Hộp xác nhận dạng cuộn giấy ngang nhỏ. Bấm nút thì cuộn cuốn lại rồi mới báo kết quả.
// Nút "huỷ" được focus sẵn, nên Enter mặc định là không.
import ScrollDialog from './ScrollDialog.vue'

withDefaults(
  defineProps<{ open: boolean; title: string; message: string; confirmText: string; cancelText?: string; seal?: string }>(),
  { cancelText: 'Huỷ', seal: '問' },
)
const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <ScrollDialog :open="open" :title="title" :seal="seal" role="alertdialog" describedby="confirm-msg" @dismiss="emit('cancel')">
    <p id="confirm-msg">{{ message }}</p>
    <!-- Nội dung thêm (vd. hình minh hoạ) -->
    <slot />
    <template #actions="{ finish }">
      <button type="button" class="scroll-btn" data-autofocus @click="finish(() => emit('cancel'))">{{ cancelText }}</button>
      <button type="button" class="scroll-btn primary" @click="finish(() => emit('confirm'))">{{ confirmText }}</button>
    </template>
  </ScrollDialog>
</template>
