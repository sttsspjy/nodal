<script lang="ts">
  // The score: how many notes you have (the biggest thing on the screen) and how many a second.
  import { onMount } from 'svelte';
  import { game } from '../game.svelte';
  import { onFrame } from '../loop';
  import { bigParts, short, shortWords } from '../copy';
  import Icon from '../Icon.svelte';
  import { onSpent } from '../fx';

  let numEl: HTMLSpanElement;
  let wordEl: HTMLSpanElement;
  let rateEl: HTMLSpanElement;
  let wrap: HTMLDivElement;
  let lastNum = '';
  let lastWord = '';
  let lastRate = '';
  let lastOverride: unknown = null;

  onMount(() =>
    onFrame((f) => {
      const o = game.ui.readoutOverride;
      let n: string;
      let w = '';
      let r: string;
      if (o) {
        n = o.value !== undefined ? `${o.prefix ?? '+'}${short(o.value)}` : o.text;
        r = o.unit ?? '';
      } else {
        ({ n, word: w } = bigParts(game.s.resonance));
        r = `+${shortWords(f.rates.total)} / sec`;
      }
      if (o !== lastOverride) {
        wrap.classList.toggle('is-gem', !!o && o.tone === 'overtone');
        lastOverride = o;
      }
      if (n !== lastNum) {
        numEl.textContent = n;
        lastNum = n;
      }
      if (w !== lastWord) {
        wordEl.textContent = w;
        wordEl.hidden = !w;
        lastWord = w;
      }
      if (r !== lastRate) {
        rateEl.textContent = r;
        lastRate = r;
      }
    }),
  );

  // The cost floats off the number.
  let costs: HTMLDivElement;
  onMount(() =>
    onSpent(({ amount, currency }) => {
      if (currency !== 'notes' || !costs || game.ui.reducedMotion) return;
      const el = document.createElement('span');
      el.className = 'cost';
      el.textContent = `−${short(amount)}`;
      costs.appendChild(el);
      const dx = 30 + Math.random() * 30;
      const a = el.animate(
        [
          { transform: 'translate(0, 0) scale(1.1)', opacity: 1 },
          { transform: `translate(${dx * 0.5}px, 10px) scale(1)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${dx}px, 34px) scale(0.9)`, opacity: 0 },
        ],
        { duration: 900, easing: 'cubic-bezier(.2,.7,.3,1)' },
      );
      a.onfinish = () => el.remove();
    }),
  );

  // A purchase makes the number dip and spring back (it went down on purpose).
  onMount(() =>
    game.on((e) => {
      if (game.catchingUp || game.ui.reducedMotion) return;
      if ((e.type === 'voiceBought' && !e.auto) || (e.type === 'modeReached' && !e.auto)) {
        numEl?.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.94)' }, { transform: 'scale(1)' }], {
          duration: 320,
          easing: 'cubic-bezier(.3,1.5,.5,1)',
        });
      }
    }),
  );
</script>

<div class="score" bind:this={wrap} aria-label="Notes">
  <div class="line">
    <span class="ic"><Icon name="note" size={28} stroke={2} /></span>
    <span class="n num" bind:this={numEl}></span>
    <span class="w" bind:this={wordEl} hidden></span>
    <div class="costs" bind:this={costs} aria-hidden="true"></div>
  </div>
  <div class="rate num" bind:this={rateEl}></div>
</div>

<style>
  .score {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    color: var(--on-bg);
  }
  .line {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .costs {
    position: absolute;
    left: 100%;
    top: 50%;
    width: 0;
    height: 0;
    pointer-events: none;
  }
  .costs :global(.cost) {
    position: absolute;
    left: 6px;
    top: -14px;
    white-space: nowrap;
    font-size: 20px;
    font-weight: 600;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }
  .ic {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: transparent;
    color: var(--note);
    box-shadow: none;
  }
  .n {
    display: inline-block;
    font-size: 52px;
    line-height: 1;
    font-weight: 650;
    letter-spacing: -0.035em;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 2px 18px rgb(0 0 0 / 0.5);
    min-width: 2ch;
  }
  .w {
    align-self: flex-end;
    margin: 0 0 6px -2px;
    font-size: 22px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.02em;
    color: var(--text-2);
  }
  .w[hidden] {
    display: none;
  }
  :global(.is-phone) .w {
    font-size: 18px;
    margin-bottom: 4px;
  }
  .rate {
    margin-top: 6px;
    font-size: 15px;
    font-weight: 550;
    font-variant-numeric: tabular-nums;
    color: var(--on-bg-2);
    min-height: 24px;
  }
  .score:global(.is-gem) .ic {
    background: transparent;
    color: var(--gem);
  }
  :global(.is-phone) .n {
    font-size: 42px;
  }
  :global(.is-phone) .ic {
    width: 38px;
    height: 38px;
  }
  :global(.is-phone) .rate {
    font-size: 16px;
    margin-top: 2px;
  }
</style>
