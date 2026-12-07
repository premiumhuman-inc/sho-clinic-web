const notes = document.querySelector('.department-notes');
if (notes) {
  const departmentInformation = notes.closest('.department-information');
  const notesSummary = notes.querySelector('summary');
  const mobileDepartmentLayout = matchMedia('(width < 48rem)');
  let preferredNotesOpen;

  notesSummary.addEventListener('click', () => {
    preferredNotesOpen = !notes.open;
  });

  function fitDepartmentNotes() {
    notes.classList.remove('is-collapsible');
    notes.open = true;

    const contentBottom = departmentInformation.getBoundingClientRect().bottom + scrollY;
    if (mobileDepartmentLayout.matches && contentBottom > innerHeight) {
      notes.classList.add('is-collapsible');
      const focusInDetails = document.activeElement !== notesSummary && notes.contains(document.activeElement);
      notes.open = preferredNotesOpen ?? focusInDetails;
    }
  }

  fitDepartmentNotes();
  addEventListener('resize', fitDepartmentNotes);
  document.fonts.ready.then(fitDepartmentNotes);
}

if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('detail-entered');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.12 });
  document.querySelectorAll('.detail-inner').forEach(section => observer.observe(section));
}
