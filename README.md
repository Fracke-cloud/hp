# HP-tränaren — alla 8 delprov

Träningsapp för högskoleprovet med AI-genererade frågor (Claude) och frågor från gamla prov. Täcker hela provet: **ORD, LÄS, MEK, ELF** (verbal del) och **XYZ, KVA, NOG, DTK** (kvantitativ del).

- Adaptiv svårighet — frågorna anpassas efter din träffsäkerhet
- Repetitionskö — missade ORD-ord återkommer tills du klarar dem
- DTK-diagram genereras och ritas direkt i appen
- Statistik och frågebank sparas lokalt i webbläsaren
- Normering-estimat per provdel med mål 1.85

## Kom igång lokalt

```bash
npm install
npm run dev
```

Obs: AI-frågorna kräver serverfunktionen (`/api/generate`) som bara körs i Vercel-miljö. Kör `vercel dev` istället för `npm run dev` om du vill testa AI-läget lokalt (kräver Vercel CLI: `npm i -g vercel`). Frågebanksläget funkar alltid.

## Deploya till Vercel (gratis) — steg för steg

1. **Skaffa API-nyckel:** skapa konto på https://console.anthropic.com → API Keys → Create Key. Sätt en spending limit (t.ex. 5 USD/månad) under Billing så du har ett tak.
2. **Lägg koden på GitHub:** skapa ett nytt repo och pusha den här mappen.
3. **Importera i Vercel:** gå till https://vercel.com → Add New → Project → välj ditt repo. Vercel känner igen Vite automatiskt.
4. **Lägg in nyckeln:** i projektet → Settings → Environment Variables → lägg till `ANTHROPIC_API_KEY` med din nyckel. **Nyckeln hamnar aldrig i webbläsaren** — serverfunktionen i `api/generate.js` gör anropen åt dig.
5. **Deploy.** Klart — appen ligger på `dittprojekt.vercel.app`.

### Kostnad

Serverfunktionen använder Claude Haiku som standard — en genererad fråga kostar en bråkdel av ett öre. Även vid hård träning (100+ frågor/dag) handlar det om enstaka kronor per månad. Vill du ha högre frågekvalitet: byt modellsträngen i `api/generate.js` till `claude-sonnet-4-6` (dyrare men fortfarande billigt).

### Skydda mot missbruk (rekommenderas)

Din sajt är publik — vem som helst som hittar URL:en kan generera frågor på din nyckel. Två enkla skydd:

- Sätt spending limit i Anthropic-konsolen (viktigast!)
- Lägg till Vercels inbyggda skydd: Settings → Deployment Protection, eller lägg en enkel lösenordskontroll i `api/generate.js`

## Fylla frågebanken med gamla prov

Gamla högskoleprov med facit finns gratis på **studera.nu** (Högskoleprovet → Öva på gamla prov). Så här konverterar du dem till appens format med Claude Code:

1. Ladda ner prov-PDF + facit-PDF för ett provpass
2. Öppna Claude Code i en mapp med PDF:erna och ge den denna prompt:

```
Läs [provfil].pdf och [facitfil].pdf. Konvertera alla uppgifter till en JSON-array
enligt detta format och spara som fragor.json:

{
  "section": "ORD",              // ORD | LÄS | MEK | ELF | XYZ | KVA | NOG | DTK
  "source": "HP HT2023 pass 3",
  "passage": null,               // texten för LÄS/ELF-uppgifter, annars null
  "chart": null,                 // hoppa över DTK-uppgifter med bilder (sätt inte med dem)
  "question": "...",
  "options": ["...", "..."],
  "correctIndex": 0,             // index i options-arrayen, hämta rätt svar från facit
  "explanation": ""              // lämna tom eller skriv kort förklaring
}

Kontrollera varje correctIndex mot facit. Matematik skrivs i ren text (x^2, sqrt()).
```

3. Importera `fragor.json` i appen via knappen "Välj JSON-fil"

DTK-uppgifter från gamla prov bygger på tryckta diagrambilder och är svåra att konvertera — använd AI-läget för DTK istället, där diagrammen genereras och ritas i appen.

## Arkitektur

```
index.html            entrypoint
src/App.jsx           hela appen (UI, statistik, diagramrendering)
src/sections.js       delprovsdefinitioner + AI-promptar
src/questionBank.js   frågebank (localStorage) + import
api/generate.js       serverless-funktion — enda stället API-nyckeln finns
```

## Idéer för nästa steg

- Provläge: 20 frågor på tid (55 min-simulering per pass)
- Supabase istället för localStorage — statistik som följer med mellan enheter
- Grafer över utveckling per delprov över tid
