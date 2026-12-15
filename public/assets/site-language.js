const siteLanguage = (() => {
  const slovak = {
  "work": "práce",
  "about": "o mne",
  "menu": "menu",
  "close": "zavrieť",
  "back": "späť",
  "retry": "znova",
  "Retry": "Znova",
  "Bratislava Time,": "Čas v Bratislave,",
  "services": "služby",
  "save contact": "uložiť kontakt",
  "Main navigation": "Hlavná navigácia",
  "Scroll or swipe vertically to change projects. Move horizontally or use the left and right arrow keys to open About.": "Zvislým posunom zmeníš projekt. Vodorovným posunom alebo šípkami doľava a doprava otvoríš sekciu O mne.",
  "Move vertically between my portrait and bio. Move horizontally to return to the same project.": "Zvislým posunom prepneš medzi portrétom a príbehom. Vodorovným posunom sa vrátiš na rovnaký projekt.",
  "Selected work": "Vybrané práce",
  "Project index": "Zoznam projektov",
  "Project numbers": "Čísla projektov",
  "About Damian Vanco": "O mne",
  "About Damian Vanco pages": "O mne",
  "About pages": "Stránky profilu",
  "1 of 2 — Portrait": "1 z 2 — Portrét",
  "2 of 2 — Information": "2 z 2 — Informácie",
  "Damian Vanco — Work": "Damian Vanco — práce",
  "Damian Vanco — About": "Damian Vanco — o mne",
  "Damian Vanco — back to work": "Damian Vanco — späť na práce",
  "Switch to English": "Prepnúť na angličtinu",
  "Switch to light theme": "Svetlá téma",
  "Switch to dark theme": "Tmavá téma",
  "Turn sound on": "Zapnúť zvuk",
  "Turn sound off": "Vypnúť zvuk",
  "Information": "Informácie",
  "Portrait": "Portrét",
  "skip to work": "Prejsť na práce",
  "Social profiles": "Kontakty",
  "Open project": "Otvoriť projekt",
  "Loading projects…": "Načítavam projekty…",
  "Hi, I’m Damian Vanco.": "Ahoj, som Damian Vanco.",
  "I’m a designer and developer based in Bratislava. I studied interaction design in Sweden, where we looked at how people use everything from websites to everyday objects.": "Som dizajnér a vývojár z Bratislavy. Vo Švédsku som študoval interakčný dizajn. Skúmali sme, ako ľudia používajú weby aj bežné predmety okolo seba.",
  "At Birne, I went from designing websites to coding them too. Sometimes I build something just for myself. My project fees and payments were scattered across notes, so I made Alfred to keep track of them on my phone.": "Weby som najprv navrhoval, v Birne som ich začal aj sám programovať. Občas si niečo vytvorím len pre seba. Keď som mal údaje o projektoch a platbách rozhádzané po poznámkach, spravil som si Alfreda. Teraz mám všetko na jednom mieste v mobile.",
  "In 2024, I co-founded Ethereum Bratislava. I designed and built our website, animated our logo and created print materials for our conference and hackathon.": "V roku 2024 som spoluzaložil Ethereum Bratislava. Navrhol a naprogramoval som náš web, rozhýbal logo a pripravil tlačoviny pre našu konferenciu a hackathon.",
  "Web Design and Development": "Webdizajn a vývoj",
  "Visual Identity": "Vizuálna identita",
  "Social Media Communication": "Komunikácia na sociálnych sieťach",
  "Creative Direction": "Kreatívne smerovanie"
};
  const originals = new WeakMap();
  function text(value) {
    if (sitePreferences.get().language !== 'sk') return value;
    return slovak[value] ?? value.replace(/^Open project /, 'Otvoriť projekt ').replace(/^Show project /, 'Zobraziť projekt ').replace(/^Project (\d+) of (\d+):/, 'Projekt $1 z $2:').replace(/^Play video /, 'Prehrať video ').replace(/^Pause video /, 'Pozastaviť video ');
  }
  const categories = {
  "web design and development": "Webdizajn a vývoj",
  "web design": "Webdizajn",
  "visual identity": "Vizuálna identita",
  "social media communication": "Komunikácia na sociálnych sieťach",
  "product design": "Produktový dizajn",
  "ux/ui design": "UX/UI dizajn",
  "web development": "Vývoj webu",
  "creative direction": "Kreatívne smerovanie",
  "ongoing": "prebieha",
  "1 month": "1 mesiac",
  "2 months": "2 mesiace",
  "3 months": "3 mesiace",
  "6 months": "6 mesiacov"
};
  function category(value) {
    if (!value || sitePreferences.get().language !== 'sk') return value;
    return value.split(', ').map(part => categories[part.toLowerCase()] || part).join(', ');
  }
  function apply() {
    for (const element of document.querySelectorAll('[data-i18n], [data-i18n-label]')) {
      if (!originals.has(element)) originals.set(element, {
        text: element.textContent.trim(), label: element.getAttribute('aria-label'),
      });
      const original = originals.get(element);
      if (element.hasAttribute('data-i18n')) element.textContent = text(original.text);
      if (element.hasAttribute('data-i18n-label') && original.label) element.setAttribute('aria-label', text(original.label));
    }
  }
  window.addEventListener('dv:preference-change', event => { if (event.detail.key === 'language') apply(); });
  apply();
  return Object.freeze({ text, category, apply });
})();
