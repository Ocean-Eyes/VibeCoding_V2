const tabs = [...document.querySelectorAll('[role="tab"]')];
const tabList = document.querySelector('[role="tablist"]');

function selectTab(active) {
 for (const tab of tabs) {
  const selected = tab === active;
  tab.setAttribute('aria-selected', String(selected));
  tab.tabIndex = selected ? 0 : -1;
  document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
 }
}

function selectFromHash() {
 selectTab(tabs.find(tab => '#' + tab.id === location.hash) ?? tabs[0]);
}

function activate(tab) {
 selectTab(tab);
 history.replaceState(null, '', '#' + tab.id);
}

tabList.addEventListener('click', event => {
 const tab = event.target.closest('[role="tab"]');
 if (tab) activate(tab);
});

tabList.addEventListener('keydown', event => {
 const current = tabs.indexOf(event.target);
 if (current < 0) return;
 const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
 const target = offset
  ? tabs[(current + offset + tabs.length) % tabs.length]
  : { Home: tabs[0], End: tabs.at(-1) }[event.key];
 if (!target) return;
 event.preventDefault();
 activate(target);
 target.focus();
});

window.addEventListener('hashchange', selectFromHash);
selectFromHash();
