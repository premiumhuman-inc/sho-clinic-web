const root = document.documentElement;
const navigationMotion = matchMedia('(prefers-reduced-motion: no-preference)');
const headerDestinationKey = 'clinic-header-destination';
let navigationAnimations = [];
let pageFadeOut;

function restorePageContent() {
  pageFadeOut?.cancel();
  pageFadeOut = undefined;
}

addEventListener('pageshow', (event) => {
  if (event.persisted) restorePageContent();
});

function revealNavigationContent(hash) {
  if (!navigationMotion.matches) return;
  const section = hash ? document.getElementById(hash.slice(1)) : document.querySelector('main');
  if (!section?.closest('main, .site-footer')) return;
  const heading = section.querySelector('h1, h2, h3');
  if (!heading) return;

  for (const animation of navigationAnimations) animation.cancel();
  const fade = [{ opacity: 0 }, { opacity: 1 }];
  const timing = { fill: 'backwards', easing: 'ease-out' };
  navigationAnimations = [heading.animate(fade, { ...timing, duration: 260 })];

  // Keep the heading visible independently of the content around it.
  for (let branch = heading; branch !== section; branch = branch.parentElement) {
    for (const sibling of branch.parentElement.children) {
      if (sibling === branch) continue;
      navigationAnimations.push(sibling.animate(fade, { ...timing, delay: 260, duration: 360 }));
    }
  }
}

try {
  const pending = sessionStorage.getItem(headerDestinationKey);
  if (pending) {
    sessionStorage.removeItem(headerDestinationKey);
    const { href, expires } = JSON.parse(pending);
    if (navigationMotion.matches && href === location.href && Date.now() < expires &&
        performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
      // Reveal the live content with its own timing instead of crossfading snapshots.
      addEventListener('pagereveal', (event) => event.viewTransition?.skipTransition(), { once: true });
      revealNavigationContent(location.hash);
    }
  }
} catch {
  // Navigation remains available if session storage is blocked.
}

document.querySelector('.site-header')?.addEventListener('click', async (event) => {
  const link = event.target.closest('a[href]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || link.hasAttribute('download') || (link.target && link.target !== '_self') ||
      !navigationMotion.matches) return;

  const destination = new URL(link.href);
  if (destination.origin !== location.origin) return;
  const main = document.querySelector('main');
  if (!main?.animate) return;

  event.preventDefault();
  if (pageFadeOut) return;

  const fadeOut = main.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 180, easing: 'ease-in-out', fill: 'forwards'
  });
  pageFadeOut = fadeOut;
  await fadeOut.finished.catch(() => {});
  if (pageFadeOut !== fadeOut) return;

  if (destination.hash && destination.pathname === location.pathname && destination.search === location.search) {
    root.classList.add('header-anchor');
    requestAnimationFrame(() => root.classList.remove('header-anchor'));
    if (destination.hash === location.hash) {
      document.getElementById(destination.hash.slice(1))?.scrollIntoView();
    } else {
      location.assign(destination.href);
    }
    revealNavigationContent(destination.hash);
    restorePageContent();
    return;
  }

  try {
    sessionStorage.setItem(headerDestinationKey, JSON.stringify({ href: destination.href, expires: Date.now() + 10000 }));
  } catch {
    // Let the browser follow the link even without session storage.
  }

  // Keep the source page readable if the navigation stalls or is canceled.
  setTimeout(() => {
    if (pageFadeOut === fadeOut) restorePageContent();
  }, 1800);
  location.assign(destination.href);
});

for (const control of document.querySelectorAll(
  '.header-visit, .header-phone, .mobile-menu > summary, .home-quick-links a, .home-quick-actions a, .home-department-list a, .guide-call, .page-end-link, .medical-option'
)) {
  control.classList.add('pressable');
}

document.addEventListener('pointerdown', (event) => {
  if (!navigationMotion.matches || !event.isPrimary || event.button !== 0) return;
  const control = event.target.closest('.pressable');
  if (!control?.animate) return;

  const { left, top, width, height } = control.getBoundingClientRect();
  const x = (event.clientX - left) / width * 100;
  const y = (event.clientY - top) / height * 100;
  const ripple = document.createElement('span');
  ripple.className = 'button-ripple';
  ripple.setAttribute('aria-hidden', 'true');
  control.append(ripple);

  const animation = ripple.animate([
    { clipPath: `circle(0% at ${x}% ${y}%)`, opacity: .22 },
    { clipPath: `circle(150% at ${x}% ${y}%)`, opacity: 0 },
  ], { duration: 420, easing: 'cubic-bezier(.2, .6, .35, 1)' });
  const removeRipple = () => ripple.remove();
  animation.finished.then(removeRipple, removeRipple);
});

if (root.classList.contains('home-reloading')) {
  const listeners = new AbortController();
  const { signal } = listeners;
  const finishReload = () => {
    root.classList.remove('home-reloading');
    listeners.abort();
  };

  const homeFront = document.querySelector('.home-front');
  const lastStep = (event) => {
    if (event.target === homeFront || event.target.matches('.home-hours')) finishReload();
  };
  homeFront.addEventListener('animationend', lastStep, { signal });
  homeFront.addEventListener('animationcancel', lastStep, { signal });
  setTimeout(finishReload, 2500);
  document.addEventListener('focusin', finishReload, { signal });
  document.addEventListener('pointerdown', finishReload, { signal });
}

const menu = document.querySelector('.mobile-menu');
if (menu) {
  const menuButton = menu.querySelector('summary');
  const menuPanel = menu.querySelector('.header-panel');
  const lastMenuLink = menuPanel.querySelector('.header-panel-actions .header-phone');
  const headerRow = menu.closest('.header-inner');
  const headerItems = [...headerRow.children].filter((item) => item !== menu);

  function fitHeader() {
    // Measure the full row before deciding which navigation fits.
    headerRow.dataset.navigationLayout = 'full';
    const gap = parseFloat(getComputedStyle(headerRow).columnGap);
    const requiredWidth = headerItems.reduce((width, item) => width + item.getBoundingClientRect().width,
      gap * (headerItems.length - 1));
    if (requiredWidth > headerRow.getBoundingClientRect().width) {
      headerRow.dataset.navigationLayout = 'compact';
    } else {
      menu.open = false;
    }
  }

  fitHeader();
  addEventListener('resize', fitHeader);
  document.fonts?.ready.then(fitHeader);

  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menuButton.focus();
    }
  });

  menuPanel.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link) return;
    const href = link.getAttribute('href');
    menu.open = false;
    if (href.startsWith('#')) {
      const target = document.getElementById(href.slice(1));
      const region = target?.closest('main, .site-footer');
      if (region) region.inert = false;
      target?.focus({ preventScroll: true });
    }
  });

  window.addEventListener('pagehide', () => {
    menu.open = false;
  });

  document.addEventListener('pointerdown', (event) => {
    if (menu.open && !menu.contains(event.target)) {
      menu.open = false;
    }
  });

  const menuBackground = document.querySelectorAll('.skip-link, .site-header .brand, .header-desktop, .header-actions, .detail-bar, main, footer');
  menu.addEventListener('toggle', () => {
    for (const element of menuBackground) element.inert = menu.open;
  });
  menu.addEventListener('keydown', (event) => {
    if (!menu.open || event.key !== 'Tab') return;
    if (event.shiftKey && document.activeElement === menuButton) {
      event.preventDefault();
      lastMenuLink.focus();
    } else if (!event.shiftKey && document.activeElement === lastMenuLink) {
      event.preventDefault();
      menuButton.focus();
    }
  });
}

if (document.body.classList.contains('news-page')) {
  for (const toggle of document.querySelectorAll('.news-notice-toggle')) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') === 'false'));
    });
  }

  function openLinkedNotice() {
    const target = document.getElementById(location.hash.slice(1));
    target?.closest('.news-notice')?.querySelector('.news-notice-toggle')?.setAttribute('aria-expanded', 'true');
  }

  openLinkedNotice();
  addEventListener('hashchange', openLinkedNotice);
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link && link.hash === location.hash) openLinkedNotice();
  });
}

const directorToggle = document.querySelector('.director-toggle');
if (directorToggle) {
  const directorProfile = directorToggle.closest('.director');
  const directorLetter = document.getElementById(directorToggle.getAttribute('aria-controls'));

  function showDirectorLetter(open) {
    directorLetter.hidden = !open;
    directorToggle.setAttribute('aria-expanded', String(open));
  }

  function openDirectorTarget() {
    if (location.hash === `#${directorProfile.id}`) showDirectorLetter(true);
  }

  function fitDirectorProfile() {
    const wasCompact = !directorToggle.hidden;
    const keepOpen = wasCompact && !directorLetter.hidden;
    directorToggle.hidden = true;
    showDirectorLetter(true);

    // Measure the full profile from the top of the page, even after scrolling.
    const profileBottom = directorProfile.getBoundingClientRect().bottom + scrollY;
    if (profileBottom <= innerHeight) return;

    directorToggle.hidden = false;
    showDirectorLetter(keepOpen);
    if (!wasCompact) openDirectorTarget();
  }

  directorToggle.addEventListener('click', () => showDirectorLetter(directorLetter.hidden));
  fitDirectorProfile();
  addEventListener('resize', fitDirectorProfile);
  addEventListener('hashchange', openDirectorTarget);
  document.fonts.ready.then(fitDirectorProfile);
}

const slideshow = document.querySelector('.hero-photos');
if (slideshow) {
  const homeHeader = document.querySelector('.home .site-header');
  const homeMenu = homeHeader?.querySelector('.mobile-menu');
  const firstView = slideshow.closest('.hero');

  function updateHomeHeader() {
    const visible = firstView.getBoundingClientRect().bottom <= homeHeader.offsetHeight;
    document.body.classList.toggle('home-header-visible', visible);
    if (!visible && homeMenu?.open) homeMenu.open = false;
  }

  if (homeHeader) {
    addEventListener('scroll', updateHomeHeader, { passive: true });
    addEventListener('resize', updateHomeHeader);
    addEventListener('pageshow', updateHomeHeader);
    updateHomeHeader();
  }

  const slides = [...slideshow.querySelectorAll('.hero-slide')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = 0;
  let timer;
  let switching = false;
  let fade;

  async function advanceSlide() {
    if (switching) return;

    switching = true;
    const next = (active + 1) % slides.length;
    const incoming = slides[next];
    const decoded = await incoming.decode().then(() => true, () => false);
    if (decoded && !document.hidden && !reducedMotion.matches) {
      const outgoing = slides[active];
      outgoing.classList.replace('is-current', 'is-outgoing');
      incoming.classList.add('is-current');
      active = next;

      // Leave the outgoing image in place until the new photo is fully visible.
      fade = incoming.animate({ opacity: [0, 1] }, { duration: 760, easing: 'ease-in-out' });
      await fade.finished;
      fade = undefined;
      outgoing.classList.remove('is-outgoing');
    }
    switching = false;
  }

  function syncPlayback() {
    clearInterval(timer);
    if (reducedMotion.matches) fade?.finish();
    const playing = !document.hidden && !reducedMotion.matches;
    slideshow.classList.toggle('is-playing', playing);
    if (playing) timer = setInterval(advanceSlide, 5600);
  }

  document.addEventListener('visibilitychange', syncPlayback);
  reducedMotion.addEventListener('change', syncPlayback);
  syncPlayback();
}

/* Scroll reveal: sections and cards fade up as they come into view */
if ('IntersectionObserver' in window && navigationMotion.matches) {
  const revealSelectors = [
    '.home-section-heading', '.home-news-list > li', '.home-department-list > li',
    'main > section:not(.hero) > .home-width > :not(.home-section-heading):not(ul)',
    '.page-heading', '.medical-options > li', '.department-overview', '.medical-treatment .department-card',
    '.director-layout', '.director-specialty', '.director-career', '.facility-gallery figure',
    '.guide-section', '.visit-guide-section', '.news-notice',
    '.visit-hours', '.site-footer-access', '.site-footer-summary',
  ].join(', ');
  const targets = [...document.querySelectorAll(revealSelectors)].filter((element) =>
    !element.closest('.hero, .site-header, .detail-inner') &&
    !element.parentElement.closest('.reveal-target'));
  targets.forEach((element) => element.classList.add('reveal-target'));

  const revealObserver = new IntersectionObserver((entries) => {
    const entering = entries.filter((entry) => entry.isIntersecting);
    entering.forEach((entry, index) => {
      entry.target.style.setProperty('--reveal-delay', `${Math.min(index, 4) * 70}ms`);
      entry.target.classList.add('is-revealed');
      revealObserver.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

  targets.forEach((element) => {
    element.classList.add('reveal');
    revealObserver.observe(element);
  });
}
