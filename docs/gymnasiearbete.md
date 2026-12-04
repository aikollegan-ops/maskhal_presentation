# Gymnasiearbetet – bakgrund för hemsidan

Den här filen beskriver gymnasiearbetet som hemsidan bygger på. Hemsidans texter ska stämma med rapporten: samma frågeställning, samma beteckningar och samma termer.

## Grunduppgifter

- **Elev:** Edvin Alenljung, gymnasiet. Har läst fysik till och med Fysik 2 och läser Matematik specialisering.
- **Typ av arbete:** teoretiskt gymnasiearbete i fysik, omfattning cirka 100 timmar.
- **Ämne:** allmän relativitetsteori och genomkorsbara maskhål.
- **Frågeställning:** Vilka fysikaliska förutsättningar krävs enligt allmän relativitetsteori för att ett maskhål ska kunna vara genomkorsbart?
- **Huvudkälla:** M. S. Morris & K. S. Thorne (1988), "Wormholes in spacetime and their use for interstellar travel: A tool for teaching general relativity", *American Journal of Physics* 56, 395–412.
- **Ambition:** att förstå teorin och matematiken i artikeln på djupet, inte bara sammanfatta den.

## Rapportens struktur (skolans mall)

1. Summary (på engelska)
2. Inledning: Syfte och frågeställning, Metod, Avgränsning
3. Undersökning
4. Slutsatser och avslutande diskussion
5. Källförteckning
6. Bilagor

Teoridelen bygger upp kunskapen steg för steg, från Pythagoras sats via den metriska tensorn och Minkowskimetriken till Einsteins fältekvationer. Nästa del, Undersökning, handlar om Morris–Thorne-metriken och vilka krav den ställer på energin, alltså exotisk materia.

Hemsidans "Läs mer"-länkar ska peka på rapportens motsvarande avsnitt. Rapportens adress läggs in senare i konstanten `REPORT_URL`.

## Konventioner i rapporten

- **Metriksignatur:** (−, +, +, +).
- **Tidskoordinat:** x⁰ = ct. I rapportens teoridel står c utskrivet.
- **Morris & Thorne** använder geometriserade enheter (G = c = 1). Hemsidan räknar internt med G = c = 1 och skriver ut det vid ekvationerna. I SI-läget visas c och G.
- **Ekvationerna** i rapporten skrivs i Word med UnicodeMath och är numrerade löpande. Hittills finns ungefär (10)–(16): Minkowskimetriken, rumtidsintervallet, sfäriska koordinater och deras metriska tensorer.
- **Einsteins summationskonvention** används.

## Termer (använd exakt dessa på hemsidan)

| Begrepp | Term på svenska |
|---|---|
| spacetime | rumtid (aldrig "tidrum" eller "tidsrum") |
| stress–energy tensor T_μν | energi-rörelsemängdstensorn |
| metric tensor g_μν | metrisk tensor |
| Einstein field equations | Einsteins fältekvationer (16 ekvationer, varav 10 oberoende eftersom tensorerna är symmetriska) |
| throat | hals |
| shape function b(r) | formfunktion |
| redshift function Φ(r) | rödförskjutningsfunktion |
| flare-out condition | flare-out-villkoret (utvidgningsvillkoret) |
| exotic matter | exotisk materia |
| null energy condition | nollenergivillkoret (NEC) |
| embedding diagram | inbäddningsdiagram |
| geodesic | geodet |
| tidal forces | tidvattenkrafter |
| proper distance / proper time | egenavstånd / egentid |

## Skolans tidsplan (läsåret 2026/27)

| Vecka | Moment |
|---|---|
| v.35 | Introduktion |
| v.37 | Inlämning av idéskiss och projektplan |
| v.40 | Inlämning av källista (minst 4 källor för teoretiskt arbete) |
| v.43 | Pitch och utkast av Inledning, Metod och Bakgrundsteori |
| v.49 | Inlämning av utkast av Undersökning och Resultat |
| v.4–7 | Responsseminarier |
| v.8 | Inlämning av fullständig rapport |
| v.11 | Inlämning av utställningsmaterial |
| v.12 | Utställning |

Hemsidan har ingen fast deadline. Om den blir klar i tid kan den användas som utställningsmaterial (v.11–12), och figurer från den kan användas i rapporten.

## Regler från skolan som berör hemsidan

- **AI-användning måste dokumenteras.** Sidan "Om projektet" ska ha en saklig redogörelse för hur AI använts för att bygga hemsidan. Claude Code skriver ett utkast som Edvin redigerar.
- **Källor ska anges.** Varje fakta-påstående på sidan som inte räknas fram live ska ha en källa i källistan.
