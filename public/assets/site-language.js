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
  "Scroll vertically to change projects. Scroll horizontally or use the left and right arrows to visit About, then my portrait and back to the project.": "Zvislým posunom meníš projekty. Vodorovným posunom alebo šípkami doľava a doprava prejdeš do sekcie O mne, potom na portrét a späť k projektu.",
  "Swipe horizontally once for my portrait and again to return to your project. Swipe vertically to switch between portrait and bio.": "Vodorovným posunom zobrazíš portrét, druhým sa vrátiš k projektu. Zvislým posunom prepínaš medzi portrétom a textom.",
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
  "If you’ve turned this page back and forth a few times just to see how it moves, I think we’ll get along.": "Ak ťa láka otočiť túto stránku ešte párkrát tam a späť len kvôli tomu, ako sa hýbe, asi si budeme rozumieť.",
  "I studied interaction design in Sweden. Today I live in Bratislava, where I draw logos, design websites and write the code that makes them move.": "Vo Švédsku som študoval interakčný dizajn. Dnes žijem v Bratislave, kreslím logá, navrhujem weby a píšem kód, ktorý ich rozhýbe.",
  "Sometimes I’m my own client. Alfred started as a pile of notes about freelance jobs. Now it’s an app on my phone that keeps my projects and payments in one place.": "Niekedy som sám sebe klientom. Alfred začal ako kopa poznámok o zákazkách. Dnes je z neho aplikácia, v ktorej mám všetky svoje projekty a platby na jednom mieste.",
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
