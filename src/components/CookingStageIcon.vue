<script setup>
defineProps({
  stage: {
    type: String,
    default: 'sear',
  },
});
</script>

<template>
  <!-- 备料切配：案板与菜刀 -->
  <svg v-if="stage === 'prep'" viewBox="0 0 48 48" class="w-10 h-10 shrink-0" fill="none">
    <rect width="48" height="48" rx="14" fill="#FFF3E6" />
    <rect x="9" y="25" width="30" height="12" rx="4" fill="#E8C29B" />
    <circle cx="14" cy="31" r="1.8" fill="#FFF3E6" />
    <path d="M22 12L35 22L31 26L18 16L22 12Z" fill="#6B5B4D" />
    <path d="M16 14L20 17L17 20L13 17L16 14Z" fill="#C85A19" />
    <circle cx="24" cy="31" r="2.2" fill="#4CAF50" />
    <circle cx="30" cy="31" r="2.2" fill="#E65100" />
  </svg>

  <!-- 焯水腌制：水波沸锅 -->
  <svg v-else-if="stage === 'blanch'" viewBox="0 0 48 48" class="w-10 h-10 shrink-0" fill="none">
    <rect width="48" height="48" rx="14" fill="#EBF6FF" />
    <path d="M11 22H37V31C37 35 33.5 38 29.5 38H18.5C14.5 38 11 35 11 31V22Z" fill="#4A7C9B" />
    <path d="M13 22C15 19.5 18 19.5 20 22C22 24.5 26 24.5 28 22C30 19.5 33 19.5 35 22" stroke="#90CAF9" stroke-width="2.5" stroke-linecap="round" />
    <circle cx="19" cy="14" r="2" fill="#64B5F6" />
    <circle cx="25" cy="11" r="2.5" fill="#64B5F6" />
    <circle cx="30" cy="15" r="1.8" fill="#64B5F6" />
  </svg>

  <!-- 调味翻炒：酱汁瓶与油滴 -->
  <svg v-else-if="stage === 'season'" viewBox="0 0 48 48" class="w-10 h-10 shrink-0" fill="none">
    <rect width="48" height="48" rx="14" fill="#FEF2E8" />
    <rect x="19" y="10" width="10" height="5" rx="2" fill="#8D6E63" />
    <path d="M17 17H31L33 35C33 37.2 31.2 39 29 39H19C16.8 39 15 37.2 15 35L17 17Z" fill="#D96B27" />
    <rect x="18.5" y="23" width="11" height="7" rx="2" fill="#FFF8F0" />
    <circle cx="24" cy="26.5" r="1.8" fill="#D96B27" />
  </svg>

  <!-- 炖煮收汁：砂锅与热气 -->
  <svg v-else-if="stage === 'stew'" viewBox="0 0 48 48" class="w-10 h-10 shrink-0" fill="none">
    <rect width="48" height="48" rx="14" fill="#FFF0EC" />
    <path d="M10 24H38V30C38 35 33.5 38 28 38H20C14.5 38 10 35 10 30V24Z" fill="#B84A27" />
    <rect x="8" y="22" width="32" height="3.5" rx="1.75" fill="#8C3318" />
    <path d="M18 18C18 15.5 20 14.5 20 12M24 17C24 14.5 26 13.5 26 11M30 18C30 15.5 32 14.5 32 12" stroke="#E67A35" stroke-width="2.4" stroke-linecap="round" />
  </svg>

  <!-- 装盘出锅：餐盘与热气 -->
  <svg v-else-if="stage === 'plate'" viewBox="0 0 48 48" class="w-10 h-10 shrink-0" fill="none">
    <rect width="48" height="48" rx="14" fill="#ECF7F1" />
    <ellipse cx="24" cy="31" rx="15" ry="6" fill="#2E7D5B" />
    <ellipse cx="24" cy="30" rx="11" ry="3.8" fill="#FAF7F2" />
    <path d="M17 26C18.5 21 29.5 21 31 26" fill="#E67A35" />
    <path d="M21 17V13M27 17V13" stroke="#2E7D5B" stroke-width="2.3" stroke-linecap="round" />
  </svg>

  <!-- 默认热油煸炒：炒锅与火苗 -->
  <svg v-else viewBox="0 0 48 48" class="w-10 h-10 shrink-0" fill="none">
    <rect width="48" height="48" rx="14" fill="#FFF4E5" />
    <path d="M9 24H31C31 30 26.5 33 20 33C13.5 33 9 30 9 24Z" fill="#4A3F35" />
    <path d="M30 25L40 21" stroke="#4A3F35" stroke-width="3.2" stroke-linecap="round" />
    <path d="M17 36.5C17 34.5 19.5 33.5 20 31.5C21.5 33.5 23 34.5 23 36.5C23 38 21.7 39.2 20 39.2C18.3 39.2 17 38 17 36.5Z" fill="#E65100" />
    <circle cx="17" cy="18" r="2.2" fill="#D96B27" />
    <circle cx="24" cy="15" r="2.6" fill="#2E7D5B" />
  </svg>
</template>
