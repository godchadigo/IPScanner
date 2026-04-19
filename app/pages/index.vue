<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'

interface Device {
  ip: string
  lastOctet: number
  isAlive: boolean
  hostname: string | null
  note: string | null
  lastSeen: string | null
}
const config = useRuntimeConfig()

const { data: subnetInfo } = await useFetch<{ subnet: string; fixed: boolean }>('/api/subnet')
const { data: whoami }    = await useFetch<{ ip: string; isLocal: boolean }>('/api/whoami')

interface HealthStatus { db: 'connected' | 'error'; tableReady: boolean; message: string }
const { data: health, refresh: refreshHealth } = await useFetch<HealthStatus>('/api/health')
// 若資料表還沒好，每 2 秒重試一次，直到就緒
const healthTimer = ref<ReturnType<typeof setInterval> | null>(null)
onMounted(() => {
  if (!health.value?.tableReady) {
    healthTimer.value = setInterval(async () => {
      await refreshHealth()
      if (health.value?.tableReady && healthTimer.value) {
        clearInterval(healthTimer.value)
        healthTimer.value = null
      }
    }, 2000)
  }
})
onUnmounted(() => { if (healthTimer.value) clearInterval(healthTimer.value) })
const subnet      = ref(subnetInfo.value?.subnet ?? '192.168.1')
const subnetInput = ref(subnet.value)
const isFixed     = computed(() => subnetInfo.value?.fixed ?? false)
const lastScanned = ref<Date | null>(null)

const { data: devices, refresh, pending } = await useFetch<Device[]>(
  () => `/api/devices?subnet=${subnet.value}`
)

const scanning   = ref(false)
const toast      = useToast()
const countdown  = ref(5)

// ── Modal ────────────────────────────────────────────────────────────────────
const showModal    = ref(false)
const selectedDevice = ref<Device | null>(null)
const modalNote    = ref('')
const modalSaving  = ref(false)

// NuxtUI v3 的 @select 傳入 TanStack Row 物件，資料在 row.original
function openModal(row: unknown) {
  const device = (row as { original?: Device })?.original ?? (row as Device)
  if (!device?.ip) return
  selectedDevice.value = device
  modalNote.value = device.note ?? ''
  showModal.value = true
}

// 判斷「請求者自己」是否在授權網段
// - 未設定 SUBNET_PREFIX → 不限制，全部可編輯
// - 設定了 SUBNET_PREFIX → 請求者 IP 必須屬於該網段
const clientIp = computed(() => whoami.value?.ip ?? '')
function canEdit(_device?: Device): boolean {
  if (!isFixed.value) return true
  if (whoami.value?.isLocal) return true          // 本機永遠可編輯
  return clientIp.value.startsWith(subnet.value + '.')
}

async function saveModalNote() {
  if (!selectedDevice.value) return
  if (!canEdit(selectedDevice.value)) {
    toast.add({ title: '無權限', description: '非本地網段設備僅供預覽', color: 'error' })
    return
  }
  modalSaving.value = true
  try {
    await $fetch(`/api/devices/${encodeURIComponent(selectedDevice.value.ip)}/note`, {
      method: 'PUT',
      body: { note: modalNote.value }
    })
    await refresh()
    selectedDevice.value = { ...selectedDevice.value, note: modalNote.value || null }
    toast.add({ title: '備註已儲存', color: 'success' })
  } catch {
    toast.add({ title: '儲存失敗', color: 'error' })
  } finally {
    modalSaving.value = false
  }
}

const aliveCount   = computed(() => devices.value?.filter(d => d.isAlive).length ?? 0)
const offlineCount = computed(() => (devices.value?.length ?? 0) - aliveCount.value)
const notedCount   = computed(() => devices.value?.filter(d => d.note).length ?? 0)

const filterAlive  = ref(false)
const tableData    = computed(() =>
  filterAlive.value ? (devices.value ?? []).filter(d => d.isAlive) : (devices.value ?? [])
)

const columns: TableColumn<Device>[] = [
  { accessorKey: 'lastOctet', header: '#'         },
  { accessorKey: 'ip',        header: 'IP 位址'   },
  { accessorKey: 'isAlive',   header: '狀態'      },
  { accessorKey: 'hostname',  header: '主機名稱'  },
  { accessorKey: 'note',      header: '備註'      },
  { accessorKey: 'lastSeen',  header: '最後存活'  },
]

function applySubnet() {
  const trimmed = subnetInput.value.trim().replace(/\.$/, '')
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(trimmed)) {
    toast.add({ title: '格式錯誤', description: '請輸入前三段，例如 192.168.0', color: 'error' })
    return false
  }
  subnet.value = trimmed
  return true
}

// silent=true 時不跳 toast（自動掃描用）
async function triggerScan(silent = false) {
  if (scanning.value) return          // 上一次還在跑就跳過
  if (!isFixed.value && !applySubnet()) return
  scanning.value = true
  try {
    await $fetch('/api/scan', { method: 'POST', body: { subnet: subnet.value } })
    await refresh()
    lastScanned.value = new Date()
    if (!silent) {
      toast.add({
        title: '掃描完成',
        description: `${subnet.value}.0/24 — 找到 ${aliveCount.value} 台存活設備`,
        color: 'success'
      })
    }
  } catch (e: unknown) {
    toast.add({ title: '掃描失敗', description: e instanceof Error ? e.message : String(e), color: 'error' })
  } finally {
    scanning.value = false
  }
}

onMounted(() => {
  if (isFixed.value) {
    // 固定子網路：立即掃一次，然後每 5s 靜默掃描
    triggerScan(true)

    const tick = setInterval(() => {
      countdown.value -= 1
      if (countdown.value <= 0) {
        countdown.value = 5
        triggerScan(true)
      }
    }, 1000)

    onUnmounted(() => clearInterval(tick))
  } else {
    // 手動模式：只在進入時掃一次
    triggerScan(false)
  }
})


function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('zh-TW', { hour12: false })
}
</script>

<template>
  <div class="min-h-screen bg-gray-50 dark:bg-gray-950">

    <!-- ── Navbar ─────────────────────────────────────────────────────────── -->
    <header class="sticky top-0 z-20 bg-white/90 dark:bg-gray-900/90 backdrop-blur
                   border-b border-gray-200 dark:border-gray-800 shadow-sm">
      <div class="max-w-7xl mx-auto px-6 sm:px-10 h-20 flex items-center gap-5">
        <div class="flex items-center justify-center w-12 h-12 rounded-xl bg-primary-500 shrink-0 shadow">
          <UIcon name="i-heroicons-wifi" class="text-white text-3xl" />
        </div>
        <span class="font-extrabold text-2xl sm:text-3xl text-gray-900 dark:text-white tracking-tight">
          {{ config.public.projectName }}
        </span>
        <div class="ml-auto hidden sm:flex flex-col items-end gap-1">
          <!-- DB 狀態 -->
          <div class="flex items-center gap-2">
            <span
              class="inline-block w-2.5 h-2.5 rounded-full shrink-0"
              :class="!health ? 'bg-gray-300 animate-pulse'
                : health.db === 'connected' && health.tableReady ? 'bg-green-500'
                : health.db === 'connected' ? 'bg-yellow-400 animate-pulse'
                : 'bg-red-500'"
            />
            <span v-if="false" class="text-sm"
              :class="!health ? 'text-gray-400'
                : health.db === 'connected' && health.tableReady ? 'text-green-600 dark:text-green-400'
                : health.db === 'connected' ? 'text-yellow-500'
                : 'text-red-500'"
            >
              {{ health?.message ?? '連線中…' }}
            </span>
          </div>
          <!-- 瀏覽者 IP + 權限狀態 -->
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-computer-desktop" class="text-gray-400 text-base" />
            <span class="text-base font-mono text-gray-600 dark:text-gray-300">
              {{ clientIp || '…' }}
            </span>
            <UBadge v-if="whoami?.isLocal" color="neutral" variant="soft" size="sm">
              本機
            </UBadge>
            <UBadge
              :color="canEdit() ? 'success' : 'warning'"
              variant="soft"
              size="sm"
            >
              {{ canEdit() ? '可編輯' : '僅預覽' }}
            </UBadge>
          </div>
          <span v-if="lastScanned" class="text-sm text-gray-400">
            上次掃描：{{ formatDate(lastScanned.toISOString()) }}
          </span>
          <!-- 自動掃描倒數 -->
          <div v-if="isFixed" class="flex items-center gap-2">
            <span v-if="scanning" class="flex items-center gap-1.5 text-sm text-primary-500 font-medium">
              <UIcon name="i-heroicons-arrow-path" class="animate-spin" />
              掃描中…
            </span>
            <span v-else class="text-sm text-gray-400 tabular-nums">
              {{ countdown }}s 後自動更新
            </span>
          </div>
          <span v-else class="text-sm font-mono text-gray-500">{{ subnet }}.0/24</span>
        </div>
      </div>
    </header>

    <!-- ── Main ──────────────────────────────────────────────────────────── -->
    <main class="max-w-7xl mx-auto px-6 sm:px-10 py-8 space-y-8">

      <!-- Stats -->
      <div class="grid grid-cols-3 gap-4 sm:gap-6">
        <UCard class="text-center py-6 sm:py-8">
          <p class="text-5xl sm:text-7xl font-black text-green-500 leading-none">{{ aliveCount }}</p>
          <p class="text-lg sm:text-xl text-gray-500 mt-3 font-medium">存活</p>
        </UCard>
        <UCard class="text-center py-6 sm:py-8">
          <p class="text-5xl sm:text-7xl font-black text-gray-400 leading-none">{{ offlineCount }}</p>
          <p class="text-lg sm:text-xl text-gray-500 mt-3 font-medium">離線</p>
        </UCard>
        <UCard class="text-center py-6 sm:py-8">
          <p class="text-5xl sm:text-7xl font-black text-primary-500 leading-none">{{ notedCount }}</p>
          <p class="text-lg sm:text-xl text-gray-500 mt-3 font-medium">有備註</p>
        </UCard>
      </div>

      <!-- Subnet control -->
      <UCard>
        <div class="flex flex-col sm:flex-row sm:items-end gap-5">

          <!-- 固定子網路（.env 有設定 SUBNET_PREFIX）：只顯示文字 -->
          <div v-if="isFixed" class="flex-1 space-y-2">
            <p class="text-xl font-semibold text-gray-700 dark:text-gray-200">掃描目標子網路</p>
            <div class="flex items-center gap-3">
              <span class="font-mono text-2xl font-bold text-primary-500">{{ subnet }}</span>
              <span class="text-xl text-gray-400 font-mono">.0 – .255</span>
              <UBadge color="neutral" variant="soft" size="lg" class="text-sm">已鎖定</UBadge>
            </div>
            <p class="text-sm text-gray-400">由 <code class="font-mono">SUBNET_PREFIX</code> 環境變數設定，就不用再輸入IP，該工具只針對網路發出PING封包不構成外部攻擊，並且也使用參數化傳入SQL，防止SQL Injection</p>
          </div>

          <!-- 自由輸入（.env 未設定）：顯示輸入框 -->
          <div v-else class="flex-1 space-y-3">
            <label class="text-xl font-semibold text-gray-700 dark:text-gray-200">
              掃描目標子網路
            </label>
            <div class="flex items-center gap-3">
              <UInput
                v-model="subnetInput"
                placeholder="192.168.1"
                size="xl"
                class="flex-1 font-mono text-xl"
                @keyup.enter="triggerScan"
              />
              <span class="text-xl text-gray-400 font-mono whitespace-nowrap select-none">
                .0 – .255
              </span>
            </div>
            <p class="text-base text-gray-400">
              自動偵測：<span class="font-mono font-semibold">{{ subnetInfo?.subnet }}.x</span>
            </p>
          </div>

          <!-- 固定模式：無按鈕，只顯示倒數（行動版） -->
          <div v-if="isFixed" class="flex items-center gap-2 sm:hidden">
            <span v-if="scanning" class="flex items-center gap-1.5 text-lg text-primary-500 font-medium">
              <UIcon name="i-heroicons-arrow-path" class="animate-spin" />
              掃描中…
            </span>
            <span v-else class="text-lg text-gray-400 tabular-nums">
              {{ countdown }}s 後自動更新
            </span>
          </div>

          <!-- 手動模式：重置 + 掃描按鈕 -->
          <div v-else class="flex gap-3">
            <UButton
              variant="outline"
              color="neutral"
              icon="i-heroicons-arrow-path"
              size="xl"
              :disabled="scanning"
              @click="subnetInput = subnetInfo?.subnet ?? '192.168.1'"
            >
              <span class="hidden sm:inline text-lg">重置</span>
            </UButton>
            <UButton
              icon="i-heroicons-magnifying-glass"
              size="xl"
              :loading="scanning"
              class="flex-1 sm:flex-none text-lg"
              @click="triggerScan(false)"
            >
              掃描網路
            </UButton>
          </div>
        </div>
      </UCard>

      <!-- Table -->
      <UCard class="overflow-hidden">
        <!-- Table toolbar -->
        <div class="flex flex-wrap items-center justify-between gap-3 px-6 py-5 border-b border-gray-200 dark:border-gray-800">
          <div class="flex items-center gap-3">
            <UIcon name="i-heroicons-list-bullet" class="text-gray-400 text-2xl" />
            <span class="text-xl font-semibold text-gray-700 dark:text-gray-200">
              {{ subnet }}.0 / 24
            </span>
          </div>

          <div class="flex items-center gap-4">
            <!-- Filter toggle -->
            <label class="flex items-center gap-2 cursor-pointer select-none">
              <USwitch v-model="filterAlive" size="lg" />
              <span class="text-base font-medium text-gray-600 dark:text-gray-300">
                只顯示存活
              </span>
              <UBadge :color="filterAlive ? 'success' : 'neutral'" variant="soft" size="lg" class="text-base px-3">
                {{ filterAlive ? aliveCount : 256 }} 筆
              </UBadge>
            </label>
          </div>
        </div>

        <div class="overflow-x-auto">
          <UTable
            :data="tableData"
            :columns="columns"
            :loading="pending || scanning"
            class="text-lg"
            :ui="{ tr: 'cursor-pointer' }"
            @select="openModal"
          >
            <!-- # -->
            <template #lastOctet-cell="{ row }">
              <span class="font-mono text-base text-gray-400 w-10 inline-block text-right">
                {{ row.original.lastOctet }}
              </span>
            </template>

            <!-- IP：@click.stop 防止觸發 row select -->
            <template #ip-cell="{ row }">
              <div class="flex items-center gap-2">
                <span
                  class="font-mono text-lg"
                  :class="row.original.isAlive
                    ? 'text-gray-900 dark:text-white font-bold'
                    : 'text-gray-400'"
                >
                  {{ row.original.ip }}
                </span>
                <a
                  v-if="row.original.isAlive"
                  :href="`http://${row.original.ip}`"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-gray-400 hover:text-primary-500 transition-colors"
                  title="在新分頁開啟"
                  @click.stop
                >
                  <UIcon name="i-heroicons-arrow-top-right-on-square" class="text-base" />
                </a>
              </div>
            </template>

            <!-- Status -->
            <template #isAlive-cell="{ row }">
              <UBadge
                :color="row.original.isAlive ? 'success' : 'neutral'"
                variant="soft"
                size="lg"
                class="text-base px-3 py-1"
              >
                <span class="flex items-center gap-2">
                  <span
                    class="inline-block w-2.5 h-2.5 rounded-full"
                    :class="row.original.isAlive ? 'bg-green-500' : 'bg-gray-400'"
                  />
                  {{ row.original.isAlive ? 'Alive' : 'Offline' }}
                </span>
              </UBadge>
            </template>

            <!-- Hostname -->
            <template #hostname-cell="{ row }">
              <span class="hidden md:block text-base text-gray-500 dark:text-gray-400 font-mono truncate max-w-[200px]">
                {{ row.original.hostname || '—' }}
              </span>
            </template>

            <!-- Note：點列開 modal，只顯示截斷預覽 -->
            <template #note-cell="{ row }">
              <div class="flex items-center gap-2 min-w-[180px]">
                <span
                  class="text-base truncate max-w-[200px] sm:max-w-[280px]"
                  :class="row.original.note
                    ? 'text-gray-700 dark:text-gray-200'
                    : 'text-gray-300 dark:text-gray-600'"
                >
                  {{ row.original.note || '點擊列以新增備註' }}
                </span>
                <UIcon
                  v-if="row.original.note"
                  name="i-heroicons-chevron-right"
                  class="text-gray-400 shrink-0"
                />
              </div>
            </template>

            <!-- Last seen -->
            <template #lastSeen-cell="{ row }">
              <span class="hidden lg:block text-base text-gray-400 tabular-nums whitespace-nowrap">
                {{ formatDate(row.original.lastSeen) }}
              </span>
            </template>
          </UTable>
        </div>
      </UCard>

    </main>

    <!-- ── Device Detail Modal ───────────────────────────────────────────── -->
    <UModal v-model:open="showModal" :title="selectedDevice?.ip ?? ''" size="lg">
      <template #body>
        <div v-if="selectedDevice" class="space-y-6 py-2">

          <!-- Status + Hostname -->
          <div class="grid grid-cols-2 gap-4">
            <div class="space-y-1">
              <p class="text-sm text-gray-400 font-medium uppercase tracking-wide">狀態</p>
              <UBadge
                :color="selectedDevice.isAlive ? 'success' : 'neutral'"
                variant="soft"
                size="lg"
                class="text-base px-3 py-1"
              >
                <span class="flex items-center gap-2">
                  <span
                    class="w-2.5 h-2.5 rounded-full inline-block"
                    :class="selectedDevice.isAlive ? 'bg-green-500' : 'bg-gray-400'"
                  />
                  {{ selectedDevice.isAlive ? 'Alive' : 'Offline' }}
                </span>
              </UBadge>
            </div>
            <div class="space-y-1">
              <p class="text-sm text-gray-400 font-medium uppercase tracking-wide">主機名稱</p>
              <p class="text-lg font-mono text-gray-700 dark:text-gray-200">
                {{ selectedDevice.hostname || '—' }}
              </p>
            </div>
          </div>

          <!-- IP link -->
          <div class="space-y-1">
            <p class="text-sm text-gray-400 font-medium uppercase tracking-wide">IP 位址</p>
            <a
              :href="`http://${selectedDevice.ip}`"
              target="_blank"
              rel="noopener noreferrer"
              class="text-xl font-mono font-bold text-primary-500 hover:text-primary-400 underline underline-offset-2 transition-colors"
            >
              {{ selectedDevice.ip }}
            </a>
          </div>

          <!-- Last seen -->
          <div class="space-y-1">
            <p class="text-sm text-gray-400 font-medium uppercase tracking-wide">最後存活</p>
            <p class="text-lg text-gray-600 dark:text-gray-300 tabular-nums">
              {{ formatDate(selectedDevice.lastSeen) }}
            </p>
          </div>

          <!-- Note editor / viewer -->
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <p class="text-sm text-gray-400 font-medium uppercase tracking-wide">備註</p>
              <UBadge
                v-if="selectedDevice && !canEdit()"
                color="warning"
                variant="soft"
                size="sm"
              >
                <UIcon name="i-heroicons-lock-closed" class="mr-1" />
                僅限預覽
              </UBadge>
            </div>

            <!-- 可編輯：屬於當前網段 -->
            <UTextarea
              v-if="selectedDevice && canEdit()"
              v-model="modalNote"
              placeholder="輸入備註內容..."
              :rows="4"
              size="lg"
              class="w-full text-base"
            />

            <!-- 唯讀：非本地網段 -->
            <div
              v-else
              class="min-h-[100px] rounded-lg bg-gray-100 dark:bg-gray-800 px-4 py-3
                     text-base text-gray-500 dark:text-gray-400 whitespace-pre-wrap"
            >
              {{ selectedDevice?.note || '無備註' }}
            </div>
          </div>

        </div>
      </template>

      <template #footer>
        <div class="flex justify-between items-center w-full">
          <!-- 非授權網段提示 -->
          <p
            v-if="!canEdit()"
            class="text-sm text-amber-500 flex items-center gap-1"
          >
            <UIcon name="i-heroicons-information-circle" />
            您的 IP（{{ clientIp }}）不在授權網段 {{ subnet }}.x，僅供預覽
          </p>
          <span v-else />

          <div class="flex gap-3">
            <UButton variant="outline" color="neutral" size="lg" @click="showModal = false">
              關閉
            </UButton>
            <UButton
              v-if="selectedDevice && canEdit()"
              size="lg"
              :loading="modalSaving"
              icon="i-heroicons-check"
              @click="saveModalNote"
            >
              儲存備註
            </UButton>
          </div>
        </div>
      </template>
    </UModal>

  </div>
</template>
