// Runs before the page is first drawn, so a dark page doesn't flash white while it loads. The rest is in src/theme.ts.
try { if (localStorage.getItem('skillbridge-dark') === '1') document.documentElement.classList.add('dark'); } catch { /* storage is off */ }
