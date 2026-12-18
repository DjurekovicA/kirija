KIRIJE I RACUNI - samostalna aplikacija (bez spoljnih paketa)

POKRETANJE
1. Instalirajte Node.js 18 ili noviji (nodejs.org).
2. U ovom folderu: 
   Windows (PowerShell):  $env:PASSWORD="vasa-lozinka"; node server.js
   Linux/Mac:             PASSWORD=vasa-lozinka node server.js
3. Otvorite http://localhost:3000 (pregledac trazi lozinku; korisnicko ime je proizvoljno).

Za telefon u istoj WiFi mrezi otvorite http://IP-RACUNARA:3000.
Za pristup sa bilo kog mesta postavite folder na server/hosting (VPS, Render, Railway, Fly.io...)
sa trajnim diskom i postavite promenljive PASSWORD i, po potrebi, DATA_FILE (putanja do baze) i PORT.
Preporuka: HTTPS ispred servera (obavestenja u pregledacu rade samo preko HTTPS ili localhost).

PODACI
Sve je u data/payments.json. Za rezervnu kopiju samo kopirajte taj fajl.
