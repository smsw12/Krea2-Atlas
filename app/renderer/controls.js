(() => {
  'use strict';

  const reduced = new Set();
  let openMenu = null;

  function closeOpen() {
    if (!openMenu) return;
    openMenu.panel.hidden = true;
    openMenu.button.setAttribute('aria-expanded', 'false');
    openMenu = null;
  }

  function enhanceSelect(select) {
    if (!select || select.dataset.enhanced === '1') return;
    select.dataset.enhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'cselect';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cselect-btn';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    const label = document.createElement('span');
    label.className = 'cselect-label';
    const arrow = document.createElement('span');
    arrow.className = 'cselect-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    button.append(label, arrow);

    const panel = document.createElement('div');
    panel.className = 'cselect-panel';
    panel.setAttribute('role', 'listbox');
    panel.hidden = true;

    select.classList.add('cselect-native');
    select.setAttribute('tabindex', '-1');
    select.parentNode.insertBefore(wrap, select);
    wrap.append(select, button, panel);

    const syncLabel = () => {
      const opt = select.options[select.selectedIndex];
      label.textContent = opt ? opt.textContent : '';
      button.disabled = !!select.disabled;
      button.title = opt ? opt.textContent : '';
    };

    const renderOptions = () => {
      panel.replaceChildren();
      let group = panel;
      for (const opt of Array.from(select.options)) {
        if (opt.disabled && !opt.value && opt.selected) {
          syncLabel();
          continue;
        }
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'cselect-option';
        item.dataset.value = opt.value;
        item.textContent = opt.textContent;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', opt.value === select.value ? 'true' : 'false');
        if (opt.disabled) item.disabled = true;
        item.addEventListener('click', () => {
          if (opt.disabled) return;
          select.value = opt.value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          closeOpen();
          renderOptions();
          syncLabel();
        });
        group.appendChild(item);
      }
      syncLabel();
    };

    button.addEventListener('click', (e) => {
      e.stopPropagation();
      if (button.disabled) return;
      if (openMenu && openMenu.select === select) {
        closeOpen();
        return;
      }
      closeOpen();
      renderOptions();
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      openMenu = { select, button, panel };
    });

    select.addEventListener('change', () => {
      syncLabel();
      renderOptions();
    });
    select.addEventListener('focus', () => {
      if (document.activeElement === select) button.focus();
    });

    new MutationObserver(() => {
      renderOptions();
      if (openMenu && openMenu.select === select) {
        const rect = wrap.getBoundingClientRect();
        panel.style.minWidth = Math.max(160, rect.width) + 'px';
      }
    }).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });

    renderOptions();
  }

  document.addEventListener(
    'mousedown',
    (e) => {
      if (!openMenu) return;
      if (e.target.closest && e.target.closest('.cselect') === openMenu.button.parentElement) return;
      closeOpen();
    },
    true
  );

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && openMenu) {
        e.preventDefault();
        e.stopPropagation();
        closeOpen();
      }
    },
    true
  );

  window.addEventListener('blur', closeOpen);

  window.kreaControls = { enhanceSelect, closeOpen };

  function enhanceAll(root) {
    for (const select of (root || document).querySelectorAll('select.gen-select')) {
      enhanceSelect(select);
    }
  }

  enhanceAll(document);
  document.addEventListener('DOMContentLoaded', () => enhanceAll(document));
  window.kreaControls.enhanceAll = enhanceAll;
})();
