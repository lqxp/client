<script setup lang="ts">
/**
 * Top app bar: small (64 px, title beside the navigation button),
 * center-aligned, or the flexible medium (112 px) and large (120 px) ones
 * with the title on its own line. `leading` holds the navigation icon button,
 * `trailing` the actions.
 */
const props = withDefaults(
  defineProps<{ title: string; subtitle?: string; variant?: "small" | "center" | "medium" | "large"; level?: 1 | 2 | 3 }>(),
  { subtitle: "", variant: "small", level: 1 },
);
</script>

<template>
  <header :class="['m3-app-bar', `m3-app-bar--${props.variant}`, { 'has-subtitle': props.subtitle }]">
    <div class="m3-app-bar__row">
      <div class="m3-app-bar__leading"><slot name="leading" /></div>
      <div class="m3-app-bar__titles">
        <component :is="`h${props.level}`" class="m3-app-bar__title m3-ellipsis">{{ props.title }}</component>
        <p v-if="props.subtitle" class="m3-app-bar__subtitle m3-ellipsis">{{ props.subtitle }}</p>
      </div>
      <div class="m3-app-bar__trailing"><slot name="trailing" /></div>
    </div>
  </header>
</template>

<style>
@layer primitives {
  .m3-app-bar {
    box-sizing: border-box;
    min-block-size: var(--app-bar-small);
    padding-inline: var(--app-bar-edge);
    background-color: var(--c-surface);
    color: var(--c-on-surface);
    font-family: var(--font);
  }

  .m3-app-bar__row {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    min-block-size: var(--app-bar-small);
  }

  .m3-app-bar__leading,
  .m3-app-bar__trailing {
    display: flex;
    align-items: center;
  }

  .m3-app-bar__titles {
    min-inline-size: 0;
    padding-inline: var(--s-4);
  }

  .m3-app-bar__title,
  .m3-app-bar__subtitle {
    margin: 0;
  }

  .m3-app-bar__title {
    font-size: var(--t-title-large-size);
    font-weight: var(--t-title-large-weight);
    line-height: var(--t-title-large-line-height);
  }

  .m3-app-bar__subtitle {
    color: var(--c-on-surface-variant);
    font-size: var(--t-label-medium-size);
    line-height: var(--t-label-medium-line-height);
  }

  .m3-app-bar--center .m3-app-bar__titles {
    text-align: center;
  }

  /* Flexible bars: the title drops to its own row under the icons. */
  .m3-app-bar--medium,
  .m3-app-bar--large {
    min-block-size: var(--app-bar-medium);
  }

  .m3-app-bar--large {
    min-block-size: var(--app-bar-large);
  }

  .m3-app-bar--medium.has-subtitle { min-block-size: var(--app-bar-medium-subtitle); }
  .m3-app-bar--large.has-subtitle { min-block-size: var(--app-bar-large-subtitle); }

  .m3-app-bar--medium .m3-app-bar__row,
  .m3-app-bar--large .m3-app-bar__row {
    grid-template-areas: "leading . trailing" "titles titles titles";
    grid-template-rows: var(--app-bar-small) auto;
  }

  .m3-app-bar--medium .m3-app-bar__leading,
  .m3-app-bar--large .m3-app-bar__leading { grid-area: leading; }

  .m3-app-bar--medium .m3-app-bar__trailing,
  .m3-app-bar--large .m3-app-bar__trailing { grid-area: trailing; }

  .m3-app-bar--medium .m3-app-bar__titles,
  .m3-app-bar--large .m3-app-bar__titles {
    grid-area: titles;
    padding: 0 var(--s-16) var(--s-12);
  }

  .m3-app-bar--medium .m3-app-bar__title {
    font-size: var(--t-headline-medium-size);
    font-weight: var(--t-headline-medium-weight);
    line-height: var(--t-headline-medium-line-height);
  }

  .m3-app-bar--large .m3-app-bar__title {
    font-size: var(--t-display-small-size);
    font-weight: var(--t-display-small-weight);
    line-height: var(--t-display-small-line-height);
  }

  .m3-app-bar--medium .m3-app-bar__subtitle,
  .m3-app-bar--large .m3-app-bar__subtitle {
    font-size: var(--t-title-medium-size);
    font-weight: var(--t-title-medium-weight);
    line-height: var(--t-title-medium-line-height);
  }
}
</style>
