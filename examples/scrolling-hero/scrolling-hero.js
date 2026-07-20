(function () {
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function initialise(root) {
    var steps = Array.prototype.slice.call(root.querySelectorAll('[data-hero-step]'));
    var progressLabel = root.querySelector('[data-hero-progress]');
    if (!steps.length) return;

    function showStep(index) {
      root.setAttribute('data-step', String(index));
      steps.forEach(function (step, stepIndex) {
        var active = stepIndex === index;
        step.classList.toggle('is-active', active);
        if (reducedMotion.matches) step.removeAttribute('aria-hidden');
        else step.setAttribute('aria-hidden', active ? 'false' : 'true');
      });
      if (progressLabel) {
        progressLabel.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(steps.length).padStart(2, '0');
      }
    }

    var frame = 0;
    function update() {
      frame = 0;
      if (reducedMotion.matches) {
        root.style.setProperty('--scrolling-hero-progress', '1');
        steps.forEach(function (step) { step.removeAttribute('aria-hidden'); });
        return;
      }

      var rect = root.getBoundingClientRect();
      var distance = Math.max(1, root.offsetHeight - window.innerHeight);
      var progress = Math.min(1, Math.max(0, -rect.top / distance));
      var index = Math.min(steps.length - 1, Math.floor(progress * steps.length));
      root.style.setProperty('--scrolling-hero-progress', progress.toFixed(4));
      showStep(index);
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    document.addEventListener('mint-banner:rendered', schedule);
    reducedMotion.addEventListener?.('change', schedule);
    showStep(0);
    update();
  }

  document.querySelectorAll('[data-scrolling-hero]').forEach(initialise);
})();
