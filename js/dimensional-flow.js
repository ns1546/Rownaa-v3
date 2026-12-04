/* ==========================================================================
   ROWNAA DIMENSIONAL WORKFLOW CONTROLLER (js/dimensional-flow.js)
   GSAP + ScrollTrigger 3D Fanned-Deck & Chapter Timeline
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('rownaa-flow');
  if (!root) {
    return;
  }

  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const gsap = hasGsap ? window.gsap : null;
  const ScrollTrigger = hasGsap ? window.ScrollTrigger : null;
  if (hasGsap) {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({
      ignoreMobileResize: true,
      autoRefreshEvents: 'visibilitychange,DOMContentLoaded,load'
    });
  }

  // Edge definitions for each workflow chapter (chapterIndex -> edges)
  const CHAPTER_EDGES = {
    0: [
      { from: 0, to: 1, out: 'right', in: 'left' },
      { from: 1, to: 2, out: 'right', in: 'left' },
      { from: 1, to: 3, out: 'right', in: 'left' }
    ],
    1: [
      { from: 0, to: 1, out: 'right', in: 'left' },
      { from: 1, to: 2, out: 'right', in: 'left' },
      { from: 1, to: 3, out: 'bottom', in: 'top' }
    ]
  };

  // Compute SVG Bezier paths between nodes
  const updateWires = () => {
    root.querySelectorAll('.canvas[data-flow-chapter]').forEach((canvas) => {
      const idx = Number(canvas.getAttribute('data-flow-chapter'));
      const edges = CHAPTER_EDGES[idx] || [];
      const nodes = [...canvas.querySelectorAll('.node')];
      const wire = canvas.querySelector('.main-wire');
      const signal = canvas.querySelector('.signal');
      if (!wire || !nodes.length) return;

      const point = (i, side) => {
        const n = nodes[i];
        return {
          x: n.offsetLeft + (side === 'right' ? n.offsetWidth : side === 'left' ? 0 : n.offsetWidth / 2),
          y: n.offsetTop + (side === 'bottom' ? n.offsetHeight : side === 'top' ? 0 : n.offsetHeight / 2)
        };
      };

      const d = edges
        .filter(({ from, to }) => nodes[from] && nodes[to])
        .map(({ from, to, out = 'right', in: input = 'left' }) => {
          const a = point(from, out);
          const b = point(to, input);
          return out === 'bottom'
            ? `M${a.x} ${a.y} C${a.x} ${(a.y + b.y) / 2},${b.x} ${(a.y + b.y) / 2},${b.x} ${b.y}`
            : `M${a.x} ${a.y} C${(a.x + b.x) / 2} ${a.y},${(a.x + b.x) / 2} ${b.y},${b.x} ${b.y}`;
        })
        .join(' ');

      wire.setAttribute('d', d);
      if (signal) signal.setAttribute('d', d);
    });
  };

  const wireObserver = new ResizeObserver(updateWires);
  root.querySelectorAll('.canvas[data-flow-chapter]').forEach((c) => wireObserver.observe(c));
  updateWires();

  const viewport = root.querySelector('.viewport');
  const scene = root.querySelector('.scene');
  const chapters = [...root.querySelectorAll('.service-chapter')];
  const panels = [...root.querySelectorAll('.flow-panel')];
  const copies = [...root.querySelectorAll('.flow-copy')];
  const stages = [...root.querySelectorAll('.stage')];
  const navButtons = [...root.querySelectorAll('.chapter-nav button')];
  const count = chapters.length;
  if (!viewport || !scene || !count) return;

  const INTRO = 1;
  const CHAPTER = 5;
  const FINALE_OFFSET = 4.2;
  const FINALE_HOLD = 0.8;
  const finaleAt = INTRO + (count - 1) * CHAPTER + FINALE_OFFSET;

  let panelFit = 0.85;
  let stageY = 0.45;
  let layout = 'desktop';

  const fitScene = () => {
    const width = root.clientWidth;
    const height = window.innerHeight;
    layout = height < 500 ? 'short' : width <= 900 ? 'phone' : 'desktop';
    root.dataset.layout = layout;
    const sceneHeight = viewport.clientHeight || height;

    if (layout === 'phone') {
      const copyEls = [...root.querySelectorAll('.intro, .flow-copy')];
      const copyBottom = copyEls.length
        ? Math.max(...copyEls.map((el) => el.offsetTop + el.offsetHeight))
        : sceneHeight * 0.34;
      const top = Math.min(sceneHeight * 0.48, copyBottom + 18);
      const bottom = sceneHeight - 88;
      const availH = Math.max(180, bottom - top);
      panelFit = Math.max(0.28, Math.min((width * 0.9) / 800, availH / 470, 0.72));
      stageY = Math.min(bottom - 235 * panelFit, Math.max(top + 235 * panelFit, sceneHeight * 0.62)) / sceneHeight;
    } else if (layout === 'short') {
      panelFit = Math.min((width * 0.48) / 800, (sceneHeight - 100) / 470);
      stageY = 0.43;
    } else {
      panelFit = width < 1100 ? 0.65 : 0.85;
      stageY = 0.45;
    }

    root.style.setProperty('--panel-fit', String(panelFit));
    root.style.setProperty('--stage-y', `${stageY * 100}%`);
  };

  let timeline = null;
  let lastViewportWidth = root.clientWidth;

  const setMobileChapter = (at) => {
    const targetIdx = Math.max(0, Math.min(count - 1, Number(at) || 0));
    chapters.forEach((ch, idx) => ch.classList.toggle('is-mobile-active', idx === targetIdx));
    navButtons.forEach((btn, idx) => {
      const isCurrent = idx === targetIdx;
      btn.classList.toggle('active', isCurrent);
      if (isCurrent) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
    });
    copies.forEach((copy) => copy.removeAttribute('aria-hidden'));
    requestAnimationFrame(updateWires);
  };

  const scrollToPosition = (at) => {
    const targetIdx = Math.max(0, Math.min(count - 1, Number(at) || 0));
    const trigger = timeline?.scrollTrigger;
    if (timeline && trigger) {
      navButtons.forEach((btn, idx) => {
        const isCurrent = idx === at;
        btn.classList.toggle('active', isCurrent);
        if (isCurrent) btn.setAttribute('aria-current', 'step');
        else btn.removeAttribute('aria-current');
      });
      const targetTime = at < 0 ? 0 : at >= count ? finaleAt + 0.85 : timeline.labels[`flow-${at}`];
      window.scrollTo({
        top: trigger.start + (targetTime / timeline.duration()) * (trigger.end - trigger.start),
        behavior: 'smooth'
      });
    } else {
      setMobileChapter(targetIdx);
      const el = root.querySelector(`[data-chapter="${targetIdx}"]`) || root;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const introBtn = root.querySelector('.intro .primary');
  if (introBtn) introBtn.addEventListener('click', () => scrollToPosition(0));
  navButtons.forEach((btn, i) => btn.addEventListener('click', () => scrollToPosition(i)));

  // Always initialize chapter 0 highlight + bidirectional mobile scroll-spy
  setMobileChapter(0);
  if (typeof IntersectionObserver !== 'undefined') {
    const mobileChapterObserver = new IntersectionObserver(
      (entries) => {
        if (timeline) return; // Desktop ScrollTrigger controls active step when timeline is active
        let topEntry = null;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            topEntry = entry;
            break;
          }
        }
        if (topEntry) {
          const idx = Number(topEntry.target.getAttribute('data-chapter'));
          if (Number.isFinite(idx)) setMobileChapter(idx);
        }
      },
      { rootMargin: '-28% 0px -52% 0px', threshold: 0.01 }
    );
    chapters.forEach((ch) => mobileChapterObserver.observe(ch));
  }

  const mm = hasGsap ? gsap.matchMedia(root) : null;
  if (mm) {
    mm.add(
      {
        isDesktop: '(min-width: 901px) and (prefers-reduced-motion: no-preference)',
        isPhone: '(max-width: 900px) and (prefers-reduced-motion: no-preference)'
      },
      (context) => {
        const { isPhone } = context.conditions;
        root.classList.remove('simple');
        fitScene();
        updateWires();
        const lockedSceneH = Math.max(540, Math.min(viewport.clientHeight || window.innerHeight, 920));

    const mid = (count - 1) / 2;
    const midIndex = Math.round(mid);
    const stageAt = (left, top) => ({
      x: (_, el) => scene.clientWidth * left - el.offsetLeft,
      y: (_, el) => scene.clientHeight * top - el.offsetTop
    });

    gsap.set(stages, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
    gsap.set(panels, {
      xPercent: -50,
      yPercent: -50,
      transformPerspective: 1500,
      transformOrigin: '50% 50%'
    });

    panels.forEach((p, i) => {
      gsap.set(p, {
        x: layout === 'desktop' ? 60 + (i - mid) * (scene.clientWidth < 1100 ? 120 : 220) : (i - mid) * Math.min(40, scene.clientWidth * 0.08),
        y: layout === 'desktop' ? 35 + (i === midIndex ? -10 : 35) : i === midIndex ? -6 : 10,
        z: -i * 100,
        rotationY: -32,
        rotationX: 12,
        rotationZ: -3,
        scale: layout === 'desktop' ? (scene.clientWidth < 1100 ? 0.52 : 0.68) : panelFit * 0.8,
        autoAlpha: 1,
        zIndex: count - i
      });
    });

    for (let pass = 0; pass < 3 && count > 1; pass++) {
      const overflow =
        panels[count - 1].getBoundingClientRect().right -
        viewport.getBoundingClientRect().right +
        (layout === 'desktop' ? 40 : 12);
      if (overflow <= 1) break;
      panels.forEach((p, i) => gsap.set(p, { x: `-=${(overflow * i) / (count - 1)}` }));
    }

    gsap.set(copies, { autoAlpha: 0, y: 20 });
    gsap.set('.flow-finale', { autoAlpha: 0, y: 30 });

    chapters.forEach((chapter, i) => {
      if (chapter.getAttribute('data-kind') !== 'build') return;
      const scenes = panels[i].querySelectorAll('.build-scene');
      gsap.set(scenes, { autoAlpha: 0, x: 35 });
      if (scenes[0]) gsap.set(scenes[0], { autoAlpha: 1, x: 0 });
    });

    const tl = gsap.timeline({
      defaults: { ease: 'power2.inOut' },
      onUpdate() {
        const time = this.time();
        const active = time < INTRO - 0.3 || time >= finaleAt ? -1 : Math.min(count - 1, Math.max(0, Math.floor((time - INTRO) / CHAPTER)));
        navButtons.forEach((btn, idx) => {
          const isCurrent = idx === active;
          btn.classList.toggle('active', isCurrent);
          if (isCurrent) btn.setAttribute('aria-current', 'step');
          else btn.removeAttribute('aria-current');
        });
        copies.forEach((copy, idx) => copy.setAttribute('aria-hidden', String(idx !== active)));
      },
      scrollTrigger: {
        trigger: root.querySelector('.experience-section'),
        start: 'top top',
        end: () => `+=${Math.round((isPhone ? Math.min(lockedSceneH * 0.85, 680) : Math.min(viewport.clientHeight * 1.35, 1350)) * count)}`,
        pin: viewport,
        pinSpacing: true,
        anticipatePin: 1,
        fastScrollEnd: true,
        scrub: isPhone ? 0.25 : 0.65,
        invalidateOnRefresh: !isPhone
      }
    });
    timeline = tl;

    tl.to('.intro', { autoAlpha: 0, y: -32, duration: 0.55 }, 0).to(
      stages,
      { ...stageAt(layout === 'phone' ? 0.5 : layout === 'short' ? 0.75 : 0.67, stageY), duration: 1 },
      0
    );

    chapters.forEach((chapter, i) => {
      const t = INTRO + i * CHAPTER;
      tl.addLabel(`flow-${i}`, t + 0.6);

      panels.forEach((panel, j) => {
        tl.to(
          panel,
          {
            x: j === i ? 0 : j < i ? -580 : 530,
            y: j === i ? 0 : 40,
            z: j === i ? 50 : -500,
            rotationY: j === i ? -8 : j < i ? 35 : -35,
            rotationX: j === i ? 5 : 12,
            rotationZ: 0,
            scale: () => (j === i ? panelFit : panelFit * 0.74),
            autoAlpha: j === i ? 1 : 0,
            zIndex: j === i ? 10 : 1,
            duration: 1
          },
          t - 0.7
        );
      });

      tl.to(copies[i], { autoAlpha: 1, y: 0, duration: 0.5 }, i === 0 ? 0.55 : t);
      const items = copies[i].querySelectorAll('li');

      if (chapter.getAttribute('data-kind') === 'build') {
        const scenes = [...panels[i].querySelectorAll('.build-scene')];
        scenes.forEach((sc, j) => {
          const at = t + 0.35 + j * 1.08;
          if (j > 0) {
            tl.to(scenes[j - 1], { autoAlpha: 0, x: -35, duration: 0.35 }, at).to(
              sc,
              { autoAlpha: 1, x: 0, duration: 0.45 },
              at + 0.1
            );
          }
          if (items[j]) tl.to(items[j], { opacity: 1, duration: 0.3 }, at);
        });
      } else {
        const signal = panels[i].querySelector('.signal');
        if (signal) {
          tl.fromTo(signal, { strokeDashoffset: 0 }, { strokeDashoffset: -290, duration: 3.4, ease: 'none', immediateRender: false }, t + 0.3);
        }
        [0, 1, 2].forEach((stepIdx) => {
          const at = t + 0.4 + stepIdx * 0.9;
          const faces = panels[i].querySelectorAll(`.node[data-step="${stepIdx}"] .node-face`);
          const glows = panels[i].querySelectorAll(`.node[data-step="${stepIdx}"] .node-glow`);
          if (faces.length) {
            tl.to(faces, { z: 45, y: -8, scale: 1.04, duration: 0.28 }, at)
              .to(glows, { opacity: 1, duration: 0.28 }, at)
              .to(faces, { z: 0, y: 0, scale: 1, duration: 0.25 }, at + 0.45)
              .to(glows, { opacity: 0, duration: 0.25 }, at + 0.45);
          }
          if (items[stepIdx]) tl.to(items[stepIdx], { opacity: 1, duration: 0.25 }, at);
        });
      }

      tl.to(copies[i], { autoAlpha: 0, y: -20, duration: 0.4 }, t + 3.8);
    });

    tl.to(stages, { ...stageAt(0.5, 0.48), duration: 1.1 }, finaleAt).to('.chapter-nav, .scroll-hint', { autoAlpha: 0, duration: 0.5 }, finaleAt);

    panels.forEach((p, i) => {
      tl.to(
        p,
        {
          x: () => (i - mid) * Math.min(320, scene.clientWidth * 0.25),
          y: i === midIndex ? 145 : -95,
          z: -200,
          scale: () => (layout === 'desktop' ? 0.57 : panelFit * 0.8),
          rotationY: (i - mid) * -12,
          rotationX: 5,
          rotationZ: (i - mid) * 2,
          autoAlpha: 0.16,
          duration: 1.1
        },
        finaleAt
      );
    });

    tl.to('.flow-finale', { autoAlpha: 1, y: 0, duration: 0.85 }, finaleAt + 0.55).to({}, { duration: FINALE_HOLD });

      return () => {
        root.classList.add('simple');
        timeline = null;
        gsap.set(
          [
            stages,
            panels,
            copies,
            '.intro',
            '.flow-finale',
            '.chapter-nav',
            '.scroll-hint',
            ...root.querySelectorAll('.build-scene'),
            ...root.querySelectorAll('.flow-copy li'),
            ...root.querySelectorAll('.node-face'),
            ...root.querySelectorAll('.node-glow')
          ],
          { clearProps: 'all' }
        );
        setMobileChapter(0);
      };
    });
  }

  // Lifecycle hooks for font load, resize, and orientation change (ignore mobile address-bar height jitter)
  let resizeTimer = null;
  const handleViewportChange = (isOrientation = false) => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const nextWidth = root.clientWidth;
      const isMobileView = window.innerWidth <= 900;
      if (isMobileView && !isOrientation && Math.abs(nextWidth - lastViewportWidth) < 2) {
        return;
      }
      lastViewportWidth = nextWidth;
      fitScene();
      updateWires();
      if (ScrollTrigger && (!isMobileView || isOrientation)) {
        ScrollTrigger.refresh();
      }
    }, 120);
  };
  window.addEventListener('resize', () => handleViewportChange(false), { passive: true });
  window.addEventListener('orientationchange', () => handleViewportChange(true), { passive: true });

  window.addEventListener('load', () => {
    fitScene();
    updateWires();
    if (ScrollTrigger && window.innerWidth > 900) {
      ScrollTrigger.refresh();
    }
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      fitScene();
      updateWires();
      if (ScrollTrigger && window.innerWidth > 900) {
        ScrollTrigger.refresh();
      }
    });
  }

  window.RownaaFlow = {
    scrollToChapter: scrollToPosition,
    refresh: () => {
      fitScene();
      updateWires();
      if (ScrollTrigger && window.innerWidth > 900) {
        ScrollTrigger.refresh();
      }
    },
    destroy: () => {
      clearTimeout(resizeTimer);
      wireObserver.disconnect();
      if (mm) mm.revert();
    }
  };
});
