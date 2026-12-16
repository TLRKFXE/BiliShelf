<script setup lang="ts">
import { computed, ref } from "vue";
import {
  BellOff,
  Download,
  ExternalLink,
  Github,
  Info,
  RefreshCcw,
} from "lucide-vue-next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { ExtensionUpdateStatus } from "@/lib/api";

const props = defineProps<{
  t: (key: string, vars?: Record<string, string | number>) => string;
  updateStatus: ExtensionUpdateStatus | null;
  updateLoading: boolean;
}>();

const emit = defineEmits<{
  checkUpdate: [];
  dismissUpdate: [];
  clearDismissUpdate: [];
  setAutoCheckUpdate: [value: boolean];
}>();

const FALLBACK_GITHUB_URL = "https://github.com/TLRKFXE/BiliShelf";
const FALLBACK_GITHUB_RELEASES_URL = `${FALLBACK_GITHUB_URL}/releases`;

const updateActionUrl = computed(
  () =>
    props.updateStatus?.preferredUrl ||
    props.updateStatus?.releasesUrl ||
    FALLBACK_GITHUB_RELEASES_URL,
);
const githubUpdateUrl = computed(
  () =>
    props.updateStatus?.githubUrl ||
    props.updateStatus?.releasesUrl ||
    FALLBACK_GITHUB_RELEASES_URL,
);
const updateCheckedLabel = computed(() => {
  const timestamp = props.updateStatus?.checkedAt;
  return timestamp ? new Date(timestamp).toLocaleString() : "-";
});
const updatePublishedLabel = computed(() => {
  const timestamp = props.updateStatus?.publishedAt;
  return timestamp ? new Date(timestamp).toLocaleDateString() : "";
});

const sponsorHearts = ref<Array<{ id: number; x: number; delay: number }>>([]);
let sponsorHeartSequence = 0;

function celebrateSponsor() {
  const burst = [-24, -12, 0, 13, 25].map((x, index) => ({
    id: ++sponsorHeartSequence,
    x,
    delay: index * 35,
  }));
  sponsorHearts.value = [...sponsorHearts.value, ...burst];
  window.setTimeout(() => {
    const activeIds = new Set(burst.map((heart) => heart.id));
    sponsorHearts.value = sponsorHearts.value.filter(
      (heart) => !activeIds.has(heart.id),
    );
  }, 1_400);
}
</script>

<template>
  <section class="panel-surface space-y-4 rounded-lg border p-4">
    <div class="flex items-start gap-3">
      <span
        class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground"
      >
        <Info class="h-4 w-4" />
      </span>
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <p class="text-sm font-medium">
            {{ t("settings.aboutTitle") }}
          </p>
          <Badge
            v-if="updateStatus?.hasActionableUpdate"
            variant="secondary"
            class="border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
          >
            {{
              t("settings.updateAvailable", {
                version: updateStatus.latestLabel,
              })
            }}
          </Badge>
          <Badge
            v-else-if="updateStatus?.updateAvailable && updateStatus.ignored"
            variant="outline"
          >
            {{ t("settings.updateIgnoredBadge") }}
          </Badge>
          <Badge
            v-else-if="updateStatus?.checkedAt && !updateStatus?.lastError"
            variant="secondary"
          >
            {{ t("settings.upToDateBadge") }}
          </Badge>
        </div>
        <p class="mt-1 text-xs leading-5 text-muted-foreground">
          {{ t("settings.aboutDescription") }}
        </p>
      </div>
    </div>

    <div class="grid gap-2 sm:grid-cols-2">
      <div class="rounded-md border bg-muted/20 p-3">
        <p class="text-xs text-muted-foreground">
          {{ t("settings.currentVersion") }}
        </p>
        <p class="mt-1 text-sm font-semibold tabular-nums">
          {{ updateStatus?.currentVersion || "-" }}
        </p>
      </div>
      <div class="rounded-md border bg-muted/20 p-3">
        <p class="text-xs text-muted-foreground">
          {{ t("settings.updateChannel") }}
        </p>
        <p class="mt-1 text-sm font-semibold">
          {{ t(`settings.channel.${updateStatus?.channel || "chrome"}`) }}
        </p>
      </div>
      <div class="rounded-md border bg-muted/20 p-3">
        <p class="text-xs text-muted-foreground">
          {{ t("settings.storeVersion") }}
        </p>
        <p class="mt-1 text-sm font-semibold tabular-nums">
          {{ updateStatus?.storeVersion || t("settings.notPublished") }}
        </p>
      </div>
      <div class="rounded-md border bg-muted/20 p-3">
        <p class="text-xs text-muted-foreground">
          {{ t("settings.githubVersion") }}
        </p>
        <p class="mt-1 text-sm font-semibold">
          {{ updateStatus?.githubLabel || updateStatus?.githubVersion || "-" }}
        </p>
      </div>
    </div>

    <section class="space-y-2 border-t pt-4">
      <p class="text-xs font-medium">
        {{ t("settings.sponsorThanks") }}
      </p>
      <p class="text-xs leading-5 text-muted-foreground">
        {{ t("settings.sponsorThanksDescription") }}
      </p>
      <ul
        class="flex flex-wrap gap-2"
        :aria-label="t('settings.sponsorThanks')"
      >
        <li class="relative">
          <button
            type="button"
            class="rounded-md border bg-muted/20 px-3 py-1.5 text-sm transition-colors hover:bg-muted/50"
            @click="celebrateSponsor"
          >
            沫*o
          </button>
          <span
            v-for="heart in sponsorHearts"
            :key="heart.id"
            class="sponsor-heart"
            aria-hidden="true"
            :style="{
              left: `calc(50% + ${heart.x}px)`,
              animationDelay: `${heart.delay}ms`,
            }"
            >💖</span
          >
        </li>
      </ul>
    </section>

    <div
      v-if="updateStatus?.updateAvailable"
      class="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-medium">{{
            t("settings.updateAvailable", {
              version: updateStatus.latestLabel,
            })
          }}</span>
          <Badge
            v-if="updateStatus.storeUpdateAvailable"
            variant="secondary"
            >{{ t("settings.storeReady") }}</Badge
          >
          <Badge
            v-else-if="updateStatus.storePending"
            variant="outline"
            >{{ t("settings.storePending") }}</Badge
          >
          <Badge v-if="updateStatus.ignored" variant="outline">
            {{ t("settings.updateIgnoredBadge") }}
          </Badge>
        </div>
        <span
          v-if="updatePublishedLabel"
          class="text-[11px] text-muted-foreground"
        >
          {{ t("settings.publishedAt", { time: updatePublishedLabel }) }}
        </span>
      </div>
      <p
        v-if="updateStatus.storePending"
        class="mt-1 text-xs text-muted-foreground"
      >
        {{ t("settings.storePendingDescription") }}
      </p>
      <div
        v-if="updateStatus.releaseNotes"
        class="mt-2.5 rounded border border-border/60 bg-background/70 p-2.5"
      >
        <p class="text-[11px] font-medium text-muted-foreground">
          {{ t("settings.releaseNotes") }}
        </p>
        <pre
          class="mt-1 max-h-36 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-5 text-foreground/90"
        >{{ updateStatus.releaseNotes }}</pre>
      </div>
      <div class="mt-3 flex flex-wrap gap-2">
        <Button as-child size="sm">
          <a
            :href="updateActionUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink class="h-3.5 w-3.5" />
            {{
              updateStatus.preferredSource === "store"
                ? t("settings.openStore")
                : t("settings.openGithubRelease")
            }}
          </a>
        </Button>
        <Button
          v-if="updateStatus.downloadUrl"
          as-child
          size="sm"
          variant="outline"
        >
          <a
            :href="updateStatus.downloadUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Download class="h-3.5 w-3.5" />
            {{ t("settings.downloadPackage") }}
          </a>
        </Button>
        <Button
          v-if="
            updateStatus.preferredSource === 'store' &&
            updateStatus.githubUpdateAvailable
          "
          as-child
          size="sm"
          variant="outline"
        >
          <a
            :href="githubUpdateUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Github class="h-3.5 w-3.5" />
            {{ t("settings.openGithubRelease") }}
          </a>
        </Button>
        <Button
          v-if="!updateStatus.ignored"
          size="sm"
          variant="ghost"
          :disabled="updateLoading"
          @click="emit('dismissUpdate')"
        >
          <BellOff class="h-3.5 w-3.5" />
          {{ t("settings.skipVersion") }}
        </Button>
        <Button
          v-else
          size="sm"
          variant="ghost"
          :disabled="updateLoading"
          @click="emit('clearDismissUpdate')"
        >
          {{ t("settings.unskipVersion") }}
        </Button>
      </div>
    </div>

    <label
      class="panel-surface flex items-start gap-3 rounded-lg border p-3"
    >
      <Checkbox
        :model-value="updateStatus?.autoCheckEnabled !== false"
        :disabled="updateLoading"
        class="mt-0.5"
        @update:model-value="emit('setAutoCheckUpdate', $event === true)"
      />
      <div class="min-w-0">
        <p class="text-xs font-medium">
          {{ t("settings.autoCheckUpdateTitle") }}
        </p>
        <p class="mt-0.5 text-[11px] leading-4 text-muted-foreground">
          {{ t("settings.autoCheckUpdateDesc") }}
        </p>
      </div>
    </label>

    <div class="flex flex-wrap gap-2 border-t pt-4">
      <Button
        size="sm"
        :disabled="updateLoading"
        @click="emit('checkUpdate')"
      >
        <RefreshCcw class="h-3.5 w-3.5" />
        {{ t("settings.checkUpdate") }}
      </Button>
      <Button as-child size="sm" variant="outline">
        <a
          :href="
            updateStatus?.storeUrl ||
            updateStatus?.releasesUrl ||
            FALLBACK_GITHUB_RELEASES_URL
          "
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink class="h-3.5 w-3.5" />
          {{
            updateStatus?.storeUrl
              ? t("settings.openStore")
              : t("settings.openGithubRelease")
          }}
        </a>
      </Button>
      <Button as-child size="sm" variant="outline">
        <a
          :href="updateStatus?.repositoryUrl || FALLBACK_GITHUB_URL"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Github class="h-3.5 w-3.5" />
          {{ t("settings.openGithub") }}
        </a>
      </Button>
    </div>
    <p class="text-[11px] text-muted-foreground">
      {{ t("settings.lastChecked", { time: updateCheckedLabel }) }}
    </p>
    <p
      v-if="updateStatus?.lastError"
      class="text-xs text-amber-600 dark:text-amber-400"
    >
      {{
        t("settings.updateCheckFailed", {
          error: updateStatus.lastError,
        })
      }}
    </p>
  </section>
</template>

<style scoped>
.sponsor-heart {
  position: absolute;
  bottom: calc(100% + 2px);
  pointer-events: none;
  opacity: 0;
  transform: translateX(-50%);
  animation: sponsor-heart-rise 1.15s ease-out forwards;
}

@keyframes sponsor-heart-rise {
  0% {
    opacity: 0;
    transform: translate(-50%, 8px) scale(0.7);
  }
  18% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -42px) scale(1.05);
  }
}
</style>
