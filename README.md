# Tally

Aplicație de telefon pentru încasări pe cabinete și suma de facturat. Merge offline. Datele rămân doar pe telefon: în acest depozit este numai codul aplicației.

## Publicare

1. Urcă toate fișierele direct în rădăcina depozitului, nu într-un folder.
2. Settings → Pages → Source: Deploy from a branch → `main`, `/ (root)` → Save.
3. Aplicația apare la `https://NUMELE-CONTULUI.github.io/NUMELE-DEPOZITULUI/`.

## Actualizare

Urcă fișierele noi peste cele vechi. La următoarea deschidere, aplicația arată „E gata o versiune nouă”. Datele nu se pierd, pentru că stau separat de fișiere. Numele depozitului trebuie să rămână același.

Dacă modifici singur un fișier, schimbă și `VERSION` din `sw.js`, altfel telefonul nu observă schimbarea.

## Fișiere

- `calc.js`: calculele (sume în bani, procente în timp, rotunjire, facturi)
- `store.js`: salvarea pe telefon și copiile de siguranță
- `vault.js`: criptarea datelor cu codul de acces
- `faceid.js`: deschiderea cu Face ID sau amprentă
- `files.js`: rapoartele PDF și Excel
- `app.js`, `style.css`, `index.html`, `theme.js`: ecranele
- `sw.js`, `manifest.webmanifest`: instalarea și funcționarea offline

Font: Funnel Display, licență SIL Open Font (vezi `OFL.txt`).
